/**
 * Newsroom pipeline: source → extract → AI rewrite → fact-check → dedupe → category/geo → AUTO publish.
 * newsDrafts when confidence below threshold, moderation review, or DRAFT_ONLY persona.
 * Thin / incomplete / badly fact-checked copy is skipped (deleted), not drafted.
 *
 * EXTRACTION STAGE (new):
 *   When baseWorker queues items with thin RSS content (<500 chars),
 *   pipeline fetches the full article before sending to AI.
 *   GPT fallback used when extraction fails (blocked sites).
 */
import { inferYerelSubcategoryFromText } from '@/lib/news/yerelKeywordSubcategory'
import { completeHeadlineOr, neutralNewsLine } from '@/lib/ai/editorial/headlineStyle'
import type { Firestore } from 'firebase-admin/firestore'
import { cityCategoryId, slugifyCity, type PostLocation } from '@/lib/location'
import { getCityCategoryName, normalizeCitySlug, extractProvinceDistrictPairFromText, DISTRICT_DISPLAY_NAMES } from '@/constants/cities'
import {
  applyForcedDistrictDisplay,
  finalizeCanonicalArticleGeo,
} from '@/lib/geo/finalizeCanonicalArticleGeo'
import { Collections } from '@/lib/firebase/admin'
import { applyLearnedGeo, loadBlockedDistricts } from '@/lib/ai/feedback/learnedGeo'
import { aiNewsEditor, type AiRewriteResult } from '@/services/aiNewsEditor'
import { geminiEditArticle, isGeminiConfigured } from '@/lib/ai/gemini'
import {
  CHIEF_EDITOR_AUTO_PUBLISH,
  CHIEF_EDITOR_CONFIDENCE_THRESHOLD,
  NEWSROOM_AUTO_PUBLISH_ENABLED,
  NEWSROOM_AUTO_PUBLISH_THRESHOLD,
  NEWSROOM_LOW_CONFIDENCE_THRESHOLD,
  NEWSROOM_REWRITE_MAX_RETRIES,
  NEWSROOM_RETRY_CONFIDENCE_RELAX,
} from '@/services/newsroom/config'
import {
  chiefEditorAllowsPublish,
  runChiefEditor,
  type ChiefEditorResult,
} from '@/services/newsroom/chiefEditor'
import { runMultiStageEditor, type MultiStageResult } from '@/services/newsroom/editors/multiStageEditor'
import { moderateContent } from '@/services/moderationService'
import { isCmsFeatureEnabled } from '@/lib/cms/featureFlags'
import { recordPipelineStageTask } from '@/services/newsroomOs/taskService'
import { newsDraftService } from '@/services/newsDraftService'
import {
  computeBreakingScore,
  queueBreakingPushNotification,
  resolveBreakingFlags,
} from '@/services/newsroom/breakingPriority'
import { categoryEngine } from '@/services/newsroom/categoryEngine'
import { classifyArticleCategory, classifyYerelSubcategory, classifyKibrisSubcategory } from '@/services/newsroom/aiCategoryClassifier'
import { isSkipRedundantClassifierEnabled } from '@/lib/ai/router/flags'
import { shouldSkipRedundantCategoryClassifier } from '@/lib/ai/router/stage3Skip'
import {
  applyAstrologyCategoryOverride,
  applyMasterChefCategoryOverride,
} from '@/lib/categoryOverrides'
import { mayAutomatedCrawlerUseAi, isManualEditorAiEnabled } from '@/services/crawler/automatedAiPolicy'
import { isLegacyDirectAiEnabled } from '@/services/crawler/legacyFlags'
import {
  isYerelCategoryTree,
  resolveYerelSubcategoryForLocalNews,
  YEREL_HABER_CATEGORY_ID,
  isKibrisCategoryTree,
  KIBRIS_HABERLERI_CATEGORY_ID,
} from '@/constants/config'
import {
  mergeNationalFootballTags,
  resolveNationalFootballLocalRouting,
} from '@/lib/news/nationalFootballRouting'
import {
  mergeNationalLocalTags,
  isLocalPrimaryScope,
  resolveCategoryForLocalVsNationalScope,
  resolveNationalLocalDualRouting,
} from '@/lib/news/nationalLocalCategoryRouting'
import {
  shouldSkipLocalPrimaryRemapForGastronomy,
  shouldStripCityForGastronomy,
} from '@/lib/gastronomyRouting'
import { findSimilarPublishedArticle } from '@/services/newsroom/dedupe/similarityEngine'
import {
  createDuplicateNewsStub,
  findStoryLibraryMatch,
  recordStoryInLibrary,
} from '@/services/newsroom/dedupe/storyLibraryService'
import { factChecker } from '@/services/newsroom/factChecker'
import { guardPartyTitles } from '@/services/newsroom/partyTitleGuard'
import { geoEngine, extractCityFromText, hasExplicitPlaceEvidence, resolveEventCountryFromText } from '@/services/newsroom/geoEngine'
import { resolveSourceContentGeo, sourceGeoOverride } from '@/lib/geo/sourceContentGeo'
import { resolveCountryFromText } from '@/constants/countries'
import { shouldStripSuggestedCityForCategory } from '@/lib/news/neverLocalVerticals'
import { fetchArticleEnrichment } from '@/services/rss/articleFetcher'
import { withAiUsageContext, getAiUsageContext } from '@/lib/ai/usage/context'
import { recordDirectDeepSeekObservation } from '@/lib/ai/deepseekClient'
import { buildBodyBlocksFromAi } from '@/lib/articleBlocksFromAi'
import { articleBlocksToPlainText } from '@/lib/articleBlocks'
import { contentHasIncompleteSegments, titleLooksIncomplete } from '@/lib/ai/textCompleteness'
import {
  isNewsBodyTooShort,
  countPlainWords,
  combinedSourceText,
  MIN_NEWS_BODY_WORDS,
  newsBodyFloor,
} from '@/lib/contentQuality'
import { isRssContentTruncated } from '@/lib/rssTruncation'
import {
  attachStage1RetryOptimizationContext,
  isOptimizedStage1RetryCohort,
  remainingStage1LogicalCalls,
  shouldRunQualityRetry,
  normalizeQualityRetryTriggers,
} from '@/lib/ai/stage1RetryOptimization'
import {
  runQualityRewriteLoop,
  shouldApplyUnchangedQualityRetrySuppression,
} from '@/lib/ai/unchangedQualityRetry'
import { rememberReusableStage3 } from '@/lib/ai/stage3QualityRetryReuse'
import { hashStage1WriterInput } from '@/services/newsroom/editors/stage1_contentWriter'
import {
  evaluateArticleCompleteness,
  qualityDiscardReason,
  qualityDiscardSkipReason,
} from '@/services/newsroom/pipelineQualityDiscard'
import { decideStage1FailFast, recordStage1FailFastTelemetry } from '@/services/newsroom/stage1FailFast'
import { routeAiEditor, authorFieldsFromEditor, aiEditorBlocksAutoPublish } from '@/lib/ai/editorial/editorRouter'
import { editorRouteGeoFromResolved } from '@/lib/ai/editorial/editorRouteGeo'
import { applyScaleQualityOutcome } from '@/lib/ai/editorial/aiEditorService'
import { buildEditorPrompt } from '@/lib/ai/editorial/promptBuilder'
import { buildFollowUpContext, pickRelatedNews, type FollowUpContext } from '@/lib/ai/editorial/followUp'
import { stripLeadingCity } from '@/lib/ai/editorial/cityDesk'
import { ASTROLOGY_WRITER_RULES, astrologyOutputDescribesPage, astrologySourceIsEmptyList, isAstrologyInput } from '@/lib/ai/editorial/astrology'
import { storyLinkForStore } from '@/lib/news/storyLinks'
import { fetchRelatedNewsCandidates } from '@/lib/ai/editorial/editorPastNews'
import { resolveModelForEditor, recordAiUsage } from '@/lib/ai/editorial/modelRouter'
import type { NewsroomArticleInput } from '@/services/newsroom/types'
import {
  hasUsableCoverImage,
  NO_COVER_IMAGE_REASON,
} from '@/lib/newsCoverImage'

/** FinOps: broad list-cache busts from auto-publish at most once per 5 minutes. */
const PIPELINE_BROAD_REVALIDATE_MS = 5 * 60 * 1000

/** Minimum total content length (chars) to proceed to AI rewrite. */
const QUALITY_MIN_CHARS = 500

/**
 * Sosyal medya tanıtım içerikleri tespiti.
 *
 * Bazı haber kaynakları (ANKA, AA vb.) RSS feed'lerine gerçek haber yerine
 * sosyal medya takip çağrısı yayınlar:
 *   "X oldu. 🚨Sosyal medya hesaplarımızı takip etmeyi unutmayın!
 *    WhatsApp: https://whatsapp.com/channel/... Bluesky: http://bsky.app/..."
 *
 * Bu tür içerikler haber değil reklam — pipeline'a girmeden atlanır.
 * Koşul: en az 1 güçlü sinyal VARSA + tanıtım metni çıkarıldıktan sonra
 * kalan içerik 200 karakterden kısaysa → promotional.
 */
function isPromotionalContent(title: string, content: string, summary?: string): boolean {
  const combined = `${title} ${content} ${summary ?? ''}`.toLowerCase()

  // Güçlü sinyaller — bunlardan herhangi biri yoksa hemen çık
  const strongSignals = [
    /sosyal medya hesap.*?takip/i,
    /hesaplar.*?takip etmeyi unutmay/i,
    /bizi takip etmeyi unutmay/i,
    /kanalımıza abone/i,
    /whatsapp\.com\/channel/i,
    /bsky\.app\/profile/i,
    /t\.me\/[a-zA-Z0-9_+]+/,      // Telegram kanal linki
  ]

  const hasStrongSignal = strongSignals.some(p => p.test(combined))
  if (!hasStrongSignal) return false

  // Tanıtım satırlarını çıkar, geriye ne kalıyor?
  const promoLineRx = /whatsapp|bluesky|bsky\.app|t\.me\/|sosyal medya|takip et|kanalımız|hesabımız|instagram|twitter|youtube\.com\/channel|telegram/i
  const lines = content.split(/[\n\r]+/).map(l => l.trim()).filter(Boolean)
  const nonPromo = lines.filter(l => !promoLineRx.test(l)).join(' ').trim()

  // Tanıtım çıkarıldıktan sonra 200 karakterden az içerik kaldıysa → tanıtım içeriği
  return nonPromo.length < 200
}

/**
 * Canlı yayın / live broadcast içerik tespiti.
 *
 * Bazı haber kaynakları (ANKA, AA, İHA vb.) canlı yayın linkleri ve
 * basın toplantısı duyurularını RSS ile gönderir. Bu içerikler gerçek
 * haber değil, canlı yayın yönlendirmesi olduğundan pipeline'a alınmaz.
 *
 * Başlık VEYA içerik/özette aşağıdaki desenlerin herhangi biri varsa → atlanır:
 *   "#Canlı", "canlı yayın", "basın toplantısı düzenliyor" + youtube linki vb.
 */
function isLiveBroadcastContent(title: string, content?: string, summary?: string): boolean {
  const t = title.toLowerCase().trim()
  const c = ((content ?? '') + ' ' + (summary ?? '')).toLowerCase()

  const CANLI_PATTERNS = [
    '#canlı', '# canlı', '#canli', '# canli',
    '#shorts', '# shorts', '#short',
    'canlı yayın', 'canli yayin', 'canlı takip',
    'canlıyayın', '#canlıyayın', 'canlı anlatım',
    'canlı blog', 'canlı izle', 'canlı izleyin',
    'ankacanlı', '#ankacanlı',
  ]

  // Başlıkta varsa → atla
  if (CANLI_PATTERNS.some(p => t.includes(p))) return true

  // İçerik/özette varsa → atla
  if (CANLI_PATTERNS.some(p => c.includes(p))) return true

  // "canlı" kelimesi başlıkta + yayın bağlamı
  if (t.includes('canlı') && (
    t.endsWith('#canlı') || t.endsWith('# canlı') ||
    t.includes('canlı yayın') || t.includes('yayın') ||
    t.startsWith('canlı')
  )) return true

  // "düzenleniyor/düzenliyor" + "canlı" kombinasyonu
  if ((t.includes('düzenleniyor') || t.includes('düzenliyor')) && t.includes('canlı')) return true

  // "basın toplantısı düzenliyor/yapıyor/gerçekleştiriyor" — canlı duyuru, haber değil
  // "düzenliyor/yapıyor" = şu an devam eden etkinlik; "düzenledi/yaptı" = geçmiş → haber
  if (t.includes('basın toplantısı') && (
    t.includes('düzenliyor') || t.includes('düzenleniyor') ||
    t.includes('yapıyor') || t.includes('yapılıyor') ||
    t.includes('gerçekleştiriyor') || t.includes('gerçekleştiriliyor') ||
    t.includes('veriyor') || t.includes('veriliyor')
  )) return true

  // Şu an devam eden etkinlik sinyalleri — canlı yayın yönlendirmesi
  // Not: "toplantısını yaptı", "açıklama yaptı" = geçmiş → haber, bu yüzden
  // sadece şimdiki zaman fiilleri + toplantı/konuşma bağlamında filtrele.
  if ((t.includes('açıklama yapıyor') || t.includes('konuşma yapıyor') ||
       t.includes('konuşuyor') || t.includes('açıklıyor')) &&
      (t.includes('toplantı') || t.includes('basın') || t.includes('konferans') ||
       c.includes('youtube.com') || c.includes('canlı'))) return true

  // YouTube video linki + canlı içeriği — yayın yönlendirmesi
  if (c.includes('youtube.com/watch') && (c.includes('canlı') || c.includes('canlıyayın'))) return true
  // YouTube embed/live stream — sadece video linki olan içerik
  if (c.includes('youtube.com/live') || c.includes('youtu.be/') && c.includes('canlı')) return true

  return false
}

/**
 * @see isRssContentTruncated — RSS clip detection (short clips only).
 */
function isTruncated(text: string): boolean {
  return isRssContentTruncated(text, QUALITY_MIN_CHARS)
}

/** Editör AI için onayla — kaynak kalite kapıları (kısa/kesik) gevşetilir. */
function isEditorAiApproved(options: PipelineOptions): boolean {
  return Boolean(options.skipStoryLibraryDedupe)
}

/** Yalnızca gerçekten boş kaynak — editör yolunda bile atlanır. */
const EDITOR_EMPTY_BODY_CHARS = 40


/**
 * @deprecated Bu fonksiyon artık kullanılmıyor.
 * Başlıktan haber üretmek uydurma/halüsinasyon içerik üretir.
 * İçerik yetersizse pipeline direkt 'skipped' döner.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function generateArticleFromHeadline(
  title: string,
  sourceLabel: string
): Promise<{ summary: string; content: string } | null> {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim()
  if (!apiKey) return null

  const model = process.env.DEEPSEEK_NEWS_MODEL?.trim() || 'deepseek-v4-flash'
  const baseUrl = 'https://api.deepseek.com/v1/chat/completions'

  const systemPrompt = `Sen NaHaber adlı Türkçe haber platformunun editörüsün.
Bir haber başlığı verilecek. Bu başlıktan yola çıkarak gerçekçi, bilgilendirici bir haber yaz.
KURALLAR:
- Türkçe, akıcı gazetecilik dili
- summary: 1-2 cümle bağlam özeti (max 160 karakter)
- content: 3-5 paragraf (150-350 kelime), giriş + olgular + arka plan
- Bilinmeyenleri "araştırılıyor", "henüz açıklanmadı" gibi ifadelerle belirt
- Sadece JSON: {"summary":"...","content":"..."}`

  try {
    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature: 0.5,
        response_format: { type: 'json_object' },
        thinking: { type: 'disabled' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Başlık: "${title}"\nKaynak: ${sourceLabel}\n\nHaberi yaz.` },
        ],
      }),
      signal: AbortSignal.timeout(25_000),
    })
    if (!res.ok) return null
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
    const raw = json.choices?.[0]?.message?.content?.trim()
    if (!raw) return null
    const parsed = JSON.parse(raw) as { summary?: string; content?: string }
    const summary = parsed.summary?.trim() || ''
    const content = parsed.content?.trim() || ''
    if (content.length < 100) return null
    console.log(`[newsroom/pipeline] headline-to-article via DeepSeek: ${title.slice(0, 60)}`)
    return { summary, content }
  } catch {
    return null
  }
}

const NAHABER_AUTHOR = 'nahaber'
const NAHABER_AUTHOR_ID = 'nahaber'

// ── LANGUAGE DETECTION + TRANSLATION ────────────────────────────────────────

/**
 * Heuristic: Turkish text typically has ≥0.8% Turkish-specific characters.
 * English/other Latin text will have 0%.
 */
function looksLikeTurkish(text: string): boolean {
  if (!text || text.length < 30) return true // assume Turkish for very short text
  const letters = (text.match(/\p{L}/gu) ?? []).length
  if (letters < 20) return true
  const trChars = (text.match(/[ğüşıöçĞÜŞİÖÇ]/g) ?? []).length
  return trChars / letters > 0.008
}

/**
 * Translate non-Turkish title / summary / content to Turkish using GPT.
 * Called only for skipAiRewrite articles (trend, influencer) and as a guard.
 */
async function translateToTurkish(fields: {
  originalTitle: string
  originalSummary?: string
  originalContent?: string
}): Promise<{ originalTitle: string; originalSummary: string; originalContent: string } | null> {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim()
  if (!apiKey) return null

  const model = process.env.DEEPSEEK_NEWS_MODEL?.trim() || 'deepseek-v4-flash'
  const baseUrl = 'https://api.deepseek.com/v1/chat/completions'

  const contentSnippet = (fields.originalContent ?? '').slice(0, 3000)
  const summarySnippet = fields.originalSummary ?? ''
  const startedAt = Date.now()

  try {
    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        thinking: { type: 'disabled' },
        messages: [
          {
            role: 'system',
            content: `Sen profesyonel bir Türkçe çeviri editörüsün. Verilen İngilizce (ya da başka dildeki) haber içeriğini akıcı, doğal Türkçeye çevir. Gazetecilik dilini koru. Sadece JSON döndür: {"title":"...","summary":"...","content":"..."}`,
          },
          {
            role: 'user',
            content: `Başlık: ${fields.originalTitle}\nÖzet: ${summarySnippet}\nİçerik:\n${contentSnippet}\n\nTürkçeye çevir.`,
          },
        ],
      }),
      signal: AbortSignal.timeout(25_000),
    })
    if (!res.ok) {
      recordDirectDeepSeekObservation({
        agentName: 'translator',
        operation: 'translate_tr',
        promptVersion: 'translate-tr:v1',
        model,
        startedAt,
        success: false,
        statusCode: res.status,
      })
      return null
    }
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }>; usage?: unknown }
    const raw = json.choices?.[0]?.message?.content?.trim()
    recordDirectDeepSeekObservation({
      agentName: 'translator',
      operation: 'translate_tr',
      promptVersion: 'translate-tr:v1',
      model,
      startedAt,
      success: Boolean(raw),
      statusCode: 200,
      body: json,
      errorMessage: raw ? undefined : 'empty_content',
    })
    if (!raw) return null
    const parsed = JSON.parse(raw) as { title?: string; summary?: string; content?: string }
    const title = parsed.title?.trim() || fields.originalTitle
    const summary = parsed.summary?.trim() || summarySnippet
    const content = parsed.content?.trim() || contentSnippet
    if (content.length < 80) return null
    console.log(`[newsroom/pipeline] translated to Turkish via DeepSeek: ${title.slice(0, 60)}`)
    return { originalTitle: title, originalSummary: summary, originalContent: content }
  } catch (err) {
    recordDirectDeepSeekObservation({
      agentName: 'translator',
      operation: 'translate_tr',
      promptVersion: 'translate-tr:v1',
      model,
      startedAt,
      success: false,
      errorMessage: err instanceof Error ? err.message : 'translate_failed',
    })
    console.warn('[newsroom/pipeline] translation failed:', err)
    return null
  }
}

/**
 * Gemini rewrite → AiRewriteResult dönüşümü.
 * Gemini daha zengin çıktı üretir (sosyal medya, SEO, quality score vb.)
 * Pipeline'ın beklediği AiRewriteResult formatına map edilir.
 */
async function rewriteWithGemini(input: {
  sourceLabel: string
  originalTitle: string
  originalSummary: string
  originalContent: string
  sourceUrl: string
  forcedCategoryId?: string
}): Promise<AiRewriteResult | null> {
  try {
    const result = await geminiEditArticle({
      sourceLabel: input.sourceLabel,
      originalTitle: input.originalTitle,
      originalSummary: input.originalSummary,
      originalContent: input.originalContent,
      sourceUrl: input.sourceUrl,
      enrichedContent: input.originalContent,
      forcedCategoryId: input.forcedCategoryId,
    })

    // city → normalize Turkish city name
    const cityRaw = result.location?.trim()
    const city = cityRaw && cityRaw.toLowerCase() !== 'null' ? cityRaw : null

    return {
      title: result.title,
      spot: result.spot || result.summary,
      summary: result.summary,
      description: result.content || result.description,
      seoTitle: result.metaTitle || result.title,
      seoDescription: result.metaDescription || result.summary,
      categoryId: result.category || 'gundem',
      categoryConfidence: result.aiConfidence ?? 80,
      isBreaking: result.isBreaking ?? false,
      city,
      district: null,
      country: result.country || 'Türkiye',
      tags: result.tags ?? [],
    }
  } catch (err) {
    console.warn('[pipeline] Gemini rewrite failed, falling back to OpenAI/DeepSeek:', err instanceof Error ? err.message : err)
    return null
  }
}

export type PipelineOutcome = 'created' | 'published' | 'updated' | 'skipped' | 'failed'

export interface PipelineStats {
  created: number
  published: number
  updated: number
  skipped: number
  failed: number
  lowConfidence: number
}

export interface PipelineOptions {
  changeType?: 'new' | 'updated'
  existingNewsId?: string
  queueJobId?: string
  /** Scraper worker'lar için sabit Firestore doc ID */
  targetNewsId?: string
  publishedAt?: number
  preferredSlug?: string
  /**
   * Mevcut newsDrafts belgesini yeniden işle.
   * Fingerprint skip atlanır; yayınlanırsa draft silinir, yine draft kalırsa güncellenir.
   */
  reprocessDraftId?: string
  /**
   * Editor AI onayla (satır + toplu) — story-library ve chief-editor
   * “benzer haber” dedupe atlanır. Kalite / görsel / promo kapıları durur.
   */
  skipStoryLibraryDedupe?: boolean
  /**
   * P18.1 — optional HUMAN_EDITOR actor for rare explicit pipeline publish.
   * Crawler / automated paths must omit this so output stays in draft/review.
   */
  publicationActorUid?: string
  publicationActorDisplayName?: string | null
}

export interface PipelineResult {
  outcome: PipelineOutcome
  lowConfidence?: boolean
  newsId?: string
  /** Queue lastError / draft moderationNote when outcome=skipped (e.g. görsel yok). */
  skipReason?: string
}

async function findExistingByFingerprint(
  db: Firestore,
  fingerprint: string
): Promise<{ id: string; collection: 'news' | 'newsDrafts' } | null> {
  const [newsSnap, draftSnap] = await Promise.all([
    db.collection(Collections.NEWS).where('rssFingerprint', '==', fingerprint).limit(1).get(),
    db.collection(Collections.NEWS_DRAFTS).where('rssFingerprint', '==', fingerprint).limit(1).get(),
  ])

  if (!newsSnap.empty) return { id: newsSnap.docs[0]!.id, collection: 'news' }
  if (!draftSnap.empty) return { id: draftSnap.docs[0]!.id, collection: 'newsDrafts' }
  return null
}

function toLocation(
  city: string | null,
  district: string | null,
  country: string
): PostLocation | null {
  if (!city?.trim()) return null
  const out: PostLocation = {
    city: city.trim(),
    country: country.trim() || 'Türkiye',
    lat: 0,
    lng: 0,
  }
  const districtValue = district?.trim()
  if (districtValue) out.district = districtValue
  return out
}

/** Son 48 saatte yayınlanan haberlerin başlıklarını çeker (AI duplikat tespiti için). */

async function appendEditHistory(
  db: Firestore,
  newsId: string,
  entry: {
    changeType: string
    title: string
    summary: string
    confidenceScore: number
    queueJobId?: string
  }
): Promise<void> {
  const now = Date.now()
  // Firestore undefined değeri kabul etmez — queueJobId opsiyonel, filtrele
  const { queueJobId, ...rest } = entry
  const doc: Record<string, unknown> = { ...rest, editedAt: now, editor: NAHABER_AUTHOR_ID }
  if (queueJobId !== undefined) doc.queueJobId = queueJobId
  await db.collection(Collections.NEWS).doc(newsId).collection('editHistory').add(doc)
}

export async function processNewsroomArticle(
  db: Firestore,
  input: NewsroomArticleInput,
  options: PipelineOptions = {}
): Promise<PipelineResult> {
  const fingerprint =
    input.rssFingerprint ?? `${input.editorId}:${input.sourceUrl}`.slice(0, 128)

  // Human editor AI passes skipStoryLibraryDedupe. Force manual_editor onto THIS
  // module's ALS store — parent ALS from the editor queue worker can be invisible
  // after dynamic import of pipeline (duplicate AsyncLocalStorage instance).
  const editorApproved = isEditorAiApproved(options)
  const ctxEarly = getAiUsageContext()
  const needsTrace = !ctxEarly?.traceId
  const needsManualLane = editorApproved && ctxEarly?.ingestionLane !== 'manual_editor'
  if (needsTrace || needsManualLane) {
    return withAiUsageContext(
      {
        ...(needsTrace
          ? {
              traceId: crypto.randomUUID(),
              queueId: options.queueJobId,
              newsId: options.existingNewsId ?? options.targetNewsId ?? options.reprocessDraftId,
              sourceItemId: fingerprint,
            }
          : {}),
        ...(needsManualLane ? { ingestionLane: 'manual_editor' as const } : {}),
      },
      () => processNewsroomArticle(db, input, options)
    )
  }

  attachStage1RetryOptimizationContext()

  const ctx = getAiUsageContext()
  const isManual = ctx?.ingestionLane === 'manual_editor' || editorApproved
  if (isManual) {
    if (!isManualEditorAiEnabled()) {
      return { outcome: 'skipped', skipReason: 'MANUAL_EDITOR_AI_ENABLED=false' }
    }
  } else {
    if (!mayAutomatedCrawlerUseAi() && !isLegacyDirectAiEnabled()) {
      return { outcome: 'skipped', skipReason: 'CRAWLER_AI_DISPATCH_ENABLED=false' }
    }
  }

  if (options.changeType !== 'updated') {
    const existing = await findExistingByFingerprint(db, fingerprint)
    if (existing?.collection === 'news' && !options.existingNewsId) {
      return { outcome: 'skipped', skipReason: 'already_published', newsId: existing.id }
    }
    if (
      existing?.collection === 'newsDrafts' &&
      existing.id !== options.reprocessDraftId
    ) {
      // Editor AI onayla: aynı ham haberin taslağını yeniden işle (sessiz skip değil).
      if (options.skipStoryLibraryDedupe) {
        return processNewsroomArticle(db, input, {
          ...options,
          reprocessDraftId: existing.id,
        })
      }
      return { outcome: 'skipped', skipReason: 'already_drafted', newsId: existing.id }
    }
  }

  if (options.changeType !== 'updated' && !options.reprocessDraftId && !options.skipStoryLibraryDedupe) {
    const libraryBody = [input.originalSummary, input.originalContent]
      .filter(Boolean)
      .join(' ')
      .slice(0, 500)
    const libraryHit = await findStoryLibraryMatch(db, {
      title: input.originalTitle,
      body: libraryBody,
      sourceUrl: input.sourceUrl,
      rssFingerprint: fingerprint,
      citySlug: input.forcedCitySlug,
      existingNewsId: options.existingNewsId,
    })
    if (libraryHit) {
      console.log(
        `[newsroom/pipeline] duplicateLibraryHit ${libraryHit.matchMethod}` +
          ` → ${libraryHit.firstNewsId} (${libraryHit.reason})`
      )
      return {
        outcome: 'skipped',
        skipReason: 'story_library_duplicate',
        newsId: libraryHit.firstNewsId,
      }
    }
  }

  // ── PROMOTIONAL CONTENT GATE ───────────────────────────────────────────────
  // Sosyal medya tanıtım içerikleri (WhatsApp/Bluesky/Telegram kanalı paylaşımı)
  // yayına alınmadan önce atlanır.
  if (isPromotionalContent(input.originalTitle, input.originalContent ?? '', input.originalSummary)) {
    console.log(`[newsroom/pipeline] promo content filtered: ${input.sourceUrl?.slice(0, 80)}`)
    return { outcome: 'skipped', skipReason: 'promotional_content' }
  }

  // ── LIVE BROADCAST GATE ────────────────────────────────────────────────────
  // Canlı yayın / basın toplantısı linkleri — haber değil yönlendirme.
  // Başlıkta #Canlı veya canlı yayın desenleri varsa pipeline'a alınmaz.
  if (isLiveBroadcastContent(input.originalTitle, input.originalContent, input.originalSummary)) {
    console.log(`[newsroom/pipeline] live broadcast filtered: ${input.originalTitle?.slice(0, 80)}`)
    return { outcome: 'skipped', skipReason: 'live_broadcast' }
  }

  try {
    // ── EXTRACTION STAGE ────────────────────────────────────────────────────
    // Triggers when RSS content is thin (<500 chars) OR truncated mid-sentence.
    // Truncation check catches RSS feeds that clip at character limits without
    // a sentence boundary — e.g. "Aziz Yıldırım ve yönetim k".
    // Editor AI onayla: her zaman kaynak URL'den yeniden çek (Kısmi/Habertürk).
    let workingInput = { ...input }
    const editorApproved = isEditorAiApproved(options)

    const totalRaw = combinedSourceText(workingInput.originalContent, workingInput.originalSummary)
    const contentTruncated = isTruncated(workingInput.originalContent?.trimEnd() ?? '')
    const needsExtraction =
      !workingInput.skipAiRewrite &&
      (editorApproved ||
        totalRaw.length < QUALITY_MIN_CHARS ||
        contentTruncated)

    if (contentTruncated) {
      console.log(`[newsroom/pipeline] truncated RSS content detected, fetching full article: ${workingInput.sourceUrl}`)
    }
    if (editorApproved && workingInput.sourceUrl) {
      console.log(
        `[newsroom/pipeline] editor AI onayla — kaynak yeniden çekiliyor: ${workingInput.sourceUrl.slice(0, 100)}`
      )
    }

    if (needsExtraction && workingInput.sourceUrl) {
      try {
        const extracted = await fetchArticleEnrichment(
          workingInput.sourceUrl,
          editorApproved ? 18_000 : 12_000,
          { title: workingInput.originalTitle }
        )
        if (extracted) {
          // Prefer longer body; for editor also replace when current looks truncated/partial
          const extractedLen = extracted.bodyText?.length ?? 0
          const currentLen = workingInput.originalContent?.length ?? 0
          const shouldReplaceBody =
            Boolean(extracted.bodyText) &&
            (extractedLen > currentLen ||
              (editorApproved && (contentTruncated || currentLen < QUALITY_MIN_CHARS * 2)))
          if (shouldReplaceBody && extracted.bodyText) {
            workingInput = { ...workingInput, originalContent: extracted.bodyText }
          }
          if (extracted.htmlBody && (!workingInput.htmlContent || editorApproved)) {
            workingInput = { ...workingInput, htmlContent: extracted.htmlBody }
          }
          if (extracted.imageUrl && !workingInput.imageUrl) {
            workingInput = { ...workingInput, imageUrl: extracted.imageUrl }
          }
          if (extracted.readingTimeMinutes && !workingInput.readingTimeMinutes) {
            workingInput = { ...workingInput, readingTimeMinutes: extracted.readingTimeMinutes }
          }
          if (extracted.author && !workingInput.extractedAuthor) {
            workingInput = { ...workingInput, extractedAuthor: extracted.author }
          }
        }
      } catch {
        // non-blocking — proceed with GPT fallback below
      }
    }

    // Content was thick enough to skip full extract, but cover may still be missing —
    // one image-only enrichment attempt before the cover gate.
    if (
      !needsExtraction &&
      !hasUsableCoverImage(workingInput.imageUrl) &&
      workingInput.sourceUrl?.startsWith('http')
    ) {
      try {
        const extracted = await fetchArticleEnrichment(
          workingInput.sourceUrl,
          12_000,
          { title: workingInput.originalTitle }
        )
        if (extracted?.imageUrl && !hasUsableCoverImage(workingInput.imageUrl)) {
          workingInput = { ...workingInput, imageUrl: extracted.imageUrl }
        }
      } catch {
        // non-blocking — cover gate below decides
      }
    }

    // ── COVER IMAGE GATE ─────────────────────────────────────────────────────
    // Automated RSS/scraper: görselsiz haber yayınlanmaz ve Onay Bekliyor'a düşmez.
    // Editor AI onayla: kapak yoksa da taslağa düşer (editör görseli sonra ekler).
    const missingCover = !hasUsableCoverImage(workingInput.imageUrl)
    if (missingCover && !editorApproved) {
      console.warn(
        `[newsroom/pipeline] cover gate: ${NO_COVER_IMAGE_REASON} → atlandı: ${workingInput.sourceUrl?.slice(0, 100)}`
      )
      if (options.reprocessDraftId) {
        try {
          await db.collection(Collections.NEWS_DRAFTS).doc(options.reprocessDraftId).set(
            {
              draftStatus: 'rejected',
              moderationNote: NO_COVER_IMAGE_REASON,
              pipelineSkipped: true,
              updatedAt: Date.now(),
            },
            { merge: true }
          )
        } catch (err) {
          console.warn(
            `[newsroom/pipeline] cover gate: draft reject failed ${options.reprocessDraftId}:`,
            err instanceof Error ? err.message : err
          )
        }
      }
      return { outcome: 'skipped', skipReason: NO_COVER_IMAGE_REASON }
    }
    if (missingCover && editorApproved) {
      console.warn(
        `[newsroom/pipeline] cover gate: ${NO_COVER_IMAGE_REASON} — editör onayı, Onay Bekliyor'a devam: ${workingInput.sourceUrl?.slice(0, 100)}`
      )
    }

    // ── QUALITY GATE ────────────────────────────────────────────────────────
    // After extraction, skip if content is still too thin or truncated.
    // We do NOT generate articles from headlines — that produces hallucinated news.
    // Editor AI onayla: kullanıcı maliyeti onayladı → yalnızca boş gövde atlanır.
    const totalAfterExtract = combinedSourceText(
      workingInput.originalContent,
      workingInput.originalSummary
    )
    const stillTruncated = isTruncated(workingInput.originalContent?.trimEnd() ?? '')

    if (!workingInput.skipAiRewrite) {
      if (editorApproved) {
        if (totalAfterExtract.length < EDITOR_EMPTY_BODY_CHARS) {
          console.warn(
            `[newsroom/pipeline] editor quality gate: boş gövde (${totalAfterExtract.length} kar), atlandı: ${workingInput.sourceUrl}`
          )
          return { outcome: 'skipped', skipReason: 'quality:body_too_short' }
        }
      } else {
        if (totalAfterExtract.length < QUALITY_MIN_CHARS) {
          console.warn(`[newsroom/pipeline] quality gate: içerik çok kısa (${totalAfterExtract.length} kar), atlandı: ${workingInput.sourceUrl}`)
          return { outcome: 'skipped', skipReason: 'quality:body_too_short' }
        }
        if (stillTruncated) {
          console.warn(`[newsroom/pipeline] quality gate: içerik hâlâ kesilmiş, atlandı: ${workingInput.sourceUrl}`)
          return { outcome: 'skipped', skipReason: 'quality:incomplete_text' }
        }
      }
    }

    // ── LIVE BROADCAST GATE (POST-EXTRACTION) ────────────────────────────────
    // Bazı RSS beslemeleri canlı yayın işaretlerini sadece tam içerikte gösterir;
    // truncated feed'lerde başlık temiz görünür ama body "#canlıyayın" / youtube
    // linki / basın toplantısı ifadesi içerir. Full fetch sonrası tekrar kontrol.
    if (isLiveBroadcastContent(workingInput.originalTitle, workingInput.originalContent, workingInput.originalSummary)) {
      console.log(`[newsroom/pipeline] live broadcast filtered (post-extraction): ${workingInput.originalTitle?.slice(0, 80)}`)
      return { outcome: 'skipped', skipReason: 'live_broadcast' }
    }

    // ── TRANSLATION STAGE ────────────────────────────────────────────────────
    // Detect non-Turkish content and translate before AI rewrite.
    //
    // TWO cases:
    //   1. skipAiRewrite=true (trend, influencer): translate directly — no AI rewrite will run.
    //   2. skipAiRewrite=false (RSS workers): clear htmlContent so the AI-rewritten Turkish
    //      text is displayed instead of the raw English HTML from extraction.
    const langSample = [workingInput.originalTitle, workingInput.originalSummary, workingInput.originalContent]
      .filter(Boolean).join(' ').slice(0, 300)
    const isNonTurkish = !looksLikeTurkish(langSample)

    if (isNonTurkish) {
      if (workingInput.skipAiRewrite) {
        // No AI rewrite coming — must translate explicitly
        const translated = await translateToTurkish({
          originalTitle: workingInput.originalTitle,
          originalSummary: workingInput.originalSummary,
          originalContent: workingInput.originalContent,
        })
        if (translated) {
          workingInput = { ...workingInput, ...translated }
        } else {
          // No AI key AND no translation → skip non-Turkish content
          console.warn(`[newsroom/pipeline] İngilizce içerik, çeviri yapılamadı → atlandı: ${workingInput.sourceUrl}`)
          return { outcome: 'skipped', skipReason: 'translation_failed' }
        }
      } else {
        // AI rewrite will translate — but drop English htmlContent so Turkish text shows
        if (workingInput.htmlContent) {
          workingInput = { ...workingInput, htmlContent: undefined }
          console.log(`[newsroom/pipeline] cleared English htmlContent — AI rewrite will produce Turkish: ${workingInput.sourceUrl}`)
        }
        // If no AI configured, skip English content — don't publish untranslated
        const deepseekKey = process.env.DEEPSEEK_API_KEY?.trim()
        const geminiKey = process.env.GEMINI_API_KEY?.trim()
        if (!deepseekKey && !geminiKey) {
          console.warn(`[newsroom/pipeline] İngilizce içerik, AI key yok → atlandı: ${workingInput.sourceUrl}`)
          return { outcome: 'skipped', skipReason: 'ai_unavailable' }
        }
      }
    }

    // ── GÖREV 43: kaynak gazetenin ili ≠ haberin ili ─────────────────────────
    // forcedCitySlug çoğu zaman kaynağın (gazetenin) ilidir. Editör yönlendirmesi
    // ve yazar talimatı bu ile göre kurulunca model haberi yanlış ile yazıyor,
    // sonraki geo adımı da yeniden yazılmış metni kanıt sayıyordu. Editoryal kilit
    // (lockForcedGeo) yoksa, özgün metinden yüksek güvenle bulunan il önce gelir.
    if (!workingInput.lockForcedGeo) {
      const contentGeo = resolveSourceContentGeo({
        title: workingInput.originalTitle,
        summary: workingInput.originalSummary,
        body: workingInput.originalContent,
      })
      const publisherSlug = workingInput.forcedCitySlug?.trim()
        ? normalizeCitySlug(workingInput.forcedCitySlug)
        : ''
      const override = sourceGeoOverride(publisherSlug, contentGeo)
      if (override) {
        console.log(
          `[newsroom/pipeline] geo kaynak→içerik ${publisherSlug || '-'} → ${override.forcedCitySlug || 'ulusal'} (${contentGeo.method})`
        )
        workingInput = { ...workingInput, ...override }
        // Ham Haberler girdisinde yerel/ulusal masa kaynak iline göre seçiliyordu;
        // içerik ulusalsa «yerel» önyargısı kategoriyi Yerel Haber'e çekmesin.
        if (workingInput.editorId === 'local-news' || workingInput.editorId === 'national-news') {
          const local = Boolean(override.forcedCitySlug)
          workingInput = {
            ...workingInput,
            editorId: local ? 'local-news' : 'national-news',
            editorType: local ? 'local' : 'national',
          }
        }
      }
    }

    // ── AI REWRITE STAGE ──────────────────────────────────────────────────────
    // skipAiRewrite=true → trend/influencer editörler kendi içeriğini üretir, yeniden yazma yok
    // skipAiRewrite=false → 4 aşamalı AI editör zinciri (+ V2 persona context)
    const routedEditor = workingInput.skipAiRewrite
      ? null
      : await routeAiEditor({
          categoryId: workingInput.forcedCategoryId,
          isBreaking: workingInput.isBreaking,
          preferredAiEditorId: workingInput.preferredAiEditorId,
          articleFormat: workingInput.articleFormat ?? 'standard',
          text: [workingInput.originalTitle, workingInput.originalSummary, workingInput.originalContent]
            .filter(Boolean)
            .join('\n')
            .slice(0, 4000),
          citySlug: workingInput.forcedCitySlug ?? null,
        }).catch(() => null)

    let personaSystem: string | undefined
    let personaUser: string | undefined
    let writerModel: string | undefined
    let promptVersions: Record<string, number> | undefined
    let sourceAlreadyIncluded = false

    if (routedEditor && !workingInput.skipAiRewrite) {
      try {
        const built = await buildEditorPrompt({
          editor: routedEditor,
          task: workingInput.articleFormat === 'column' ? 'column' : 'news',
          sourceTitle: workingInput.originalTitle,
          sourceBody: combinedSourceText(workingInput.originalContent, workingInput.originalSummary),
          sourceUrl: workingInput.sourceUrl,
          categoryId: workingInput.forcedCategoryId,
          province: workingInput.forcedCity,
          district: workingInput.forcedDistrict,
          // AI-FOLLOWUP-1: ilgisiz «son 8 haber» yerine aşağıdaki aynı-olay bloğu kullanılır.
          includePastNews: false,
        })
        personaSystem = built.system
        personaUser = built.user
        sourceAlreadyIncluded = built.includesSource
        promptVersions = built.promptVersions as Record<string, number>
        const resolved = resolveModelForEditor(
          routedEditor,
          workingInput.articleFormat === 'column' ? 'column' : 'news'
        )
        writerModel = resolved.model
      } catch (err) {
        console.warn(
          '[pipeline] persona prompt build failed:',
          err instanceof Error ? err.message : err
        )
      }
    }

    // ── AI-FOLLOWUP-1: tarih bilinci + takip (gelişme) haberi ────────────────
    // Yazara bugünün / kaynağın tarihi verilir; aynı olayın daha önce yayımlanan
    // haberleri (tek sınırlı sorgu) bulunursa ya da kaynakta takip işareti varsa
    // manşet ve spot yeni gelişmeyi anlatır, ana olay sonda kısaca hatırlatılır.
    let followUp: FollowUpContext | null = null
    if (!workingInput.skipAiRewrite) {
      const nowMs = Date.now()
      const bodyForMatch = workingInput.originalContent || workingInput.originalSummary || ''
      const candidates = await fetchRelatedNewsCandidates({
        citySlug: workingInput.forcedCitySlug ?? null,
        categoryId: workingInput.forcedCategoryId ?? null,
        editor: routedEditor,
      }).catch(() => [])
      followUp = buildFollowUpContext({
        now: nowMs,
        sourcePublishedAt: workingInput.sourcePublishedAt ?? null,
        title: workingInput.originalTitle || '',
        body: bodyForMatch,
        related: pickRelatedNews(candidates, { title: workingInput.originalTitle || '', body: bodyForMatch, now: nowMs }),
      })
      if (followUp.isFollowUp) {
        console.log(
          `[pipeline] takip haberi: ilgili=${followUp.related.length} işaret=${followUp.markers.join('|') || '-'}: ${workingInput.originalTitle?.slice(0, 80)}`,
        )
      }
    }

    // ── ASTROLOJİ (14 Ara 2026): burç içeriği haber değil yorum olarak yazılır ─────────
    // Kaynakta yorum metni yoksa (yalnız burç adı + tarih listesi) yazılmaz: yazar sayfayı haber yapıyordu.
    const astrology =
      !workingInput.skipAiRewrite &&
      isAstrologyInput({
        title: workingInput.originalTitle,
        body: workingInput.originalContent || workingInput.originalSummary,
        categoryId: workingInput.forcedCategoryId,
        sourceUrl: workingInput.sourceUrl,
      })
    if (astrology && astrologySourceIsEmptyList(workingInput.originalContent || workingInput.originalSummary || '') && !editorApproved) {
      console.warn(`[pipeline] astroloji kaynağında yorum metni yok, atlandı: ${workingInput.sourceUrl?.slice(0, 80)}`)
      return { outcome: 'skipped', skipReason: 'astrology_no_readings' }
    }

    // Yayın tabanı kaynağın taşıdığı kadar; AI'sız ham metinde eski taban (220) kalır
    const bodyFloor = workingInput.skipAiRewrite
      ? MIN_NEWS_BODY_WORDS
      : newsBodyFloor(combinedSourceText(workingInput.originalContent, workingInput.originalSummary))

    const stageInputBase = {
      editorialContext: [followUp?.block, astrology ? ASTROLOGY_WRITER_RULES : null].filter(Boolean).join('\n\n') || undefined,
      previousTitles: followUp?.isFollowUp ? followUp.related.map((r) => r.title) : undefined,
      developing: followUp?.isFollowUp || undefined,
      sourceLabel: workingInput.sourceLabel,
      originalTitle: workingInput.originalTitle,
      originalSummary: workingInput.originalSummary,
      originalContent: workingInput.originalContent,
      sourceUrl: workingInput.sourceUrl,
      forcedCategoryId: workingInput.forcedCategoryId,
      systemPromptOverride: personaSystem,
      userPromptOverride: personaUser,
      sourceAlreadyIncluded: sourceAlreadyIncluded || undefined,
      writerModel,
      aiEditorId: routedEditor?.id,
      temperature: routedEditor?.temperature,
    }

    let rewrittenRaw: MultiStageResult | (AiRewriteResult & {
      gateDecision: 'publish' | 'draft' | 'skip'
      gateReasons: string[]
      publishScore: number
    }) = workingInput.skipAiRewrite
      ? {
          title: workingInput.originalTitle,
          spot: workingInput.originalSummary ?? '',
          summary: workingInput.originalSummary,
          description: workingInput.originalContent,
          seoTitle: workingInput.originalTitle,
          seoDescription: workingInput.originalSummary?.slice(0, 160) ?? '',
          categoryId: workingInput.forcedCategoryId ?? 'gundem',
          categoryConfidence: 80,
          isBreaking: workingInput.isBreaking ?? false,
          city: null,
          district: null,
          country: 'Türkiye',
          tags: workingInput.extraTags ?? [],
          gateDecision: 'publish' as const,
          gateReasons: [] as string[],
          publishScore: 80,
        }
      : await runMultiStageEditor(stageInputBase)

    let reusableStage3 = rememberReusableStage3(
      'stage3Classification' in rewrittenRaw ? rewrittenRaw.stage3Classification : undefined
    )

    let rewriteAttempt = 0

    const articleIncomplete = (r: {
      title?: string
      spot?: string
      summary?: string
      description?: string
    }) =>
      titleLooksIncomplete(r.title || '') ||
      contentHasIncompleteSegments(r.spot || '') ||
      contentHasIncompleteSegments(r.summary || '') ||
      contentHasIncompleteSegments(r.description || '') ||
      isNewsBodyTooShort(r.description || '', bodyFloor)

    const qualityRetryInput = (r: typeof rewrittenRaw) => ({
      minWords: bodyFloor,
      gateDecision: r.gateDecision,
      gateReasons: r.gateReasons,
      publishScore: r.publishScore,
      categoryConfidence: r.categoryConfidence,
      title: r.title,
      spot: r.spot,
      summary: r.summary,
      description: r.description,
      aiWritten: r.categoryConfidence !== 0,
    })

    const optimizedRetry = isOptimizedStage1RetryCohort()

    // Düşük gate / kısa / yarım gövde → yeniden yazım (onay kuyruğuna yarım haber basmamak için)
    // Editör AI onayla: ekstra DeepSeek turu yok — maliyet + kuyruk beklemesi.
    if (
      !workingInput.skipAiRewrite &&
      !editorApproved &&
      NEWSROOM_REWRITE_MAX_RETRIES > 0 &&
      rewrittenRaw.gateDecision !== 'skip'
    ) {
      const qualityRetryHints = (current: typeof rewrittenRaw) =>
        [
          ...(current.gateReasons ?? []),
          isNewsBodyTooShort(current.description || '', bodyFloor)
            ? `Gövde çok kısa (<${bodyFloor} kelime) — kaynakta olup yazılmayan olguları ekle, uydurma`
            : '',
          current.categoryConfidence === 0
            ? 'Önceki çıktı AI fallback — kaynak metinden profesyonel haber yaz'
            : '',
          articleIncomplete(current)
            ? 'Önceki metin YARIM KESİLMİŞ (spot/summary/content). Tüm alanları noktalı, eksiksiz cümlelerle yeniden yaz.'
            : '',
        ].filter(Boolean)

      const qualityRetryDraft = (current: typeof rewrittenRaw) => ({
        title: current.title,
        spot: current.spot || current.summary || '',
        content: current.description || '',
      })

      const loop = await runQualityRewriteLoop({
        initial: rewrittenRaw,
        maxAttempts: NEWSROOM_REWRITE_MAX_RETRIES,
        remainingLogicalCalls: () => remainingStage1LogicalCalls(getAiUsageContext()?.stage1CallBudget),
        shouldRetry: (current) => shouldRunQualityRetry(qualityRetryInput(current), optimizedRetry),
        suppressionEnabled: shouldApplyUnchangedQualityRetrySuppression(),
        hashAttempt: (current, attempt) => {
          const hints = qualityRetryHints(current)
          const hashed = hashStage1WriterInput({
            sourceLabel: stageInputBase.sourceLabel,
            originalTitle: stageInputBase.originalTitle,
            originalSummary: stageInputBase.originalSummary,
            originalContent: stageInputBase.originalContent,
            sourceUrl: stageInputBase.sourceUrl,
            systemPromptOverride: stageInputBase.systemPromptOverride,
            userPromptOverride: stageInputBase.userPromptOverride,
            sourceAlreadyIncluded: stageInputBase.sourceAlreadyIncluded,
            editorialContext: stageInputBase.editorialContext,
            model: stageInputBase.writerModel,
            generationReason: 'quality_retry',
            retryTriggers: normalizeQualityRetryTriggers(qualityRetryInput(current)),
            revisionHints: hints,
            previousDraft: qualityRetryDraft(current),
          })
          return {
            attempt,
            inputHash: hashed.inputHash,
            promptSystemTokens: hashed.promptSystemTokens,
            promptSourceTokens: hashed.promptSourceTokens,
            promptInstructionTokens: hashed.promptInstructionTokens,
            promptOtherTokens: hashed.promptOtherTokens,
            promptTotalTokens: hashed.promptTotalTokens,
            retryTriggers: normalizeQualityRetryTriggers(qualityRetryInput(current)),
          }
        },
        runAttempt: async (current, attempt) => {
          const hints = qualityRetryHints(current)
          console.warn(
            `[pipeline] rewrite retry #${attempt} (${hints.slice(0, 3).join('; ')}): ${workingInput.sourceUrl?.slice(0, 80)}`
          )
          const retryRaw = await runMultiStageEditor({
            ...stageInputBase,
            generationReason: 'quality_retry',
            retryTriggers: normalizeQualityRetryTriggers(qualityRetryInput(current)),
            revisionHints: hints,
            previousDraft: qualityRetryDraft(current),
            previousStage3: reusableStage3,
          })
          reusableStage3 = rememberReusableStage3(retryRaw.stage3Classification, reusableStage3)
          return retryRaw
        },
        selectWinner: (previous, retryRaw) => {
          const prevIncomplete = articleIncomplete(previous)
          const nextIncomplete = articleIncomplete(retryRaw)
          const better =
            (!nextIncomplete && prevIncomplete) ||
            retryRaw.gateDecision === 'publish' ||
            (retryRaw.publishScore ?? 0) > (previous.publishScore ?? 0) ||
            (countPlainWords(retryRaw.description) > countPlainWords(previous.description) &&
              retryRaw.categoryConfidence > 0) ||
            (retryRaw.categoryConfidence > 0 && previous.categoryConfidence === 0)
          if (better) return retryRaw
          if (!nextIncomplete && retryRaw.categoryConfidence > 0) return retryRaw
          return previous
        },
        shouldStop: (current) => {
          if (!articleIncomplete(current) && current.gateDecision === 'publish') return true
          if (optimizedRetry && !shouldRunQualityRetry(qualityRetryInput(current), true)) return true
          return false
        },
      })
      rewrittenRaw = loop.result
      rewriteAttempt = loop.attempts
    }

    // Editör onayı: AI yazamadıysa ham metin taslak OLMAZ; haber AI kuyruğunda kalır, sonra yeniden denenir.
    if (editorApproved && !workingInput.skipAiRewrite && rewrittenRaw.categoryConfidence === 0) {
      console.warn(`[pipeline] AI yazamadı — taslak oluşturulmadı: ${workingInput.sourceUrl?.slice(0, 80)}`)
      return { outcome: 'failed', skipReason: 'ai_write_failed' }
    }

    if (routedEditor && !workingInput.skipAiRewrite) {
      void recordAiUsage({
        editorId: routedEditor.id,
        task: workingInput.articleFormat === 'column' ? 'column' : 'news',
        provider: 'deepseek',
        model: writerModel || process.env.DEEPSEEK_NEWS_MODEL || 'deepseek',
        published: false,
      })
    }

    // Gate keeper skip kararı → otomatik yol atlar; editör onayı taslağa düşer.
    const gateSkipHold =
      !workingInput.skipAiRewrite && rewrittenRaw.gateDecision === 'skip' && editorApproved
    if (!workingInput.skipAiRewrite && rewrittenRaw.gateDecision === 'skip' && !editorApproved) {
      console.warn(`[pipeline] gate keeper skip: ${workingInput.sourceUrl?.slice(0, 80)}`)
      return { outcome: 'skipped', skipReason: 'gate_skip' }
    }
    if (gateSkipHold) {
      console.warn(
        `[pipeline] gate keeper skip — editör onayı, taslağa devam: ${workingInput.sourceUrl?.slice(0, 80)}`
      )
    }

    // AiRewriteResult uyumluluğu için tip cast
    const rewritten: AiRewriteResult & { gateDecision?: string; gateReasons?: string[]; publishScore?: number } = rewrittenRaw

    // İL MASASI (14 Ara): il hesabında paylaşılan haberin başlığı/spotu «Antalya'da …» diye başlamaz
    if (!workingInput.skipAiRewrite && routedEditor?.citySlug) {
      const cityName = getCityCategoryName(routedEditor.citySlug)
      if (rewritten.title) rewritten.title = stripLeadingCity(rewritten.title, cityName)
      const sp = (rewritten as AiRewriteResult).spot
      if (sp) (rewritten as AiRewriteResult).spot = stripLeadingCity(sp, cityName)
    }

    // ASTROLOJİ: burç yorumu yerine kaynak sayfayı anlatan yazı (bağlantı, abonelik, ziyaretçi…) yayımlanmaz
    if (astrology && astrologyOutputDescribesPage(`${rewritten.title}\n${rewritten.description ?? ''}`) && !editorApproved) {
      console.warn(`[pipeline] astroloji yazısı kaynak sayfayı anlatıyor, atlandı: ${workingInput.sourceUrl?.slice(0, 80)}`)
      return { outcome: 'skipped', skipReason: 'astrology_page_meta' }
    }

    const failFast = decideStage1FailFast({
      // Editör AI onayla: fail-fast kapalı — kısa/kesik AI çıktısı taslağa düşebilir, atlanmaz.
      enabled: editorApproved ? false : undefined,
      skipAiRewrite: workingInput.skipAiRewrite,
      article: {
        minWords: bodyFloor,
        title: rewritten.title,
        spot: (rewritten as AiRewriteResult).spot,
        summary: rewritten.summary,
        description: rewritten.description,
      },
      stage3AlreadySuppressed:
        'stage3Suppressed' in rewrittenRaw && Boolean(rewrittenRaw.stage3Suppressed),
    })
    if (failFast.skip) {
      recordStage1FailFastTelemetry({
        reason: failFast.reason,
        completeness: failFast.completeness,
        downstreamAiSuppressed: true,
        estimatedRequestsAvoided: failFast.estimatedRequestsAvoided,
        operation: 'downstream_skip',
      })
      console.warn(
        `[pipeline] Stage1 fail-fast (${failFast.skipReason}, words=${failFast.completeness.wordCount}): ${workingInput.sourceUrl?.slice(0, 80)}`
      )
      return { outcome: 'skipped', skipReason: failFast.skipReason }
    }

    const outputChars = (rewritten.description || '').trim().length
    if (!workingInput.skipAiRewrite && outputChars < QUALITY_MIN_CHARS) {
      if (editorApproved && outputChars >= EDITOR_EMPTY_BODY_CHARS) {
        console.warn(
          `[newsroom/pipeline] editor: AI çıktısı kısa (${outputChars} kar) — devam (taslak olabilir): ${workingInput.sourceUrl?.slice(0, 80)}`
        )
      } else {
        console.warn(
          `[newsroom/pipeline] AI çıktısı çok kısa (${outputChars} kar), atlandı: ${workingInput.sourceUrl?.slice(0, 80)}`
        )
        return { outcome: 'skipped', skipReason: 'ai_output_too_short' }
      }
    }

    // PARTİ / UNVAN (15 Ara 2026): kişiye kaynağın gövdesindeki parti yazılır; kaynak çelişkiliyse onaya düşer.
    const partyGuard = guardPartyTitles(
      `${workingInput.originalTitle ?? ''}\n${workingInput.originalContent || workingInput.originalSummary || ''}`,
      {
        title: rewritten.title,
        spot: (rewritten as AiRewriteResult).spot,
        summary: rewritten.summary,
        description: rewritten.description,
        seoTitle: rewritten.seoTitle,
        seoDescription: rewritten.seoDescription,
      },
    )
    if (partyGuard.changes.length) {
      const f = partyGuard.fields
      rewritten.title = f.title ?? rewritten.title
      ;(rewritten as AiRewriteResult).spot = f.spot ?? (rewritten as AiRewriteResult).spot
      rewritten.summary = f.summary ?? rewritten.summary
      rewritten.description = f.description ?? rewritten.description
      rewritten.seoTitle = f.seoTitle ?? rewritten.seoTitle
      rewritten.seoDescription = f.seoDescription ?? rewritten.seoDescription
      console.warn(
        `[newsroom/pipeline] parti/unvan kaynağa göre düzeltildi: ${partyGuard.changes.map((c) => `${c.name}: ${c.from}→${c.to}`).join('; ').slice(0, 200)}`
      )
    }

    const factCheck = await factChecker.check(
      {
        sourceLabel: workingInput.sourceLabel,
        sourceUrl: workingInput.sourceUrl,
        originalTitle: workingInput.originalTitle,
        originalSummary: workingInput.originalSummary,
        originalContent: workingInput.originalContent,
        rewritten,
      },
      { heuristicOnly: editorApproved }
    )
    if (partyGuard.conflicts.length && !factCheck.flags.includes('party_conflict')) factCheck.flags.push('party_conflict')

    if (isCmsFeatureEnabled('aiNewsroomEnabled')) {
      void recordPipelineStageTask({
        type: 'FACT_CHECK',
        assignedAgentId: 'agent-fact-check',
        status: 'COMPLETED',
        priority: 'high',
        input: {
          sourceUrl: workingInput.sourceUrl,
          sourceLabel: workingInput.sourceLabel,
          title: rewritten.title,
        },
        output: factCheck as unknown as Record<string, unknown>,
        confidence: factCheck.confidenceScore ?? null,
      })
      void recordPipelineStageTask({
        type: 'QUALITY_CHECK',
        assignedAgentId: 'agent-quality',
        status: 'COMPLETED',
        input: { sourceUrl: workingInput.sourceUrl, title: rewritten.title },
        output: {
          gateDecision: rewritten.gateDecision,
          publishScore: rewritten.publishScore,
          outputChars,
        },
      })
      void recordPipelineStageTask({
        type: 'SEO',
        assignedAgentId: 'agent-seo',
        status: 'COMPLETED',
        input: { sourceUrl: workingInput.sourceUrl },
        output: {
          seoTitle: rewritten.seoTitle ?? rewritten.title,
          seoDescription: rewritten.seoDescription ?? rewritten.summary,
        },
      })
    }

    const resolvedCategoryRaw = categoryEngine.resolve(
      rewritten.categoryId,
      workingInput.editorType,
      workingInput.forcedCategoryId
    )

    const classification = categoryEngine.validate({
      aiCategoryId: resolvedCategoryRaw,
      categoryConfidence: rewritten.categoryConfidence,
      aiIsBreaking: rewritten.isBreaking ?? workingInput.isBreaking,
      title: rewritten.title,
      body: rewritten.description,
      editorType: workingInput.editorType,
    })

    if (classification.overrides.length > 0) {
      console.log(
        `[newsroom/category] ${workingInput.sourceUrl}: ${classification.overrides.join('; ')}`
      )
    }

    if (
      workingInput.lockForcedCategory === true &&
      workingInput.forcedCategoryId &&
      classification.categoryId !== workingInput.forcedCategoryId
    ) {
      console.log(
        `[newsroom/category] locked-category:${classification.categoryId}→${workingInput.forcedCategoryId}`
      )
      classification.categoryId = workingInput.forcedCategoryId
    }

    // ── AI Final Editor: category sanity check ──────────────────────────────
    // Worker forcedCategoryId is a prior/hint, not a hard lock (except trend/influencer).
    // Local feeds also go through AI so foreign/national stories aren't stuck as yerel-haber.
    const categoryLocked =
      workingInput.lockForcedCategory === true && Boolean(workingInput.forcedCategoryId)

    const skipAiCategoryCheck =
      workingInput.editorType === 'trend' ||
      workingInput.editorType === 'influencer' ||
      categoryLocked

    const skipRedundantClassifier =
      isSkipRedundantClassifierEnabled() &&
      shouldSkipRedundantCategoryClassifier({
        categoryId: classification.categoryId,
        confidence: classification.categoryConfidence,
        country: rewritten.country,
        tags: rewritten.tags,
      })

    if (!skipAiCategoryCheck && !skipRedundantClassifier) {
      try {
        const aiCheck = await classifyArticleCategory(
          rewritten.title,
          rewritten.description ?? rewritten.summary ?? '',
          classification.categoryId,
        )
        if (aiCheck && aiCheck.categoryId !== classification.categoryId) {
          console.log(
            `[newsroom/ai-editor] Kategori düzeltildi: ${classification.categoryId} → ${aiCheck.categoryId} ` +
            `(güven: ${aiCheck.confidence}) — ${aiCheck.reason}`
          )
          classification.categoryId = aiCheck.categoryId
          classification.categoryConfidence = aiCheck.confidence
          // Re-run heuristic validation so AI cannot undo sport/local/breaking guards
          const revalidated = categoryEngine.validate({
            aiCategoryId: classification.categoryId,
            categoryConfidence: classification.categoryConfidence,
            aiIsBreaking: classification.isBreaking,
            title: rewritten.title,
            body: rewritten.description,
            editorType: workingInput.editorType,
          })
          classification.categoryId = revalidated.categoryId
          classification.categoryConfidence = revalidated.categoryConfidence
          classification.isBreaking = revalidated.isBreaking
          if (revalidated.overrides.length > 0) {
            classification.overrides.push(...revalidated.overrides)
            console.log(
              `[newsroom/category] post-AI revalidate: ${revalidated.overrides.join('; ')}`
            )
          }
        }
      } catch {
        // Non-blocking — if AI check fails, keep the rule-based category
      }
    }

    const tagsForOverride = (rewritten as AiRewriteResult).tags ?? []
    const bodyForOverride = rewritten.description ?? rewritten.summary ?? ''
    const masterChefFixed = applyMasterChefCategoryOverride(
      classification.categoryId,
      rewritten.title,
      bodyForOverride,
      tagsForOverride
    )
    if (masterChefFixed !== classification.categoryId) {
      console.log(
        `[newsroom/category] masterchef override: ${classification.categoryId} → ${masterChefFixed}`
      )
      classification.categoryId = masterChefFixed
      classification.overrides.push('masterchef-tv → magazin')
    }
    const astrologyFixed = applyAstrologyCategoryOverride(
      classification.categoryId,
      rewritten.title,
      bodyForOverride,
      tagsForOverride
    )
    if (astrologyFixed !== classification.categoryId) {
      console.log(
        `[newsroom/category] burç override: ${classification.categoryId} → ${astrologyFixed}`
      )
      classification.categoryId = astrologyFixed
      classification.overrides.push('burç/astroloji → astroloji')
    }

    // Geo: final kategori bilindikten sonra (dunya → ülke, yerel → ilçe)
    const geoEvidence = [workingInput.originalTitle, workingInput.originalSummary, workingInput.originalContent]
      .filter(Boolean)
      .join('\n')
    // Gölge editör: editörün tekrar tekrar reddettiği ilçe (ör. «9 Aralık» → Aralık) öğrenilmiş kuralla düşer
    const learnedGeo = applyLearnedGeo(
      geoEngine.enrich(rewritten, workingInput.extraTags ?? [], {
        categoryId: classification.categoryId,
        evidenceText: geoEvidence,
      }),
      await loadBlockedDistricts(db),
      geoEvidence,
    )
    const geo = learnedGeo.geo
    if (learnedGeo.learned) classification.overrides.push(learnedGeo.learned)

    let city = geo.city
    let district = geo.district
    let citySlug = geo.citySlug
    let districtSlug = geo.districtSlug
    let country = geo.country
    let countrySlug = geo.countrySlug
    let locality: string | null = workingInput.forcedLocality?.trim() || null

    // forcedDistrict: display only when geoEngine has no district, OR editorial lock.
    // Never paste publisher home district over a different content-derived district.
    district = applyForcedDistrictDisplay({
      editorialGeoLocked: Boolean(workingInput.lockForcedGeo),
      geoDistrict: geo.district,
      forcedDistrict: workingInput.forcedDistrict,
    })

    // ── forcedCitySlug override — SADECE yerel-haber + içerikten şehir bulunamadıysa ──
    // Kural: geo engine haber metninden bir şehir çıkardıysa (geo.city) → onu koru.
    // forcedCitySlug (kaynak gazetenin şehri) yalnızca FALLBACK olarak devreye girer:
    //   - Haber yerel-haber kategorisindeyse
    //   - Yurt dışı haber değilse
    //   - VE içerikten şehir bulunamadıysa
    // Örnek sorun (önceki davranış): Muğla gazetesinden alınan Hakkari haberi → geo.city = "Hakkari"
    // ama forcedCitySlug = "mugla" eziyordu. Artık içerik şehri korunur.
    // Editorial lock: human queue geo outranks geoEngine city when lockForcedGeo is set.
    const finalCategoryIsLocal =
      isYerelCategoryTree(classification.categoryId) || Boolean(geo.citySlug || geo.city)
    let articleIsAbroad =
      classification.categoryId === 'dunya' ||
      Boolean(country && country !== 'Türkiye') ||
      Boolean(countrySlug)

    if (articleIsAbroad) {
      // Yurt dışı haber — kaynak şehri ne olursa olsun city sıfırla
      city = null
      citySlug = ''
      district = null
      districtSlug = ''
      locality = null
      if (!country || country === 'Türkiye') {
        const retry = resolveCountryFromText(
          `${rewritten.title} ${rewritten.description} ${(rewritten.tags || []).join(' ')}`
        )
        if (retry) {
          country = retry.name
          countrySlug = retry.slug
        }
      }
    } else if (workingInput.lockForcedGeo && workingInput.forcedCitySlug?.trim()) {
      const forcedSlug = normalizeCitySlug(workingInput.forcedCitySlug)
      citySlug = forcedSlug
      city = workingInput.forcedCity?.trim() || getCityCategoryName(citySlug)
      if (workingInput.forcedDistrict?.trim()) {
        district = workingInput.forcedDistrict.trim()
        districtSlug = '' // finalizeCanonicalArticleGeo will derive slug
      }
      if (workingInput.forcedLocality?.trim()) {
        locality = workingInput.forcedLocality.trim()
      }
    } else if (
      workingInput.forcedCitySlug?.trim() &&
      finalCategoryIsLocal &&
      !geo.city
    ) {
      // Geo found no city — source forcedCity is fallback only.
      // Never paste Ankara/dateline; never attach city on never-local verticals.
      const forcedSlug = normalizeCitySlug(workingInput.forcedCitySlug)
      const evidenceBlob = [
        workingInput.originalTitle,
        workingInput.originalSummary,
        workingInput.originalContent,
        rewritten.title,
        rewritten.description,
      ]
        .filter(Boolean)
        .join('\n')
      const pair = extractProvinceDistrictPairFromText(evidenceBlob)
      const textCity = extractCityFromText(evidenceBlob)
      if (shouldStripSuggestedCityForCategory(classification.categoryId)) {
        // tech/otomobil/sağlık/… — leave city empty
      } else if (pair) {
        citySlug = pair.provinceSlug
        city = getCityCategoryName(pair.provinceSlug)
        district = DISTRICT_DISPLAY_NAMES[pair.districtSlug] || null
        districtSlug = pair.districtSlug
      } else if (textCity) {
        city = textCity
        citySlug = normalizeCitySlug(slugifyCity(textCity))
      } else if (forcedSlug === 'ankara') {
        // Capital never without explicit place evidence in the story
        if (hasExplicitPlaceEvidence(evidenceBlob, 'ankara')) {
          citySlug = forcedSlug
          city = workingInput.forcedCity?.trim() || getCityCategoryName(citySlug)
        }
      } else {
        citySlug = forcedSlug
        city = workingInput.forcedCity?.trim() || getCityCategoryName(citySlug)
      }
    }
    // else: geo engine'in içerikten bulduğu şehri koru (geo.city)

    const moderationRaw = await moderateContent({
      text: `${rewritten.title}\n\n${rewritten.description}`,
      mediaUrls: workingInput.imageUrl ? [{ url: workingInput.imageUrl, type: 'image' }] : [],
    })
    // Fail-closed: moderation API errors stay as review → draft (never auto-approve)
    const moderationFailClosed =
      process.env.NEWSROOM_MODERATION_FAIL_CLOSED !== '0'
    const moderation =
      moderationFailClosed
        ? moderationRaw
        : moderationRaw.reasons.some((r) => r.startsWith('error:'))
          ? { ...moderationRaw, decision: 'approve' as const }
          : moderationRaw

    if (isCmsFeatureEnabled('aiNewsroomEnabled')) {
      const needsHuman = moderation.decision !== 'approve'
      void recordPipelineStageTask({
        type: 'LEGAL_RISK',
        assignedAgentId: 'agent-legal',
        status: needsHuman ? 'NEEDS_HUMAN' : 'COMPLETED',
        priority: needsHuman ? 'high' : 'normal',
        input: { sourceUrl: workingInput.sourceUrl, title: rewritten.title },
        output: {
          decision: moderation.decision,
          reasons: moderation.reasons,
        },
      })
    }

    const now = Date.now()
    // Yurt dışı: şehir olmasa da ülke korunur (location null → country Türkiye fallback YASAK)
    const locationRaw = articleIsAbroad
      ? {
          city: '',
          country: country.trim() || 'Türkiye',
          lat: 0,
          lng: 0,
          ...(district?.trim() ? { district: district.trim() } : {}),
        }
      : toLocation(city, district, country)
    let location = locationRaw
      ? {
          ...locationRaw,
          country: articleIsAbroad
            ? country.trim() || locationRaw.country || 'Türkiye'
            : locationRaw.country ?? 'Türkiye',
        }
      : null
    if (location && citySlug && !articleIsAbroad) {
      location.city = city ?? location.city
      if (district) location.district = district
    }
    let resolvedCitySlug = articleIsAbroad
      ? ''
      : normalizeCitySlug(location?.city ? slugifyCity(location.city) : citySlug)
    const cityCategory = resolvedCitySlug ? cityCategoryId(resolvedCitySlug) : ''

    // ── Süper Lig / 1. Lig: ulusal futbol + citySlug (genel Spor + yerel Spor) ──
    const nationalFootballRouting = resolveNationalFootballLocalRouting(
      `${rewritten.title} ${rewritten.description ?? rewritten.summary ?? ''}`,
      resolvedCitySlug || citySlug,
      articleIsAbroad,
    )
    if (nationalFootballRouting) {
      const priorCategory = classification.categoryId
      classification.categoryId = nationalFootballRouting.categoryId
      classification.overrides.push(
        `profesyonel lig (${nationalFootballRouting.league}: ${nationalFootballRouting.clubName}) → ${nationalFootballRouting.categoryId}`,
      )
      if (priorCategory !== nationalFootballRouting.categoryId) {
        console.log(
          `[newsroom/spor] Ulusal futbol: ${priorCategory} → ${nationalFootballRouting.categoryId} (${nationalFootballRouting.clubName})`,
        )
      }
    }

    // ── Yerel vs ulusal kapsam: yerel birincil → yerel-*; ulusal+konum → ulusal ──
    const scopeCitySlug = resolvedCitySlug || citySlug
    const scopeBody = rewritten.description ?? rewritten.summary ?? ''
    if (
      !nationalFootballRouting &&
      !articleIsAbroad &&
      scopeCitySlug &&
      !shouldSkipLocalPrimaryRemapForGastronomy(classification.categoryId)
    ) {
      const priorCategory = classification.categoryId
      const localPrimary = isLocalPrimaryScope(
        rewritten.title,
        scopeBody,
        scopeCitySlug,
      )
      const needsYerelRefine =
        localPrimary ||
        isYerelCategoryTree(priorCategory) ||
        priorCategory === YEREL_HABER_CATEGORY_ID

      if (needsYerelRefine) {
        let yerelCategory = resolveCategoryForLocalVsNationalScope(
          priorCategory,
          rewritten.title,
          scopeBody,
          scopeCitySlug,
        )

        // Generic yerel-haber veya eşleme yoksa AI alt kategori
        if (yerelCategory === YEREL_HABER_CATEGORY_ID) {
          yerelCategory = resolveYerelSubcategoryForLocalNews(
            priorCategory,
            scopeCitySlug,
          )
        }
        if (yerelCategory === YEREL_HABER_CATEGORY_ID) {
          try {
            const yerelCheck = await classifyYerelSubcategory(
              rewritten.title,
              scopeBody,
            )
            if (yerelCheck?.categoryId) {
              yerelCategory = yerelCheck.categoryId
            }
          } catch {
            // Non-blocking — keep yerel-haber fallback
          }
        }
        // Anahtar kelime (ücretsiz yedek): AI kapalı / sonuçsuzsa asayiş, meteoroloji, duyuru … seçilir
        if (yerelCategory === YEREL_HABER_CATEGORY_ID) {
          yerelCategory = inferYerelSubcategoryFromText(rewritten.title, scopeBody) ?? yerelCategory
        }

        if (yerelCategory !== priorCategory) {
          console.log(
            `[newsroom/yerel] Alt kategori: ${priorCategory} → ${yerelCategory}` +
              (localPrimary ? ' (yerel-birincil)' : ''),
          )
          classification.categoryId = yerelCategory
          classification.overrides.push(
            localPrimary
              ? `yerel birincil → ${yerelCategory}`
              : `yerel alt kategori → ${yerelCategory}`,
          )
        }
      }
    }

    // ── Kıbrıs alt kategori refine ───────────────────────────────────────────
    {
      const priorCategory = classification.categoryId || ''
      if (isKibrisCategoryTree(priorCategory) || priorCategory === KIBRIS_HABERLERI_CATEGORY_ID) {
        let kibrisCategory = priorCategory
        if (kibrisCategory === KIBRIS_HABERLERI_CATEGORY_ID) {
          try {
            const kibrisCheck = await classifyKibrisSubcategory(
              rewritten.title,
              scopeBody,
            )
            if (kibrisCheck?.categoryId) {
              kibrisCategory = kibrisCheck.categoryId
            }
          } catch {
            // Non-blocking
          }
        }
        if (kibrisCategory !== priorCategory) {
          console.log(`[newsroom/kibris] Alt kategori: ${priorCategory} → ${kibrisCategory}`)
          classification.categoryId = kibrisCategory
          classification.overrides.push(`kibris alt kategori → ${kibrisCategory}`)
        }
      }
    }

    let resolvedCategory = classification.categoryId || cityCategory

    // ── AI ANA EDİTÖR — rewrite sonrası nihai kategori + yayın kararı ─────────
    let chiefEditorResult: ChiefEditorResult | null = null
    if (!workingInput.skipAiRewrite && !editorApproved) {
      let recentTitles: string[] = []
      try {
        const recentSnap = await db
          .collection(Collections.NEWS)
          .orderBy('createdAt', 'desc')
          .limit(40)
          .get()
        recentTitles = recentSnap.docs
          .map((d) => (d.data() as { title?: string }).title ?? '')
          .filter(Boolean)
      } catch {
        // non-blocking
      }

      try {
        chiefEditorResult = await runChiefEditor({
          title: rewritten.title,
          spot: (rewritten as AiRewriteResult).spot ?? rewritten.summary ?? '',
          summary: rewritten.summary,
          description: rewritten.description ?? '',
          categoryId: resolvedCategory,
          categoryConfidence: classification.categoryConfidence,
          tags: nationalFootballRouting
            ? mergeNationalFootballTags(geo.tags)
            : geo.tags,
          sourceLabel: workingInput.sourceLabel,
          sourceUrl: workingInput.sourceUrl,
          originalTitle: workingInput.originalTitle,
          city: articleIsAbroad ? null : city ?? null,
          district: articleIsAbroad ? null : district ?? null,
          country: country ?? 'Türkiye',
          isBreaking: classification.isBreaking,
          factCheckScore: factCheck.confidenceScore,
          wordCount: countPlainWords(rewritten.description ?? ''),
          recentTitles,
        })

        console.log(
          `[newsroom/chiefEditor] ${chiefEditorResult.decision}` +
            ` cat=${chiefEditorResult.categoryId}` +
            ` conf=${chiefEditorResult.categoryConfidence}` +
            ` score=${chiefEditorResult.overallScore}` +
            (chiefEditorResult.isDuplicate ? ' DUPLICATE' : '') +
            ` — ${chiefEditorResult.categoryReason.slice(0, 80)}`,
        )

        // Editor AI onayla: editör zaten seçti — benzer başlık yüzünden kesme.
        if (chiefEditorResult.isDuplicate && !options.skipStoryLibraryDedupe) {
          const similar = await findSimilarPublishedArticle(
            db,
            rewritten.title,
            rewritten.description,
          )
          await createDuplicateNewsStub(db, input, {
            existingNewsId: similar?.newsId ?? 'unknown',
            reason: chiefEditorResult.categoryReason || 'AI duplikat tespit',
          }).catch(() => {})
          console.log(
            `[newsroom/chiefEditor] duplicate → tekrarlayan, yayın yok: ${workingInput.sourceUrl?.slice(0, 80)}`,
          )
          return {
            outcome: 'skipped',
            skipReason: 'ai_duplicate',
            newsId: similar?.newsId,
          }
        }

        if (chiefEditorResult.isDuplicate && options.skipStoryLibraryDedupe) {
          console.log(
            `[newsroom/chiefEditor] duplicate ignored (editor AI onayla): ${workingInput.sourceUrl?.slice(0, 80)}`,
          )
        }

        if (
          chiefEditorResult.decision === 'reject' &&
          !(chiefEditorResult.isDuplicate && options.skipStoryLibraryDedupe)
        ) {
          const rejectDetail =
            chiefEditorResult.issues.join('; ') || chiefEditorResult.categoryReason || 'ai_rejected'
          if (editorApproved) {
            console.warn(
              `[newsroom/chiefEditor] rejected — editör onayı, taslağa devam: ${rejectDetail}`
            )
          } else {
            console.warn(`[newsroom/chiefEditor] rejected: ${rejectDetail}`)
            return { outcome: 'skipped', skipReason: `ai_rejected:${rejectDetail.slice(0, 120)}` }
          }
        }

        if (
          !(chiefEditorResult.isDuplicate && options.skipStoryLibraryDedupe) &&
          chiefEditorResult.categoryConfidence >= CHIEF_EDITOR_CONFIDENCE_THRESHOLD &&
          chiefEditorResult.categoryId !== resolvedCategory
        ) {
          console.log(
            `[newsroom/chiefEditor] kategori: ${resolvedCategory} → ${chiefEditorResult.categoryId}`,
          )
          classification.overrides.push(
            `chiefEditor → ${chiefEditorResult.categoryId}`,
          )
          resolvedCategory = chiefEditorResult.categoryId
          classification.categoryId = chiefEditorResult.categoryId
          classification.categoryConfidence = chiefEditorResult.categoryConfidence
        }

        if (chiefEditorResult.finalTitle && chiefEditorResult.finalTitle !== rewritten.title) {
          rewritten.title = chiefEditorResult.finalTitle
        }
        if (
          chiefEditorResult.finalSummary &&
          chiefEditorResult.finalSummary !== rewritten.summary
        ) {
          rewritten.summary = chiefEditorResult.finalSummary
        }
      } catch (err) {
        console.warn(
          '[newsroom/chiefEditor] failed:',
          err instanceof Error ? err.message : err,
        )
      }
    }

    // ── Ölüm dili: "öldü" → "hayatını kaybetti" (başlık, spot, özet; metin gövdesi talimatla) ──
    // Yarım manşet (yüklemsiz isim öbeği) yayına çıkmaz: kaynağın manşeti kullanılır (18 Ara 2026)
    rewritten.title = neutralNewsLine(completeHeadlineOr(rewritten.title, workingInput.originalTitle))
    if (rewritten.spot) rewritten.spot = neutralNewsLine(rewritten.spot)
    if (rewritten.summary) rewritten.summary = neutralNewsLine(rewritten.summary)

    // ── Yerel birincil: chiefEditor ulusal topical'a çektiyse geri al ─────────
    if (
      !nationalFootballRouting &&
      !articleIsAbroad &&
      (resolvedCitySlug || citySlug) &&
      !shouldSkipLocalPrimaryRemapForGastronomy(resolvedCategory) &&
      isLocalPrimaryScope(rewritten.title, scopeBody, resolvedCitySlug || citySlug)
    ) {
      const corrected = resolveCategoryForLocalVsNationalScope(
        resolvedCategory,
        rewritten.title,
        scopeBody,
        resolvedCitySlug || citySlug,
      )
      if (corrected !== resolvedCategory) {
        console.log(
          `[newsroom/yerel] yerel-birincil düzeltme: ${resolvedCategory} → ${corrected}`,
        )
        classification.overrides.push(`yerel birincil (post-chief) → ${corrected}`)
        resolvedCategory = corrected
        classification.categoryId = corrected
      }
    }

    // ── Gastronomi: ulusal feed — citySlug / featured / breaking yok ──────────
    if (shouldStripCityForGastronomy(resolvedCategory)) {
      if (resolvedCategory !== 'gastronomi') {
        resolvedCategory = 'gastronomi'
        classification.categoryId = 'gastronomi'
      }
      city = null
      citySlug = ''
      district = null
      districtSlug = ''
      locality = null
      resolvedCitySlug = ''
      if (location) {
        location.city = ''
        if ('district' in location) location.district = ''
      }
      classification.overrides.push('gastronomi → city stripped (national feed)')
      if (classification.isBreaking) {
        classification.isBreaking = false
        classification.overrides.push('isBreaking cleared for gastronomi')
      }
    }

    // ── YEREL KURTARMA (Aralık 2026): ilk aşamada «yurt dışı» sayılıp il silinen, son kararda yerel
    // kategoriye dönen haber. Canlıda görüldü: «Karabük'te motosiklet…» → ülke «Irak», il boş.
    // Kaynak metinde yabancı olay yeri yoksa konum Türkiye'ye döner ve il / ilçe kaynaktan yeniden çıkarılır.
    if (
      articleIsAbroad &&
      (isYerelCategoryTree(resolvedCategory) || resolvedCategory === YEREL_HABER_CATEGORY_ID) &&
      !workingInput.lockForcedGeo
    ) {
      const evidence = [workingInput.originalTitle, workingInput.originalSummary, workingInput.originalContent].filter(Boolean).join('\n')
      const foreign = resolveEventCountryFromText(evidence)
      if (!foreign || foreign.name === 'Türkiye') {
        const re = geoEngine.enrich({ ...rewritten, city: null, district: null, country: 'Türkiye' }, workingInput.extraTags ?? [], { categoryId: resolvedCategory, evidenceText: evidence })
        const rescuedSlug = re.citySlug || (workingInput.forcedCitySlug ? normalizeCitySlug(workingInput.forcedCitySlug) : '')
        if (rescuedSlug) {
          articleIsAbroad = false
          country = 'Türkiye'
          countrySlug = ''
          city = re.city || workingInput.forcedCity?.trim() || getCityCategoryName(rescuedSlug)
          citySlug = rescuedSlug
          district = re.citySlug === rescuedSlug ? re.district : null
          districtSlug = re.citySlug === rescuedSlug ? re.districtSlug : ''
          resolvedCitySlug = rescuedSlug
          location = toLocation(city, district, 'Türkiye') as typeof location
          classification.overrides.push(`yerel kurtarma: yurt dışı → ${rescuedSlug}`)
          console.log(`[newsroom/geo] yerel-rescue abroad→${rescuedSlug} cat=${resolvedCategory}`)
        }
      }
    }

    // ── Canonical geo persistence (resolveArticleGeo) ─────────────────────────
    // AFTER geoEngine + forced overlays + abroad/gastronomi clears.
    // BEFORE Firestore / PG mirror write. Does not mutate raw_articles.
    const canonicalGeo = finalizeCanonicalArticleGeo({
      articleIsAbroad,
      editorialGeoLocked: Boolean(workingInput.lockForcedGeo),
      city,
      citySlug: resolvedCitySlug || citySlug,
      district,
      districtSlug,
      locality,
      forcedCity: workingInput.forcedCity,
      forcedCitySlug: workingInput.forcedCitySlug,
      forcedDistrict: workingInput.forcedDistrict,
      forcedLocality: workingInput.forcedLocality,
    })
    if (!articleIsAbroad && !shouldStripCityForGastronomy(resolvedCategory)) {
      city = canonicalGeo.city || null
      citySlug = canonicalGeo.citySlug
      district = canonicalGeo.district || null
      districtSlug = canonicalGeo.districtSlug
      locality = canonicalGeo.locality || null
      resolvedCitySlug = canonicalGeo.citySlug
      if (location) {
        location.city = canonicalGeo.city || location.city
        if (canonicalGeo.district) location.district = canonicalGeo.district
        else if ('district' in location) location.district = ''
      }
      console.log(
        `[newsroom/geo] ${canonicalGeo.metric} source=${canonicalGeo.geoResolutionSource} geoId=${canonicalGeo.canonicalGeoId ?? 'null'} city=${canonicalGeo.citySlug || '-'} district=${canonicalGeo.districtSlug || '-'}`
      )
    } else {
      console.log(`[newsroom/geo] NONE reason=${articleIsAbroad ? 'abroad' : 'gastronomi_or_strip'}`)
    }

    // ── Ulusal birincil + citySlug: yerel etiket (categoryId ulusal kalır) ─────
    let articleTags = nationalFootballRouting
      ? mergeNationalFootballTags(geo.tags)
      : [...(geo.tags ?? [])]

    if (!nationalFootballRouting && !articleIsAbroad) {
      const nationalLocalDualRouting = resolveNationalLocalDualRouting(
        resolvedCategory,
        resolvedCitySlug || citySlug,
        articleIsAbroad,
      )
      if (nationalLocalDualRouting) {
        const priorCategory = resolvedCategory
        resolvedCategory = nationalLocalDualRouting.nationalCategoryId
        classification.categoryId = nationalLocalDualRouting.nationalCategoryId
        articleTags = mergeNationalLocalTags(
          articleTags,
          nationalLocalDualRouting.yerelTag,
        )
        if (priorCategory !== resolvedCategory) {
          console.log(
            `[newsroom/yerel] Ulusal+yerel: ${priorCategory} → ${resolvedCategory} (+${nationalLocalDualRouting.yerelTag})`,
          )
          classification.overrides.push(
            `yerel dual → ${resolvedCategory} + ${nationalLocalDualRouting.yerelTag}`,
          )
        } else {
          console.log(
            `[newsroom/yerel] Ulusal+konum etiket: ${resolvedCategory} (+${nationalLocalDualRouting.yerelTag})`,
          )
        }
      }
    }

    const isBreaking = classification.isBreaking
    const breakingScore = computeBreakingScore(
      workingInput,
      rewritten.title,
      rewritten.description,
      isBreaking,
      workingInput.priorityScore
    )
    const breakingFlags = resolveBreakingFlags(breakingScore)
    const priorityScore = breakingScore

    const lowConfidence = factCheck.confidenceScore < NEWSROOM_LOW_CONFIDENCE_THRESHOLD
    const factCheckFailedBadly =
      factCheck.confidenceScore < 35 ||
      factCheck.flags.includes('speculation') ||
      factCheck.flags.includes('title_mismatch') ||
      factCheck.flags.includes('unsupported_claims') ||
      factCheck.flags.includes('party_conflict')

    // ── YAYINLAMA KARARI ─────────────────────────────────────────────────────────
    // Gate keeper 'draft' kararı → ham içerik / kalite sorunu → taslağa al
    // Gate keeper 'publish' kararı → AI yazdı, kalite geçti → eski fact-check koşulları geçerlir
    const gateDraft = !workingInput.skipAiRewrite && rewrittenRaw.gateDecision === 'draft'
    const isFallbackContent = !workingInput.skipAiRewrite && rewritten.categoryConfidence === 0
    // Heuristik fact-check tek başına taslak zorlamaz — skor eşiği yeter.
    // (Eski: factcheck_heuristic → her zaman draft → otomatik yayın fiilen kapalıydı.)

    if (gateDraft) {
      console.warn(
        `[pipeline] gate keeper taslağa aldı (${rewrittenRaw.gateReasons?.join(', ')}): ${workingInput.sourceUrl?.slice(0, 80)}`
      )
    } else if (isFallbackContent) {
      console.warn(
        `[pipeline] fallback içerik (AI başarısız) — taslağa alınıyor: ${workingInput.sourceUrl?.slice(0, 80)}`
      )
    }

    const completeness = evaluateArticleCompleteness({
      minWords: bodyFloor,
      title: rewritten.title,
      spot: (rewritten as AiRewriteResult).spot,
      summary: rewritten.summary,
      description: rewritten.description,
    })
    const incompleteText = completeness.incompleteText
    const bodyTooShort = completeness.bodyTooShort
    if (bodyTooShort) {
      console.warn(
        `[pipeline] short body (${completeness.wordCount} < ${bodyFloor}): ${workingInput.sourceUrl?.slice(0, 80)}`
      )
    }

    // Final kategoriye göre byline personasını seç (yazım worker hint'i ile yapılmış olabilir)
    let publishEditor = routedEditor
    if (
      !workingInput.skipAiRewrite &&
      !workingInput.preferredAiEditorId &&
      resolvedCategory
    ) {
      const routeGeo = editorRouteGeoFromResolved({
        citySlug,
        districtSlug,
        countrySlug,
        forcedCitySlug: workingInput.forcedCitySlug,
      })
      const byCategory = await routeAiEditor({
        categoryId: resolvedCategory,
        isBreaking,
        articleFormat: workingInput.articleFormat ?? 'standard',
        text: [workingInput.originalTitle, workingInput.originalSummary]
          .filter(Boolean)
          .join('\n')
          .slice(0, 2000),
        citySlug: routeGeo.citySlug,
        districtSlug: routeGeo.districtSlug,
        countrySlug: routeGeo.countrySlug,
      }).catch(() => null)
      if (byCategory) publishEditor = byCategory
    }

    const personaRequiresApproval = aiEditorBlocksAutoPublish(publishEditor)
    if (publishEditor) {
      void applyScaleQualityOutcome(publishEditor, !gateDraft && !isFallbackContent).catch(() => undefined)
    }

    const confidenceThreshold =
      rewriteAttempt > 0
        ? Math.max(40, NEWSROOM_AUTO_PUBLISH_THRESHOLD - NEWSROOM_RETRY_CONFIDENCE_RELAX)
        : NEWSROOM_AUTO_PUBLISH_THRESHOLD

    // Chief editor hold: düşük güven veya hold kararı → onay bekliyor
    const chiefEditorHold =
      Boolean(chiefEditorResult) &&
      (!CHIEF_EDITOR_AUTO_PUBLISH ||
        !chiefEditorAllowsPublish(chiefEditorResult!) ||
        chiefEditorResult!.decision === 'hold')

    if (chiefEditorHold && chiefEditorResult) {
      console.warn(
        `[newsroom/chiefEditor] hold (decision=${chiefEditorResult.decision},` +
          ` conf=${chiefEditorResult.categoryConfidence},` +
          ` autoPublish=${CHIEF_EDITOR_AUTO_PUBLISH}): ${workingInput.sourceUrl?.slice(0, 80)}`,
      )
    }

    // Worthless copy → skip (delete from queue). Do not park in Onay Bekliyor.
    // Editor AI onayla: kısa/kesik gövde ve DeepSeek doğrulama düşüğü atlanmaz —
    // taslak/onay akışına bırakılır (kuyrukta sonsuz retry olmasın).
    const discardReason = qualityDiscardReason({
      bodyTooShort: editorApproved ? false : bodyTooShort,
      incompleteText: editorApproved ? false : incompleteText,
      factCheckFailedBadly: editorApproved ? false : factCheckFailedBadly,
    })
    if (discardReason) {
      const skipReason = qualityDiscardSkipReason(discardReason)
      console.warn(
        `[pipeline] quality discard (${skipReason}): ${workingInput.sourceUrl?.slice(0, 80)}`
      )
      return { outcome: 'skipped', skipReason }
    }

    // AUTO_PUBLISH / REQUIRES_APPROVAL: kalite kapısını geçerse yayın.
    // Yalnızca DRAFT_ONLY persona veya düşük güven / gate / moderasyon / chief editor → taslak.
    // NEWSROOM_AUTO_PUBLISH_ENABLED=false ise hiçbir şey otomatik yayınlanmaz.
    // Editör AI onayla + kısa/kesik AI çıktısı → atlama yok, taslağa düşür.
    const editorSoftQualityHold =
      editorApproved && (bodyTooShort || incompleteText || factCheckFailedBadly)
    const needsDraft =
      !NEWSROOM_AUTO_PUBLISH_ENABLED ||
      editorApproved ||
      chiefEditorHold ||
      gateDraft ||
      isFallbackContent ||
      editorSoftQualityHold ||
      factCheck.confidenceScore < confidenceThreshold ||
      moderation.decision === 'review' ||
      moderation.decision !== 'approve' ||
      personaRequiresApproval

    // Estimate reading time from AI-written content
    const readingWords = (rewritten.description || '').trim().split(/\s+/).filter(Boolean).length
    const readingTimeMinutes = workingInput.readingTimeMinutes ?? Math.max(1, Math.ceil(readingWords / 200))

    const bodyBlocks = buildBodyBlocksFromAi({
      title: rewritten.title,
      spot: (rewritten as AiRewriteResult).spot ?? rewritten.summary,
      summary: rewritten.summary,
      content: rewritten.description,
      imageUrl: workingInput.imageUrl,
      imageCaption: rewritten.title,
      newsFirst: !/^(?:column|analysis)$/.test(workingInput.articleFormat ?? ''),
    })
    const plainFromBlocks = articleBlocksToPlainText(bodyBlocks)
    const contentBody = plainFromBlocks || rewritten.description

    const personaAuthors = publishEditor ? authorFieldsFromEditor(publishEditor) : null

    const doc = {
      title: rewritten.title,
      // Journalistic lead paragraph (2-4 sentences, answers 5W+H)
      spot: (rewritten as AiRewriteResult).spot ?? rewritten.summary ?? '',
      summary: rewritten.summary,
      description: contentBody,
      // Full AI-written article body (plain fallback)
      content: contentBody,
      bodyBlocks,
      // Extracted HTML from source page (for rich rendering) — clear when bodyBlocks present
      htmlContent: bodyBlocks.length > 0 ? '' : (workingInput.htmlContent ?? ''),
      // SEO fields — generated by AI, optimized for search
      seoTitle: (rewritten as AiRewriteResult).seoTitle ?? rewritten.title,
      seoDescription: (rewritten as AiRewriteResult).seoDescription ?? rewritten.summary,
      author: personaAuthors?.author || workingInput.extractedAuthor || NAHABER_AUTHOR,
      authorId: personaAuthors?.authorId || NAHABER_AUTHOR_ID,
      // Persona alanları: undefined değil, ya değer var ya da hiç dahil edilmez
      ...(personaAuthors?.authorUsername?.trim()
        ? { authorUsername: personaAuthors.authorUsername }
        : {}),
      ...(personaAuthors?.authorDisplayName?.trim()
        ? { authorDisplayName: personaAuthors.authorDisplayName }
        : {}),
      ...(personaAuthors?.authorPhotoURL
        ? { authorPhotoURL: personaAuthors.authorPhotoURL }
        : {}),
      ...(personaAuthors?.aiEditorId?.trim()
        ? { aiEditorId: personaAuthors.aiEditorId }
        : {}),
      articleFormat: workingInput.articleFormat ?? 'standard',
      ...(promptVersions ? { aiPromptVersions: promptVersions } : {}),
      thumbnail: workingInput.imageUrl ?? '',
      coverImageUrl: workingInput.imageUrl ?? '',
      videoUrl: workingInput.videoUrl ?? '',
      ...(workingInput.imagesAreTextCards ? { imagesAreTextCards: true } : {}),
      ...(workingInput.extraImageUrls?.length
        ? { additionalImages: workingInput.extraImageUrls.filter((u) => u !== workingInput.imageUrl).map((url) => ({ url })) }
        : {}),
      category: resolvedCategory,
      categoryId: resolvedCategory,
      // Structured AI body (H2/H3 + captions) uses longform rhythm for every
      // category / subcategory — not only gezi.
      articleLayout: (bodyBlocks.some((b) => b.type === 'heading')
        ? 'longform'
        : 'standard') as 'standard' | 'longform',
      city: articleIsAbroad ? '' : location?.city ?? city ?? '',
      district: articleIsAbroad ? '' : location?.district ?? district ?? '',
      districtSlug: articleIsAbroad ? '' : districtSlug || '',
      citySlug: resolvedCitySlug,
      ...(locality && !articleIsAbroad ? { locality } : {}),
      ...(canonicalGeo.canonicalGeoId && !articleIsAbroad
        ? { canonicalGeoId: canonicalGeo.canonicalGeoId }
        : {}),
      ...(!articleIsAbroad
        ? {
            geoResolutionLevel: canonicalGeo.geoResolutionLevel,
            geoResolutionSource: canonicalGeo.geoResolutionSource,
          }
        : {}),
      country: articleIsAbroad
        ? country || location?.country || 'Türkiye'
        : location?.country ?? country ?? 'Türkiye',
      countrySlug: articleIsAbroad ? countrySlug || '' : '',
      location: location ?? null,
      tags: articleTags,
      ...(nationalFootballRouting ? { nationalSport: true } : {}),
      type: 'news' as const,
      source: workingInput.sourceLabel ?? null,
      sourceUrl: workingInput.sourceUrl ?? '',
      researchSources: workingInput.researchSources ?? [],
      readingTimeMinutes,
      // SEO-11: stored for the AI index gate (no extra writes; same document).
      seoWordCount: readingWords,
      seoResearchSourceCount: (workingInput.researchSources ?? []).length,
      draftStatus: 'pending_review' as const,
      editorAiApproved: editorApproved,
      moderationReasons: [
        ...(moderation.decision === 'review' ? moderation.reasons : []),
        ...(incompleteText ? ['incomplete_text'] : []),
        ...(personaRequiresApproval ? ['ai_editor_requires_approval'] : []),
        ...(chiefEditorHold ? ['chief_editor_hold'] : []),
        ...(missingCover ? ['missing_cover'] : []),
        ...(gateSkipHold ? ['gate_skip_hold'] : []),
        ...(chiefEditorResult?.issues ?? []),
      ],
      aiGenerated: true,
      // Ham yedek metin: onayda önce AI yazar (rawFallbackDraft.ts)
      aiFallback: isFallbackContent,
      // Kısa kaynaktan yazılan haber «ince içerik» işine düşüp yeniden yazılmasın
      minBodyWords: bodyFloor,
      rssFingerprint: fingerprint,
      rssGuid: workingInput.rssGuid ?? workingInput.sourceUrl ?? '',
      ingestionSourceId: workingInput.ingestionSourceId ?? workingInput.editorId ?? '',
      sourceLabel: workingInput.sourceLabel ?? null,
      originalTitle: workingInput.originalTitle ?? null,
      ingestedAt: now,
      sourcePublishedAt: workingInput.sourcePublishedAt ?? null,
      ...(followUp?.isFollowUp
        ? {
            isFollowUp: true,
            followUpOf: followUp.related.map((r) => r.id),
            followUpMarkers: followUp.markers,
            // OLAYIN GELİŞMELERİ: yeni habere önceki haberler bağlanır (sayfa kutusu, sosyal, Reels)
            ...(followUp.related.length
              ? {
                  relatedNews: followUp.related.map((r) =>
                    storyLinkForStore({ id: r.id, title: r.title, slug: r.slug ?? null, publishedAt: r.publishedAt, summary: r.summary }),
                  ),
                }
              : {}),
          }
        : {}),
      createdAt: now,
      updatedAt: now,
      editorId: workingInput.editorId,
      editorType: workingInput.editorType,
      confidenceScore: chiefEditorResult?.overallScore ?? factCheck.confidenceScore,
      factCheckFlags: factCheck.flags,
      ...(chiefEditorResult
        ? {
            chiefEditorDecision: chiefEditorResult.decision,
            chiefEditorScore: chiefEditorResult.overallScore,
            chiefEditorCategoryConfidence: chiefEditorResult.categoryConfidence,
            chiefEditorModel: chiefEditorResult.modelUsed,
            categoryReason: chiefEditorResult.categoryReason || null,
          }
        : {}),
      isBreaking,
      priorityScore,
      breakingScore,
      isPinned: breakingFlags.isPinned,
      isTrending: breakingFlags.isTrending,
      needsAdminReview: needsDraft,
      // AI confident publish → live + CMS "İnceleme"; hold stays in Onay Bekliyor
      ...(needsDraft
        ? { aiAutoPublished: false, needsReview: false }
        : { aiAutoPublished: true, needsReview: true }),
    }

    let targetNewsId = options.existingNewsId

    if (!targetNewsId && options.changeType !== 'updated') {
      const similar = await findSimilarPublishedArticle(
        db,
        rewritten.title,
        rewritten.description
      )
      // GELİŞME HABERİ eski haberin üstüne yazılmaz: kaynakta takip işareti var ve benzer
      // haber, bu haberin «önceki haberleri» arasındaysa yeni haber ayrı yayımlanır, eskisine bağlanır.
      const isDevelopmentOfSimilar =
        !!similar &&
        !!followUp?.isFollowUp &&
        followUp.markers.length > 0 &&
        followUp.related.some((r) => r.id === similar.newsId)
      if (similar && isDevelopmentOfSimilar) {
        console.log(
          `[newsroom/dedupe] ${similar.similarity.toFixed(2)} similar ${similar.newsId} ama gelişme haberi (${followUp?.markers.join('|')}) → ayrı haber`
        )
      } else if (similar) {
        targetNewsId = similar.newsId
        console.log(
          `[newsroom/dedupe] ${similar.similarity.toFixed(2)} similar → update ${similar.newsId}`
        )
      }
    }

    if (targetNewsId) {
      // Ham metin, AI ile yazılmış mevcut haberin üstüne yazılmaz.
      if (isFallbackContent) return { outcome: 'failed', skipReason: 'ai_write_failed' }
      if (needsDraft) {
        // Mevcut canlı haberi ince bırakma — gövdeyi güncelleyip taslağa al (AdSense / kalite)
        const { createdAt: existingCreatedAt, ingestedAt: _ingestedAt, ...draftFields } = doc
        await db.collection(Collections.NEWS).doc(targetNewsId).set(
          {
            ...draftFields,
            // Keep/seed createdAt — admin list orderBy excludes docs missing this field
            createdAt: existingCreatedAt ?? now,
            status: 'draft',
            featured: false,
            isEditorPick: false,
            featuredAt: null,
            needsAdminReview: true,
            moderationNote: 'Kalite kapısı — pipeline taslak',
            contentBackfillStatus: 'drafted_by_pipeline',
            updatedAt: now,
          },
          { merge: true }
        )
        console.log(
          `[newsroom] demoted thin/live ${targetNewsId} → draft (confidence=${factCheck.confidenceScore})`
        )
        await recordStoryInLibrary(db, input, {
          newsId: targetNewsId,
          title: rewritten.title,
          citySlug: doc.citySlug,
        })
        return { outcome: 'updated', lowConfidence: true, newsId: targetNewsId }
      }

      await newsDraftService.updatePublishedNews(db, targetNewsId, doc, {
        duplicateOf: targetNewsId,
        canonicalId: targetNewsId,
      })

      await appendEditHistory(db, targetNewsId, {
        changeType: options.changeType ?? 'similarity_merge',
        title: rewritten.title,
        summary: rewritten.summary,
        confidenceScore: factCheck.confidenceScore,
        queueJobId: options.queueJobId,
      })

      if (breakingFlags.shouldPushNotify) {
        await queueBreakingPushNotification(targetNewsId, rewritten.title, breakingScore)
      }

      console.log(`[newsroom] updated ${targetNewsId} (confidence=${factCheck.confidenceScore})`)
      await recordStoryInLibrary(db, input, {
        newsId: targetNewsId,
        title: rewritten.title,
        citySlug: doc.citySlug,
      })
      return { outcome: 'updated', lowConfidence, newsId: targetNewsId }
    }

    // P18.1: ordinary editorial/crawler pipeline cannot public-publish without an
    // explicit HUMAN_EDITOR actor. Quality / confidence / auto-publish flags alone
    // are not publication authority — fall through to draft/review.
    const humanPublisher =
      options.publicationActorUid && String(options.publicationActorUid).trim()
        ? {
            uid: String(options.publicationActorUid).trim(),
            displayName: options.publicationActorDisplayName ?? null,
          }
        : null
    const canAutoPublish =
      !needsDraft && moderation.decision === 'approve' && humanPublisher != null

    if (canAutoPublish && humanPublisher) {
      const publishOpts = {
        ...(options.targetNewsId
          ? {
              newsId: options.targetNewsId,
              publishedAt: options.publishedAt,
              preferredSlug: options.preferredSlug,
            }
          : {}),
        actor: humanPublisher,
      }
      const { newsId, slug } = await newsDraftService.publishFromPipeline(db, doc, publishOpts)
      if (options.reprocessDraftId) {
        await db.collection(Collections.NEWS_DRAFTS).doc(options.reprocessDraftId).delete().catch(() => {})
      }
      if (breakingFlags.shouldPushNotify) {
        await queueBreakingPushNotification(newsId, rewritten.title, breakingScore)
      }
      try {
        const { revalidatePath } = await import('next/cache')
        const { revalidateHomeFeedCaches, revalidatePublishedNews } = await import('@/lib/revalidateHome')
        revalidateHomeFeedCaches({ throttleBroadMs: PIPELINE_BROAD_REVALIDATE_MS })
        if (resolvedCategory) revalidatePath(`/kategori/${resolvedCategory}`)
        if (isYerelCategoryTree(resolvedCategory)) revalidatePath('/yerel')
        if (slug) revalidatePath(`/haber/${slug}`)
        revalidatePublishedNews(slug, { throttleBroadMs: PIPELINE_BROAD_REVALIDATE_MS })
        if (personaAuthors?.authorUsername) {
          revalidatePath(`/yazar/${personaAuthors.authorUsername}`)
        }
      } catch {
        /* cron / non-Next contexts */
      }
      console.log(
        `[newsroom] auto-published ${newsId} (confidence=${factCheck.confidenceScore}, retry=${rewriteAttempt})`
      )
      await recordStoryInLibrary(db, input, {
        newsId,
        title: rewritten.title,
        citySlug: doc.citySlug,
      })
      return { outcome: 'published', lowConfidence, newsId }
    }

    const draftPayload = {
      ...doc,
      rewriteAttempt,
      autoReprocessAt: Date.now(),
      ...(options.reprocessDraftId
        ? {}
        : { autoReprocessCount: 0 }),
    }

    if (options.reprocessDraftId) {
      const draftRef = db.collection(Collections.NEWS_DRAFTS).doc(options.reprocessDraftId)
      const prev = await draftRef.get()
      const prevCount = Number(prev.data()?.autoReprocessCount ?? 0)
      await draftRef.set(
        {
          ...draftPayload,
          createdAt: prev.data()?.createdAt ?? now,
          autoReprocessCount: prevCount + 1,
          updatedAt: now,
          needsAdminReview: true,
        },
        { merge: true }
      )
      await recordStoryInLibrary(db, input, {
        newsId: options.reprocessDraftId,
        title: rewritten.title,
        citySlug: doc.citySlug,
      })
      return { outcome: 'created', lowConfidence, newsId: options.reprocessDraftId }
    }

    const draftRef = await db.collection(Collections.NEWS_DRAFTS).add(draftPayload)
    await recordStoryInLibrary(db, input, {
      newsId: draftRef.id,
      title: rewritten.title,
      citySlug: doc.citySlug,
    })
    return { outcome: 'created', lowConfidence, newsId: draftRef.id }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    // Duplikat veya İngilizce içerik skip → sessizce atla, hata değil
    if (msg.includes('AI duplikat tespit etti') || msg.includes('yayın atlandı')) {
      console.log(`[newsroom/pipeline] skipped: ${msg}`)
      return { outcome: 'skipped', skipReason: 'ai_duplicate' }
    }
    console.error('[newsroom/pipeline] failed:', input.sourceUrl, error)
    return { outcome: 'failed' }
  }
}
