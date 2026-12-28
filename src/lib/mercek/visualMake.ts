/**
 * Eksik görüntüyü hazırlama. Claude yalnız ne çizileceğini planlar; grafik, harita ve zaman çizgisini kod çizer,
 * temsilî sahneyi ücretsiz Cloudflare modeli üretir. Ücretli görsel üretimine hiçbir koşulda geçilmez.
 */
import 'server-only'
import { freeImageReady, generateFreeImage } from '@/lib/characters/freeImage'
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
import { PLAN_BATCH, REAL_ONLY, SHOT_LABEL, type ShotKind } from './shots'
import { audit, fail, getResearch, getSettings } from './store'
import { parseAmount, specProblem, VISUAL_SPEC, type VisualPlan, type VisualSpec } from './visuals'

const MAX_TOKENS = 6_000
const material = async (c: ContentRow, nonce: string) => (await fileText(await getResearch(c.research_id), nonce)).text

export async function visualEstimate(c: ContentRow, count: number): Promise<{ usd: number; model: string; photos: boolean }> {
  const [s, file] = await Promise.all([getSettings(), material(c, 'x')])
  const one = reserveUsd(s.models.writeOwn, tokensOf(file.length + c.body.length + 6_000) + 1_500, MAX_TOKENS)
  return { usd: Math.ceil(one * Math.ceil(count / PLAN_BATCH) * 100) / 100, model: MODELS[s.models.writeOwn].name, photos: freeImageReady() }
}

async function projectOf(c: ContentRow, projectId: string): Promise<EditProject> {
  const p = await getEditProject(projectId)
  if (!p || p.mercek?.contentId !== c.id) throw fail('NOT_FOUND', 404, 'Video projesi bulunamadı.')
  return p
}

export async function planVisuals(c: ContentRow, projectId: string, keys: string[], uid: string): Promise<{ items: VisualPlan[] }> {
  const p = await projectOf(c, projectId)
  const slots = keys.map((k) => findSlot(p.clips, k)?.slot).filter((s): s is ClipSlot => !!s && !REAL_ONLY[s.kind])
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
      const no = (reason: string): VisualPlan => ({ key: slot.key, spec: null, reason })
      const x = data.items.find((k) => k.n === i + 1)
      if (!x || x.type === 'NONE') return no(x?.reason || 'Bunun için gerçek görüntü gerekir.')
      const spec = VISUAL_SPEC.safeParse(x.type === 'PHOTO' ? { type: x.type, prompt: x.prompt } : { type: x.type, title: x.title, ...(x.type === 'CHART' ? { bars: x.bars } : x.type === 'MAP' ? { places: x.places } : { events: x.events }) })
      if (!spec.success) return no('Bu görsel için yeterli bilgi yok.')
      const problem = specProblem(spec.data, facts) ?? (spec.data.type === 'MAP' && !spec.data.places.some((q) => resolveKonumPlace(q)) ? 'Haritada yalnız Türkiye’nin il ve ilçeleri gösterilebilir.' : null)
      return problem ? no(problem) : { key: slot.key, spec: spec.data, reason: '' }
    }),
  }
}

const PHOTO_RULES = 'Photorealistic documentary still, natural light, realistic colours, muted tones. No recognisable faces, no text, no letters, no numbers, no signs, no logos, no flags, no watermarks.'
async function cardFor(spec: VisualSpec, aspect: string): Promise<Card> {
  switch (spec.type) {
    case 'CHART': return { kind: 'CHART', title: spec.title, bars: spec.bars.map((b) => ({ ...b, n: parseAmount(b.value)?.n ?? 0 })) }
    case 'TIMELINE': return { kind: 'DATES', title: spec.title, events: spec.events }
    case 'MAP': return { kind: 'MAP', title: spec.title, places: spec.places.flatMap((q) => { const k = resolveKonumPlace(q); return k ? [{ slug: k.slug, name: k.name, district: k.district, cx: k.cx, cy: k.cy }] : [] }) }
    case 'PHOTO': {
      if (!freeImageReady()) throw fail('PHOTO_OFF', 409, 'Ücretsiz görsel üretimi bu sunucuda açık değil.')
      try {
        // Model kare üretir; kart çizimi istenen orana ortadan kırpar.
        const img = await generateFreeImage(`${spec.prompt} ${PHOTO_RULES} ${aspect === '16:9' ? 'Wide horizontal composition, subject in the middle band.' : 'Subject centred.'}`)
        return { kind: 'PHOTO', src: `data:${img.mime};base64,${img.bytes.toString('base64')}` }
      } catch (e) {
        if (/kotası doldu/.test(e instanceof Error ? e.message : '')) throw fail('FREE_QUOTA', 429, 'Bugünkü ücretsiz görsel hakkı doldu; gece 03.00’te yenilenir.')
        throw fail('PHOTO_FAILED', 502, 'Görsel üretilemedi; yeniden deneyin.')
      }
    }
  }
}

export async function drawVisual(c: ContentRow, projectId: string, key: string, spec: VisualSpec, uid: string): Promise<{ project: EditProject; assetId: string }> {
  const p = await projectOf(c, projectId)
  const slot = findSlot(p.clips, key)?.slot
  if (!slot || REAL_ONLY[slot.kind]) throw fail('NOT_FOUND', 404, 'Görüntü yeri bulunamadı.')
  // Tarif tarayıcıdan döner; sayılar çizimden önce yeniden denetlenir.
  const problem = spec.type === 'PHOTO' ? null : specProblem(spec, `${c.title}\n${c.body}\n${await material(c, 'x')}`)
  if (problem) throw fail('NOT_IN_SOURCE', 422, problem)
  const url = await storeImage(uid, projectId, await renderCard(await cardFor(spec, p.aspect), p.aspect), 'hazir')
  const name = `${{ PHOTO: 'Temsilî', CHART: 'Grafik', MAP: 'Harita', TIMELINE: 'Zaman çizgisi' }[spec.type]}: ${slot.add}`.slice(0, 80)
  const r = await addAssets(uid, projectId, { kind: 'upload', type: 'image', url, name }, Date.now())
  if (!r.ok) throw fail('MEDIA_STUDIO', r.status, r.message)
  await audit({ actor: uid, action: 'content.visual', type: 'content', id: c.id, researchId: c.research_id, detail: { type: spec.type, key } })
  return { project: r.value.project, assetId: r.value.added[0]!.id }
}
