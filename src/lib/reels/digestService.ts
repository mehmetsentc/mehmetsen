import 'server-only'
import { isPublicSiteClosed } from '@/lib/siteMode'

/**
 * REELS-4 — «Günün Öne Çıkanları»: 2–7 published stories in one reel.
 * The AI editor writes a short spoken summary per story (digestNarration); one presenter (or the style's
 * presenter per story) reads them; renderDigest builds the video, which is stored
 * at videos/reels/digest_<id>.mp4 with a reelDigests/<id> record for sharing.
 */
import { createHash } from 'node:crypto'
import { SPORT_DIGEST_TITLES } from './digestTitles'
import { promises as fs } from 'node:fs'
import { getAdminFirestore, getAdminStorage } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { storyCue } from './digestNarration'
import { DEVELOPMENT_MAX, DEVELOPMENT_TITLE, developmentLabel, developmentLine, type DevelopmentPlan, type DevelopmentSegment } from './developmentStory'
import { parseDevelopment, ruleDevelopment, developmentPrompt, type DevelopmentStory } from './developmentWriter'
import { digestCoverVariant, digestLibraryMusic, saveDigestCover } from './digestExtras'
import { parsePersonas, personaFor } from './personas'
import { isReelMusic, isReelOutro, type ReelMusic, type ReelOutro } from './reelOptions'
import { loadPresenterPhoto, planReel, reelSourceFromDoc, reelsEnabled, resolveReelMedia } from './reelService'
import { DIGEST_TRANSITIONS, renderDigest, type DigestItem, type DigestTransition } from './renderDigest'
import type { VideoSignature } from './reelTheme'
import { readSameVoice, synthesizeReelVoiceEx } from './voice'
import { getReelVoiceSettings } from './voiceSettings'
import { accountMarkMeta } from '@/lib/social/accountMarkRules'
import { DEFAULT_SHARE_TAGS } from '@/lib/social/defaultTags'

const BUCKET =
  process.env.FIREBASE_STORAGE_BUCKET ?? `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`
export const DIGEST_COLLECTION = 'reelDigests'
export const DIGEST_TITLES = ['Günün Öne Çıkanları', 'Sabah Bülteni', 'Akşam Bülteni', 'Haftanın Özeti', "Çanakkale'de Bugün", ...SPORT_DIGEST_TITLES]

export type DigestOptions = {
  newsIds: string[]
  title?: string | null
  intro?: string | null
  transition?: string | null
  outro?: string | null
  /** Hazır müziğin adı ya da Müzik deposundaki parçanın kimliği (mu…) */
  music?: string | null
  /** Kapak görünümü (manset, panel, bulten, foto) ya da «yok» */
  cover?: string | null
  personaMode?: 'single' | 'perStyle'
  personaId?: string | null
  /** İmza: NaHaber (varsayılan) · imzasız · özel ad / @kullanıcı */
  signature?: VideoSignature | null
  /** GELİŞME HABERİ: seçilen haberler tek olayın gelişmeleri olarak saat saat anlatılır */
  development?: boolean
  /** Editörün onayladığı gelişme metni; verilmezse üretim sırasında yazılır */
  segments?: DevelopmentSegment[] | null
  actorUid: string
}

export type DigestRecord = {
  id: string
  newsIds: string[]
  title: string
  url: string
  caption: string
  seconds: number
  createdAt: number
  by: string
  lines: string[]
  /** Instagram kapağı; eski kayıtlarda ve kapaksız üretimde yoktur */
  coverUrl?: string
  /** 'skor' = Skor bölümünden üretilen toplu skor videosu (haber yok) */
  kind?: 'skor'
}

export function digestCaption(title: string, dateLabel: string, headlines: string[], sig?: VideoSignature | null, times?: string[]): string {
  const list = [`${title} · ${dateLabel}`, headlines.map((h, i) => `${times?.[i] ? `${times[i]} ·` : `${i + 1}.`} ${h}`).join('\n')]
  if (!isPublicSiteClosed() && (!sig || sig.mode === 'nahaber')) return [...list, 'Haberlerin tamamı: https://www.nahaber.com', '#haber #NaHaber #gündem'].join('\n\n')
  const by = sig?.mode === 'custom' ? [sig.name?.trim(), sig.handle?.trim() ? `@${sig.handle.trim().replace(/^@/, '')}` : ''].filter(Boolean).join(' · ') : ''
  return [...list, by, isPublicSiteClosed() ? DEFAULT_SHARE_TAGS.join(' ') : '#haber #gündem'].filter(Boolean).join('\n\n')
}

/** İstekten gelen imza (bilinmeyen değer → NaHaber). */
export function parseVideoSignature(v: unknown): VideoSignature {
  if (!v || typeof v !== 'object') return { mode: 'nahaber' }
  const o = v as Record<string, unknown>
  if (o.mode === 'none') return { mode: 'none' }
  if (o.mode === 'custom') {
    const name = typeof o.name === 'string' ? o.name.replace(/\s+/g, ' ').trim().slice(0, 40) : ''
    const handle = typeof o.handle === 'string' ? o.handle.trim().replace(/^@/, '').replace(/[^\w.]/g, '').slice(0, 30) : ''
    return name || handle ? { mode: 'custom', ...(name ? { name } : {}), ...(handle ? { handle } : {}) } : { mode: 'none' }
  }
  return { mode: 'nahaber' }
}

/** Seçilen yayındaki haberler, seçim sırasıyla. */
async function loadDigestSources(newsIds: string[], max: number) {
  const ids = [...new Set(newsIds)].filter((x) => /^[A-Za-z0-9_-]{4,128}$/.test(x))
  if (ids.length < 2 || ids.length > max) throw new Error(`reels: 2–${max} haber seçin`)
  const db = getAdminFirestore()
  const snaps = await db.getAll(...ids.map((id) => db.collection(Collections.NEWS).doc(id)))
  const policy = { alwaysUseMedia: (await getReelVoiceSettings()).alwaysUseMedia !== false }
  const times: Array<number | null> = []
  const sources = snaps.map((s, i) => {
    if (!s.exists) throw new Error(`reels: haber bulunamadı (${ids[i]})`)
    const d = s.data() as Record<string, unknown>
    if (d.status !== 'published') throw new Error(`reels: haber yayında değil (${ids[i]})`)
    times.push(typeof d.sourcePublishedAt === 'number' ? d.sourcePublishedAt : null)
    return reelSourceFromDoc(d, policy)
  })
  return { ids, db, sources, times }
}

/**
 * GELİŞME HABERİ metni: bütün bölümler tek çağrıda yazılır ki biri öbürünü tekrar etmesin. Yapay zekâ yanıt vermezse
 * ya da yanıtı denetimden geçmezse haberlerin kendi özetleri kullanılır (`source: 'rules'`; ekranda söylenir).
 */
async function planDevelopments({ ids, sources, times }: Pick<Awaited<ReturnType<typeof loadDigestSources>>, 'ids' | 'sources' | 'times'>): Promise<DevelopmentPlan> {
  const stories: DevelopmentStory[] = sources.map((s, i) => ({ newsId: ids[i]!, title: s.headline, summary: s.summary, body: s.body ?? '', sourceAt: times[i] ?? null }))
  const { reelsEditorLlm } = await import('./directorLlm')
  const llm = reelsEditorLlm()
  if (llm) {
    try {
      const { system, user } = developmentPrompt(stories)
      const plan = parseDevelopment(await llm(system, user), stories)
      if (plan) return plan
      console.warn('[reels] gelişme metni denetimden geçmedi')
    } catch (err) {
      console.warn('[reels] gelişme metni yazılamadı:', err instanceof Error ? err.message.slice(0, 160) : err)
    }
  }
  return ruleDevelopment(stories)
}

/** Stüdyodaki «Gelişme metnini hazırla»: yalnız metin; ses ve video üretilmez. */
export async function writeDevelopments(newsIds: string[]): Promise<DevelopmentPlan> {
  return planDevelopments(await loadDigestSources(newsIds, DEVELOPMENT_MAX))
}

export async function buildDigest(o: DigestOptions): Promise<DigestRecord> {
  if (!reelsEnabled()) throw new Error('reels: SOCIAL_REELS_ENABLED=false')
  const loaded = await loadDigestSources(o.newsIds, o.development ? DEVELOPMENT_MAX : 7)
  const { ids, db, sources } = loaded
  const settings = await getReelVoiceSettings()
  const personas = parsePersonas(settings.personas)
  const dateLabel = new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' })
  const single = !!o.development || o.personaMode !== 'perStyle'
  const anchor = personaFor(personas, 'haber', o.personaId)

  // seslendirmeden önce denetlenir: silinmiş müzik için ses kotası harcanmaz
  const lib = await digestLibraryMusic(o.music, 'gundem', ids[0]!)

  const items: DigestItem[] = []
  const lines: string[] = []
  const tmps: string[] = []
  try {
    const approved = o.development && o.segments?.length ? ids.map((id) => o.segments!.find((s) => s.newsId === id)) : []
    const written = !o.development ? null : approved.length && approved.every(Boolean) ? { title: '', segments: approved as DevelopmentSegment[] } : await planDevelopments(loaded)
    const segs = written?.segments ?? null
    const title = (o.title?.trim() || written?.title || (segs ? DEVELOPMENT_TITLE : 'Günün Öne Çıkanları')).slice(0, 40)
    // metinler birlikte yazılır (sıra korunur); sesler kota için sırayla üretilir
    const plans = await Promise.all(sources.map((src, i) => planReel(src, { digest: true, ...(segs ? { voiceText: segs[i]!.text } : {}), ...(single ? { personaId: anchor.id } : {}) })))
    const sig = o.signature ?? { mode: 'nahaber' as const }
    const sigName = sig.mode === 'custom' ? sig.name?.trim() || null : null
    // gelişme başlığı özel ad taşır («ABD-İran …»): küçük harfe çevrilmez
    const introText = segs ? `${sigName ? `${sigName}. ` : ''}${title}.` : sig.mode === 'nahaber' ? `NaHaber'de ${title.toLocaleLowerCase('tr-TR')}.` : sigName ? `${sigName}. ${title}.` : `${title}.`
    const outroText = sig.mode === 'nahaber' && !isPublicSiteClosed() ? "Haberlerin tamamı nahaber.com'da." : 'Takipte kalın.'
    const parts = sources.map((_, i) => {
      const plan = plans[i]!
      const p = single ? anchor : plan.persona
      return { text: segs ? developmentLine(segs, i) : `${storyCue(i, sources.length)} ${plan.voiceText}`, timeoutMs: 90_000, choice: {
        // editörün gördüğü gelişme metni aynen okunur
        ...(segs ? { exact: true } : {}),
        voice: single ? p.voice : plan.voice,
        fallbackVoice: plan.fallbackVoice,
        rate: 1.0,
        mood: plan.mood ?? 'lively',
        tuning: single ? null : plan.tuning,
        gemini: settings.geminiEnabled && p.useGemini ? { style: p.geminiStyle, voice: p.geminiVoice, budgetUsd: settings.geminiMonthlyUsd ?? 10 } : null,
      } }
    })
    const ends = [introText, outroText].map((text) => ({ text, timeoutMs: 20_000, choice: { voice: anchor.voice, rate: 1.0 } }))
    // tek sunuculu bültende limit ortada biterse bütün bülten aynı yedek sesle okunur
    const voices: Buffer[] = single ? (await readSameVoice([...parts, ...ends])).map((x) => x.wav) : []
    if (!single) for (const p of [...parts, ...ends]) voices.push((await synthesizeReelVoiceEx(p.text, AbortSignal.timeout(p.timeoutMs), p.choice)).wav)
    for (let i = 0; i < sources.length; i++) {
      const src = sources[i]!
      const plan = plans[i]!
      const text = parts[i]!.text
      // bülten sahnesi fotoğrafla çizilir: fotoğrafı olan haberin videosu indirilmez
      const { media, tmp } = await resolveReelMedia(src.imageUrl ? { ...src, videoUrl: null } : src, `${ids[i]}-d`)
      if (tmp) tmps.push(tmp)
      items.push({ headline: src.headline, category: src.category, style: plan.style, place: src.place, media, voiceWav: voices[i]!, text, ...(segs ? { time: developmentLabel(segs, i) } : {}) })
      lines.push(text)
    }
    const r = await renderDigest({
      title,
      dateLabel,
      ...(segs ? { unit: 'GELİŞME' } : {}),
      items,
      introVoiceWav: voices[sources.length]!,
      outroVoiceWav: voices[sources.length + 1]!,
      signature: sig,
      // açılış logosu yok: toplu video da başlık listesiyle başlar (logo yalnız kapanışta)
      intro: 'list',
      transition: DIGEST_TRANSITIONS.includes(o.transition as DigestTransition) ? (o.transition as DigestTransition) : 'fade',
      outro: isReelOutro(o.outro) ? (o.outro as ReelOutro) : 'mini',
      music: isReelMusic(o.music) ? (o.music as ReelMusic) : 'modern',
      ...(lib ? { musicFile: lib.file, musicVolume: lib.volume } : {}),
      presenter: single && anchor.showCard ? { name: anchor.name, title: anchor.title, photo: await loadPresenterPhoto(anchor.photoUrl) } : null,
    })
    const id = createHash('sha1').update(`${ids.join(',')}|${Date.now()}`).digest('hex').slice(0, 20)
    const file = getAdminStorage().bucket(BUCKET).file(`videos/reels/digest_${id}.mp4`)
    await file.save(r.mp4, { resumable: false, metadata: { contentType: 'video/mp4', cacheControl: 'public, max-age=86400', ...(sig.mode === 'nahaber' ? { metadata: accountMarkMeta('dikey') } : {}) } })
    await file.makePublic()
    const lead = items.find((x) => x.media.kind === 'image')?.media
    const coverUrl = await saveDigestCover(id, { headline: title, category: dateLabel, image: lead?.kind === 'image' ? lead.data : null, variant: digestCoverVariant(o.cover), signature: sig })
    const rec: DigestRecord = {
      id,
      newsIds: ids,
      title,
      url: `https://storage.googleapis.com/${BUCKET}/videos/reels/digest_${id}.mp4`,
      caption: digestCaption(title, dateLabel, sources.map((s) => s.headline), sig, segs?.map((_, i) => developmentLabel(segs, i))),
      seconds: r.seconds,
      createdAt: Date.now(),
      by: o.actorUid,
      lines,
      ...(coverUrl ? { coverUrl } : {}),
    }
    await db.collection(DIGEST_COLLECTION).doc(id).set(rec)
    return rec
  } finally {
    for (const t of tmps) await fs.rm(t, { force: true }).catch(() => {})
  }
}

export async function getDigest(id: string): Promise<DigestRecord | null> {
  if (!/^[a-f0-9]{8,40}$/.test(id)) return null
  const s = await getAdminFirestore().collection(DIGEST_COLLECTION).doc(id).get()
  return s.exists ? (s.data() as DigestRecord) : null
}

/** Kaydedilenler'den silme: video, kapak ve kayıt. Haberlere ve sosyal medyadaki paylaşımlara dokunmaz. */
export async function deleteDigest(id: string): Promise<boolean> {
  if (!(await getDigest(id))) return false
  const bucket = getAdminStorage().bucket(BUCKET)
  for (const ext of ['mp4', 'jpg']) await bucket.file(`videos/reels/digest_${id}.${ext}`).delete({ ignoreNotFound: true }).catch(() => undefined)
  await getAdminFirestore().collection(DIGEST_COLLECTION).doc(id).delete()
  return true
}

export async function listDigests(limit = 10): Promise<DigestRecord[]> {
  const s = await getAdminFirestore().collection(DIGEST_COLLECTION).orderBy('createdAt', 'desc').limit(limit).get()
  return s.docs.map((d) => d.data() as DigestRecord)
}
