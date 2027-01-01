import { getTemplateDefault, getTemplatePreset } from './templatePresetStore'
import { DIGEST_HINT, DIGEST_VOICE } from './digestNarration'
import { chooseSourceText } from '@/lib/ai/editorial/sourceText'
import { isSourceVideo } from './sourceEndCard'
import { guardPartyTitles } from '@/services/newsroom/partyTitleGuard'
import { isVideoEffectId, videoEffect } from '@/lib/edit/videoEffects'
import { fillFromPreset } from './templatePresets'
import { VOICE_TONES, TONE_STRUCTURE, resolveVoiceTone, toneForNews, structureForNews, type VoiceToneId } from './voiceTones'
import { categoryVoiceTuning, fixedCategoryVoice } from './categoryVoice'
import type { VoiceTuning } from './voiceTuning'
import { isReelLang, LANG_VOICE, translateReelTexts } from './reelTranslate'
import { speechRateFor } from './voiceRules'
import type { ProsodyMood } from './newsProsody'
import { categoryLook, lookIdFor, type CategoryLookId } from './categoryLook'
import 'server-only'

/**
 * REELS — build a news reel for one article and store it in Firebase Storage.
 * REELS-4: AI Reels editor (style + spoken script), presenter personas, intro /
 * outro / music options, Gemini-TTS (optional, budget-capped), media from
 * mediaItems videos, studio media approval. Media is used only when the article
 * passes the social media-rights check or an editor approved it in the studio.
 * Idempotent: an existing reel with the same options is reused unless force.
 */
import { splitBackgroundSection } from '@/lib/ai/editorial/followUp'
import { storyHistoryOf } from '@/lib/news/storyLinks'
import { sanitizeVideoTrim, trimKey, videoTrimArgs, type VideoTrim } from '@/lib/media/videoTrim'
import { avoidIncidentFootage, classifySensitivity, neutralizeSocialText } from '@/lib/social/sensitiveNews'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import type { VideoSignature } from './reelTheme'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { getAdminFirestore, getAdminStorage } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { getCategoryLabel } from '@/lib/newsMapper'
import { socialEligibility } from '@/lib/social/eligibility'
import { extractImageUrl, isOwnContent, isSkippableForSocial } from '@/lib/social/publishOneSocial'
import { voiceTextCeiling, voiceTextProblem } from './voiceTextRules'
import { VOICE_CATEGORIES, VOICE_OPTIONS_DEFAULT, detectVoiceCategory, type VoiceActionId, type VoiceCategoryId, type VoiceEditorOptions } from './voiceEditor/options'
import { VOICE_PROMPT_VERSION } from './voiceEditor/prompt'
import { deliveryOf } from './voiceEditor/direction'
import { routeVoiceProfile } from './voiceEditor/profileRouter'
import { VOICE_PROFILE_VERSION } from './voiceEditor/profiles'
import type { VoiceDelivery } from './voice'
import type { VoiceSource } from './voiceEditor/quality'
import { directReel, directorNoteText, trimToSentences } from './director'
import { newsSourceLines, spokenSourceText } from './newsBodyPlain'
import { reelsEditorLlm } from './directorLlm'
import { parsePersonas, personaFor, type ReelPersona } from './personas'
import { isReelMusic, isReelOutro, type ReelIntro, type ReelMusic, type ReelOutro, type ReelStyle } from './reelOptions'
import { recordReel } from './reelLibrary'
import { renderReel, type ReelMedia } from './renderReel'
import { synthesizeLongReelVoice } from './voice'
import { jobNote, jobPlan, jobStep } from '@/lib/jobs/jobContext'
import { REEL_STEPS } from '@/lib/jobs/jobSteps'
import { canReuseDecision, DIRECTOR_TEMPLATE_LABEL, type DirectorDecision, type DirectorInput } from './aiDirectorRules'
import { screenCaptions } from './timeline'
import { ORIGINAL_OVERLAY_ID, defaultIntroText } from './originalOverlayRules'
import { extrasKey, parseExtras, type MontageExtras } from './montageExtras'
import { designFor, plainDesign, type CategoryDesignId } from './categoryDesigns'
import { defaultTemplateFor, fallbackTemplate, isReelTemplateId, recommendTemplate, resolveTemplateId, reelTemplate, templateHasVoice, templateStickerSlot, type DefaultTemplateChoice, type ReelTemplate, type ReelTemplateId } from './reelTemplates'
import { isTrackId, settingsTrackFits } from './musicModel'
import { parseCategoryRecipes, reelStickerFor, resolveCategoryRecipe } from './categoryRecipe'
import { isValidVoiceName } from './voiceRules'
import { getReelVoiceSettings } from './voiceSettings'
import { topicTheme } from './topicTheme'
import { cityAccentFor, citySlugOf, resolveCityBranding } from './cityBranding'
import { TURKISH_PROVINCES } from '@/constants/cities'
import { articleBlocksToPlainText, type ArticleBlock } from '@/lib/articleBlocks'
import { FACTS_MAX, NEWS_BODY_MAX } from './director'
import { DEPTH_FULL, freshChars } from './voiceEditor/newsDepth'
import { mergeSiblings } from '@/lib/news/sameEvent'
import { classifyVideoUrl, newsVideoCandidates, resolveNewsVideo, type NewsVideo } from '@/lib/social/newsVideo'
import { prepareSourceVideo } from './sourceVideo'
import { fitVideoToReel } from './originalOverlay'
import { isPublicSiteClosed } from '@/lib/siteMode'
import { ACCOUNT_MARK_KEY, accountMarkMeta } from '@/lib/social/accountMarkRules'

export const REEL_BUCKET =
  process.env.FIREBASE_STORAGE_BUCKET ?? `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`
const MAX_MEDIA_BYTES = 200 * 1024 * 1024

export function reelsEnabled(): boolean {
  return (process.env.SOCIAL_REELS_ENABLED ?? 'true').trim().toLowerCase() !== 'false'
}

export function reelStoragePath(newsId: string): string {
  return `videos/reels/${newsId.replace(/[^A-Za-z0-9_-]/g, '_')}.mp4`
}

export function reelCoverStoragePath(newsId: string): string {
  return `videos/reels/${newsId.replace(/[^A-Za-z0-9_-]/g, '_')}-cover.jpg`
}

/**
 * A stored reel made from photos is rebuilt once when the story now has a usable
 * video file. `videoSource` remembers the video already tried, so a source that
 * cannot be read does not trigger a new render (and TTS) on every share.
 */
type VideoKeySource = Pick<ReelSource, 'videoUrl' | 'videoTrim'> & Partial<Pick<ReelSource, 'videoFiles' | 'mixPhotos'>>

export function needsVideoRebuild(src: VideoKeySource & Pick<ReelSource, 'mediaAllowed'>, meta: Record<string, string>): boolean {
  if (!src.mediaAllowed) return false
  const was = meta.videoSource ?? ''
  // bütün videolar kaldırıldıysa video ile üretilmiş reel yeniden (fotoğraflarla) üretilir
  if (!src.videoUrl) return meta.media === 'video' && !!was
  const key = videoSourceKey(src)
  // video değişti / kırpıldı / eklendi / fotoğraf karışımı açıldı: video kullanılmış olsa da yeniden üretilir
  // (videoSource yazılmamış çok eski kayıtlar yeniden üretilmez)
  if (meta.media === 'video') return !!was && was !== key
  // ÇİZİM SIRASI: video zamanında çizilemeyip fotoğraflarla üretildiyse video bir kez daha denenir
  // (eskiden fotoğraflı sürüm kalıcı kalıyor, haberin videosu bir daha kullanılmıyordu)
  if (Number(meta.videoFallback || 0) === 1) return true
  return (meta.videoSource ?? '') !== key
}

/**
 * Üretimde kullanılan video kaynağının imzası: ilk adres (+ kırpma aralığı)
 * (+ ÇOKLU VİDEO: `+N:hash` — diğer video adresleri) (+ `#mix` — fotoğraflar da kullanılır).
 * Tek videolu eski kayıtların anahtarı değişmez.
 */
export function videoSourceKey(src: VideoKeySource): string {
  const t = trimKey(src.videoTrim)
  const main = src.videoUrl ?? ''
  const others = (src.videoFiles ?? []).map((v) => v.url).filter((u) => u.split('?')[0] !== main.split('?')[0])
  const more = others.length ? `+${others.length}:${createHash('sha1').update(others.join('\n')).digest('hex').slice(0, 8)}` : ''
  const mix = src.mixPhotos ? '#mix' : ''
  const tail = `${t ? `#t=${t}` : ''}${more}${mix}`
  return `${main.slice(0, 500 - tail.length)}${tail}`
}

/** Üretimde kullanılacak video dosyaları: editörün listesi (ana video önde); liste yoksa tek ana video. */
function reelVideoFiles(src: Pick<ReelSource, 'videoUrl' | 'videoFiles' | 'videoOrigin' | 'videoHls'>): VideoFile[] {
  if (src.videoFiles?.length) {
    const main = src.videoUrl ? src.videoFiles.find((v) => v.url === src.videoUrl) : null
    return main ? [main, ...src.videoFiles.filter((v) => v !== main)] : src.videoFiles
  }
  return src.videoUrl ? [{ url: src.videoUrl, origin: src.videoOrigin ?? 'external', hls: !!src.videoHls }] : []
}

/** `v` (Storage generation) busts edge caches after a re-render. */
export function reelPublicUrl(newsId: string, v?: string | number | null): string {
  return `https://storage.googleapis.com/${REEL_BUCKET}/${reelStoragePath(newsId)}${v ? `?v=${encodeURIComponent(String(v))}` : ''}`
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

export type ReelSource = {
  /** HABERE AI GÖRÜNTÜ: habere bağlı temsili AI klipleri (depolama yolları; «Temsili görüntü · AI» etiketiyle) */
  aiBroll?: string[]
  headline: string
  /** Kaynağın özgün manşeti: seslendirme haberin konusundan uzaklaşmasın */
  sourceTitle?: string | null
  /** Haberin yazıldığı ham kayıt (`raw_…`): seslendirme girişi kaynağın kendi sözüne dayansın */
  rawArticleId?: string | null
  summary: string
  /** REELS-13: the article body as plain text (≤ NEWS_BODY_MAX), source of the anchor script. */
  body?: string
  /** KONU TASARIMLARI: gövdenin satırları korunmuş hâli (fikstür, puan durumu, skor listesi) */
  sourceText?: string
  /** OLAYIN GEÇMİŞİ: gelişme haberinde önceki haberlerimiz (seslendirme eskiyi tekrar etmesin) */
  history?: string
  category: string
  categoryId: string
  place: string | null
  imageUrl: string | null
  /** REELS-9: the story's other photos (gallery, extra images, body images), cover excluded. */
  imageUrls?: string[]
  videoUrl: string | null
  /** HABER VİDEOSU KIRPMA: editörün «Haberi Düzenle»de seçtiği aralık (yalnız haberin kendi videosu) */
  videoTrim?: VideoTrim | null
  /** Where videoUrl lives: NaHaber storage or an external link (copied into Storage before use). */
  videoOrigin?: 'nahaber' | 'external' | null
  videoHls?: boolean
  /** ALTYAZILI HABER: haberin BÜTÜN video dosyaları (en çok 4; YouTube / oynatıcı sayfaları hariç) */
  videoFiles?: Array<{ url: string; origin: 'nahaber' | 'external'; hls: boolean }>
  /** What the story's video is, also when it can't be used (YouTube / player page). */
  videoKind?: NewsVideo['kind']
  /** ÇOKLU VİDEO (27 Ara 2026): Düzenle'deki «videolarla birlikte fotoğrafları da kullan» ayarı */
  mixPhotos?: boolean
  mediaAllowed: boolean
  /** Kaynak ayarı: görseller yazılı hazır haber kartı (kırpılmaz, başlık üstüne binmez) */
  photoTextCards?: boolean
  mediaBasis: string
  breaking: boolean
  postType: string | null
  /** BRAND-CITY-1: haberin ili (ses/renk/müzik profili). */
  citySlug?: string | null
}

/**
 * The story's video FILE (NaHaber storage, external MP4 or HLS) from every video
 * field (playbackUrl, videoUrl, videoEmbedUrl, mediaItems, bodyBlocks).
 * YouTube / player pages are not files → null (the reel uses the photos).
 */
export function videoUrlFromDoc(d: Record<string, unknown>): string | null {
  const v = resolveNewsVideo(d)
  return v.kind === 'file' ? v.url : null
}

type VideoFile = { url: string; origin: 'nahaber' | 'external'; hls: boolean }

/**
 * ÇOKLU VİDEO (27 Ara 2026): editörün Düzenle'de sıraladığı video dosyaları (`mediaItems[type=video]`,
 * sırayla; YouTube / oynatıcı sayfaları hariç). Liste doluysa haberin videoları yalnız bunlardır —
 * eski playbackUrl / videoEmbedUrl / gövde videoları dikkate alınmaz (editörün kaldırdığı video geri gelmez).
 */
function editorVideoFiles(d: Record<string, unknown>): VideoFile[] {
  const out: VideoFile[] = []
  const seen = new Set<string>()
  for (const m of Array.isArray(d.mediaItems) ? d.mediaItems : []) {
    const o = (m ?? {}) as Record<string, unknown>
    if (o.type !== 'video') continue
    const v = classifyVideoUrl(str(o.url))
    if (!v || v.kind !== 'file') continue
    const key = v.url.split('?')[0]!
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ url: v.url, origin: v.origin, hls: v.hls })
  }
  return out.slice(0, 4)
}

/**
 * Editörün listesi tek yetkili mi? Editör kaydedince `videoUrl` = listenin ilki olur. `videoUrl` listede
 * değilse (tarayıcı kaydı: videoUrl ile mediaItems ayrı videolar) eski birleştirme sürer.
 */
function editorListRules(d: Record<string, unknown>, editor: VideoFile[]): boolean {
  if (!editor.length) return false
  const main = str(d.videoUrl)
  if (!main) return true
  const key = main.split('?')[0]!
  return editor.some((v) => v.url.split('?')[0] === key)
}

/** Haberdeki bütün video dosyaları (editörün sırası; yoksa ana video önce), en çok 4. */
export function videoFilesFromDoc(d: Record<string, unknown>): VideoFile[] {
  const editor = editorVideoFiles(d)
  if (editorListRules(d, editor)) return editor
  const main = resolveNewsVideo(d)
  const out: VideoFile[] = []
  const seen = new Set<string>()
  const add = (v: NewsVideo | null) => {
    if (!v || v.kind !== 'file') return
    const key = v.url.split('?')[0]!
    if (seen.has(key)) return
    seen.add(key)
    out.push({ url: v.url, origin: v.origin, hls: v.hls })
  }
  add(main)
  for (const u of newsVideoCandidates(d)) add(classifyVideoUrl(u))
  return out.slice(0, 4)
}

/**
 * Pure mapping from a Firestore news doc to reel inputs.
 * alwaysUseMedia (studio policy, default on): the story's own image / video is always used
 * — video when there is one, otherwise the image — regardless of the social rights check.
 */
export function reelSourceFromDoc(d: Record<string, unknown>, policy: { alwaysUseMedia?: boolean } = {}): ReelSource {
  // ÇOKLU VİDEO: editörün listesi varsa ana video listenin ilkidir (NaHaber/dış kaynak tercihi uygulanmaz)
  const editorList = editorVideoFiles(d)
  const editorMain = editorListRules(d, editorList) ? editorList[0] : undefined
  const video: NewsVideo = editorMain ? { kind: 'file', ...editorMain } : resolveNewsVideo(d)
  const videoUrl = video.kind === 'file' ? video.url : null
  // Same media-rights rule as posts/stories; only the «video not supported» gate is lifted.
  const docForRights = videoUrl ? { ...d, hasVideo: false, isVideo: false } : d
  const verdict = socialEligibility(docForRights, {
    isOwnContent,
    isSkippableForSocial,
    extractImageUrl: (x) => extractImageUrl(x) ?? (videoUrl || undefined),
  })
  const approval = d.reelMediaApproval && typeof d.reelMediaApproval === 'object' ? (d.reelMediaApproval as { by?: string }) : null
  const categoryId = str(d.categoryId) || 'gundem'
  return {
    // SOCIAL-SENS-1: Reels metni, altyazı ve ses nötr haber diliyle.
    headline: neutralizeSocialText(str(d.title)),
    sourceTitle: str(d.originalTitle) || null,
    rawArticleId: str(d.rssGuid).startsWith('raw_') ? str(d.rssGuid) : null,
    summary: neutralizeSocialText(str(d.summary) || str(d.spot) || str(d.description)),
    body: neutralizeSocialText(newsBodyText(d)),
    sourceText: neutralizeSocialText(newsSourceText(d)),
    history: storyHistoryOf(d),
    category: getCategoryLabel(categoryId),
    categoryId,
    place: str(d.city) || null,
    imageUrl: extractImageUrl(d) ?? null,
    imageUrls: reelPhotoUrlsFromDoc(d, extractImageUrl(d) ?? null).slice(1),
    photoTextCards: d.imagesAreTextCards === true,
    videoFiles: videoFilesFromDoc(d),
    videoUrl,
    videoTrim: videoUrl ? sanitizeVideoTrim(d.videoTrim) : null,
    videoOrigin: video.kind === 'file' ? video.origin : null,
    videoHls: video.kind === 'file' ? video.hls : false,
    videoKind: video.kind,
    mixPhotos: d.reelMixPhotos === true,
    mediaAllowed: verdict.ok || !!approval?.by || (!!policy.alwaysUseMedia && !!(videoUrl || extractImageUrl(d))),
    mediaBasis: verdict.ok ? verdict.basis : approval?.by ? 'studio_approved' : policy.alwaysUseMedia && (videoUrl || extractImageUrl(d)) ? 'studio_policy' : verdict.code,
    breaking: d.isBreaking === true || categoryId === 'son-dakika',
    postType: str(d.postType) || null,
    citySlug: citySlugOf(d, TURKISH_PROVINCES),
    aiBroll: aiBrollPaths(d),
  }
}

/** Habere bağlı AI klip yolları (en çok 3; yalnız AI Stüdyo çıktıları). */
export function aiBrollPaths(d: Record<string, unknown>): string[] {
  if (!Array.isArray(d.aiBroll)) return []
  return (d.aiBroll as Array<{ path?: unknown }>)
    .map((x) => (x && typeof x.path === 'string' ? x.path : ''))
    .filter((p) => /^ai-studio\/out\/[A-Za-z0-9_-]+\/video\.mp4$/.test(p))
    .slice(0, 3)
}

/** Kaynak siteler tarayıcı kimliği olmayan isteğe 403 verebiliyor (i.yenihaberden.com, 27 Ara 2026). */
const MEDIA_FETCH_HEADERS: Record<string, string> = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
}

async function fetchBytes(url: string): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000), headers: MEDIA_FETCH_HEADERS })
  if (!res.ok) throw new Error(`reels: media ${res.status}`)
  const len = Number(res.headers.get('content-length') || 0)
  if (len > MAX_MEDIA_BYTES) throw new Error('reels: media too large')
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length > MAX_MEDIA_BYTES) throw new Error('reels: media too large')
  return buf
}

/** stüdyo seçimi ('none' = kapalı) > şablon varsayılanı; hassas haberde yalnız sürekli (sakin) efektler */
export function reelEffectFor(choice: string | null | undefined, templateDefault: string | null, sensitive: boolean, allowSensitive: string | null = null): string | null {
  const id = choice === 'none' ? null : isVideoEffectId(choice) ? choice : templateDefault
  const e = videoEffect(id)
  if (!e) return null
  if (sensitive && e.kind !== 'surekli' && e.id !== allowSensitive) return null
  return e.id
}

export type ReelBuildOptions = {
  /** TOPLU HABER: metin bültenin bir bölümü olarak, özet anlatımla yazılır (digestNarration) */
  digest?: boolean
  /** ÇİZİM SIRASI: işin bitmesi gereken an (ms); sırada bekleme buna göre sınırlanır */
  deadlineAt?: number
  force?: boolean
  /** VİDEO EFEKTİ: efekt kimliği · 'none' = efektsiz · boş = şablonun varsayılanı */
  effect?: string | null
  /** ÇIKARTMA: 'auto' | 'none' | çıkartma kimliği (boş = kategori önerisi / otomatik) */
  sticker?: string | null
  voice?: string | null
  rate?: number | null
  personaId?: string | null
  /** Yabancı dil videosu: en | ru | de (verilmezse Türkçe) */
  lang?: string | null
  /** Sunucu karakter: karakter kimliği, 'none' = yok, verilmezse ayarlardaki varsayılan */
  presenterCharacterId?: string | null
  intro?: string | null
  outro?: string | null
  music?: string | null
  /** Studio-edited spoken script (checked like the AI script). */
  voiceText?: string | null
  /** NAHABER VOICE EDITOR: kategori üslubu, sunum tarzı, karakter sınırı, editoryal seçenekler (yalnız AI metni yazılırken) */
  voiceEditor?: VoiceEditorOptions | null
  /** Metin işlemi: editörün ekrandaki metni üzerinde (daha kısa, daha doğal…) */
  voiceAction?: { id: Exclude<VoiceActionId, 'yeniden'>; text: string } | null
  /** Preview the editor's decision without rendering. */
  dryRun?: boolean
  /** REELS-5/8: cover look (foto | manset | panel | bulten); default from studio settings. */
  cover?: string | null
  /** REELS-6/7: reel layout (dinamik | bulten | kart); default from studio settings. */
  layout?: string | null
  /** CMS user who built it (saved in the reel library). */
  by?: string | null
  /** REELS-T1: reel template id, or 'auto' (suggested by the story); empty = classic behaviour. */
  template?: string | null
  /** REELS-T1 «Video yükle»: a rights-cleared Video Kütüphanesi file used instead of the story's media. */
  videoItemId?: string | null
  /**
   * MÜZİK-SEÇİMİ (27.11.2026, kullanıcı kararı): paylaşım onay ekranında editörün seçimi.
   * 'off' = müziksiz; 'on' = normal müzik (ayar / il profili). Verilmezse eskisi gibi (otomatik ağır-haber
   * sessizliği YOK — kaldırıldı). Seçim verildiğinde var olan video yalnız aynı seçeneklerle üretildiyse kullanılır.
   */
  musicChoice?: 'on' | 'off' | null
  /** MÜZİK DEPOSU: stüdyoda depodan elle seçilen müzik */
  musicTrackId?: string | null
  /** ŞABLON AYARI: kayıtlı tasarım / şablon ayarı (ses, hız, müzik, giriş-kapanış); boş alanları doldurur */
  presetId?: string | null
  /** KENDİ ŞABLONUN: stüdyoda sürükle-bırak ile kurulan şablon (c_…); seçilirse şablonun yerine geçer */
  customTemplateId?: string | null
  /** ŞABLON BİLGİLERİ: halka yeri, konuşanın adı, gönderi metni (yalnız ilgili şablonda kullanılır) */
  extras?: MontageExtras | null
  /** İmza: NaHaber (varsayılan) · imzasız · özel ad. NaHaber dışı imzalı video ayrı dosyaya yazılır, haberin videosu değişmez. */
  signature?: VideoSignature | null
  /**
   * YEREL ÖRNEK (Aralık 2026): video yalnız bu dosya yoluna yazılır — Storage'a, kütüphaneye, kapağa
   * dokunulmaz; dış video Storage'a kopyalanmaz; ücretli Gemini sesi kullanılmaz. Canlıdan önce örnek görmek için.
   */
  localOut?: string | null
  /** YEREL ÖRNEK: TTS anahtarı olmayan makinede geçici yerel ses (yalnız localOut ile kullanılır). */
  localVoice?: ((text: string) => Promise<Buffer>) | null
  /** YEREL ÖRNEK: Firestore'dan okunmuş haber belgesi (yalnız localOut ile kullanılır). */
  localDoc?: Record<string, unknown> | null
  /** İç kullanım: seslendirme kotası dolduğu için seslendirmesiz yedek şablonla yeniden üretim. */
  quotaFallback?: boolean
}

export type ReelBuildResult = {
  newsId: string
  url: string
  reused: boolean
  seconds?: number
  media: 'image' | 'video' | 'none'
  mediaBasis: string
  voiceText?: string
  voice?: string
  rate?: number
  style?: ReelStyle
  persona?: { id: string; name: string; title: string }
  engine?: 'gemini' | 'google' | 'api'
  editor?: 'ai' | 'rules' | 'studio'
  intro?: ReelIntro
  outro?: ReelOutro
  music?: ReelMusic
  /** MÜZİK DEPOSU: çalan depo müziği */
  musicTrack?: { id: string; name: string }
  note?: string
  /** REELS-5: Instagram cover (JPEG, public). */
  coverUrl?: string | null
  /** REELS-T1: the template the reel was made with. */
  template?: ReelTemplateId
  /** BRAND-CITY-1 */
  branding?: ReelPlan['branding']
  /** NAHABER VOICE EDITOR (yalnız dryRun): kalite denetiminin karşılaştıracağı haber metni, üslup ve prompt sürümü */
  voiceSource?: VoiceSource
  voicePrompt?: string
}

export type ReelPlan = {
  /** EK BİLGİ: metnin dayandığı editör eki ve diğer kaynaklar */
  facts?: string
  factSources?: string[]
  style: ReelStyle
  persona: ReelPersona
  voiceText: string
  editor: 'ai' | 'rules' | 'studio'
  voiceCategory?: VoiceCategoryId
  intro: ReelIntro
  outro: ReelOutro
  music: ReelMusic
  /** MÜZİK DEPOSU: ayarlarda (seslendirme tarzı / il) seçilen müzik */
  musicTrackId?: string
  voice: string
  /** Kategori sesi API Merkezi'nden gelip okuyamazsa kullanılacak Google sesi */
  fallbackVoice?: string
  rate: number
  /** haber tonlaması (giriş yükselir / sakin) */
  mood?: ProsodyMood
  /** Kategori ses ayarı: ton, düzey, hoparlör profili (hız `rate`'e işlenmiştir) */
  tuning?: VoiceTuning | null
  /** Sunucu karakter (onaylı, zemini ayıklanmış görsel) */
  presenterCharacter?: { id: string; name: string; cutoutUrl: string } | null
  gemini: { style: string; voice: string; budgetUsd: number } | null
  /** VOICE DIRECTOR: editör açtıysa cümle durakları ve okuma talimatı */
  direction?: VoiceDelivery
  /** Seslendirme tarzı kartı (kategori / hassasiyet) */
  tone?: VoiceToneId
  /** BRAND-CITY-1: il vurgu rengi (null = stil rengi) */
  accent: string | null
  /** BRAND-CITY-1: sesin ve müziğin nereden geldiği */
  branding?: { voice: 'city' | 'group' | 'style'; music: 'group' | 'city' | 'default'; accent: 'city' | 'default' }
  note?: string
}

/**
 * REELS-13: reels made before the full anchor script (short 1–2 sentence voice-over)
 * are rebuilt once when shared again; later shares reuse the new reel.
 */
// gazete kapalıyken «m»: NaHaber filigranlı eski videolar bir kez markasız yenilenir
export const REEL_SCRIPT_VERSION = isPublicSiteClosed() ? '13m' : '13'

/**
 * REELS-14: time a VIDEO render may take (projected from its first frames). The
 * background job ends at 800 s; voice, AI script and the video download come first,
 * and a photo render (~2–3 min on Vercel) must still fit after an early abort.
 */
export const VIDEO_RENDER_BUDGET_MS = 420_000
/** Time kept free at the end of a background job for the photo fallback render. */
export const PHOTO_FALLBACK_RESERVE_MS = 180_000
/**
 * Video budget that still leaves room, inside the job's deadline, for the photo
 * fallback. Without a deadline (sync callers) the full budget applies.
 */
export function videoBudgetMs(deadlineAt: number | undefined, now = Date.now()): number {
  if (!deadlineAt) return VIDEO_RENDER_BUDGET_MS
  return Math.max(60_000, Math.min(VIDEO_RENDER_BUDGET_MS, deadlineAt - now - PHOTO_FALLBACK_RESERVE_MS))
}
/** ÇİZİM SIRASI: süresi verilmeyen işte sırada en çok bu kadar beklenir */
export const RENDER_SLOT_MAX_WAIT_MS = 6 * 60_000
/** Sıradan sonra çizim + yükleme + Instagram işlemesi için ayrılan süre */
export const RENDER_AND_PUBLISH_MS = 9 * 60_000

export { dropHeadings } from './newsBodyPlain'

/** Plain article text: content / body HTML, else the article blocks. */
export function newsBodyText(d: Record<string, unknown>): string {
  // AI-FOLLOWUP-1: «Olayın Geçmişi» hatırlatma bölümü seslendirmeye girmez (takip haberinde eski olay öne geçmesin).
  const html = splitBackgroundSection(str(d.content) || str(d.body) || str(d.htmlContent)).main
  // ARA BAŞLIK (18 Ara 2026): «content» düz metindir, ara başlıklar işaretsiz satırdır; HTML, markdown
  // ve düz satır biçimlerinin hepsi atılır, her satır noktayla biter (newsBodyPlain).
  let text = html ? spokenSourceText(html, d.bodyBlocks) : ''
  if (!text && Array.isArray(d.bodyBlocks)) {
    try {
      text = spokenSourceText(articleBlocksToPlainText((d.bodyBlocks as ArticleBlock[]).filter((b) => b.type !== 'heading')), d.bodyBlocks)
    } catch {
      text = ''
    }
  }
  // Uzun gövde tam cümlede kesilir; yarım cümle ne okunur ne AI'a gider.
  return trimToSentences(text, NEWS_BODY_MAX)
}

/** Gövdenin satırları korunmuş hâli; «Olayın Geçmişi» bölümü hariç (eski haberin skoru / tarihi karışmasın). */
function newsSourceText(d: Record<string, unknown>): string {
  const html = splitBackgroundSection(str(d.content) || str(d.body) || str(d.htmlContent)).main
  if (html) return newsSourceLines(html)
  if (!Array.isArray(d.bodyBlocks)) return ''
  try { return newsSourceLines(articleBlocksToPlainText(d.bodyBlocks as ArticleBlock[])) } catch { return '' }
}

const toneIdOf = (src: ReelSource): VoiceToneId =>
  toneForNews({ categoryId: src.categoryId, title: src.headline, summary: src.summary, breaking: src.breaking, sensitivity: classifySensitivity({ title: src.headline, summary: src.summary, body: src.body }) })

/** Seslendirmenin dayanacağı kaynak metni; kayıt yoksa ya da haber baştan değiştirilmişse null. */
async function voiceSourceBody(src: ReelSource): Promise<string | null> {
  if (!src.rawArticleId) return null
  const { loadRawArticleText } = await import('@/services/crawler/editorial/rawSourceText')
  const raw = await loadRawArticleText(src.rawArticleId)
  const chosen = raw && chooseSourceText({ rawTitle: raw.title, rawBody: raw.body, formText: `${src.headline}\n\n${src.body ?? ''}` })
  return chosen ? neutralizeSocialText(chosen.text) : null
}

/**
 * EK BİLGİ (26 Ara 2026, canlı Mardin haberi): yazar tek kaynağı görüyordu; o kaynak ilk dakikalarda yazıldıysa ad, yaş,
 * hastane ve son durum metne girmiyordu. Bilgisi az haberde kendi kaynağımızın tam metni ve aynı olayın diğer kaynakları eklenir.
 */
async function storyFactsFor(src: ReelSource, sourceBody: string | null, notes?: string): Promise<{ text: string; sources: string[] }> {
  const ours = `${src.headline}.\n${src.summary}\n${src.body ?? ''}`
  const mine = notes?.trim() ? `[Editörün eki] ${notes.trim()}` : ''
  if (freshChars(`${src.summary}\n${src.body ?? ''}`) >= DEPTH_FULL) return { text: mine, sources: [] }
  const own = sourceBody ? mergeSiblings(ours, [{ source: 'Haberin kaynağı', text: sourceBody }], 1800).text : ''
  const { siblingFacts } = await import('@/services/news/storyFacts.server')
  const rest = await siblingFacts({ titles: [src.headline, src.sourceTitle ?? ''], text: `${ours}\n${sourceBody ?? ''}`, rawId: src.rawArticleId, categoryId: src.categoryId })
  return { text: [mine, neutralizeSocialText(own), neutralizeSocialText(rest.text)].filter(Boolean).join('\n').slice(0, FACTS_MAX), sources: rest.sources }
}

/**
 * Elle yazılan metnin karşılaştırılacağı haber metni. Yapay zekâ çağrısı yok. Yazara verilen metin kısaltılır; burada
 * haberin tamamı ve kendi kaynağımız da bulunur ki haberde yazan bilgi uydurma sayılmasın.
 */
export async function newsVoiceSource(newsId: string): Promise<VoiceSource | null> {
  const snap = await getAdminFirestore().collection(Collections.NEWS).doc(newsId).get()
  const d = snap.exists ? (snap.data() as Record<string, unknown>) : null
  if (!d || str(d.status) !== 'published') return null
  const src = reelSourceFromDoc(d)
  if (!src.headline) return null
  const sourceBody = await voiceSourceBody(src)
  const extra = await storyFactsFor(src, sourceBody)
  const deep = freshChars(`${src.summary}\n${src.body ?? ''}`) >= DEPTH_FULL
  const facts = [extra.text, (src.sourceText?.length ?? 0) > (src.body?.length ?? 0) ? src.sourceText : '', deep ? sourceBody : ''].filter(Boolean).join('\n').slice(0, 16_000)
  return {
    title: src.headline, summary: src.summary, body: src.body ?? '', place: src.place, categoryId: src.categoryId,
    category: detectVoiceCategory({ categoryId: src.categoryId, title: src.headline, summary: src.summary, breaking: src.breaking, tone: toneIdOf(src) }),
    ...(src.breaking ? { breaking: true } : {}),
    ...(facts ? { facts, sources: extra.sources } : {}),
  }
}

/** The editor's decision for one story (also used by the studio «Önizle» step and the digest). */
export async function planReel(src: ReelSource, opts: ReelBuildOptions = {}): Promise<ReelPlan> {
  const settings = await getReelVoiceSettings()
  const personas = parsePersonas(settings.personas)
  const ruleFirst = personaFor(personas, 'haber', opts.personaId)
  // Seslendirme kartı (kategori / hassasiyet): ses, tonlama, AI yazım talimatı, hız, müzik
  const toneId = toneIdOf(src)
  const tone = resolveVoiceTone(toneId, settings.voiceTones)
  const presenterChar = await resolvePresenterCharacter(opts.presenterCharacterId, settings.presenterCharacterId)
  const fixedVoice = fixedCategoryVoice(src.categoryId, settings.categoryVoices)
  const tuning = categoryVoiceTuning(src.categoryId, settings.categoryTuning)
  const studioText = str(opts.voiceText).replace(/\s+/g, ' ')
  // ONAYLANAN METİN: kullanılamıyorsa yapay zekâ metniyle değiştirilmez, iş durur ve nedeni söylenir
  const badStudio = studioText ? voiceTextProblem(studioText, 'spoken', voiceTextCeiling('spoken')) : null
  if (badStudio) throw new Error(`Seslendirme metni geçersiz. ${badStudio}`)
  // ÜSLUP KATEGORİSİ: editör seçtiyse yazım yapısı ve talimatı o karttan gelir; ses ve müzik haberin kendi kategorisinde kalır
  const voiceEditor = opts.voiceEditor ?? (opts.digest ? DIGEST_VOICE : VOICE_OPTIONS_DEFAULT)
  const chosen = voiceEditor.category !== 'auto' ? voiceEditor.category : null
  const voiceCategory: VoiceCategoryId = chosen ?? detectVoiceCategory({ categoryId: src.categoryId, title: src.headline, summary: src.summary, breaking: src.breaking, tone: toneId })
  const sourceBody = studioText ? null : await voiceSourceBody(src)
  const extra = studioText ? null : await storyFactsFor(src, sourceBody, voiceEditor.notes)
  const writeTone = chosen ? resolveVoiceTone(VOICE_CATEGORIES[chosen].tone, settings.voiceTones) : tone
  const dir =
    studioText
      ? { style: (await directReel({ title: src.headline, summary: src.summary, categoryId: src.categoryId, categoryLabel: src.category, breaking: src.breaking, postType: src.postType }, ruleFirst, null)).style, voiceText: studioText, source: 'studio' as const }
      : await directReel(
          { ...(opts.digest ? { call: false } : {}), title: src.headline, sourceTitle: src.sourceTitle, sourceBody, facts: extra?.text || null, summary: src.summary, body: src.body ?? '', categoryId: src.categoryId, categoryLabel: src.category, breaking: src.breaking, postType: src.postType, place: src.place, toneHint: opts.digest ? `${writeTone.script ?? ''} ${DIGEST_HINT}`.trim() : writeTone.script, structure: chosen ? TONE_STRUCTURE[VOICE_CATEGORIES[chosen].tone] : structureForNews(src.categoryId, toneId), history: src.history, voice: voiceEditor, voiceCategory, action: opts.voiceAction ?? null },
          ruleFirst,
          reelsEditorLlm(),
          { finalRead: true },
        )
  // METİN İŞLEMİ başarısızsa editörün metni yerine derlenmiş metin konmaz; iş durur, ekrandaki metin kalır
  if (opts.voiceAction && dir.source !== 'ai') throw Object.assign(new Error('Yapay zekâ metni düzenleyemedi. Metniniz değişmedi; yeniden deneyin.'), { name: 'VoiceActionError' })
  const stylePersona = personaFor(personas, dir.style, opts.personaId)
  // BRAND-CITY-1: haberin iline göre sunucu / müzik / renk (stüdyoda elle seçilen sunucu önce gelir)
  const branded = resolveCityBranding({
    branding: settings.cityBranding,
    citySlug: src.citySlug,
    cityName: src.place,
    style: dir.style,
    breaking: src.breaking,
    persona: stylePersona,
  })
  const persona = opts.personaId ? stylePersona : branded.persona
  // AÇILIŞ LOGOSU YOK (02.12.2026 kullanıcı kararı): haber videosu doğrudan haberle başlar; NaHaber logosu
  // yalnız kapanışta. Kayıtlı ayar / stüdyo seçimi ne olursa olsun giriş «minimal» (logosuz, sessiz).
  const intro: ReelIntro = 'minimal'
  void settings.intro
  // 3 Ara 2026: varsayılan küçük kaybolan logo; eski kayıtlı varsayılan «logo» da mini sayılır
  const outro = isReelOutro(opts.outro) ? opts.outro : isReelOutro(settings.outro) && settings.outro !== 'logo' ? settings.outro : 'mini'
  const music = isReelMusic(opts.music)
    ? opts.music
    : tone.music === 'none'
      ? 'none'
      : branded.music ?? (tone.music !== 'auto' ? tone.music : isReelMusic(settings.music) ? settings.music : 'auto')
  // MÜZİK DEPOSU (ayarlardan): stüdyo seçimi > il / kategori grubu müziği > seslendirme tarzının müziği.
  // Vefat ve afette il müziği çalmaz; yalnız o tarz için açıkça seçilen müzik geçerlidir.
  const cityTrack = VOICE_TONES[toneId].music === 'none' || (tone.music === 'none' && !tone.musicTrackId) ? null : branded.musicTrackId
  const musicTrackId = isReelMusic(opts.music) && opts.music !== 'auto' ? null : cityTrack ?? tone.musicTrackId ?? null
  return {
    style: dir.style,
    persona,
    // PARTİ / UNVAN (15 Ara 2026): yazar model «Yeni Parti Genel Başkanı Özgür Özel»i kendi eski bilgisiyle
    // «CHP Genel Başkanı» yapıyordu; kişinin partisi haberde yazdığı gibi kalır.
    voiceText: dir.source === 'studio' ? dir.voiceText : guardPartyTitles(`${src.headline}\n${src.summary}\n${src.body ?? ''}\n${extra?.text ?? ''}`, { v: dir.voiceText }).fields.v ?? dir.voiceText,
    editor: dir.source,
    ...(extra?.text ? { facts: extra.text, factSources: extra.sources } : {}),
    voiceCategory,
    intro,
    outro,
    music,
    ...(musicTrackId ? { musicTrackId } : {}),
    // SES (3 Ara 2026): stüdyoda bu video için elle seçilen ses > editörün kategoriye atadığı SABİT ses
    // (il sesi, sunucu karakter, Gemini ve kartın sesi onu değiştiremez) > sunucu karakterin sesi >
    // elle seçilen sunucu / il sesi > kartın sesi
    presenterCharacter: presenterChar,
    voice: isValidVoiceName(opts.voice)
      ? opts.voice
      : fixedVoice
        ? fixedVoice.voice
        : presenterChar?.voice && isValidVoiceName(presenterChar.voice)
          ? presenterChar.voice
          : opts.personaId || branded.source.voice !== 'style'
            ? persona.voice
            : tone.voice,
    fallbackVoice: tone.voice,
    mood: tuning?.mood ?? tone.mood,
    tuning,
    // HIZ (8 Ara 2026): stüdyoda seçilen hız > Ayarlar › Sunucular'daki varsayılan hız > 1,0;
    // «tarza göre hafif ayarla» açıksa tarzın çarpanı yarı etkiyle (0,92–1,10)
    // KATEGORİ SES AYARI (18 Ara 2026): stüdyoda seçilen hız > kategorinin hızı > varsayılan hız
    rate: speechRateFor({ studio: opts.rate ?? tuning?.rate, settingsRate: settings.rate, toneFactor: tone.rateFactor, toneRates: settings.toneRates }),
    // atanmış kategori sesi varsa o ses konuşur (Gemini devreye girmez)
    gemini: !opts.localOut && !fixedVoice && !isValidVoiceName(opts.voice) && settings.geminiEnabled && persona.useGemini && persona.geminiStyle
      ? { style: tone.prompt, voice: persona.geminiVoice, budgetUsd: settings.geminiMonthlyUsd ?? 10 }
      : null,
    ...(voiceEditor.pauses ? { direction: deliveryOf(routeVoiceProfile({ categoryId: src.categoryId, title: src.headline, summary: src.summary, body: src.body, breaking: src.breaking, profile: voiceEditor.profile, voiceCategory: voiceEditor.category })) } : {}),
    tone: toneId,
    accent: branded.accent,
    branding: branded.source,
    ...('note' in dir && dir.note ? { note: directorNoteText(dir.note) } : {}),
  }
}

/** Sunucu karakter: açık seçim ('none' = yok) yoksa ayarlardaki varsayılan; yalnız onaylı ve görseli hazır olan. */
async function resolvePresenterCharacter(choice: string | null | undefined, fallback: string | null | undefined): Promise<{ id: string; name: string; cutoutUrl: string; voice: string | null } | null> {
  if (choice === 'none') return null
  const id = choice && /^ch[a-f0-9]{16}$/.test(choice) ? choice : fallback
  if (!id) return null
  try {
    const { getCharacter } = await import('@/lib/characters/characterStore')
    const c = await getCharacter(id)
    const url = c?.cutout?.url ?? c?.image?.url
    if (!c || c.status !== 'onayli' || !url) return null
    return { id: c.id, name: c.name, cutoutUrl: url, voice: c.voice?.name ?? null }
  } catch {
    return null
  }
}

export async function loadPresenterPhoto(url: string | null): Promise<Buffer | null> {
  if (!url) return null
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) })
    if (!res.ok) return null
    const b = Buffer.from(await res.arrayBuffer())
    return b.length < 8 * 1024 * 1024 ? b : null
  } catch {
    return null
  }
}

// 3 Ara 2026: haberin bütün görselleri (videosuz haberde slayt gösterisi)
const MAX_REEL_PHOTOS = 12

/** REELS-9: every photo of a story (cover first), https only, no duplicates, no video files. */
export function reelPhotoUrlsFromDoc(d: Record<string, unknown>, cover: string | null): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const add = (v: unknown) => {
    const u = typeof v === 'string' ? v.trim() : ''
    if (!/^https:\/\//i.test(u) || /\.(mp4|mov|m3u8|webm)(\?|#|$)/i.test(u) || /\/api\/og\//.test(u)) return
    const key = u.split('?')[0]!
    if (seen.has(key)) return
    seen.add(key)
    out.push(u)
  }
  add(cover)
  for (const k of ['thumbnail', 'coverImageUrl', 'imageUrl', 'featuredImage', 'image']) add(d[k])
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
  for (const m of list(d.mediaItems)) {
    const o = (m ?? {}) as Record<string, unknown>
    const type = String(o.type ?? '').toLowerCase()
    if (!type || type === 'image') add(o.url)
  }
  for (const m of list(d.additionalImages)) add(typeof m === 'string' ? m : (m as Record<string, unknown> | null)?.url)
  for (const m of list(d.galleryImages)) add(typeof m === 'string' ? m : (m as Record<string, unknown> | null)?.url)
  for (const b of list(d.bodyBlocks)) {
    const o = (b ?? {}) as Record<string, unknown>
    if (o.type === 'image') add(o.url)
    if (o.type === 'gallery') for (const g of list(o.images)) add((g as Record<string, unknown> | null)?.url)
  }
  return out.slice(0, MAX_REEL_PHOTOS)
}

/** Resolve licensed media (video file on disk or image bytes); brand panel otherwise. */
export async function resolveReelMedia(src: ReelSource, tag: string, storeKey: string | null = null): Promise<{ media: ReelMedia; tmp: string | null }> {
  if (!src.mediaAllowed) return { media: { kind: 'none' }, tmp: null }
  try {
    if (src.videoUrl) {
      // The story's own video: a local copy, time-boxed; external links are kept in Storage.
      const v = await prepareSourceVideo({
        url: src.videoUrl,
        origin: src.videoOrigin ?? (/firebasestorage|storage\.googleapis\.com/.test(src.videoUrl) ? 'nahaber' : 'external'),
        hls: src.videoHls ?? /\.m3u8(\?|$)/i.test(src.videoUrl),
        tag,
        storeKey,
      })
      if (v.ok) {
        // editörün kırptığı aralık: yalnız o bölüm kullanılır (kesilemezse bütün video)
        const cut = src.videoTrim ? await trimLocalVideo(v.path, src.videoTrim, tag) : null
        if (cut) {
          await fs.rm(v.path, { force: true }).catch(() => undefined)
          return { media: { kind: 'video', path: cut }, tmp: cut }
        }
        const fromSource = !src.videoTrim && isSourceVideo({ url: src.videoUrl, origin: src.videoOrigin })
        const own = fromSource ? await withoutSourceEnd(v.path, tag) : v.path
        return { media: { kind: 'video', path: own }, tmp: own }
      }
      console.warn(`[reels] story video unusable (${v.reason}), using photos`)
    }
    if (src.imageUrl) {
      // GÖRSEL YEDEĞİ (28 Ara 2026): ana görsel inmezse (403, zaman aşımı) sıradaki görsel ana görsel olur;
      // eskiden ilk görsel düşünce bütün medya düşüyor, video marka paneliyle görselsiz çıkıyordu
      const got = await Promise.allSettled([src.imageUrl, ...(src.imageUrls ?? [])].map((u) => fetchBytes(u)))
      const ok = got.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
      if (!ok.length) {
        const why = got[0]!.status === 'rejected' ? (got[0]!.reason instanceof Error ? got[0]!.reason.message : String(got[0]!.reason)) : '?'
        throw new Error(`hiçbir görsel indirilemedi (${why})`)
      }
      if (got[0]!.status === 'rejected') console.warn(`[reels] ana görsel indirilemedi, sıradaki görsel kullanılıyor: ${got[0]!.reason instanceof Error ? got[0]!.reason.message : got[0]!.reason}`)
      const [data, ...more] = ok
      return { media: { kind: 'image', data: data!, ...(more.length ? { more } : {}) }, tmp: null }
    }
  } catch (err) {
    console.warn('[reels] media fetch failed, using brand panel:', err instanceof Error ? err.message : err)
  }
  return { media: { kind: 'none' }, tmp: null }
}

/** Kaynaktan alınan videonun sonu (logo kartı) atılmış hali; gerek yoksa aynı dosya. Kesilirse eski dosya silinir. */
async function withoutSourceEnd(file: string, tag: string): Promise<string> {
  try {
    const { resolveFfmpegPath } = await import('./reelTheme')
    const { probeMedia } = await import('./renderDynamic')
    const { cutSourceEnd } = await import('./sourceEndCard')
    const ffmpeg = await resolveFfmpegPath()
    const out = path.join(os.tmpdir(), `reel-src-${tag}-${Date.now()}.mp4`)
    if (!(await cutSourceEnd(ffmpeg, file, (await probeMedia(ffmpeg, file)).duration, out))) return file
    await fs.rm(file, { force: true }).catch(() => undefined)
    return out
  } catch (err) {
    console.warn('[reels] source end cut failed, using the whole video:', err instanceof Error ? err.message : err)
    return file
  }
}

/** Yerel videonun bir aralığını yeni dosyaya keser; olmazsa null (bütün video kullanılır). */
async function trimLocalVideo(input: string, trim: VideoTrim, tag: string): Promise<string | null> {
  try {
    const { resolveFfmpegPath } = await import('./reelTheme')
    const ffmpeg = await resolveFfmpegPath()
    const out = path.join(os.tmpdir(), `reel-trim-${tag}-${Date.now()}.mp4`)
    const ok = await new Promise<boolean>((resolve) => {
      const p = spawn(ffmpeg, videoTrimArgs(input, out, trim), { stdio: ['ignore', 'ignore', 'pipe'] })
      const timer = setTimeout(() => p.kill('SIGKILL'), 120_000)
      p.on('close', (code) => { clearTimeout(timer); resolve(code === 0) })
      p.on('error', () => { clearTimeout(timer); resolve(false) })
    })
    if (ok && (await fs.stat(out)).size > 1000) return out
    await fs.rm(out, { force: true }).catch(() => undefined)
  } catch (err) {
    console.warn('[reels] video trim failed, using the whole video:', err instanceof Error ? err.message : err)
  }
  return null
}

function optionsHash(p: ReelPlan): string {
  return createHash('sha1')
    .update(JSON.stringify([p.voiceText, p.voice, p.rate, p.mood ?? '', p.presenterCharacter?.cutoutUrl ?? '', p.persona.id, p.persona.showCard, p.intro, p.outro, p.music, p.style, !!p.gemini, ...(p.accent ? [p.accent, p.persona.name] : []), ...(p.editor === 'studio' ? ['aynen'] : []), ...(p.tuning && (p.tuning.pitch || p.tuning.volume || p.tuning.profile) ? [{ t: [p.tuning.pitch ?? 0, p.tuning.volume ?? 0, p.tuning.profile ?? ''] }] : []), ...(p.direction ? [{ d: [VOICE_PROFILE_VERSION, p.direction.pauses, p.direction.style] }] : [])]))
    .digest('hex')
    .slice(0, 16)
}

/** One JPEG frame (~1s in) of a video file / URL, for the cover. */
async function videoFrameJpeg(src: string): Promise<Buffer | null> {
  try {
    const { resolveFfmpegPath } = await import('./reelTheme')
    const ffmpeg = await resolveFfmpegPath()
    return await new Promise<Buffer | null>((resolve) => {
      const p = spawn(ffmpeg, ['-v', 'error', '-ss', '1', '-i', src, '-frames:v', '1', '-f', 'image2', '-vcodec', 'mjpeg', '-'], { stdio: ['ignore', 'pipe', 'ignore'] })
      const chunks: Buffer[] = []
      const timer = setTimeout(() => p.kill('SIGKILL'), 20_000)
      p.stdout.on('data', (c: Buffer) => chunks.push(c))
      p.on('close', () => { clearTimeout(timer); const b = Buffer.concat(chunks); resolve(b.length ? b : null) })
      p.on('error', () => { clearTimeout(timer); resolve(null) })
    })
  } catch {
    return null
  }
}

const todayLabel = (locale = 'tr-TR') => new Date().toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' })

/** Render + store the cover; returns its public URL (null on failure — the reel still ships). */
async function saveReelCover(newsId: string, src: ReelSource, style: ReelStyle, variant: CoverVariant, media?: ReelMedia | null, accent: string | null = null, as: { design?: CategoryDesignId; captions?: string | null } = {}): Promise<string | null> {
  try {
    let image: Buffer | null = null
    if (media?.kind === 'image') image = media.data
    else if (media?.kind === 'video') image = await videoFrameJpeg(media.path)
    else if (src.mediaAllowed) {
      if (src.imageUrl) image = await fetchBytes(src.imageUrl).catch(() => null)
      else if (src.videoUrl) image = await videoFrameJpeg(src.videoUrl)
    }
    let jpg: Buffer
    let plainFoto = false
    // KATEGORİ KAPAKLARI (12 Ara 2026): her kategori kendi kapak ailesiyle; hassas haber düz «Foto» kapakta kalır
    const sensitiveCover = variant === 'kategori' && classifySensitivity({ title: src.headline, summary: src.summary }).level >= 2
    const designCover = variant === 'kategori' && image
      ? await import('./reelCover').then((m) => m.renderDesignCover({
          design: as.design ?? designFor({ categoryId: src.categoryId ?? src.category, headline: src.headline, summary: src.summary, breaking: src.breaking, sensitive: sensitiveCover }),
          headline: src.headline, summary: src.summary, category: src.category, breaking: src.breaking, place: src.place, image: image!, captions: as.captions, sourceText: src.sourceText, dateLabel: todayLabel(),
        })).catch((e) => { console.warn('[reels] tasarım kapağı çizilemedi:', e instanceof Error ? e.message : e); return null })
      : null
    if (designCover) jpg = designCover
    else if (variant === 'kategori' && !sensitiveCover) {
      const { renderCategoryCover, coverFamilyFor, coverLayoutFor } = await import('./categoryCovers')
      jpg = await renderCategoryCover({ headline: src.headline, categoryLabel: src.breaking ? 'Son Dakika' : src.category, place: src.place, image, family: coverFamilyFor({ categoryId: src.categoryId, breaking: src.breaking }), layout: coverLayoutFor(newsId) })
    } else {
      const { renderReelCover } = await import('./reelCover')
      plainFoto = variant === 'kategori'
      jpg = await renderReelCover({ headline: src.headline, summary: src.summary, category: src.category, place: src.place, style, breaking: src.breaking, image, variant: variant === 'kategori' ? 'foto' : variant, accent })
    }
    const file = getAdminStorage().bucket(REEL_BUCKET).file(reelCoverStoragePath(newsId))
    await file.save(jpg, { resumable: false, metadata: { contentType: 'image/jpeg', cacheControl: 'public, max-age=86400', metadata: { variant, accent: accent ?? '', ...accountMarkMeta(plainFoto ? 'hikaye' : 'dikey') } } })
    await file.makePublic()
    let gen: string | number = Date.now()
    try {
      const [m] = await file.getMetadata()
      if (m.generation) gen = m.generation
    } catch {
      // keep the timestamp
    }
    return `https://storage.googleapis.com/${REEL_BUCKET}/${reelCoverStoragePath(newsId)}?v=${encodeURIComponent(String(gen))}`
  } catch (err) {
    console.warn('[reels] cover failed:', err instanceof Error ? err.message : err)
    return null
  }
}

/** Existing cover URL, or a fresh one (older reels had none). */
async function coverFor(newsId: string, src: ReelSource, style: ReelStyle, variant: CoverVariant, accent: string | null = null): Promise<{ url: string | null; created: boolean }> {
  const file = getAdminStorage().bucket(REEL_BUCKET).file(reelCoverStoragePath(newsId))
  try {
    const [exists] = await file.exists()
    if (exists) {
      const [m] = await file.getMetadata()
      const md = (m.metadata ?? {}) as Record<string, string>
      const v = md.variant === 'foto' ? 'kategori' : md.variant
      if ((!v || v === variant) && (md.accent ?? '') === (accent ?? '') && (!isPublicSiteClosed() || md[ACCOUNT_MARK_KEY])) return { url: `https://storage.googleapis.com/${REEL_BUCKET}/${reelCoverStoragePath(newsId)}?v=${encodeURIComponent(String(m.generation ?? ''))}`, created: false }
    }
  } catch {
    // fall through and render
  }
  return { url: await saveReelCover(newsId, src, style, variant, null, accent), created: true }
}

type CoverVariant = 'kategori' | 'manset' | 'panel' | 'bulten'
const isCoverVariant = (v: unknown): v is CoverVariant => v === 'kategori' || v === 'manset' || v === 'panel' || v === 'bulten'
type Layout = 'kart' | 'bulten' | 'dinamik' | 'kategori'
const isLayout = (v: unknown): v is Layout => v === 'kart' || v === 'bulten' || v === 'dinamik' || v === 'kategori'

function styleOf(v: unknown): ReelStyle {
  return v === 'magazin' || v === 'spor' || v === 'analiz' ? v : 'haber'
}

/**
 * KOTA YEDEĞİ (Aralık 2026): ücretsiz seslendirme kotası dolunca (TtsQuotaError) video hiç üretilmiyor,
 * otomatik paylaşım duruyordu. Artık aynı haber seslendirmesiz «Altyazılı Haber» şablonuyla üretilir
 * (TTS harcamaz, ücret yok; haberin fotoğraf/videoları müzik altında altyazıyla) ve sonuca not düşülür.
 */
export const QUOTA_FALLBACK_NOTE = 'Ücretsiz seslendirme kotası doldu; video seslendirmesiz, altyazılı şablonla üretildi (videolu haberde orijinal sesle; siyaset, son dakika, yerel ve hassas haberde müziksiz).'
export async function buildReelForNews(newsId: string, opts: ReelBuildOptions = {}): Promise<ReelBuildResult> {
  return withQuotaFallback(newsId, opts, buildReelForNewsOnce)
}
export async function withQuotaFallback<R extends { note?: string }>(newsId: string, opts: ReelBuildOptions, once: (id: string, o: ReelBuildOptions) => Promise<R>): Promise<R> {
  try {
    return await once(newsId, opts)
  } catch (err) {
    if (!isQuotaError(err) || opts.dryRun || opts.template === 'altyazili') throw err
    console.warn('[reels] TTS kotası doldu → Altyazılı Haber ile yeniden deneniyor', newsId)
    const r = await once(newsId, { ...opts, template: 'altyazili', quotaFallback: true })
    return { ...r, note: [QUOTA_FALLBACK_NOTE, r.note].filter(Boolean).join(' ') }
  }
}
export const isQuotaError = (err: unknown): boolean => err instanceof Error && err.name === 'TtsQuotaError'

/** AI yönetmen kararı: haberde kayıtlıysa (malzeme sayısı aynıysa) o, değilse yeni karar + kayıt. */
async function directorFor(newsId: string, d: Record<string, unknown>, s: DirectorInput, local: boolean, editor: boolean, force = false): Promise<DirectorDecision> {
  const key = `${s.videos}v${s.photos}p${s.sensitive ? 'h' : ''}${s.breaking ? 'b' : ''}${s.categoryId ?? ''}`
  const saved = d.reelDirector as (DirectorDecision & { key?: string; at?: number }) | undefined
  if (saved && canReuseDecision(saved, key, { now: Date.now(), force }) && typeof saved.template === 'string' && (saved.template === 'kart' || resolveTemplateId(saved.template)))
    return { ...saved, template: saved.template === 'kart' ? 'kart' : resolveTemplateId(saved.template)! }
  const { directReel } = await import('./aiDirector')
  // editörün başlattığı videoda AI «editör» hattında çalışır; otomatik akışta tarayıcı AI kuralı geçerli
  const dec = editor
    ? await (await import('@/lib/ai/usage/context')).runWithAiUsageContext({ ingestionLane: 'manual_editor' }, () => directReel({ ...s, newsId }))
    : await directReel({ ...s, newsId })
  if (!local) {
    await getAdminFirestore().collection(Collections.NEWS).doc(newsId).set({ reelDirector: { ...dec, key, at: Date.now() } }, { merge: true }).catch(() => undefined)
  }
  return dec
}

async function buildReelForNewsOnce(newsId: string, opts: ReelBuildOptions = {}): Promise<ReelBuildResult> {
  if (opts.localOut) opts = { ...opts, force: true }
  // GÖREV MERKEZİ: adımlar (iş dışında çağrılar etkisiz)
  jobPlan(REEL_STEPS)
  jobStep('oku')
  if (!reelsEnabled()) throw new Error('reels: SOCIAL_REELS_ENABLED=false')
  const localDoc = opts.localOut ? opts.localDoc ?? null : null
  const snap = localDoc ? null : await getAdminFirestore().collection(Collections.NEWS).doc(newsId).get()
  if (snap && !snap.exists) throw new Error('reels: news not found')
  const d = (localDoc ?? snap!.data()) as Record<string, unknown>
  if (str(d.status) !== 'published') throw new Error('reels: news is not published')
  // MÜZİK-SEÇİMİ (27.11.2026): hassas/ağır haberde otomatik müzik kapatma KALDIRILDI (yanlış tespit:
  // «veda etti» ölüm sanılıyordu). Müzikli / müziksiz kararını editör onay ekranında verir.
  if (opts.musicChoice === 'off' && !isReelMusic(opts.music)) opts = { ...opts, music: 'none' }
  // 17 Ara 2026: kaldırılan şablon (taslak, kuyruk, eski bağlantı) yerine geçenle üretilir
  if (opts.template && opts.template !== 'auto') opts = { ...opts, template: resolveTemplateId(opts.template) ?? opts.template }
  // ŞABLON AYARI (Aralık 2026): seçilen tasarımın ya da şablonun kayıtlı ayarı — yalnız boş alanları doldurur
  {
    const preset = opts.presetId
      ? await getTemplatePreset(opts.presetId).catch(() => null)
      : isReelTemplateId(opts.template)
        ? await getTemplateDefault(opts.template).catch(() => null)
        : null
    if (preset) {
      opts = fillFromPreset(opts, preset)
      if (opts.presetId && (!opts.template || opts.template === 'auto')) opts = { ...opts, template: preset.base }
    }
  }
  // KENDİ ŞABLONUN: özel düzen; ses akışı «seslendirme + video» (Akış) ya da «müzik + yazı» (Akış müzikli)
  const custom = opts.customTemplateId ? await import('./customTemplateStore').then((m) => m.getCustomTemplate(opts.customTemplateId)).catch(() => null) : null
  if (opts.customTemplateId && !custom) throw new Error('reels: özel şablon bulunamadı')
  if (custom) opts = { ...opts, template: 'd_gundem' }
  const settings = await getReelVoiceSettings()
  let src = reelSourceFromDoc(d, { alwaysUseMedia: settings.alwaysUseMedia !== false })
  if (!src.headline) throw new Error('reels: news has no title')
  // HABER VİDEOSU YÜKLEME: YouTube / dış oynatıcıdaki videonun dosyası Video Kütüphanesi'ne yüklenip
  // habere bağlandıysa (reelVideoItemId) stüdyo ve otomatik paylaşım o dosyayı kullanır.
  const boundVideo = !opts.videoItemId && typeof d.reelVideoItemId === 'string' ? d.reelVideoItemId : null
  if (boundVideo) {
    const { libraryVideoForReel } = await import('./libraryVideo')
    const lv = await libraryVideoForReel(boundVideo)
    if ('error' in lv) console.warn(`[reels] ${newsId}: bağlı video kullanılamadı (${lv.error}); haberin kendi medyası kullanılıyor`)
    else src = { ...src, videoUrl: lv.url, videoOrigin: 'nahaber', videoHls: /\.m3u8(\?|$)/i.test(lv.url), mediaAllowed: true }
  }
  // REELS-T1: an uploaded / library video replaces the story's media (rights checked in libraryVideoForReel)
  if (opts.videoItemId) {
    const { libraryVideoForReel } = await import('./libraryVideo')
    const lv = await libraryVideoForReel(opts.videoItemId)
    if ('error' in lv) throw new Error(`reels: ${lv.error}`)
    src = { ...src, videoUrl: lv.url, videoOrigin: 'nahaber', videoHls: /\.m3u8(\?|$)/i.test(lv.url), mediaAllowed: true }
  }
  const coverVariant: CoverVariant = opts.cover === 'foto' ? 'kategori' : isCoverVariant(opts.cover) ? opts.cover : isCoverVariant(settings.cover) ? settings.cover : 'kategori'
  // KATEGORİ KARTI: şablon seçilmediyse (otomasyon / stüdyoda «otomatik») kategoriye göre kart düzeni
  // (stüdyoda kendi videosunu yükleyen «Video yükle» akışı eski önerili şablonla kalır)
  // AI MEDYA EDİTÖRÜ (Aralık 2026): «Otomatik» tarz haberin malzemesine göre — videolu haber orijinal
  // sesiyle altyazılı, 3+ görsel / video altyazılı montaj; az malzemede kategori kartı. «kart» = kategori kartı zorla.
  const autoish = opts.template === undefined || opts.template === 'auto'
  const storySensitive = avoidIncidentFootage({ title: src.headline, summary: src.summary })
  // KATEGORİ KURALI (Aralık 2026): şablon seçilmediyse kategori / son dakika / hassasiyet / malzemeye göre
  const material = {
    videos: src.mediaAllowed ? src.videoFiles?.length ?? (src.videoUrl ? 1 : 0) : 0,
    photos: src.mediaAllowed ? (src.imageUrl ? 1 : 0) + (src.imageUrls?.length ?? 0) : 0,
    sensitive: storySensitive,
    breaking: src.breaking,
    categoryId: src.categoryId,
    headline: src.headline,
    summary: src.summary,
  }
  // AI YÖNETMEN (Aralık 2026): şablon seçilmediyse haberi okuyup konusuna göre şablon / müzik / ton seçer;
  // sert kurallar (hassas, son dakika, siyaset, yerel, malzemesiz) AI'a bırakılmaz
  jobStep('yonetmen')
  // karar habere yazılır: aynı haber yeniden üretilirken model tekrar çağrılmaz, şablon değişmez
  // KATEGORİ ÖNERİSİ (8 Ara 2026, Ayarlar › Kategori önerileri): editörün kategoriye verdiği şablon / müzik / efekt.
  // Hassas ve son dakika güvenlik kuralları öneriden önce gelir; önerilen şablon varsa AI yönetmen çağrılmaz.
  const recipe = autoish && !opts.videoItemId ? resolveCategoryRecipe(src.categoryId, parseCategoryRecipes(settings.categoryRecipes)) : null
  const hardRule = !!(material.sensitive || material.breaking)
  // MÜZİK DEPOSU (ayarlardan): kategori önerisinde ve seslendirme tarzında seçilen müzik. Silinen ya da kapatılan müzik
  // seçilmemiş sayılır ve sistem kuralı geçerli olur.
  const toneTrackId = resolveVoiceTone(toneIdOf(src), settings.voiceTones).musicTrackId
  const liveTrack = async (id: string | null | undefined) =>
    id ? (await import('./musicLibrary').then((m) => m.listTracks()).catch(() => [])).find((t) => t.id === id && t.active && t.url)?.id ?? null : null
  const recipeTrack = recipe && !hardRule && isTrackId(recipe.music) ? await liveTrack(recipe.music) : null
  const recipeMusic = recipeTrack || recipe?.music === 'on' ? 'on' : recipe?.music === 'off' ? 'off' : 'auto'
  const recipeRule: DefaultTemplateChoice | null =
    recipe && !hardRule && recipe.from.template !== 'sistem' && recipe.template !== 'auto'
      ? {
          template: recipe.template !== 'd_teknoloji' && material.videos + material.photos < 1 ? 'kart' : recipe.template,
          music: recipeMusic === 'auto' ? defaultTemplateFor(material).music : recipeMusic,
          neutralMedia: false,
        }
      : null
  if (recipeRule) jobNote('yonetmen', `Kategori önerisi (${recipe!.from.template}): ${DIRECTOR_TEMPLATE_LABEL[recipeRule.template] ?? recipeRule.template}`)
  const directed = recipeRule ? null : autoish && !opts.videoItemId ? await directorFor(newsId, d, { ...material, headline: src.headline, summary: src.summary, category: src.category, place: src.place }, !!opts.localOut, !!opts.by && !opts.by.startsWith('system:'), !!opts.force) : null
  let rule = recipeRule ?? directed ?? defaultTemplateFor(material)
  if (recipe && !hardRule && recipe.from.music !== 'sistem' && recipeMusic !== 'auto') rule = { ...rule, music: recipeMusic }
  // Sistem bu haberi müziksiz bırakıyor ama seslendirme tarzına açıkça bir müzik seçilmişse o müzik çalar
  // (editörün «Müziksiz» kategori ayarı ve kendi sesi duyulan videolu şablonlar hariç).
  else if (autoish && rule.music === 'off' && settingsTrackFits(rule.template === 'kart' ? null : reelTemplate(rule.template)) && (await liveTrack(toneTrackId))) rule = { ...rule, music: 'on' }
  if (directed) jobNote('yonetmen', `${directed.source === 'ai' ? 'AI' : 'Kural'}: ${DIRECTOR_TEMPLATE_LABEL[directed.template] ?? directed.template}${directed.music === 'off' ? ', müziksiz' : ''} — ${directed.reason}`)
  else if (!recipeRule) jobNote('yonetmen', 'Şablon editör tarafından seçildi')
  const autoStyle = autoish && !opts.videoItemId && src.mediaAllowed && rule.template !== 'kart' ? rule.template : null
  const categoryCard = opts.template === 'kart' || (autoish && !opts.videoItemId && !autoStyle)
  // HASSAS HABER (10 Ara 2026): haberin kendi videosu artık otomatik çıkarılmaz — videolu haberde önce video.
  // Yayın kararı (RTÜK vb.) editöründür; istemezse «Videoyu kısalt» ya da videoyu kaldırarak seçer.
  // KOTA YEDEĞİ: videolu haber kendi sesiyle altyazılı (müzik eklenmez)
  if (opts.quotaFallback && opts.template === 'altyazili' && src.mediaAllowed && src.videoUrl) opts = { ...opts, template: 'altyazili_orijinal' }
  const layout: Layout = categoryCard ? 'kategori' : isLayout(opts.layout) ? opts.layout : isLayout(settings.layout) ? settings.layout : 'dinamik'
  const slug = str(d.slug) || null
  const cityAccent = cityAccentFor(settings.cityBranding, src.citySlug, src.breaking)
  const record = (url: string, coverUrl: string | null, m: { seconds?: number | null; persona?: string | null; style?: string | null; media?: string | null }) =>
    recordReel({ newsId, slug, headline: src.headline, url, coverUrl, seconds: m.seconds ?? null, persona: m.persona ?? null, style: m.style ?? null, media: m.media ?? null, by: opts.by ?? null })
      .catch((err) => console.warn('[reels] library record failed:', err instanceof Error ? err.message : err))

  // YABANCI DİL: ayrı dosyaya yazılır; Türkçe ana video ve kütüphane kaydı değişmez
  const langCode = isReelLang(opts.lang) ? opts.lang : null
  const hasStudioChoice = !!(langCode || opts.voice || opts.rate != null || opts.personaId || opts.intro || opts.outro || opts.music || opts.voiceText || opts.layout || opts.template || opts.videoItemId || opts.musicChoice || opts.effect || opts.sticker)
  // KATEGORİ KURALI: müziksiz kategoriler (hassas, son dakika, siyaset, yerel) editör «Müzikli» demedikçe
  // müziksiz; kota yedeğinde de aynı kural geçerli (siyaset / hassas habere müzik eklenmez)
  if ((autoish || opts.quotaFallback) && opts.musicChoice == null && rule.music === 'off') {
    opts = { ...opts, musicChoice: 'off', ...(isReelMusic(opts.music) && opts.music !== 'auto' ? {} : { music: 'none' }) }
  }
  const bucket = getAdminStorage().bucket(REEL_BUCKET)
  // İMZA: NaHaber dışı imzalı video haberin ana videosunun üzerine yazılmaz (kütüphane / akış NaHaber videosunu kullanır)
  const sig = opts.signature && opts.signature.mode !== 'nahaber' ? opts.signature : null
  // ORİJİNAL VİDEO + FİLİGRAN: imzalı / dilli sürümü başka tarzın dosyasıyla karışmasın
  const originalOverlay = opts.template === ORIGINAL_OVERLAY_ID
  const ovTag = originalOverlay ? '_of' : ''
  const sigPath = sig ? `videos/reels/signed/${newsId}_${createHash('sha1').update(JSON.stringify(sig)).digest('hex').slice(0, 10)}${ovTag}.mp4` : langCode ? `videos/reels/lang/${newsId}_${langCode}${ovTag}.mp4` : null
  const file = bucket.file(sigPath ?? reelStoragePath(newsId))
  const fileUrl = (gen: string | number | null) => (sigPath ? `https://storage.googleapis.com/${REEL_BUCKET}/${sigPath}${gen ? `?v=${encodeURIComponent(String(gen))}` : ''}` : reelPublicUrl(newsId, gen))
  // İmzalı / dilli video eskiden metne bakılmadan yeniden kullanılıyordu: onaylanan metin, tarz ve müzikle üretilmemişse yenilenir
  const approvedKey = opts.voiceText ? createHash('sha1').update(JSON.stringify([opts.voiceText.replace(/\s+/g, ' ').trim(), opts.template ?? '', opts.musicChoice ?? ''])).digest('hex').slice(0, 12) : ''
  if ((sig || langCode) && !originalOverlay && !opts.force && !opts.dryRun) {
    const [exists] = await file.exists()
    const [meta] = exists ? await file.getMetadata() : [null]
    const m = (meta?.metadata ?? {}) as Record<string, string>
    // ÇOKLU VİDEO: video listesi / kırpma / fotoğraf karışımı değiştiyse imzalı ve yabancı dil sürümü de yeniden üretilir
    if (exists && meta && m.scriptVersion === REEL_SCRIPT_VERSION && (!approvedKey || m.approvedKey === approvedKey) && !needsVideoRebuild(src, m)) {
      return { newsId, url: fileUrl(meta.generation ?? null), coverUrl: null, reused: true, media: (m.media as 'image') ?? 'image', mediaBasis: m.mediaBasis ?? '', ...(m.seconds ? { seconds: Number(m.seconds) } : {}) }
    }
  }
  // Plain «build» (automation / share) reuses whatever reel exists.
  if (!sig && !langCode && !opts.force && !hasStudioChoice && !opts.dryRun) {
    const [exists] = await file.exists()
    const [meta] = exists ? await file.getMetadata() : [null]
    const m = (meta?.metadata ?? {}) as Record<string, string>
    // A reel rendered from photos while the story has a usable video is rebuilt with the video.
    if (exists && meta && !needsVideoRebuild(src, m) && m.scriptVersion === REEL_SCRIPT_VERSION) {
      const url = reelPublicUrl(newsId, meta.generation ?? null)
      const cover = await coverFor(newsId, src, styleOf(m.style), coverVariant, cityAccent)
      if (cover.created) await record(url, cover.url, { seconds: m.seconds ? Number(m.seconds) : null, persona: m.persona, style: m.style, media: m.media })
      return { newsId, url, coverUrl: cover.url, reused: true, media: (m.media as 'image') ?? 'image', mediaBasis: m.mediaBasis ?? '', ...(m.seconds ? { seconds: Number(m.seconds) } : {}), ...(m.voice ? { voice: m.voice } : {}) }
    }
  }

  // ORİJİNAL VİDEO + FİLİGRAN (17 Ara 2026): video kendi sesi ve süresiyle (9:16 değilse kırpılır); yalnız filigran ve
  // girişte açıklama yazısı. Metin yazdırma, seslendirme, müzik ve kare kare çizim yok (ücret yok).
  if (originalOverlay) {
    const own = opts.voiceText?.trim() || null
    let text = own ?? defaultIntroText(src.headline, src.summary)
    const base = { newsId, mediaBasis: src.mediaBasis, voiceText: text, editor: own ? ('studio' as const) : ('rules' as const), music: 'none' as const, template: ORIGINAL_OVERLAY_ID, media: 'video' as const }
    if (opts.dryRun) return { ...base, url: '', reused: false }
    if (!src.videoUrl) throw new Error('Bu haberde kullanılabilir video bulunamadı; «Orijinal Video + Giriş Yazısı» için haberin kendi videosu gerekir.')
    if (!src.mediaAllowed) throw new Error('Bu haberin videosu için kullanım hakkı onayı yok.')
    const hash = `of2${isPublicSiteClosed() ? 'm' : ''}-${createHash('sha1').update(JSON.stringify([text, sig ?? null, langCode, videoSourceKey(src)])).digest('hex').slice(0, 16)}`
    const cover = async () => (sig || langCode ? null : (await coverFor(newsId, src, 'haber', coverVariant, cityAccent)).url)
    if (!opts.force && !opts.localOut) {
      const [exists] = await file.exists()
      const m = exists ? (await file.getMetadata())[0] : null
      const md = (m?.metadata ?? {}) as Record<string, string>
      if (m && md.optionsHash === hash) return { ...base, url: fileUrl(m.generation ?? null), coverUrl: await cover(), reused: true, seconds: Number(md.seconds) || 0 }
    }
    if (langCode && !own) {
      const [headline, summary = ''] = text.split('\n')
      const tr = await translateReelTexts(langCode, { headline: headline!, summary, category: src.category, voiceText: headline! })
      text = [tr.headline, tr.summary].filter(Boolean).join('\n')
    }
    jobStep('medya', undefined, 'Haber videosu indiriliyor')
    const hls = !!src.videoHls
    const got = await prepareSourceVideo({ url: src.videoUrl, origin: src.videoOrigin ?? 'external', hls, tag: `${newsId}-of`, storeKey: hls || opts.localOut ? null : newsId, ...(hls ? { maxSeconds: 900 } : {}) })
    if (!got.ok) throw new Error(got.reason === 'too_large' ? 'Haber videosu 200 MB sınırını aşıyor.' : `Haber videosu indirilemedi (${got.reason}).`)
    const tmps = [got.path]
    try {
      let input = got.path
      let cutAt: number | null = null
      if (src.videoTrim) {
        const cut = await trimLocalVideo(got.path, src.videoTrim, `${newsId}-of`)
        if (!cut) throw new Error('Video seçilen aralıkta kesilemedi; kesme ayarını kontrol edin.')
        tmps.push((input = cut))
      } else if (isSourceVideo({ url: src.videoUrl, origin: src.videoOrigin })) {
        // yalnız BULUNAN kaynak logosu kesilir; süre korunsun diye «son 3 saniye» kuralı burada yok
        const [{ resolveFfmpegPath }, { probeMedia }, { findEndCard }] = await Promise.all([import('./reelTheme'), import('./renderDynamic'), import('./sourceEndCard')])
        const ffmpeg = await resolveFfmpegPath()
        const card = await findEndCard(ffmpeg, got.path, (await probeMedia(ffmpeg, got.path)).duration).catch(() => null)
        cutAt = card == null ? null : card - 0.25
      }
      jobStep('cizim', undefined, 'Giriş yazısı ekleniyor')
      const { renderOriginalOverlay } = await import('./originalOverlay')
      const { withRenderSlot } = await import('./renderGate')
      const slotWaitMs = opts.deadlineAt ? Math.max(0, opts.deadlineAt - Date.now() - RENDER_AND_PUBLISH_MS) : RENDER_SLOT_MAX_WAIT_MS
      const r = await withRenderSlot(
        () => renderOriginalOverlay({ input, text, signature: sig, cutAt, timeoutMs: opts.deadlineAt ? Math.max(60_000, Math.min(600_000, opts.deadlineAt - Date.now() - 60_000)) : 600_000 }),
        slotWaitMs,
        (ahead) => jobNote('cizim', `Sırada ${ahead} video var; sıra bekleniyor`),
      )
      tmps.push(r.path)
      const done = { ...base, voiceText: text, reused: false, seconds: r.seconds, ...(r.hasAudio ? {} : { note: 'Haberin videosunda ses yok; video sessiz hazırlandı.' }) }
      if (opts.localOut) {
        await fs.copyFile(r.path, opts.localOut)
        return { ...done, url: opts.localOut, coverUrl: null }
      }
      jobStep('yukle')
      await file.save(await fs.readFile(r.path), {
        resumable: false,
        metadata: {
          contentType: 'video/mp4',
          cacheControl: 'public, max-age=86400',
          metadata: { media: 'video', mediaBasis: src.mediaBasis, seconds: r.seconds.toFixed(2), engine: 'none', template: ORIGINAL_OVERLAY_ID, optionsHash: hash, scriptVersion: REEL_SCRIPT_VERSION, videoSource: videoSourceKey(src), ...(sig ? {} : accountMarkMeta('dikey')) },
        },
      })
      await file.makePublic()
      const gen = await file.getMetadata().then(([m]) => m.generation ?? Date.now(), () => Date.now())
      const url = fileUrl(gen)
      const coverUrl = await cover()
      if (!sig && !langCode) await record(url, coverUrl, { seconds: r.seconds, style: 'haber', media: 'video' })
      return { ...done, url, coverUrl }
    } finally {
      for (const f of tmps) await fs.rm(f, { force: true }).catch(() => undefined)
    }
  }

  let planned = await planReel(src, opts)
  if (langCode) {
    const tr = await translateReelTexts(langCode, { headline: src.headline, summary: src.summary, category: src.category, voiceText: planned.voiceText })
    src = { ...src, headline: tr.headline, summary: tr.summary, category: tr.category }
    const lv = LANG_VOICE[langCode]
    planned = { ...planned, voiceText: tr.voiceText, voice: planned.mood === 'calm' ? lv.calm : lv.lively, gemini: null }
  }
  // REELS-T1: template → sound / text style / music (explicit studio music still wins)
  const hasStoryVideo = !!(src.mediaAllowed && src.videoUrl)
  // Otomasyon / paylaşım / TikTok şablon vermez (undefined) → haberin kendisine göre en uygun şablon.
  // Stüdyoda «şablonsuz» seçimi null gelir ve şablonsuz kalır.
  const tplReq = categoryCard ? null : autoStyle ?? (opts.template === undefined ? 'auto' : opts.template)
  const tplId: ReelTemplateId | null = isReelTemplateId(tplReq)
    ? tplReq
    : tplReq === 'auto'
      ? recommendTemplate({ breaking: src.breaking, style: planned.style, hasVideo: hasStoryVideo, categoryId: src.categoryId, headline: src.headline, summary: src.summary, sensitive: planned.tone === 'vefat' || planned.tone === 'asayis' && classifySensitivity({ title: src.headline, summary: src.summary }).level >= 2 })
      : null
  const tplBase: ReelTemplate | null = tplId ? reelTemplate(!hasStoryVideo && reelTemplate(tplId).needsVideoAudio ? fallbackTemplate(tplId) : tplId) : null
  const tpl: ReelTemplate | null = tplBase && custom ? { ...tplBase, audioMode: custom.audio === 'music' ? 'music_only' : 'voice_then_video', music: 'auto' } : tplBase
  // seslendirme tarzı «müziksiz» dediyse (vefat, afet) şablon müziği eklenmez
  // stüdyo her zaman en az «auto» gönderir: «auto» seçim sayılmaz, şablonun müziği (ör. Orijinal Ses → 'none') geçerli olur
  const noMusicChoice = !isReelMusic(opts.music) || opts.music === 'auto'
  const tplPlan: ReelPlan = tpl && noMusicChoice && planned.music !== 'none' ? { ...planned, music: tpl.music } : planned
  // editör onay ekranında «Müzikli» dediyse müziksiz okunan tonlarda (vefat, afet) da müzik çalar
  const plan: ReelPlan = opts.musicChoice === 'on' && tplPlan.music === 'none' && !(tpl && tpl.music === 'none') ? { ...tplPlan, music: 'auto' } : tplPlan
  const withVoice = !tpl || templateHasVoice(tpl)
  // MÜZİK DEPOSU: stüdyoda müzik seçilmediyse haberin kategorisine atanmış müzik (yoksa «Tüm kategoriler»,
  // o da yoksa stok altyapı). Müziksiz şablonlar / «Müziksiz» seçimi dokunulmaz; vefat gibi müziksiz
  // okunan haberlerde yalnız o kategoriye özel atanmış müzik çalar.
  const lookId: CategoryLookId = plan.tone === 'vefat' ? 'anma' : src.breaking ? 'sondakika' : lookIdFor(src.categoryId)
  const studioMusic = isReelMusic(opts.music) && opts.music !== 'auto'
  let lib: Awaited<ReturnType<typeof import('./musicLibrary').libraryMusicFor>> = null
  // müzikli seslendirmesiz tarzlar (Altyazılı Haber, Daktilo) da müzik deposunu kullanır
  if (opts.musicChoice !== 'off' && (withVoice || tpl?.audioMode === 'music_only' || tpl?.textStyle === 'scenes') && !(tpl && tpl.music === 'none' && tpl.textStyle !== 'scenes' && !(plan.musicTrackId && settingsTrackFits(tpl)))) {
    const { libraryMusicFor, candidatesFor, listTracks } = await import('./musicLibrary')
    const fromSettings = studioMusic ? null : recipeTrack ?? (await liveTrack(plan.musicTrackId))
    if (opts.musicTrackId ?? fromSettings) lib = await libraryMusicFor(lookId, newsId, opts.musicTrackId ?? fromSettings).catch(() => null)
    else if (!studioMusic) {
      const specificOnly = plan.music === 'none'
      const ok = !specificOnly || candidatesFor(await listTracks().catch(() => []), lookId).some((t) => t.categories.includes(lookId))
      if (ok) lib = await libraryMusicFor(lookId, newsId).catch(() => null)
    }
  }
  const base = {
    newsId,
    mediaBasis: src.mediaBasis,
    voiceText: plan.voiceText,
    voice: plan.voice,
    rate: plan.rate,
    style: plan.style,
    persona: { id: plan.persona.id, name: plan.persona.name, title: plan.persona.title },
    ...(plan.branding ? { branding: plan.branding } : {}),
    editor: plan.editor,
    intro: plan.intro,
    outro: plan.outro,
    music: plan.music,
    ...(lib ? { musicTrack: { id: lib.track.id, name: lib.track.name } } : {}),
    ...(tpl ? { template: tpl.id } : {}),
    ...(plan.note ? { note: plan.note } : {}),
  }
  if (opts.dryRun) return { ...base, voiceSource: { title: src.headline, summary: src.summary, body: src.body ?? '', place: src.place, categoryId: src.categoryId, ...(src.breaking ? { breaking: true } : {}), ...(plan.facts ? { facts: plan.facts, sources: plan.factSources } : {}), ...(plan.voiceCategory ? { category: plan.voiceCategory } : {}) }, voicePrompt: VOICE_PROMPT_VERSION, url: '', reused: false, media: src.mediaAllowed ? (src.videoUrl ? 'video' : src.imageUrl ? 'image' : 'none') : 'none' }

  // ORİJİNAL VİDEO: haber videosu hiçbir işlem görmeden paylaşılır. Render, kodlama ve
  // seslendirme yok; Vercel'e yük binmez. Yalnız NaHaber depolamasındaki MP4 ve hakkı olan haber.
  if (opts.template === 'orijinal_video') {
    const u = src.videoUrl
    if (!src.mediaAllowed || !u || src.videoOrigin !== 'nahaber' || src.videoHls || !/\.mp4(\?|$)/i.test(u)) {
      throw new Error('Bu haberde değiştirilmeden paylaşılabilecek MP4 video yok (video hakkı yok ya da NaHaber depolamasında değil).')
    }
    // kaynaktan alınan videonun sonu (logo kartı) burada da atılır
    const fromSource = !src.videoTrim && isSourceVideo({ url: u, origin: src.videoOrigin })
    const untouched = !src.videoTrim && !fromSource
    // KESME / KIRPMA (14 Ara 2026): editör aralık ya da kenar kırpma seçtiyse yalnız o bölüm paylaşılır
    // (önceden ayar yok sayılıyor, kaynağın kapanış logosu da gidiyordu). Kesilemezse hata: bütün video gitmez.
    jobStep('medya', undefined, untouched ? 'Video denetleniyor' : 'Video kesiliyor')
    const got = await prepareSourceVideo({ url: u, origin: 'nahaber', hls: false, tag: `${newsId}-o`, storeKey: null })
    if (!got.ok) throw new Error(`Haber videosu indirilemedi (${got.reason}).`)
    let cut: string | null = untouched ? got.path : src.videoTrim ? await trimLocalVideo(got.path, src.videoTrim, `${newsId}-o`) : await withoutSourceEnd(got.path, `${newsId}-o`)
    if (cut !== got.path) await fs.rm(got.path, { force: true }).catch(() => undefined)
    if (!cut) throw new Error('Video seçilen aralıkta kesilemedi; kesme ayarını kontrol edin.')
    // 9:16 OLMAYAN VİDEO (26 Ara 2026, kullanıcı kuralı 20 Ara): filigransız tarzda da tam ekran 1080×1920 kırpılır;
    // 9:16 video hiçbir işlem görmez — kesme de yoksa depodaki dosya olduğu gibi paylaşılır.
    const fitted = await fitVideoToReel(cut).catch((err) => { if (untouched) { console.warn('[reels] reel fit skipped:', err instanceof Error ? err.message : err); return null } throw err })
    if (fitted) {
      await fs.rm(cut, { force: true }).catch(() => undefined)
      cut = fitted.path
    } else if (untouched) {
      await fs.rm(cut, { force: true }).catch(() => undefined)
      return { ...base, url: u, coverUrl: null, reused: true, seconds: 0, media: 'video', engine: 'original' as never }
    }
    try {
      jobStep('yukle')
      await file.save(await fs.readFile(cut), {
        resumable: false,
        metadata: {
          contentType: 'video/mp4',
          cacheControl: 'public, max-age=86400',
          metadata: { media: 'video', mediaBasis: src.mediaBasis, template: 'orijinal_video', videoSource: videoSourceKey(src), scriptVersion: REEL_SCRIPT_VERSION },
        },
      })
      await file.makePublic()
      const [m] = await file.getMetadata().catch(() => [{ generation: null }] as never)
      return { ...base, url: fileUrl((m as { generation?: string | number | null }).generation ?? Date.now()), coverUrl: null, reused: false, seconds: 0, media: 'video', engine: 'original' as never }
    } finally {
      await fs.rm(cut, { force: true }).catch(() => undefined)
    }
  }

  // VİDEO EFEKTİ ve ÇIKARTMA: stüdyo seçimi > kategori önerisi > şablon / konu varsayılanı; değişince önbellek yenilenir
  // KONU TEMASI: kar / yağmur / asayiş haberinde şablonun varsayılan efekti yerine konu efekti; editörün seçimi önce gelir
  const topic = topicTheme({ headline: src.headline, summary: src.summary, categoryId: src.categoryId })
  const reelSensitive = classifySensitivity({ title: src.headline, summary: src.summary }).level >= 2
  // EFEKTLER YALNIZ ELLE (10 Ara 2026): otomatik üretimde şablonun / konunun efekti (polis ışığı, flaş, kar…)
  // uygulanmaz. Efekt yalnız stüdyoda seçilirse ya da yönetici kategori ayarında açıkça bir efekt seçtiyse çalışır.
  const manualEffect = opts.effect || (recipe && recipe.from.effect !== 'sistem' && recipe.effect !== 'template' ? recipe.effect : null)
  const vEffect = reelEffectFor(manualEffect, null, reelSensitive, manualEffect && manualEffect !== 'none' ? manualEffect : null)
  const topicAccent = topic && !reelSensitive && vEffect === topic.effect && !plan.accent ? topic.accent : null
  const vSticker = reelStickerFor({ studio: opts.sticker, recipe: resolveCategoryRecipe(src.categoryId, parseCategoryRecipes(settings.categoryRecipes)).sticker, categoryId: src.categoryId, breaking: src.breaking, sensitive: classifySensitivity({ title: src.headline, summary: src.summary }).level >= 2 || storySensitive })
  const extras = parseExtras(opts.extras, tpl?.id)
  // KATEGORİ TASARIMI: şablonda sabitse o, değilse haberin kategorisinden (dil çevirisinden etkilenmesin diye kimlikten)
  const wanted = tpl?.design ?? designFor({ categoryId: src.categoryId ?? src.category, headline: str(d.title) || src.headline, summary: src.summary, breaking: src.breaking, sensitive: reelSensitive })
  // konu tasarımlarının etiketleri ve bilgi okuması Türkçe; başka dilde videoda kategori tasarımı kullanılır
  const design = langCode ? plainDesign(wanted) : wanted
  const designed = !custom && (tpl ? tpl.textStyle === 'tasarim' || (tpl.textStyle === 'scenes' && !tpl.montaj) : src.mediaAllowed && !!(src.videoUrl || src.imageUrl))
  // -y1 (20 Ara): video 9:16 tam ekran kırpılır; eski videolu Reels yeniden hazırlanır
  const hashFx = `${src.mediaAllowed && src.videoUrl ? '-y1' : ''}${designed ? `-d6${design}${opts.effect === 'none' ? 'x' : ''}` : ''}${extrasKey(extras)}${vEffect ? `-e${vEffect}` : ''}${vSticker ? `-s${vSticker}` : ''}`
  const hashCore = tpl ? `${optionsHash(plan)}-t${tpl.id}${custom ? `-c${custom.id}${(custom.updatedAt ?? 0) % 1e7}` : ''}-w0${withVoice ? '' : '-nv'}` : `${optionsHash(plan)}${layout === 'kart' ? '' : layout === 'bulten' ? '-b' : layout === 'kategori' ? '-k6' : '-d'}${src.videoTrim ? `-vt${trimKey(src.videoTrim)}` : ''}`
  const hashLib = (lib ? `${hashCore}-m${lib.track.id.slice(-6)}${lib.track.updatedAt % 100000}` : hashCore) + hashFx
  const hash = opts.videoItemId ? `${hashLib}-v${opts.videoItemId.slice(-10)}` : hashLib
  let prevVideoFallbacks = 0
  if (!opts.force) {
    const [exists] = await file.exists()
    if (exists) {
      const [meta] = await file.getMetadata()
      const m = (meta.metadata ?? {}) as Record<string, string>
      prevVideoFallbacks = Number(m.videoFallback || 0) || 0
      if (m.optionsHash === hash && !needsVideoRebuild(src, m) && m.scriptVersion === REEL_SCRIPT_VERSION) {
        const url = fileUrl(meta.generation ?? null)
        const cover = sigPath ? { url: null, created: false } : await coverFor(newsId, src, plan.style, coverVariant, plan.accent)
        if (cover.created && cover.url) await record(url, cover.url, { seconds: m.seconds ? Number(m.seconds) : null, persona: plan.persona.id, style: plan.style, media: m.media })
        return { ...base, url, coverUrl: cover.url, reused: true, media: (m.media as 'image') ?? 'image', ...(m.seconds ? { seconds: Number(m.seconds) } : {}) }
      }
    }
  }

  // REELS-T1: templates without a voice-over spend no TTS
  jobStep('ses', undefined, withVoice ? `Spiker: ${plan.persona.name}` : 'Seslendirmesiz şablon')
  const spoken = withVoice && opts.localOut && opts.localVoice
    ? { wav: await opts.localVoice(plan.voiceText), engine: undefined, note: '' }
    : withVoice
    ? await synthesizeLongReelVoice(plan.voiceText, 40_000, { voice: plan.voice, rate: plan.rate, mood: plan.mood ?? 'lively', tuning: plan.tuning, gemini: plan.gemini, fallbackVoice: plan.fallbackVoice, exact: plan.editor === 'studio', direction: plan.direction })
    : { wav: null, engine: undefined, note: '' }
  // onaylanan metin ekranda da yazıldığı gibi görünür
  const screenText = plan.editor === 'studio' ? plan.voiceText : screenCaptions(plan.voiceText, [src.headline, src.summary, src.body])
  const spokenVoice = 'voice' in spoken && spoken.voice ? spoken.voice : plan.voice
  const sceneTmps: string[] = []
  jobStep('medya')
  const resolved = await resolveReelMedia(src, newsId, opts.localOut ? null : newsId)
  let media = resolved.media
  const tmp = resolved.tmp
  try {
    const presenter = plan.persona.showCard ? { name: plan.persona.name, title: plan.persona.title, photo: await loadPresenterPhoto(plan.persona.photoUrl) } : null
    const presenterPng = plan.presenterCharacter ? await loadPresenterPhoto(plan.presenterCharacter.cutoutUrl) : null
    const reelInput = (mediaIn: ReelMedia) => ({
      headline: src.headline,
      summary: src.summary,
      category: src.category,
      place: src.place,
      media: mediaIn,
      ...(src.photoTextCards ? { photoTextCards: true } : {}),
      voiceWav: spoken.wav,
      style: plan.style,
      breaking: src.breaking,
      intro: plan.intro,
      outro: plan.outro,
      music: plan.music,
      ...(opts.musicChoice === 'off' ? { musicOff: true } : {}),
      ...(lib ? { musicFile: lib.file, musicVolume: lib.volume } : {}),
      presenter,
      presenterCharacter: presenterPng ? { png: presenterPng } : null,
      dateLabel: todayLabel(langCode ? LANG_VOICE[langCode].locale : undefined),
      ...(langCode ? {} : { sourceText: src.sourceText }),
      layout: tpl || (sig && layout !== 'kategori') ? ('dinamik' as const) : layout,
      ...(layout === 'kategori' ? { look: (() => {
        const lk = categoryLook({ categoryId: src.categoryId, breaking: src.breaking, grave: plan.tone === 'vefat', place: src.place, cityAccent: plan.accent })
        // yabancı dilde etiket o dilde (Türkçe «HABER», «SON DAKİKA» kalmasın)
        return langCode ? { ...lk, chipText: src.breaking ? LANG_VOICE[langCode].breaking : src.category.toLocaleUpperCase(LANG_VOICE[langCode].locale), second: null } : lk
      })() } : {}),
      ...(sig ? { signature: sig } : {}),
      // REELS-13: the spoken script as on-screen captions (sentence by sentence)
      captions: screenText,
      accent: plan.accent ?? topicAccent,
      sensitive: classifySensitivity({ title: src.headline, summary: src.summary }).level >= 2,
      ...(tpl ? { audioMode: tpl.audioMode, textStyle: tpl.textStyle } : {}),
      design,
      ...(custom && tpl ? { textStyle: 'ozel' as const, custom } : {}),
      // VİDEO EFEKTİ: stüdyo seçimi > şablonun varsayılanı; hassas haberde vuruşlu efekt yok
      effect: vEffect,
      weather: opts.effect !== 'none',
      sticker: vSticker,
      stickerSlot: templateStickerSlot(tpl?.id),
    })
    // REELS-14: a video reel that cannot finish inside the background job (800 s)
    // is stopped after its first frames and made from the story's photos instead.
    let r!: Awaited<ReturnType<typeof renderReel>>
    let videoFallback = false
    let sceneNote: string | null = null
    jobStep('cizim', undefined, custom ? `Özel şablon: ${custom.name}` : tpl ? `Şablon: ${tpl.label}` : undefined)
    // ÇİZİM SIRASI: aynı örnekte aynı anda tek çizim (bellek taşması / video yerine fotoğraf önlemi)
    const slotWaitMs = opts.deadlineAt ? Math.max(0, opts.deadlineAt - Date.now() - RENDER_AND_PUBLISH_MS) : RENDER_SLOT_MAX_WAIT_MS
    const { withRenderSlot } = await import('./renderGate')
    await withRenderSlot(async () => {
    try {
      if (tpl?.textStyle === 'scenes') {
        // ALTYAZILI HABER: haberin bütün videoları ve fotoğrafları sahne sahne
        const sm = await sceneMediaFor(src, newsId, media, !!opts.localOut)
        sceneTmps.push(...sm.tmps)
        // DİKKAT HALKASI: editörün işaretlediği fotoğraf açılışta görünür (videolu haberde fotoğraflar sahneye girmez)
        if (extras?.ring && src.mediaAllowed && src.imageUrl) {
          const photo = await fetchBytes(src.imageUrl).catch(() => null)
          if (photo) sm.list = [{ kind: 'image', data: photo }, ...sm.list.filter((x) => x.kind === 'video' || !x.data.equals(photo))]
          else throw new Error('Halka için haberin fotoğrafı okunamadı.')
        }
        if (!sm.list.length) throw new Error('reels: altyazılı haber için görsel / video yok')
        const { renderScenes } = await import('./renderScenes')
        const out = await renderScenes({ ...reelInput(media), sceneMedia: sm.list, audioMode: tpl.audioMode, sceneLook: tpl.sceneLook, montaj: tpl.montaj, extras })
        // not yalnız videolu habere düşülür (yalnız fotoğraflı haberde «videoda ses yok» yanıltıcı)
        if ((tpl.audioMode === 'video_only' || tpl.audioMode === 'video5_then_voice' || tpl.audioMode === 'video10_voice_video') && !out.usedOriginalSound && sm.list.some((x) => x.kind === 'video')) {
          sceneNote = tpl.audioMode === 'video5_then_voice' || tpl.audioMode === 'video10_voice_video'
            ? 'Videoda duyulur ses yok; seslendirme sıfırdan başladı.'
            : 'Videoda duyulur ses yok; video haber müziğiyle hazırlandı.'
        }
        r = out
      } else r = await renderReel(reelInput(media), media.kind === 'video' ? { budgetMs: videoBudgetMs(opts.deadlineAt) } : {})
    } catch (err) {
      if (!(err instanceof Error && err.name === 'RenderBudgetError')) throw err
      console.warn(`[reels] ${newsId}: video render over budget (${err.message}), using photos`)
      media = (await resolveReelMedia({ ...src, videoUrl: null }, `${newsId}-p`)).media
      r = await renderReel(reelInput(media))
      videoFallback = true
    }
    }, slotWaitMs, (ahead) => jobNote('cizim', `Sırada ${ahead} video var; sıra bekleniyor`))
    if (opts.localOut) {
      await fs.writeFile(opts.localOut, r.mp4)
      const note = [spoken.note, videoFallback ? 'Haberin videosu zamanında işlenemedi; Reels fotoğraflarla üretildi.' : null, sceneNote].filter(Boolean).join(' ')
      return { ...base, url: opts.localOut, coverUrl: null, reused: false, seconds: r.seconds, media: media.kind, voice: spokenVoice, engine: spoken.engine, ...(note ? { note } : {}) }
    }
    jobStep('yukle')
    await file.save(r.mp4, {
      resumable: false,
      metadata: {
        contentType: 'video/mp4',
        cacheControl: 'public, max-age=86400',
        metadata: {
          media: media.kind,
          mediaBasis: src.mediaBasis,
          seconds: r.seconds.toFixed(2),
          voice: spokenVoice,
          rate: String(plan.rate),
          persona: plan.persona.id,
          style: plan.style,
          engine: spoken.engine ?? 'none',
          template: tpl?.id ?? '',
          optionsHash: hash,
          approvedKey,
          scriptVersion: REEL_SCRIPT_VERSION,
          videoSource: videoSourceKey(src),
          videoFallback: videoFallback ? String(prevVideoFallbacks + 1) : '',
          ...(sig ? {} : accountMarkMeta('dikey')),
        },
      },
    })
    await file.makePublic()
    let gen: string | number = Date.now()
    try {
      const [m] = await file.getMetadata()
      if (m.generation) gen = m.generation
    } catch {
      // keep the timestamp
    }
    const url = fileUrl(gen)
    const coverUrl = sig || langCode ? null : await saveReelCover(newsId, src, plan.style, coverVariant, media, plan.accent, { design, captions: screenText })
    if (!sig && !langCode) await record(url, coverUrl, { seconds: r.seconds, persona: plan.persona.id, style: plan.style, media: media.kind })
    const note = [spoken.note, videoFallback ? 'Haberin videosu zamanında işlenemedi; Reels fotoğraflarla üretildi.' : null, sceneNote].filter(Boolean).join(' ')
    return { ...base, url, coverUrl, reused: false, seconds: r.seconds, media: media.kind, voice: spokenVoice, engine: spoken.engine, ...(note ? { note } : {}) }
  } finally {
    if (tmp) await fs.rm(tmp, { force: true }).catch(() => {})
    for (const f of sceneTmps) await fs.rm(f, { force: true }).catch(() => {})
  }
}

/**
 * ALTYAZILI HABER malzemesi: haberin bütün video dosyaları (indirilir, süre / ses / boyut ölçülür)
 * ve fotoğrafları. İlk video `resolveReelMedia` ile zaten indirildiyse yeniden indirilmez.
 */
async function sceneMediaFor(src: ReelSource, newsId: string, first: ReelMedia, noStore = false): Promise<{ list: import('./renderScenes').SceneMedia[]; tmps: string[] }> {
  const { resolveFfmpegPath } = await import('./reelTheme')
  const { probeMedia } = await import('./renderDynamic')
  const ffmpeg = await resolveFfmpegPath()
  const list: import('./renderScenes').SceneMedia[] = []
  const tmps: string[] = []
  if (!src.mediaAllowed) return { list, tmps }
  // KESİLMİŞ VİDEO (14 Ara 2026) + ÇOKLU VİDEO (27 Ara 2026): kırpma yalnız ana (1.) videoya uygulanır
  // (kesilmiş kopya `first` ile gelir); diğer videolar listedeki sırayla yine sahnelere girer.
  const files = reelVideoFiles(src)
  for (const [i, v] of files.entries()) {
    let filePath: string | null = null
    const isMain = i === 0 && v.url === src.videoUrl
    if (isMain && first.kind === 'video') filePath = first.path
    else {
      const got = await prepareSourceVideo({ url: v.url, origin: v.origin, hls: v.hls, tag: `${newsId}-s${i}`, storeKey: noStore ? null : `${newsId}_s${i}` }).catch(() => null)
      if (got?.ok) {
        filePath = isSourceVideo(v) && !(isMain && src.videoTrim) ? await withoutSourceEnd(got.path, `${newsId}-s${i}`) : got.path
        tmps.push(filePath)
      }
    }
    if (!filePath) continue
    const pm = await probeMedia(ffmpeg, filePath)
    if (pm.duration < 1) continue
    list.push({ kind: 'video', path: filePath, duration: pm.duration, hasAudio: pm.hasAudio, ...(pm.width ? { width: pm.width, height: pm.height } : {}) })
  }
  const photoScenes = async (): Promise<import('./renderScenes').SceneMedia[]> => {
    if (first.kind === 'image') return [first.data, ...(first.more ?? [])].map((data) => ({ kind: 'image' as const, data }))
    const urls = [src.imageUrl, ...(src.imageUrls ?? [])].filter((u): u is string => !!u).slice(0, 8)
    const got = await Promise.allSettled(urls.map((u) => fetchBytes(u)))
    return got.flatMap((g) => (g.status === 'fulfilled' ? [{ kind: 'image' as const, data: g.value }] : []))
  }
  if (list.some((m) => m.kind === 'video')) {
    // Haber videolu ise yalnız video sahneleri kullanılır — fotoğraf eklenmez…
    if (!src.mixPhotos) return { list, tmps }
    // …ÇOKLU VİDEO (27 Ara 2026): editör «fotoğrafları da kullan» dediyse fotoğraflar videoların arasına girer
    const { mixScenes } = await import('./sceneMix')
    return { list: mixScenes(list, await photoScenes()), tmps }
  }
  list.push(...(await photoScenes()))
  // HABERE AI GÖRÜNTÜ: haberin kendi videosu yoksa temsili AI klipleri fotoğrafların arasına girer
  // (hassas haberde kullanılmaz; sahnede «Temsili görüntü · AI» yazar)
  if (src.aiBroll?.length && !avoidIncidentFootage({ title: src.headline, summary: src.summary })) {
    const { readUrl } = await import('@/lib/aiStudio/store')
    let at = Math.min(1, list.length)
    for (const [i, path] of src.aiBroll.entries()) {
      const url = await readUrl(path, 60).catch(() => null)
      const got = url ? await prepareSourceVideo({ url, origin: 'nahaber', hls: false, tag: `${newsId}-ai${i}`, storeKey: null }).catch(() => null) : null
      if (!got?.ok) continue
      tmps.push(got.path)
      const pm = await probeMedia(ffmpeg, got.path)
      if (pm.duration < 1) continue
      list.splice(at, 0, { kind: 'video', path: got.path, duration: pm.duration, hasAudio: false, ai: true, ...(pm.width ? { width: pm.width, height: pm.height } : {}) })
      at = Math.min(list.length, at + 2)
    }
  }
  return { list, tmps }
}

/** KAYDIRMALI VİDEO GÖNDERİ: bir kare (Instagram'ın çekeceği herkese açık adres). */
export type CarouselSlide = { kind: 'video' | 'image'; url: string; seconds: number | null }
export type VideoCarouselResult = { newsId: string; slides: CarouselSlide[]; reused: boolean; note: string | null }
const CAROUSEL_MAX = 10
const CAROUSEL_PHOTO_FILL = 4

/**
 * KAYDIRMALI VİDEO GÖNDERİ (18 Ara 2026): haberin videoları kendi sesleriyle, 4:5 çerçevede, NaHaber
 * filigranıyla birer kare olur (ilk karede başlık yazısı). Haberde tek video varsa fotoğrafları da eklenir
 * (en az 2 kare). Seslendirme, müzik, yapay zekâ yok (ücret yok). Hazır kareler kaydedilir; aynı
 * kaynakla yeniden istenirse yeniden üretilmez.
 */
export async function buildVideoCarouselForNews(newsId: string, opts: { by?: string | null; signature?: VideoSignature | null; force?: boolean } = {}): Promise<VideoCarouselResult> {
  const db = getAdminFirestore()
  const snap = await db.collection(Collections.NEWS).doc(newsId).get()
  if (!snap.exists) throw new Error('Haber bulunamadı')
  const d = snap.data() as Record<string, unknown>
  const settings = await getReelVoiceSettings()
  const src = reelSourceFromDoc(d, { alwaysUseMedia: settings.alwaysUseMedia !== false })
  if (!src.headline) throw new Error('Haberin başlığı yok')
  if (!src.mediaAllowed) throw new Error('Bu haberin videosu için kullanım hakkı onayı yok.')
  const files = reelVideoFiles(src)
  if (!files.length) throw new Error('Bu haberde kullanılabilir video yok; kaydırmalı video gönderi için haberin kendi videosu gerekir.')
  // ÇOKLU VİDEO: «fotoğrafları da kullan» açıksa fotoğraflar çok videolu gönderiye de eklenir
  const photos = files.length < 2 || src.mixPhotos ? [src.imageUrl, ...(src.imageUrls ?? [])].filter((u): u is string => !!u).slice(0, CAROUSEL_PHOTO_FILL) : []
  const sig = opts.signature && opts.signature.mode !== 'nahaber' ? opts.signature : null
  const text = defaultIntroText(src.headline, src.summary)
  const hash = `car2${isPublicSiteClosed() ? 'm' : ''}-${createHash('sha1').update(JSON.stringify([files.map((f) => f.url), photos, text, sig, src.videoTrim ? trimKey(src.videoTrim) : null])).digest('hex').slice(0, 16)}`
  const ref = db.collection('reelCarousels').doc(newsId)
  if (!opts.force) {
    const prev = await ref.get()
    const p = prev.exists ? (prev.data() as { hash?: string; slides?: CarouselSlide[] }) : null
    if (p?.hash === hash && Array.isArray(p.slides) && p.slides.length >= 2) return { newsId, slides: p.slides, reused: true, note: null }
  }
  const { renderCarouselSlide } = await import('./originalOverlay')
  const bucket = getAdminStorage().bucket(REEL_BUCKET)
  const slides: CarouselSlide[] = []
  const skipped: string[] = []
  const tmps: string[] = []
  const upload = async (local: string, kind: 'video' | 'image', seconds: number | null) => {
    const name = `reels/carousel/${newsId}/${hash}/${slides.length}.${kind === 'video' ? 'mp4' : 'jpg'}`
    await bucket.file(name).save(await fs.readFile(local), { resumable: false, metadata: { contentType: kind === 'video' ? 'video/mp4' : 'image/jpeg', cacheControl: 'public, max-age=86400', ...(sig ? {} : { metadata: accountMarkMeta('dikey') }) } })
    await bucket.file(name).makePublic()
    slides.push({ kind, url: `https://storage.googleapis.com/${REEL_BUCKET}/${name}`, seconds })
  }
  try {
    for (const [i, v] of files.entries()) {
      if (slides.length >= CAROUSEL_MAX) break
      jobStep('medya', undefined, `Video ${i + 1}/${files.length} indiriliyor`)
      const got = await prepareSourceVideo({ url: v.url, origin: v.origin, hls: v.hls, tag: `${newsId}-c${i}`, storeKey: null, ...(v.hls ? { maxSeconds: 120 } : {}) }).catch(() => null)
      if (!got?.ok) { skipped.push(`${i + 1}. video indirilemedi`); continue }
      tmps.push(got.path)
      let input = got.path
      if (src.videoTrim && i === 0) {
        const cut = await trimLocalVideo(got.path, src.videoTrim, `${newsId}-c${i}`)
        if (cut) tmps.push((input = cut))
      } else if (isSourceVideo(v)) {
        input = await withoutSourceEnd(got.path, `${newsId}-c${i}`)
        if (input !== got.path) tmps.push(input)
      }
      jobStep('cizim', undefined, `Video ${i + 1}/${files.length}: kare hazırlanıyor`)
      try {
        const r = await renderCarouselSlide({ input, kind: 'video', text: slides.length === 0 ? text : null, signature: sig })
        tmps.push(r.path)
        jobStep('yukle')
        await upload(r.path, 'video', r.seconds)
      } catch (err) {
        skipped.push(`${i + 1}. video: ${err instanceof Error ? err.message : 'hazırlanamadı'}`)
      }
    }
    if (!slides.length) throw new Error(`Haberin videoları hazırlanamadı${skipped.length ? ` (${skipped.join(' · ')})` : ''}.`)
    for (const [i, u] of photos.entries()) {
      if (slides.length >= CAROUSEL_MAX) break
      try {
        const img = path.join(os.tmpdir(), `reel-car-img-${newsId}-${i}-${Date.now()}`)
        await fs.writeFile(img, await fetchBytes(u))
        tmps.push(img)
        const r = await renderCarouselSlide({ input: img, kind: 'image', signature: sig })
        tmps.push(r.path)
        await upload(r.path, 'image', null)
      } catch {
        skipped.push(`${i + 1}. fotoğraf alınamadı`)
      }
    }
    if (slides.length < 2) throw new Error('Kaydırmalı gönderi için en az 2 kare gerekir; haberde tek video var ve fotoğraf bulunamadı.')
    await ref.set({ newsId, hash, slides, by: opts.by ?? null, at: Date.now() })
    return { newsId, slides, reused: false, note: skipped.length ? `Eklenemeyen: ${skipped.join(' · ')}` : null }
  } finally {
    await Promise.all(tmps.map((t) => fs.rm(t, { force: true }).catch(() => undefined)))
  }
}
