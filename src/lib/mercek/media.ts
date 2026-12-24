/** Media Studio köprüsü: onaylı senaryodan, mevcut Kurgu düzenleyicisinde açılan bir proje kurar. Paylaşım ya da dışa aktarma başlatmaz. */
import 'server-only'
import { getAdminStorage } from '@/lib/firebase/admin'
import { addAssets, addKnownAssets, addVoiceWav, createEditProject, updateEditProject } from '@/lib/edit/editStore'
import { MAX_CLIPS, MAX_TEXTS, maxTotalMs, newItemId, tooLongText, type Aspect, type Transition } from '@/lib/edit/editProject'
import { classifySensitivity } from '@/lib/social/sensitiveNews'
import { renderCard, type Card } from './cards'
import { contentType, LABEL_TEXT } from './config'
import type { ContentRow } from './contents'
import { privateFile } from './documents'
import { clipEffect, EDIT_VERSION, joinCuts, lookOf, overlapOf, soundtrack, type Cut, type EditMode } from './editPlan'
import { eventsOf, sourcesOf } from './file'
import { pieces, placements, shotsOf, timeScenes, type Scene } from './shots'
import { cpsOf, spoken, splitCues, timeCues, type Cue } from './speech'
import { audit, fail, rows, sha, sql } from './store'
import { bestMatch } from './text'

const BUCKET = process.env.FIREBASE_STORAGE_BUCKET ?? `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`

/** Seslendirme bu sürüme aitse gerçek süre, değilse ölçülmüş hızdan tahmin. */
export function durationMs(c: ContentRow): { ms: number; measured: boolean } {
  if (c.voice && c.voice.revision === c.revision) return { ms: Math.round(c.voice.seconds * 1000), measured: true }
  return { ms: Math.round((spoken(c.body).length / (c.meta.cps ?? cpsOf(null, 1))) * 1000), measured: false }
}
export function cuesFor(c: ContentRow, limit = Infinity): Cue[] {
  let max = 74
  let parts = splitCues(c.body, max)
  while (parts.length > limit && max < 290) parts = splitCues(c.body, (max += 12))
  return timeCues(parts, durationMs(c).ms)
}

/** Ağır konu: sosyal videolardaki sınıflandırma. Metnin tamamına bakılır, yalnız başına değil. */
export function graveReason(c: ContentRow): string | null {
  // Sınıflandırma ilk 2000 karakteri okur; parçalar örtüşür ki sınırdaki söz öbeği bölünmesin.
  for (let i = 0; i === 0 || i < c.body.length; i += 1_800) {
    const s = classifySensitivity({ title: c.title, summary: c.spot, body: c.body.slice(i, i + 2_000).replace(i ? /^\S*\s/ : /^/, '') })
    if (s.level >= 2) return s.reasons.join(', ')
  }
  return null
}
export const editMode = (c: ContentRow): EditMode => ({ auto: c.meta.autoEdit !== false, grave: !!graveReason(c) })

/** Metin sürümü, ses, kurgu seçimleri ve yerleştirilen görüntüler aynıysa aynı proje açılır; biri değişirse yeni proje kurulur, eskisi durur. */
export function projectKey(c: ContentRow): string {
  const placed = (c.meta.scenes ?? []).map((s) => shotsOf(s).map((x) => x.media ?? '').join(',')).join('|')
  const mode = editMode(c)
  const looks = JSON.stringify((c.meta.scenes ?? []).map((s) => lookOf(s, mode)))
  return `ep${sha(`${c.id}:${c.revision}:${c.voice?.at ?? 0}:${placed}:${EDIT_VERSION}:${c.meta.autoEdit !== false}:${looks}`).slice(0, 16)}`
}

/** Reels dışındaki video 3 dakikayı geçince dikey ya da kare açılamaz: 16:9 kurulur. */
export const aspectOf = (c: Pick<ContentRow, 'type' | 'meta'>, ms: number): Aspect => {
  const wanted = (c.meta.aspect ?? '9:16') as Aspect
  return c.type !== 'REELS' && ms > maxTotalMs(wanted) ? '16:9' : wanted
}
export const tooLong = (c: Pick<ContentRow, 'type' | 'meta'>, ms: number): string | null => {
  const a = aspectOf(c, ms)
  return ms > maxTotalMs(a) ? `${tooLongText(a)}. Metni kısaltın ya da ses dosyası ve altyazıyı indirip kullanın.` : null
}

export async function toMediaStudio(c: ContentRow, uid: string): Promise<{ projectId: string }> {
  if (contentType(c.type)?.group !== 'VIDEO') throw fail('NOT_VIDEO', 409, 'Yalnız video senaryoları Media Studio’ya aktarılır.')
  if (!['APPROVED', 'PUBLISHED'].includes(c.state)) throw fail('NOT_APPROVED', 409, 'Önce editör onayı gerekir.')
  const total = durationMs(c).ms
  const long = tooLong(c, total)
  if (long) throw fail('TOO_LONG', 409, long)
  const now = Date.now()
  const need = <T,>(r: { ok: true; value: T } | { ok: false; status: number; message: string }): T => { if (!r.ok) throw fail('MEDIA_STUDIO', r.status, r.message); return r.value }
  const wanted = projectKey(c)
  if (c.project_id === wanted) return { projectId: wanted }
  const aspect = aspectOf(c, total)
  const project = need(await createEditProject(uid, { id: wanted, title: `MERCEK · ${c.title}`.slice(0, 140), aspect }, now))
  if (project.clips.length) return link(c, wanted, uid)

  const [src, events] = await Promise.all([sourcesOf(c.research_id), eventsOf(c.research_id)])
  const used = src.filter((s) => c.meta.sources?.includes(s.id))
  const quotes = used.filter((s) => s.quote && ['QUOTE_OK', 'CONFIRMED'].includes(s.verification))
  const dated = events.filter((e) => e.source_id).slice(0, 12)
  // Yalnız NaHaber'in kendi haber görselleri alınır; başka sitelerin görselleri yayın hakkı gerektirir.
  const photos: string[] = []
  for (const s of used.filter((x) => x.location.startsWith('haber:')).slice(0, 3)) {
    const r = await addAssets(uid, wanted, { kind: 'news', newsId: s.location.slice(6) }, now)
    if (r.ok) photos.push(...r.value.added.filter((a) => a.kind === 'image').map((a) => a.id))
  }
  const cardAsset = async (card: Card, name: string): Promise<string> => {
    const png = await renderCard(card, aspect)
    const file = getAdminStorage().bucket(BUCKET).file(`news-images/${uid}/edit/${wanted}/mercek-${sha(png).slice(0, 16)}.png`)
    await file.save(png, { resumable: false, metadata: { contentType: 'image/png', cacheControl: 'public, max-age=86400' } })
    await file.makePublic()
    const url = `https://storage.googleapis.com/${BUCKET}/${file.name}`
    return need(await addAssets(uid, wanted, { kind: 'upload', type: 'image', url, name }, now)).added[0]!.id
  }
  const cover = await cardAsset({ kind: 'COVER', label: LABEL_TEXT[c.label], title: c.meta.coverText || c.title }, 'Kapak')
  const has = (s: Scene, kind: string) => shotsOf(s).some((x) => x.kind === kind)
  const scenes: Scene[] = c.meta.scenes?.length ? c.meta.scenes : [{ part: 'HOOK', text: c.body, shots: [] }]
  const pool = new Map((c.meta.media ?? []).map((m) => [m.id, m]))
  const mode = editMode(c)
  const timed = timeScenes(scenes, total + 400).map((t) => ({ ...t, placed: placements(t, pool), look: lookOf(t.scene, mode) }))
  const mine = timed.flatMap((t) => t.placed.map((x) => x.media))
  const assets = mine.length ? need(await addKnownAssets(uid, wanted, mine, now)).assets : []
  const cuts: Cut[] = []
  let photo = 0
  const shown = new Set<string>()
  let shownTimeline = false
  for (const [i, t] of timed.entries()) {
    const s = t.scene
    let first = true
    /** Bölümün ilk klibi bölümün geçişiyle girer; içeride fotoğraflar yumuşak, videolar düz kesmeyle değişir. */
    const push = (assetId: string, ms: number, o: { kind: string; still: boolean; soft?: boolean; mute?: boolean; short?: boolean }) => {
      const transition: Transition = o.short || !cuts.length ? 'none' : first ? t.look.transition : o.soft && mode.auto ? 'fade' : 'none'
      cuts.push({ assetId, ms, transition, effect: clipEffect(t.look, mode, { kind: o.kind, still: o.still, first }), ...(o.mute ? { mute: true } : {}) })
      first = false
    }
    const ms = Math.max(600, t.endMs - t.startMs)
    // Editörün eklediği görüntü her zaman önce gelir. Videonun kendi sesi kapalıdır; Kurgu'da açılabilir.
    if (t.placed.length) {
      for (const x of t.placed) {
        const a = assets.find((y) => y.url === x.media.url)!
        const video = x.media.kind === 'video'
        const long = Math.max(MIN_VIDEO_MS, x.media.durationMs ?? 0)
        // Uzun geçiş videodan da pay ister; çok kısa videoda düz kesme kullanılır.
        const short = video && long < 2_000
        const kind = t.shots[x.shot]!.kind
        for (const [k, part] of pieces(x.ms, video ? long - overlapOf(short ? 'none' : 'fade') : IMAGE_MAX_MS).entries()) push(a.id, part, { kind, still: !video, soft: !video && k === 0, mute: true, short })
      }
      continue
    }
    if (has(s, 'TIMELINE') && dated.length >= 2 && !shownTimeline) {
      shownTimeline = true
      const show = dated.slice(0, 4)
      for (let k = 0; k < show.length; k++) push(await cardAsset({ kind: 'TIMELINE', active: k, events: show.map((e) => ({ date: e.date_text, title: e.title.slice(0, 110) })) }, `Kronoloji ${k + 1}`), ms / show.length, { kind: 'TIMELINE', still: false, soft: true })
      continue
    }
    const q = has(s, 'DOCUMENT') ? bestMatch(s.text, quotes.filter((x) => !shown.has(x.id)), (x) => x.quote) : undefined
    if (q) { shown.add(q.id); push(await cardAsset({ kind: 'QUOTE', quote: q.quote.slice(0, 260), source: q.name.slice(0, 90) }, 'Alıntı'), ms, { kind: 'DOCUMENT', still: false }); continue }
    const still = i > 0 && photos.length ? photos[photo++ % photos.length]! : cover
    for (const part of pieces(ms, IMAGE_MAX_MS)) push(still, part, { kind: still === cover ? 'DOCUMENT' : 'PHOTO', still: still !== cover })
  }
  if (cuts.length > MAX_CLIPS) throw fail('TOO_MANY_CLIPS', 409, `Bu düzen ${cuts.length} klip tutuyor; Kurgu en çok ${MAX_CLIPS} klip alır. Çok kısa videoları daha uzunlarıyla değiştirin.`)
  let audio = soundtrack(timed)
  if (c.voice && c.voice.revision === c.revision) {
    const [wav] = await privateFile(c.voice.path).download()
    audio = [...need(await addVoiceWav(uid, wanted, { wav, text: spoken(c.body), key: c.voice.path, startMs: 0, guard: null }, now)).audio.filter((a) => a.kind === 'voice'), ...audio]
  }
  const texts = cuesFor(c, MAX_TEXTS - 1).slice(0, MAX_TEXTS - 1).map((q) => ({ id: newItemId(), text: q.text.slice(0, 300), startMs: q.startMs, endMs: Math.max(q.startMs + 300, q.endMs), style: 'altyazi', x: 0.5, y: aspect === '9:16' ? 0.72 : 0.84, size: 56, color: '#FFFFFF' }))
  need(await updateEditProject(uid, wanted, { clips: joinCuts(cuts), texts, audio, caption: `${c.meta.socialCaption ?? ''}\n\nNaHaber MERCEK | ${LABEL_TEXT[c.label]}`.trim() }, now))
  return link(c, wanted, uid)
}
/** Bundan kısa video görüntü olarak kabul edilmez. */
export const MIN_VIDEO_MS = 1000
/** Kurgu'da tek görsel klibi en çok 60 sn sürer. */
const IMAGE_MAX_MS = 59_000
async function link(c: ContentRow, projectId: string, uid: string) {
  await rows(sql`UPDATE mercek_contents SET project_id = ${projectId}, updated_at = now() WHERE id = ${c.id}`)
  await audit({ actor: uid, action: 'content.media', type: 'content', id: c.id, researchId: c.research_id, detail: { projectId } })
  return { projectId }
}
