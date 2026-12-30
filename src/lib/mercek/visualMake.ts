/**
 * Eksik görüntüyü hazırlama. Claude yalnız ne çizileceğini planlar; grafik, harita ve zaman çizgisini kod çizer,
 * temsilî sahneyi ücretsiz çizim servisi (lib/draw) üretir. Ücretli görsel üretimine hiçbir koşulda geçilmez.
 */
import 'server-only'
import { DrawError, drawReady, freeDraw } from '@/lib/draw/freeDraw'
import { addAssets, getEditProject } from '@/lib/edit/editStore'
import type { EditProject } from '@/lib/edit/editProject'
import { findSlot, type ClipSlot } from '@/lib/edit/slots'
import { resolveKonumPlace } from '@/lib/reels/konumLook'
import { renderCard, type Card } from './cards'
import { callClaude } from './claude'
import { MODELS, reserveUsd, tokensOf } from './config'
import type { ContentRow } from './contents'
import { nonceOf } from './engine'
import { fileText } from './file'
import { storeImage } from './media'
import { system, visualsTask } from './prompts'
import { VISUALS } from './schemas'
import { PLAN_BATCH, SHOT_LABEL, type ShotKind } from './shots'
import { dateOf, peopleOf, wordsOf } from './findable'
import { photoBytes, photoOf, wikiGet, type RealPhoto } from './realPhotos'
import { audit, fail, getResearch, getSettings } from './store'
import { parseAmount, specProblem, VISUAL_SPEC, type VisualPlan, type VisualSpec } from './visuals'

const MAX_TOKENS = 6_000
const material = async (c: ContentRow, nonce: string) => (await fileText(await getResearch(c.research_id), nonce)).text

export async function visualEstimate(c: ContentRow, count: number): Promise<{ usd: number; model: string; photos: boolean }> {
  const [s, file] = await Promise.all([getSettings(), material(c, 'x')])
  const one = reserveUsd(s.models.writeOwn, tokensOf(file.length + c.body.length + 6_000) + 1_500, MAX_TOKENS)
  return { usd: Math.ceil(one * Math.ceil(count / PLAN_BATCH) * 100) / 100, model: MODELS[s.models.writeOwn].name, photos: drawReady() }
}

async function projectOf(c: ContentRow, projectId: string): Promise<EditProject> {
  const p = await getEditProject(projectId)
  if (!p || p.mercek?.contentId !== c.id) throw fail('NOT_FOUND', 404, 'Video projesi bulunamadı.')
  return p
}

export async function planVisuals(c: ContentRow, projectId: string, keys: string[], uid: string): Promise<{ items: VisualPlan[] }> {
  const p = await projectOf(c, projectId)
  const slots = keys.map((k) => findSlot(p.clips, k)?.slot).filter((s): s is ClipSlot => !!s)
  if (!slots.length) throw fail('NOTHING', 409, 'Hazırlanabilecek görüntü yeri bulunamadı.')
  const s = await getSettings()
  const nonce = nonceOf()
  const file = await material(c, nonce)
  const { data } = await callClaude({
    uid, researchId: c.research_id, operation: 'VISUALS', role: 'writeOwn', system: system(s.profiles.arastirmaci, nonce), maxTokens: MAX_TOKENS, effort: 'low', schema: VISUALS.zod, jsonSchema: VISUALS.json,
    content: visualsTask({ title: c.title, body: c.body, file, shots: slots.map((x, i) => `${i + 1}. [${SHOT_LABEL[x.kind as ShotKind] ?? x.kind}] ${x.add}${x.find ? ` (nereden: ${x.find})` : ''} — bölüm: ${x.part}`).join('\n') }),
  })
  const facts = `${c.title}\n${c.body}\n${file}`
  return {
    items: slots.map((slot, i): VisualPlan => {
      // Yer boş kalmaz: tarif kullanılamıyorsa bölümün adı yazı kartı olur.
      const no = (reason: string): VisualPlan => ({ key: slot.key, spec: { type: 'WORDS', lines: [slot.part.slice(0, 90) || c.title.slice(0, 90)] }, reason })
      const x = data.items.find((k) => k.n === i + 1)
      if (!x || x.type === 'NONE') return no(x?.reason || 'Bunun için gerçek görüntü gerekir.')
      const spec = VISUAL_SPEC.safeParse(x.type === 'WORDS' ? { type: x.type, lines: x.lines } : x.type === 'PHOTO' ? { type: x.type, prompt: x.prompt } : { type: x.type, title: x.title, ...(x.type === 'CHART' ? { bars: x.bars } : x.type === 'MAP' ? { places: x.places } : { events: x.events }) })
      if (!spec.success) return no('Bu görsel için yeterli bilgi yok.')
      const problem = specProblem(spec.data, `${facts}\n${slot.part}\n${slot.add}`) ?? (spec.data.type === 'MAP' && !spec.data.places.some((q) => resolveKonumPlace(q)) ? 'Haritada yalnız Türkiye’nin il ve ilçeleri gösterilebilir.' : null)
      return problem ? no(problem) : { key: slot.key, spec: spec.data, reason: '' }
    }),
  }
}

const PHOTO_RULES = 'Photorealistic documentary still, natural light, realistic colours, muted tones. No recognisable faces, no text, no letters, no numbers, no signs, no logos, no flags, no watermarks.'
async function cardFor(spec: VisualSpec, aspect: string): Promise<Card> {
  switch (spec.type) {
    case 'WORDS': return { kind: 'WORDS', lines: spec.lines }
    case 'CHART': return { kind: 'CHART', title: spec.title, bars: spec.bars.map((b) => ({ ...b, n: parseAmount(b.value)?.n ?? 0 })) }
    case 'TIMELINE': return { kind: 'DATES', title: spec.title, events: spec.events }
    case 'MAP': return { kind: 'MAP', title: spec.title, places: spec.places.flatMap((q) => { const k = resolveKonumPlace(q); return k ? [{ slug: k.slug, name: k.name, district: k.district, cx: k.cx, cy: k.cy }] : [] }) }
    case 'PHOTO': {
      try {
        const img = await freeDraw(`${spec.prompt} ${PHOTO_RULES}`, aspect)
        return { kind: 'PHOTO', src: `data:${img.mime};base64,${img.bytes.toString('base64')}` }
      } catch (e) {
        if (!(e instanceof DrawError)) throw e
        throw e.code === 'OFF' ? fail('PHOTO_OFF', 409, e.message) : e.code === 'QUOTA' ? fail('FREE_QUOTA', 429, e.message) : fail('PHOTO_FAILED', 502, e.message)
      }
    }
  }
}

export async function drawVisual(c: ContentRow, projectId: string, key: string, spec: VisualSpec, uid: string): Promise<{ project: EditProject; assetId: string }> {
  const p = await projectOf(c, projectId)
  const slot = findSlot(p.clips, key)?.slot
  if (!slot) throw fail('NOT_FOUND', 404, 'Görüntü yeri bulunamadı.')
  // Tarif tarayıcıdan döner; sayılar çizimden önce yeniden denetlenir.
  const problem = spec.type === 'PHOTO' ? null : specProblem(spec, `${c.title}\n${c.body}\n${await material(c, 'x')}\n${slot.part}\n${slot.add}`)
  if (problem) throw fail('NOT_IN_SOURCE', 422, problem)
  const url = await storeImage(uid, projectId, await renderCard(await cardFor(spec, p.aspect), p.aspect, spec.type === 'PHOTO' || spec.type === 'MAP' ? undefined : await sceneOf(p, key)), 'hazir')
  const name = `${{ PHOTO: 'Temsilî', WORDS: 'Yazı kartı', CHART: 'Grafik', MAP: 'Harita', TIMELINE: 'Zaman çizgisi' }[spec.type]}: ${slot.add}`.slice(0, 80)
  const r = await addAssets(uid, projectId, { kind: 'upload', type: 'image', url, name }, Date.now())
  if (!r.ok) throw fail('MEDIA_STUDIO', r.status, r.message)
  await audit({ actor: uid, action: 'content.visual', type: 'content', id: c.id, researchId: c.research_id, detail: { type: spec.type, key } })
  return { project: r.value.project, assetId: r.value.added[0]!.id }
}

/** Yazı ve grafik kartının zemini: bu projede üretilmiş gerçekçi sahnelerden biri. Aynı yer hep aynı sahneyi alır. */
async function sceneOf(p: EditProject, key: string): Promise<Buffer | undefined> {
  const list = p.assets.filter((a) => a.kind === 'image' && /\/hazir-[0-9a-f]{16}\.png/.test(a.url) && a.name.startsWith('Temsilî'))
  if (!list.length) return undefined
  const a = list[[...key].reduce((n, x) => (n * 31 + x.charCodeAt(0)) >>> 0, 7) % list.length]!
  try {
    const r = await fetch(a.url, { signal: AbortSignal.timeout(15_000) })
    return r.ok ? Buffer.from(await r.arrayBuffer()) : undefined
  } catch {
    return undefined
  }
}

/**
 * Ücretsiz yerler: adı geçen kişinin lisanslı gerçek fotoğrafı ya da senaryodaki sözlerle yazı kartı. AI çağrısı yapılmaz.
 * Fotoğrafı bulunamayan kişinin yalnız adı yazılır, yüzü üretilmez. `cardOnly`: arşiv yanıt vermiyorsa aramadan ad kartı.
 */
export async function findVisual(c: ContentRow, projectId: string, key: string, uid: string, cardOnly = false): Promise<{ project: EditProject; assetId: string; missing: string[] }> {
  const p = await projectOf(c, projectId)
  const slot = findSlot(p.clips, key)?.slot
  if (!slot) throw fail('NOT_FOUND', 404, 'Görüntü yeri bulunamadı.')
  const names = peopleOf(slot)
  const lines = wordsOf(slot)
  let png: Buffer
  let name: string
  let credit: Record<string, string> | undefined
  let missing: string[] = []
  let real = false
  if (names.length) {
    const used = new Set(p.assets.flatMap((a) => (a.credit?.source ?? '').split(' ').filter((x) => x.startsWith('https://'))))
    const found: Array<RealPhoto & { bytes: Buffer }> = []
    try {
      // Kaynak sıkı hız sınırı uygular; istekler sırayla gider.
      for (const n of cardOnly ? [] : names) {
        const x = await photoOf(n, used, wikiGet)
        if (x) found.push({ ...x, bytes: await photoBytes(x) })
      }
    } catch {
      throw fail('PHOTO_BUSY', 503, 'Fotoğraf arşivi şu an yanıt vermiyor; birazdan yeniden deneyin.')
    }
    missing = names.filter((n) => !found.some((x) => x.name === n))
    const date = dateOf(slot)
    if (!found.length) {
      png = await renderCard({ kind: 'WORDS', lines: names.length === 1 && date ? [`${date}: ${names[0]}`] : names }, p.aspect, await sceneOf(p, key))
      name = `Ad kartı: ${names.join(', ')}`
    } else {
      real = true
      png = await renderCard({ kind: 'PEOPLE', date, people: names.map((n) => { const x = found.find((f) => f.name === n); return { name: n, photo: x?.bytes ?? null, credit: x ? `${x.author}, ${x.license}` : '' } }) }, p.aspect, await sceneOf(p, key))
      name = `Fotoğraf: ${found.map((x) => x.name).join(', ')}`
      const all = (k: 'author' | 'license') => [...new Set(found.map((x) => x[k]))].join(', ').slice(0, 200)
      credit = { kind: 'arsiv', source: `Wikimedia Commons ${found.map((x) => x.pageUrl).join(' ')}`, author: all('author'), license: all('license'), licenseUrl: found[0]!.licenseUrl, attribution: found.map((x) => `${x.name}: ${x.author}, ${x.license}, Wikimedia Commons`).join(' • ') }
    }
  } else if (lines.length) {
    png = await renderCard({ kind: 'WORDS', lines }, p.aspect, await sceneOf(p, key))
    name = `Yazı kartı: ${lines.join(' • ')}`
  } else throw fail('NOTHING', 409, 'Bu yer için aranacak bir ad ya da yazı yok.')
  const url = await storeImage(uid, projectId, png, real ? 'foto' : 'hazir')
  const r = await addAssets(uid, projectId, { kind: 'upload', type: 'image', url, name: name.slice(0, 80), ...(credit ? { credit } : {}) }, Date.now())
  if (!r.ok) throw fail('MEDIA_STUDIO', r.status, r.message)
  await audit({ actor: uid, action: 'content.visual', type: 'content', id: c.id, researchId: c.research_id, detail: { type: real ? 'REAL_PHOTO' : 'WORDS', key } })
  return { project: r.value.project, assetId: r.value.added[0]!.id, missing }
}
