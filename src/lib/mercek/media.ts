/** Media Studio köprüsü: onaylı senaryodan, mevcut Kurgu düzenleyicisinde açılan bir proje kurar. Paylaşım ya da dışa aktarma başlatmaz. */
import 'server-only'
import { getAdminStorage } from '@/lib/firebase/admin'
import { addAssets, addVoiceWav, createEditProject, updateEditProject } from '@/lib/edit/editStore'
import { CUT_MS, MAX_TEXTS, MAX_TOTAL_MS, newItemId, TRANSITION_MS } from '@/lib/edit/editProject'
import { renderCard, type Card } from './cards'
import { contentType, LABEL_TEXT } from './config'
import type { ContentRow } from './contents'
import { privateFile } from './documents'
import { eventsOf, sourcesOf } from './file'
import { shotsOf, type Scene } from './shots'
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

export async function toMediaStudio(c: ContentRow, uid: string): Promise<{ projectId: string }> {
  if (contentType(c.type)?.group !== 'VIDEO') throw fail('NOT_VIDEO', 409, 'Yalnız video senaryoları Media Studio’ya aktarılır.')
  if (!['APPROVED', 'PUBLISHED'].includes(c.state)) throw fail('NOT_APPROVED', 409, 'Önce editör onayı gerekir.')
  const total = durationMs(c).ms
  if (total > MAX_TOTAL_MS) throw fail('TOO_LONG', 409, 'Kurgu düzenleyicisi en çok 3 dakikalık video destekliyor. Metni kısaltın ya da ses dosyası ve altyazıyı indirip kullanın.')
  const now = Date.now()
  const need = <T,>(r: { ok: true; value: T } | { ok: false; status: number; message: string }): T => { if (!r.ok) throw fail('MEDIA_STUDIO', r.status, r.message); return r.value }
  // Aynı sürüm ikinci kez aktarılırsa aynı proje açılır.
  const wanted = `ep${sha(`${c.id}:${c.revision}:${c.voice?.at ?? 0}`).slice(0, 16)}`
  if (c.project_id === wanted) return { projectId: wanted }
  const aspect = c.meta.aspect ?? '9:16'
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
  const chars = scenes.reduce((n, s) => n + s.text.length, 0) || 1
  const clips: Array<Record<string, unknown>> = []
  let photo = 0
  const shown = new Set<string>()
  let shownTimeline = false
  for (const [i, s] of scenes.entries()) {
    const ms = Math.max(600, (s.text.length / chars) * (total + 400))
    if (has(s, 'TIMELINE') && dated.length >= 2 && !shownTimeline) {
      shownTimeline = true
      const show = dated.slice(0, 4)
      for (let k = 0; k < show.length; k++) clips.push(clip(await cardAsset({ kind: 'TIMELINE', active: k, events: show.map((e) => ({ date: e.date_text, title: e.title.slice(0, 110) })) }, `Kronoloji ${k + 1}`), ms / show.length, k ? 'fade' : 'none'))
      continue
    }
    const q = has(s, 'DOCUMENT') ? bestMatch(s.text, quotes.filter((x) => !shown.has(x.id)), (x) => x.quote) : undefined
    if (q) { shown.add(q.id); clips.push(clip(await cardAsset({ kind: 'QUOTE', quote: q.quote.slice(0, 260), source: q.name.slice(0, 90) }, 'Alıntı'), ms, 'none')); continue }
    clips.push(clip(i > 0 && photos.length ? photos[photo++ % photos.length]! : cover, ms, 'none'))
  }
  if (c.voice && c.voice.revision === c.revision) {
    const [wav] = await privateFile(c.voice.path).download()
    need(await addVoiceWav(uid, wanted, { wav, text: spoken(c.body), key: c.voice.path, startMs: 0, guard: null }, now))
  }
  const texts = cuesFor(c, MAX_TEXTS - 1).slice(0, MAX_TEXTS - 1).map((q) => ({ id: newItemId(), text: q.text.slice(0, 300), startMs: q.startMs, endMs: Math.max(q.startMs + 300, q.endMs), style: 'altyazi', x: 0.5, y: aspect === '9:16' ? 0.72 : 0.84, size: 56, color: '#FFFFFF' }))
  need(await updateEditProject(uid, wanted, { clips, texts, caption: `${c.meta.socialCaption ?? ''}\n\nNaHaber MERCEK | ${LABEL_TEXT[c.label]}`.trim() }, now))
  return link(c, wanted, uid)
}
/** Geçiş, önceki kliple örtüşür; kayıp süre klibe eklenir ki görüntü sesle birlikte bitsin. */
const clip = (assetId: string, ms: number, transition: 'none' | 'fade') => ({ id: newItemId(), assetId, inMs: 0, outMs: Math.round(ms + (transition === 'none' ? CUT_MS : TRANSITION_MS)), transition, fit: 'blur', animIn: 'none', animOut: 'none' })
async function link(c: ContentRow, projectId: string, uid: string) {
  await rows(sql`UPDATE mercek_contents SET project_id = ${projectId}, updated_at = now() WHERE id = ${c.id}`)
  await audit({ actor: uid, action: 'content.media', type: 'content', id: c.id, researchId: c.research_id, detail: { projectId } })
  return { projectId }
}
