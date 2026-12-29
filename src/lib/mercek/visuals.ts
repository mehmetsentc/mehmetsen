/** Eksik görüntü için hazırlanacak görselin tarifi ve denetimi (saf). Sayı ve tarih yalnız malzemede geçiyorsa çizilir. */
import { z } from 'zod'
import { TURKEY_PROVINCE_PATHS } from '@/constants/turkeyProvincePaths'
import { fold } from './text'

const text = (max: number) => z.string().trim().min(1).max(max)
export const VISUAL_SPEC = z.discriminatedUnion('type', [
  z.object({ type: z.literal('PHOTO'), prompt: text(700) }).strict(),
  z.object({ type: z.literal('CHART'), title: text(120), bars: z.array(z.object({ label: text(60), value: text(40) }).strict()).min(1).max(5) }).strict(),
  z.object({ type: z.literal('MAP'), title: text(120), places: z.array(text(80)).min(1).max(6) }).strict(),
  z.object({ type: z.literal('TIMELINE'), title: text(120), events: z.array(z.object({ date: text(40), title: text(110) }).strict()).min(2).max(5) }).strict(),
])
export type VisualSpec = z.infer<typeof VISUAL_SPEC>
export type VisualPlan = { key: string; spec: VisualSpec | null; reason: string }

const SCALE: Record<string, number> = { bin: 1e3, milyon: 1e6, milyar: 1e9, trilyon: 1e12 }
/** «18,5 milyon TL» → 18 500 000 ve «tl». Okunamayan değer null. */
export function parseAmount(s: string): { n: number; unit: string } | null {
  const m = /\d+(?:\.\d{3})*(?:,\d+)?|\d+(?:\.\d+)?/.exec(s)
  if (!m) return null
  const n = Number(/^\d+\.\d{1,2}$/.test(m[0]) ? m[0] : m[0].replace(/\./g, '').replace(',', '.'))
  const words = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`.replace(/%/g, ' yuzde ').toLocaleLowerCase('tr-TR').split(/[^\p{L}₺$€]+/u).filter(Boolean)
  // İkinci bir sayı varsa (aralık, tarih) tek çubukla gösterilemez.
  if (/\d/.test(s.slice(m.index + m[0].length)) || !Number.isFinite(n)) return null
  return { n: n * words.reduce((k, w) => k * (SCALE[w] ?? 1), 1), unit: words.filter((w) => !SCALE[w]).join(' ') }
}

const numbers = (s: string) => s.match(/\d+(?:[.,]\d+)*/g) ?? []
/** Malzemede olmayan sayı, tarih ya da haritada bulunmayan yer varsa nedenini söyler. */
export function specProblem(spec: VisualSpec, material: string): string | null {
  if (spec.type === 'PHOTO') return null
  const known = new Set(numbers(material))
  const missing = (s: string) => numbers(s).find((n) => !known.has(n))
  const say = (n: string) => `“${n}” malzemede geçmiyor; uydurma bilgi çizilmesin diye atlandı.`
  const words = spec.type === 'CHART' ? spec.bars.flatMap((b) => [b.label, b.value]) : spec.type === 'MAP' ? spec.places : spec.events.flatMap((e) => [e.date, e.title])
  for (const s of [spec.title, ...words]) { const n = missing(s); if (n) return say(n) }
  if (spec.type === 'TIMELINE') {
    const all = ` ${fold(material)} `
    const bad = spec.events.find((e) => !all.includes(` ${fold(e.date)} `))
    return bad ? say(bad.date) : null
  }
  if (spec.type === 'CHART') {
    const v = spec.bars.map((b) => parseAmount(b.value))
    if (v.some((x) => !x)) return 'Grafikteki değer okunamadı.'
    if (new Set(v.map((x) => x!.unit)).size > 1) return 'Değerlerin birimi farklı; aynı grafikte karşılaştırılamaz.'
  }
  return null
}

const boxes = new Map(TURKEY_PROVINCE_PATHS.map((p) => {
  const n = (p.d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)
  const x = n.filter((_, i) => i % 2 === 0)
  const y = n.filter((_, i) => i % 2 === 1)
  return [p.slug, [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] as const]
}))
/** İlleri ortalayan, istenen orandaki harita penceresi: [x, y, genişlik, yükseklik]. Dört ilden sonrası bütün Türkiye'dir. */
export function mapView(slugs: string[], ratio: number): [number, number, number, number] {
  const b = slugs.map((s) => boxes.get(s)).filter((x) => !!x)
  const all = !b.length || new Set(slugs).size > 3
  const [x0, y0, x1, y1] = all ? [0, 0, 1000, 338] : [Math.min(...b.map((q) => q[0])), Math.min(...b.map((q) => q[1])), Math.max(...b.map((q) => q[2])), Math.max(...b.map((q) => q[3]))]
  const pad = all ? 1.06 : 1.9
  let w = (x1 - x0) * pad
  let h = (y1 - y0) * pad
  if (w / h < ratio) w = h * ratio
  else h = w / ratio
  return [(x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - h / 2, w, h]
}
