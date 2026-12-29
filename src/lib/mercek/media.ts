/** MERCEK stüdyosu: senaryodan, Kurgu düzenleyicisinde açılan bir proje kurar. İstenen her görüntü çizelgede yerini alır; olmayanlar boş kutudur. Paylaşım ya da dışa aktarma başlatmaz. */
import 'server-only'
import { getAdminStorage } from '@/lib/firebase/admin'
import { addAssets, addKnownAssets, addVoiceWav, createEditProject, getEditProject, updateEditProject } from '@/lib/edit/editStore'
import { MAX_ASSETS, MAX_CLIPS, MAX_TEXTS, maxTotalMs, newItemId, timeline, tooLongText, type Aspect, type EditAsset, type EditProject, type VideoClip } from '@/lib/edit/editProject'
import { fillSlot, findSlot, type ClipSlot } from '@/lib/edit/slots'
import { classifySensitivity } from '@/lib/social/sensitiveNews'
import { renderCard, type Card } from './cards'
import { contentType, LABEL_TEXT } from './config'
import { getContent, type ContentRow } from './contents'
import { privateFile } from './documents'
import { clipEffect, EDIT_VERSION, joinCuts, lookOf, soundtrack, type Cut, type EditMode } from './editPlan'
import { eventsOf, sourcesOf } from './file'
import { pieces, shotsOf, slotTimes, timeScenes, type Scene } from './shots'
import { cpsOf, paragraphs, spoken, splitCues, timeCues, timeStoryCues, type Cue } from './speech'
import { audit, fail, rows, sha, sql } from './store'
import { bestMatch, sourceTitle } from './text'

const BUCKET = process.env.FIREBASE_STORAGE_BUCKET ?? `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`

/** Seslendirme bu sürüme aitse gerçek süre, değilse ölçülmüş hızdan tahmin. */
export function durationMs(c: ContentRow): { ms: number; measured: boolean; marks?: number[] } {
  if (c.voice && c.voice.revision === c.revision) return { ms: Math.round(c.voice.seconds * 1000), measured: true, ...(c.voice.marks ? { marks: c.voice.marks } : {}) }
  return { ms: Math.round((spoken(c.body).length / (c.meta.cps ?? cpsOf(null, 1))) * 1000), measured: false }
}
export function cuesFor(c: ContentRow, limit = Infinity): Cue[] {
  let max = 74
  let parts = splitCues(c.body, max)
  while (parts.length > limit && max < 290) parts = splitCues(c.body, (max += 12))
  const { ms, marks } = durationMs(c)
  const paras = paragraphs(c.body)
  return marks?.length === paras.length ? timeStoryCues(paras, marks, ms, max) : timeCues(parts, ms)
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

/** Video 3 dakikayı geçince dikey ya da kare açılamaz: 16:9 kurulur. */
export const aspectOf = (c: Pick<ContentRow, 'type' | 'meta'>, ms: number): Aspect => {
  const wanted = (c.meta.aspect ?? '9:16') as Aspect
  return ms > maxTotalMs(wanted) ? '16:9' : wanted
}
export const tooLong = (c: Pick<ContentRow, 'type' | 'meta'>, ms: number): string | null => {
  const a = aspectOf(c, ms)
  return ms > maxTotalMs(a) ? `${tooLongText(a)}. Metni kısaltın ya da ses dosyası ve altyazıyı indirip kullanın.` : null
}

/** Üretim engeli: onay bu projenin kurulduğu metin sürümüne ait olmalı. Stüdyo onaysız açılır, video onaysız üretilmez. */
export async function renderBlock(m: NonNullable<EditProject['mercek']>): Promise<string | null> {
  const c = await getContent(m.contentId)
  if (c.revision !== m.revision) return 'Senaryo bu projeden sonra değişti. MERCEK’ten yeni projeyi açın.'
  return ['APPROVED', 'PUBLISHED'].includes(c.state) ? null : 'Video üretilmeden önce kontroller işaretlenip metin onaylanmalı.'
}

/** Aynı görüntü isteği, metin yeniden seslendirilince de aynı anahtarı alır; yerleştirilen görüntü böylece yeni projeye taşınır. */
function slotKeys(): (add: string) => string {
  const n = new Map<string, number>()
  return (add) => { const k = (n.get(add) ?? 0) + 1; n.set(add, k); return sha(`${add}#${k}`).slice(0, 12) }
}
/** Siyah tek nokta: boş yerin tuttuğu kare. Boş yer varken video üretilmediği için hiçbir videoya girmez. */
const EMPTY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==', 'base64')

export async function storeImage(uid: string, projectId: string, png: Buffer, name: string): Promise<string> {
  const file = getAdminStorage().bucket(BUCKET).file(`news-images/${uid}/edit/${projectId}/${name}-${sha(png).slice(0, 16)}.png`)
  await file.save(png, { resumable: false, metadata: { contentType: 'image/png', cacheControl: 'public, max-age=86400' } })
  await file.makePublic()
  return `https://storage.googleapis.com/${BUCKET}/${file.name}`
}

/** Önceki projede yerleştirilen görüntüler (ayarlarıyla) ve elle eklenen yazılar yeni çizelgeye geçer. */
function carry(clips: VideoClip[], old: EditProject, assets: EditAsset[]): VideoClip[] {
  const same = (id: string) => { const a = old.assets.find((x) => x.id === id); return a && a.source !== 'slot' ? assets.find((x) => x.url === a.url) : undefined }
  return clips.filter((c, i) => c.slot && c.slot.key !== clips[i - 1]?.slot?.key).reduce((list, c) => {
    const g = findSlot(old.clips, c.slot!.key)
    const was = g ? old.clips[g.from]! : null
    const a = was ? same(was.assetId) : undefined
    if (!was || !a) return list
    const { crop, rotate, flipH, scale, posX, posY, fit, brightness, contrast, saturation, filter, volume, mute } = was
    return fillSlot(list, c.slot!.key, a, was.inMs).map((x) => (x.slot?.key === c.slot!.key ? { ...x, crop, rotate, flipH, scale, posX, posY, fit, brightness, contrast, saturation, filter, volume, mute } : x))
  }, clips)
}

/** `from`: kullanıcının açık projesi; oraya eklediği fotoğraf ve videolar yeni projenin medyasına da girer. */
export async function toMediaStudio(c: ContentRow, uid: string, from?: string): Promise<{ projectId: string }> {
  const made = await buildProject(c, uid)
  if (!from || from === made.projectId) return made
  const src = await getEditProject(from)
  const next = src && src.createdBy === uid ? await getEditProject(made.projectId) : null
  const own = next ? src!.assets.filter((a) => a.kind !== 'audio' && a.source !== 'slot').slice(0, Math.max(0, MAX_ASSETS - next.assets.length - 30)) : []
  if (own.length) await addKnownAssets(uid, made.projectId, own, Date.now())
  return made
}
async function buildProject(c: ContentRow, uid: string): Promise<{ projectId: string }> {
  if (contentType(c.type)?.group !== 'VIDEO') throw fail('NOT_VIDEO', 409, 'Stüdyoda yalnız video senaryoları açılır.')
  const total = durationMs(c).ms
  const long = tooLong(c, total)
  if (long) throw fail('TOO_LONG', 409, long)
  const now = Date.now()
  const need = <T,>(r: { ok: true; value: T } | { ok: false; status: number; message: string }): T => { if (!r.ok) throw fail('MEDIA_STUDIO', r.status, r.message); return r.value }
  const wanted = projectKey(c)
  const old = c.project_id ? await getEditProject(c.project_id) : null
  if (old && c.project_id === wanted) return { projectId: wanted }
  const aspect = aspectOf(c, total)
  const project = need(await createEditProject(uid, { id: wanted, title: c.title.slice(0, 140), aspect }, now, { contentId: c.id, researchId: c.research_id, revision: c.revision }))
  if (project.clips.length) return link(c, wanted, uid)

  const [src, events] = await Promise.all([sourcesOf(c.research_id), eventsOf(c.research_id)])
  const used = src.filter((s) => c.meta.sources?.includes(s.id))
  const quotes = used.filter((s) => s.quote && ['QUOTE_OK', 'CONFIRMED'].includes(s.verification))
  const dated = events.filter((e) => e.source_id).slice(0, 12)
  // Medya kutusuna hazır gelenler: NaHaber'in kendi haber görselleri (başka sitelerinki yayın hakkı ister) ve kapak.
  for (const s of used.filter((x) => x.location.startsWith('haber:')).slice(0, 3)) await addAssets(uid, wanted, { kind: 'news', newsId: s.location.slice(6) }, now)
  const store = (png: Buffer, name: string) => storeImage(uid, wanted, png, name)
  const cardAsset = async (card: Card, name: string): Promise<string> => need(await addAssets(uid, wanted, { kind: 'upload', type: 'image', url: await store(await renderCard(card, aspect), 'mercek'), name }, now)).added[0]!.id
  await cardAsset({ kind: 'COVER', label: LABEL_TEXT[c.label], title: c.meta.coverText || c.title }, COVER_NAME)
  const emptyUrl = await store(EMPTY_PNG, 'bos')
  // Önceki projede seçilen müzik ve dosyası da taşınır.
  const tunes = old?.mercek ? old.audio.filter((a) => a.kind === 'music') : []
  const tuneFile = (id: string | null) => old?.assets.find((a) => a.id === id)
  const known = need(await addKnownAssets(uid, wanted, [
    { kind: 'image' as const, source: 'slot' as const, url: emptyUrl, name: 'Boş yer', durationMs: null },
    ...(c.meta.media ?? []),
    ...tunes.flatMap((t) => tuneFile(t.assetId) ?? []),
    ...(old?.mercek ? old.assets.filter((a) => a.kind !== 'audio' && a.source !== 'slot' && a.name !== COVER_NAME) : []),
  ].slice(0, MAX_ASSETS - 30), now)).assets
  const empty = known.find((a) => a.url === emptyUrl)!
  const pool = new Map((c.meta.media ?? []).map((m) => [m.id, known.find((a) => a.url === m.url)]))
  const scenes: Scene[] = c.meta.scenes?.length ? c.meta.scenes : [{ part: 'HOOK', text: c.body, shots: [] }]
  const mode = editMode(c)
  const timed = timeScenes(scenes.map((s) => (shotsOf(s).length ? s : { ...s, shots: [{ kind: 'PHOTO', add: `Bu bölüm için bir görüntü: ${s.text.slice(0, 80)}`, find: '', source: null, at: '' }] })), total + 400, durationMs(c).marks).map((t) => ({ ...t, look: lookOf(t.scene, mode) }))
  const cuts: Array<Cut & { slot: ClipSlot }> = []
  const placed: Array<{ key: string; asset: EditAsset }> = []
  const keyFor = slotKeys()
  const shown = new Set<string>()
  let shownTimeline = false
  for (const t of timed) {
    const times = slotTimes(t)
    for (const [i, x] of t.shots.entries()) {
      const slot = (n = 0): ClipSlot => ({ key: keyFor(n ? `${x.add} (${n + 1})` : x.add), kind: x.kind, add: x.add.slice(0, 300), find: x.find.slice(0, 400), source: src.find((s) => s.id === x.source)?.name?.slice(0, 160) || null, part: (t.scene.title || t.scene.text.slice(0, 60)).slice(0, 160) })
      const still = x.kind !== 'VIDEO'
      const cut = (assetId: string, ms: number, s: ClipSlot, first: boolean): void => {
        for (const [k, part] of pieces(ms, IMAGE_MAX_MS).entries()) cuts.push({ assetId, ms: part, slot: s, transition: !cuts.length || k ? 'none' : first ? t.look.transition : mode.auto ? 'fade' : 'none', effect: clipEffect(t.look, mode, { kind: x.kind, still, first: first && !k }) })
      }
      const mine = x.media ? pool.get(x.media) : undefined
      if (!mine && x.kind === 'TIMELINE' && dated.length >= 2 && !shownTimeline) {
        shownTimeline = true
        const show = dated.slice(0, 4)
        for (let k = 0; k < show.length; k++) cut(await cardAsset({ kind: 'TIMELINE', active: k, events: show.map((e) => ({ date: e.date_text, title: e.title.slice(0, 110) })) }, `Kronoloji ${k + 1}`), times[i]! / show.length, slot(k), !i && !k)
        continue
      }
      const q = !mine && x.kind === 'DOCUMENT' ? bestMatch(t.scene.text, quotes.filter((z) => !shown.has(z.id)), (z) => z.quote) : undefined
      if (q) { shown.add(q.id); cut(await cardAsset({ kind: 'QUOTE', quote: q.quote.slice(0, 260), source: sourceTitle(q.name).slice(0, 90) }, 'Alıntı'), times[i]!, slot(), !i); continue }
      const s = slot()
      cut(empty.id, times[i]!, s, !i)
      if (mine) placed.push({ key: s.key, asset: mine })
    }
  }
  let clips = joinCuts(cuts) as unknown as VideoClip[]
  for (const x of placed) clips = fillSlot(clips, x.key, x.asset)
  if (old?.mercek) clips = carry(clips, old, known)
  if (clips.length > MAX_CLIPS) throw fail('TOO_MANY_CLIPS', 409, `Bu düzen ${clips.length} klip tutuyor; Kurgu en çok ${MAX_CLIPS} klip alır. Çok kısa videoları daha uzunlarıyla değiştirin.`)
  // Müzik yeni sürenin tamamına yayılır; geçiş sesleri yeni kesmelere göre yeniden kurulur.
  const music = tunes.flatMap((t) => { const a = t.assetId ? known.find((x) => x.url === tuneFile(t.assetId)?.url) : null; return t.assetId && !a ? [] : [{ ...t, assetId: a?.id ?? null }] })
  const k = music.length ? (total + 400) / (timeline(old!.clips).total || 1) : 1
  let audio = [...soundtrack(timed).filter((a) => !music.length || a.kind !== 'music'), ...music.map((a) => ({ ...a, startMs: Math.round(a.startMs * k), endMs: a.endMs === null ? null : Math.round(a.endMs * k) }))]
  if (c.voice && c.voice.revision === c.revision) {
    const [wav] = await privateFile(c.voice.path).download()
    audio = [...need(await addVoiceWav(uid, wanted, { wav, text: spoken(c.body), key: c.voice.path, startMs: 0, guard: null }, now)).audio.filter((a) => a.kind === 'voice'), ...audio]
  }
  // Elle eklenen yazılar yeni süreye oranla taşınır; altyazı yeni metinden baştan yazılır.
  const was = old?.mercek ? timeline(old.clips).total : 0
  const own = was && old ? old.texts.filter((x) => x.style !== 'altyazi' && !SCREEN_ID.test(x.id)).map((x) => { const k = (total + 400) / was; return { ...x, startMs: Math.round(x.startMs * k), endMs: Math.max(Math.round(x.startMs * k) + 300, Math.round(x.endMs * k)) } }) : []
  // Bölümün ekran metni: bölüm başında görünür; metin değişince yeni projede yeniden yazılır.
  const screen = timed.flatMap((t, i) => (t.scene.screen ? [{ id: `ekran${String(i).padStart(3, '0')}`, text: t.scene.screen.slice(0, 160), startMs: t.startMs, endMs: Math.max(t.startMs + 300, Math.min(t.endMs, t.startMs + SCREEN_MS)), style: 'altbant', x: 0.5, y: aspect === '9:16' ? 0.6 : 0.7, size: 48, color: '#FFFFFF' }] : [])).slice(0, Math.max(0, MAX_TEXTS - 1 - own.length))
  const room = MAX_TEXTS - 1 - own.length - screen.length
  const texts = [...cuesFor(c, room).slice(0, room).map((q) => ({ id: newItemId(), text: q.text.slice(0, 300), startMs: q.startMs, endMs: Math.max(q.startMs + 300, q.endMs), style: 'altyazi', x: 0.5, y: aspect === '9:16' ? 0.72 : 0.84, size: 56, color: '#FFFFFF' })), ...screen, ...own]
  need(await updateEditProject(uid, wanted, { clips, texts, audio, caption: `${c.meta.socialCaption ?? ''}\n\nNaHaber MERCEK | ${LABEL_TEXT[c.label]}`.trim() }, now))
  return link(c, wanted, uid)
}
const COVER_NAME = 'Kapak'
/** Ekran metni kayıtlarının kimliği: yeni projeye taşınırken iki kez yazılmaz. */
const SCREEN_ID = /^ekran\d{3}$/
const SCREEN_MS = 4_500
/** Bundan kısa video görüntü olarak kabul edilmez. */
export const MIN_VIDEO_MS = 1000
/** Kurgu'da tek görsel klibi en çok 60 sn sürer. */
const IMAGE_MAX_MS = 59_000
async function link(c: ContentRow, projectId: string, uid: string) {
  await rows(sql`UPDATE mercek_contents SET project_id = ${projectId}, updated_at = now() WHERE id = ${c.id}`)
  await audit({ actor: uid, action: 'content.media', type: 'content', id: c.id, researchId: c.research_id, detail: { projectId } })
  return { projectId }
}
