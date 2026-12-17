/**
 * KATEGORİ TASARIMLARI — çizim (17 Ara 2026, kullanıcı onaylı örneklerden).
 * Zemin rengi görsele doğru azalarak karışır: kesik kenar, çerçeve, tam boy şerit yok.
 * Rakam, skor, derece, tarih ve burç yalnız haber metninde varsa çizilir (kalipFacts; uydurma yok).
 * Değişmeyen katmanlar video başına bir kez hazırlanır; karede yalnız saydamlık ve altyazı.
 */
import { createCanvas, Path2D, type Canvas, type SKRSContext2D } from '@napi-rs/canvas'
import { FONT_ANTON as AN, FONT_BLACK as BL, FONT_CASLON_B as CB, FONT_MD as MD, FONT_SERIF as SE, FONT_XB as XB, SAFE, span, type VideoSignature } from './reelTheme'
import { REEL_H as H, REEL_W as W, wrapLines } from './timeline'
import { NET, NET_MEDIA_H, drawNet, drawNetEnd, netItems } from './netLayout'
import type { KalipFacts } from './kalipFacts'
import type { CategoryDesignId } from './categoryDesigns'

/** Görselin yüksekliği: zemin 1330'da tam kapanır, görsel onun altına kadar iner. */
export const DESIGN_MEDIA_H = 1340
const M = 1280
const TX = SAFE.x
const FW = 820
/** Katmanların başladığı satır (üstü boş; küçük tuval = hızlı kare) */
const OY = 800
const CAP_MAX_Y = 1772
/** Görselsiz haberde içerik yukarı alınır */
const NO_MEDIA_DY = -380

type X = SKRSContext2D
type Draw = (x: X) => void
type Pt = [number, number]

const up = (s: string) => s.toLocaleUpperCase('tr-TR')
const poly = (x: X, pts: Pt[], fill: string) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fillStyle = fill; x.fill() }
const disc = (x: X, a: number, b: number, r: number, f: string) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fillStyle = f; x.fill() }
const rr = (x: X, a: number, b: number, w: number, h: number, r: number | number[], f: string | CanvasGradient) => { x.beginPath(); x.roundRect(a, b, w, h, r); x.fillStyle = f as string; x.fill() }
const box = (x: X, a: number, b: number, w: number, h: number, f: string | CanvasGradient) => { x.fillStyle = f as string; x.fillRect(a, b, w, h) }
const grad = (x: X, y0: number, y1: number, ...c: string[]) => { const g = x.createLinearGradient(0, y0, 0, y1); c.forEach((k, i) => g.addColorStop(i / (c.length - 1), k)); return g }
const line = (x: X, pts: Pt[], c: string, w: number) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.strokeStyle = c; x.lineWidth = w; x.lineJoin = 'round'; x.lineCap = 'round'; x.stroke() }
const text = (x: X, s: string, a: number, b: number, font: string, c: string, al: 'left' | 'center' | 'right' = 'left', base: 'alphabetic' | 'middle' = 'alphabetic') => {
  x.font = font; x.fillStyle = c; x.textAlign = al; x.textBaseline = base; x.fillText(s, a, b)
  const w = x.measureText(s).width
  x.textAlign = 'left'; x.textBaseline = 'alphabetic'
  return w
}
/** Yazıyı genişliğe sığan en büyük boyda yazar; en küçükte de sığmazsa kısaltır. */
const fitText = (x: X, s: string, font: string, sizes: number[], max: number) => {
  for (const z of sizes) { x.font = `${z}px ${font}`; if (x.measureText(s).width <= max) return { s, size: z } }
  let t = s
  while (t.length > 3 && x.measureText(`${t}…`).width > max) t = t.slice(0, -1).trimEnd()
  return { s: `${t}…`, size: sizes[sizes.length - 1]! }
}
const star = (x: X, a: number, b: number, r: number, c: string) => { const p: Pt[] = []; for (let i = 0; i < 8; i++) { const q = (i * Math.PI) / 4, k = i % 2 ? r * 0.28 : r; p.push([a + Math.sin(q) * k, b - Math.cos(q) * k]) } poly(x, p, c) }
const hills = (x: X, y: number, a: number, c: string, ph = 0) => { const p: Pt[] = [[0, H]]; for (let i = 0; i <= W; i += 20) p.push([i, y + Math.sin(i / 170 + ph) * a + Math.sin(i / 70 + ph * 2) * a * 0.25]); p.push([W, H]); poly(x, p, c) }

const layer = (draw: Draw): Canvas => {
  const cv = createCanvas(W, H - OY)
  const x = cv.getContext('2d')
  x.translate(0, -OY)
  draw(x)
  return cv
}
/** Katmanı yukarı (v) ya da yana (h) doğru eriterek basar. */
const melt = (x: X, draw: Draw, o: { v?: [number, number]; h?: [number, number]; a?: number }) => {
  const cv = layer((y) => {
    y.save()
    draw(y)
    y.restore()
    y.globalCompositeOperation = 'destination-in'
    const g = o.h ? y.createLinearGradient(o.h[0], 0, o.h[1], 0) : y.createLinearGradient(0, o.v![0], 0, o.v![1])
    g.addColorStop(0, '#0000'); g.addColorStop(0.5, '#0006'); g.addColorStop(1, '#000')
    y.fillStyle = g
    y.fillRect(0, OY, W, H - OY)
  })
  x.save()
  x.globalAlpha *= o.a ?? 1
  x.drawImage(cv, 0, OY)
  x.restore()
}
/** Melt içindeki resmi ayrıca kendi altından/üstünden eritir. */
const mask = (y: X, y0: number, y1: number) => { y.globalCompositeOperation = 'destination-in'; box(y, 0, OY, W, H - OY, grad(y, y0, y1, '#000', '#0000')) }
const soft: (c: string) => Draw = (c) => (x) => {
  const g = x.createLinearGradient(0, OY, 0, 1330)
  for (let i = 0; i <= 16; i++) { const k = i / 16; g.addColorStop(k, c + Math.round(k * k * (3 - 2 * k) * 255).toString(16).padStart(2, '0')) }
  box(x, 0, OY, W, 1330 - OY, g)
  box(x, 0, 1329, W, H, c)
}

/** Görselsiz haberde katman yukarı kayar; alt kenarı kesik durmasın diye eriyerek biter. */
const fadeBottom = (src: Canvas): Canvas => layer((x) => {
  x.drawImage(src, 0, OY)
  x.globalCompositeOperation = 'destination-in'
  box(x, 0, OY, W, H - OY, '#000')
  x.globalCompositeOperation = 'destination-out'
  box(x, 0, H - 260, W, 260, grad(x, H - 260, H - 10, '#0000', '#000'))
})

export type DesignContent = { headline: string; summary?: string | null; category: string; place?: string | null; facts: KalipFacts }
type Env = DesignContent & { lab: string; loc: string | null }

/** Etiket (hap içinde ya da düz) + yanında yer adı. */
type LabelOpts = { x: number; y: number; font: string; size: number; color: string; pill?: string; locColor?: string; max?: number; center?: boolean; lab?: string; pad?: number; h?: number }
const label = (x: X, e: Env, o: LabelOpts) => {
  const pad = o.pill ? o.pad ?? 24 : 0
  const max = (o.max ?? 560) - pad * 2
  const f = fitText(x, o.lab ?? e.lab, o.font, [o.size, o.size - 4, o.size - 8].filter((z) => z > 18), max)
  x.font = `${f.size}px ${o.font}`
  const w = x.measureText(f.s).width
  const x0 = o.center ? o.x - w / 2 - pad : o.x
  if (o.pill) { const h = o.h ?? o.size + 22; rr(x, x0, o.y - h / 2, w + pad * 2, h, h / 2, o.pill) }
  text(x, f.s, x0 + pad, o.y + 1, `${f.size}px ${o.font}`, o.color, 'left', 'middle')
  if (!e.loc || o.center) return w
  const a = x0 + w + pad * 2 + 22
  const room = (o.max ?? 560) - (w + pad * 2) - 22
  x.font = `26px ${XB}`
  if (x.measureText(e.loc).width <= room) text(x, e.loc, a, o.y + 1, `26px ${XB}`, o.locColor ?? '#ffffffcc', 'left', 'middle')
  return w
}

type Design = {
  bg: string; font: string; upper?: boolean; ink: string; acc: string; size: number
  top: number | ((e: Env) => number); tx?: number | ((e: Env) => number); center?: boolean; light?: boolean; hl?: string
  art: (x: X, e: Env) => void
}

const ZODIAC: Array<[RegExp, string]> = [
  [/(^|\s)koç/u, 'M0 60 V-25 C-5 -80 -70 -75 -60 -25 M0 -25 C5 -80 70 -75 60 -25'],
  [/boğa/u, 'M-42 -55 C-34 -14 34 -14 42 -55 M30 22 A30 30 0 1 1 -30 22 A30 30 0 1 1 30 22'],
  [/ikizler/u, 'M-38 -52 Q0 -34 38 -52 M-38 52 Q0 34 38 52 M-18 -43 V43 M18 -43 V43'],
  [/yengeç/u, 'M-12 -14 A12 12 0 1 1 -36 -14 A12 12 0 1 1 -12 -14 M36 14 A12 12 0 1 1 12 14 A12 12 0 1 1 36 14 M-36 -18 C-26 -50 26 -48 48 -26 M36 18 C26 50 -26 48 -48 26'],
  [/aslan/u, 'M-10 14 A15 15 0 1 1 -40 14 A15 15 0 1 1 -10 14 M-12 8 C-40 -58 38 -62 28 -12 C22 12 8 44 28 48 C40 50 46 42 46 34'],
  [/başak/u, 'M-50 -36 Q-36 -44 -34 -24 V38 M-34 -22 Q-12 -56 -10 -22 V38 M-10 -22 Q12 -56 14 -22 V30 Q16 52 42 54 M14 -10 C50 -38 50 12 4 50'],
  [/terazi/u, 'M-48 44 H48 M-48 20 H-16 C-48 -24 -18 -46 0 -46 C18 -46 48 -24 16 20 H48'],
  [/akrep/u, 'M-50 -36 Q-36 -44 -34 -24 V38 M-34 -22 Q-12 -56 -10 -22 V38 M-10 -22 Q12 -56 14 -22 V30 Q16 50 46 42 M34 28 L48 42 L34 56'],
  [/(^|\s)yay(\s|$)/u, 'M-44 44 L44 -44 M6 -44 H44 V-6 M-32 0 L4 36'],
  [/oğlak/u, 'M-50 -38 Q-32 -44 -28 -12 V26 M-28 -12 Q-6 -56 4 -18 V26 Q4 56 -16 54 M4 12 C12 -18 52 -12 42 18 C34 40 12 34 4 14'],
  [/(^|\s)kova/u, 'M-48 -12 L-30 -30 L-12 -12 L6 -30 L24 -12 L46 -30 M-48 26 L-30 8 L-12 26 L6 8 L24 26 L46 8'],
  [/balık/u, 'M-40 -50 Q-10 0 -40 50 M40 -50 Q10 0 40 50 M-40 0 H40'],
]
/** Haberde tek bir burç geçiyorsa simgesi; yoksa ya da birden çoksa null. */
export function zodiacPath(headline: string): string | null {
  const t = headline.toLocaleLowerCase('tr-TR')
  if (!/bur[cç]/u.test(t)) return null
  const hit = ZODIAC.filter(([re]) => re.test(t))
  return hit.length === 1 ? hit[0]![1] : null
}

/** Grafik yönü haberden: yükseliş / düşüş; belli değilse yatay. */
export function trendOf(headline: string, facts: Pick<KalipFacts, 'nums'>): 'up' | 'down' | null {
  const t = headline.toLocaleLowerCase('tr-TR')
  if (/düş|geriled|eridi|kaybet|değer kayb|azal|ucuzla/u.test(t)) return 'down'
  if (/yüksel|art(tı|ış|ıyor)|rekor|zirve|kazandır|tırman|zam/u.test(t)) return 'up'
  return facts.nums.find((n) => n.dir)?.dir ?? null
}

const scoreOf = (e: Env) => (e.facts.score?.home && e.facts.score.away ? e.facts.score : null)
const placeName = (e: Env) => e.facts.place ? e.facts.place.district ?? e.facts.place.name : null

const D: Record<Exclude<CategoryDesignId, 'saglik'>, Design> = {
  son_dakika: { bg: '#B40D18', font: AN, upper: true, ink: '#fff', acc: '#FFD400', size: 84, top: 1370, art: (x, e) => {
    melt(x, (y) => { y.translate(0, 1298); y.rotate(-0.12); text(y, `${e.lab}  ${e.lab}  ${e.lab}`, -20, 640, `150px ${AN}`, '#fff') }, { v: [1650, 1900], a: 0.2 })
    x.font = `40px ${BL}`
    const w = Math.min(560, x.measureText(e.lab).width)
    rr(x, TX, 1220, w + 108, 84, 42, '#fff')
    disc(x, TX + 46, 1262, 14, '#B40D18')
    const f = fitText(x, e.lab, BL, [40, 34, 28], 560)
    text(x, f.s, TX + 76, 1264, `${f.size}px ${BL}`, '#B40D18', 'left', 'middle')
    if (e.loc) { x.font = `30px ${XB}`; if (x.measureText(e.loc).width < 340) text(x, e.loc, TX + w + 134, 1264, `30px ${XB}`, '#fff', 'left', 'middle') }
  } },
  gundem: { bg: '#0b1a33', font: BL, ink: '#fff', acc: '#FF5A64', size: 68, top: 1300, tx: 116, art: (x, e) => {
    melt(x, (y) => box(y, TX, 1150, 10, 430, '#E31B23'), { v: [1150, 1330] })
    label(x, e, { x: TX + 32, y: 1235, font: XB, size: 28, color: '#fff', pill: '#E31B23', max: 760 })
  } },
  yerel: { bg: '#8A3B12', font: XB, ink: '#fff', acc: '#FFD9A8', size: 64, top: 1390, art: (x, e) => {
    const houses = (f: (a: number, w: number, h: number, i: number) => void) => { let a = 0; for (let i = 0; a < W; i++) { const w = [150, 110, 190, 130][i % 4]!, h = [60, 130, 90, 40][i % 4]!; f(a, w, h, i); a += w } }
    melt(x, (y) => {
      houses((a, w, h, i) => { box(y, a, M - h, w + 1, 60 + h, '#6B2A0A'); if (i % 2) poly(y, [[a - 10, M - h + 1], [a + w / 2, M - h - 56], [a + w + 10, M - h + 1]], '#6B2A0A') })
      mask(y, 1230, 1345)
    }, { v: [960, 1180] })
    houses((a, w, h) => { for (let q = a + 26; q < a + w - 30; q += 42) box(x, q, M - h + 26, 18, 24, '#FFD9A8cc') })
    disc(x, TX + 26, 1330, 24, '#FFD9A8')
    poly(x, [[TX + 5, 1341], [TX + 47, 1341], [TX + 26, 1374]], '#FFD9A8')
    disc(x, TX + 26, 1330, 9, '#8A3B12')
    label(x, { ...e, loc: null }, { x: TX + 66, y: 1337, font: XB, size: 32, color: '#FFD9A8', lab: e.loc ?? e.lab, max: 700 })
  } },
  asayis: { bg: '#0E0F12', font: BL, ink: '#fff', acc: '#FFC400', size: 72, top: 1350, art: (x, e) => {
    melt(x, (y) => { y.translate(W / 2, 1190); y.rotate(-0.2); box(y, -700, -34, 1400, 68, '#FFC400'); for (let i = -9; i < 10; i++) poly(y, [[i * 150 - 30, -34], [i * 150 + 30, -34], [i * 150 - 10, 34], [i * 150 - 70, 34]], '#111') }, { h: [300, 900] })
    label(x, e, { x: TX, y: 1300, font: BL, size: 28, color: '#111', pill: '#FFC400', max: 800 })
  } },
  kaza: { bg: '#ECEEF1', font: BL, ink: '#15181D', acc: '#C4001A', size: 70, top: 1372, light: true, art: (x, e) => {
    // viraj yön levhaları: kırmızı-beyaz, sola doğru görsele karışır
    melt(x, (y) => {
      y.translate(0, 1168); y.rotate(-0.05)
      box(y, 200, 0, 1000, 92, '#fff')
      for (let i = 0; i < 12; i++) { const a = 230 + i * 84; poly(y, [[a, 0], [a + 42, 0], [a + 80, 46], [a + 42, 92], [a, 92], [a + 38, 46]], '#D0021B') }
    }, { h: [330, 820] })
    // fren izi
    melt(x, (y) => { for (const o of [0, 120]) { y.beginPath(); y.moveTo(640 + o, H + 20); y.bezierCurveTo(700 + o, 1760, 980 + o, 1640, 930 + o, 1380); y.strokeStyle = '#15181D'; y.lineWidth = 40; y.setLineDash([16, 9]); y.stroke() } }, { v: [1380, 1800], a: 0.13 })
    // reflektör üçgeni
    const tri = (k: number, c: string) => { x.beginPath(); x.moveTo(TX + 78, 1262 - 88 * k); x.lineTo(TX + 78 + 88 * k, 1262 + 62 * k); x.lineTo(TX + 78 - 88 * k, 1262 + 62 * k); x.closePath(); x.fillStyle = c; x.fill(); x.strokeStyle = c; x.lineJoin = 'round'; x.lineWidth = 18 * k; x.stroke() }
    tri(1, '#fff'); tri(0.9, '#D0021B'); tri(0.5, '#fff')
    rr(x, TX + 72, 1236, 12, 34, 6, '#15181D'); disc(x, TX + 78, 1282, 7, '#15181D')
    label(x, e, { x: TX + 190, y: 1311, font: BL, size: 34, color: '#fff', pill: '#C4001A', locColor: '#15181D', max: 690 })
  } },
  siyaset: { bg: '#2A1A4A', font: SE, ink: '#fff', acc: '#D9B8FF', size: 68, top: 1380, art: (x, e) => {
    for (let r = 0; r < 4; r++) for (let i = 0; i <= 20 + r * 4; i++) { const q = Math.PI * (i / (20 + r * 4)); disc(x, 540 - Math.cos(q) * (330 + r * 62), 1310 - Math.sin(q) * (92 + r * 26), 11, (i + r) % 3 ? '#C4A3FF' : '#ffffff77') }
    label(x, e, { x: 540, y: 1300, font: XB, size: 30, color: '#D9B8FF', center: true, max: 560 })
  } },
  dunya: { bg: '#07333D', font: BL, ink: '#fff', acc: '#7FE0D4', size: 64, top: 1330, art: (x, e) => {
    melt(x, (y) => {
      y.beginPath(); y.arc(540, 2240, 1120, 0, 7); y.clip(); y.strokeStyle = '#7FE0D4'; y.lineWidth = 3
      for (let i = -4; i < 5; i++) { y.beginPath(); y.ellipse(540, 2240, Math.abs(i) * 250 + 1, 1120, 0, 0, 7); y.stroke() }
      for (let i = 0; i < 7; i++) { y.beginPath(); y.ellipse(540, 1180 + i * 150, 1200, 60 + i * 20, 0, 0, Math.PI); y.stroke() }
    }, { v: [1060, 1500], a: 0.4 })
    label(x, e, { x: 540, y: 1230, font: BL, size: 32, color: '#07333D', pill: '#7FE0D4', center: true, pad: 34, h: 60 })
  } },
  ekonomi: { bg: '#0D1218', font: BL, ink: '#fff', acc: '#F2B31A', size: 68, top: 1370, art: (x, e) => {
    const rise = [1240, 1200, 1225, 1150, 1175, 1090, 1120, 1040, 1060, 960]
    const dir = trendOf(e.headline, e.facts)
    const ys = dir === 'up' ? rise : dir === 'down' ? rise.map((v) => 2180 - v) : [1130, 1100, 1140, 1090, 1125, 1080, 1120, 1085, 1130, 1100]
    ys.forEach((v, i) => { if (i > 2 && i < 9) { const hh = Math.min(70 + ((i * 37) % 70), 1318 - v - 60); rr(x, i * 120 + 40, v + 60, 40, Math.max(34, hh), 8, i % 3 === 1 ? '#E5484D88' : '#2FBF7188') } })
    melt(x, (k) => line(k, ys.map((v, i): Pt => [i * 120, v]), '#F2B31A', 12), { h: [-100, 420] })
    disc(x, 1060, ys[9]! + (dir === 'down' ? -6 : 5), 20, '#F2B31A')
    label(x, e, { x: TX, y: 1331, font: BL, size: 30, color: '#F2B31A', max: 800 })
  } },
  emlak: { bg: '#E9F0F7', font: XB, ink: '#1E3A5F', acc: '#C2410C', size: 68, top: 1380, light: true, art: (x, e) => {
    melt(x, (y) => { for (let i = 0; i < 28; i++) line(y, [[i * 40, 1100], [i * 40, H]], '#9DB8D4', 2); for (let i = 0; i < 21; i++) line(y, [[0, 1100 + i * 40], [W, 1100 + i * 40]], '#9DB8D4', 2) }, { v: [1150, 1500], a: 0.6 })
    line(x, [[650, 1330], [650, 1235], [610, 1235], [790, 1090], [970, 1235], [930, 1235], [930, 1330]], '#1E3A5F', 10)
    rr(x, 762, 1240, 56, 90, 6, '#1E3A5F')
    label(x, e, { x: TX, y: 1330, font: BL, size: 34, color: '#C2410C', locColor: '#1E3A5F', max: 510 })
  } },
  kariyer: { bg: '#1D4ED8', font: BL, ink: '#fff', acc: '#FFE08A', size: 68, top: 1350, art: (x, e) => {
    x.strokeStyle = '#FFE08A'; x.lineWidth = 10
    x.beginPath(); x.roundRect(TX, 1228, 92, 66, 12); x.stroke()
    x.beginPath(); x.roundRect(TX + 28, 1206, 36, 22, 6); x.stroke()
    line(x, [[TX, 1258], [TX + 92, 1258]], '#FFE08A', 8)
    label(x, e, { x: TX + 122, y: 1263, font: BL, size: 38, color: '#FFE08A', max: 700 })
  } },
  teknoloji: { bg: '#0C0930', font: XB, ink: '#fff', acc: '#7CF5FF', size: 66, top: 1340, art: (x, e) => {
    melt(x, (y) => {
      for (const [a, b, c] of [[0, 1200, 260], [0, 1150, 420], [0, 1100, 180]] as const) line(y, [[a, b], [c, b], [c + 60, 1260], [c + 60, 1290]], '#7CF5FF', 5)
      for (const [a, b, c] of [[W, 1190, 900], [W, 1130, 760], [W, 1070, 960]] as const) line(y, [[a, b], [c, b], [c - 60, 1260], [c - 60, 1290]], '#7CF5FF', 5)
      for (const [a, b] of [[260, 1200], [420, 1150], [180, 1100], [900, 1190], [760, 1130], [960, 1070]] as const) disc(y, a, b, 13, '#7CF5FF')
    }, { v: [950, 1230] })
    label(x, e, { x: 590, y: 1268, font: XB, size: 34, color: '#7CF5FF', center: true, lab: `< ${e.category.toLocaleLowerCase('tr-TR')} />`, max: 300 })
  } },
  egitim: { bg: '#FDFBF3', font: XB, ink: '#1B2A6B', acc: '#E11D48', size: 68, top: 1380, tx: 170, light: true, hl: '#FFE36E', art: (x, e) => {
    melt(x, (y) => { for (let i = 0; i < 14; i++) line(y, [[0, 1218 + i * 56], [W, 1218 + i * 56]], '#A9C4E6', 3); line(y, [[140, 1100], [140, H]], '#F28B9B', 4) }, { v: [1180, 1420] })
    x.save(); x.translate(900, 1290); x.rotate(0.7)
    box(x, -20, -150, 40, 150, '#F5B82E'); box(x, -20, -176, 40, 28, '#E11D48')
    poly(x, [[-20, 0], [20, 0], [0, 44]], '#EFD3A6'); poly(x, [[-7, 28], [7, 28], [0, 44]], '#1B2A6B')
    x.restore()
    label(x, e, { x: 170, y: 1331, font: BL, size: 32, color: '#E11D48', locColor: '#1B2A6B', max: 640 })
  } },
  cevre: { bg: '#14532D', font: XB, ink: '#fff', acc: '#C8F56A', size: 68, top: 1370, art: (x, e) => {
    melt(x, (y) => { hills(y, 1180, 50, '#2F8F4E', 0.3); hills(y, 1260, 42, '#14532D', 2) }, { v: [1060, 1330], a: 0.8 })
    const leaf = (a: number, b: number, s: number, r: number, c: string) => {
      x.save(); x.translate(a, b); x.rotate(r); x.beginPath(); x.moveTo(0, 0)
      x.quadraticCurveTo(s * 0.7, -s * 0.5, 0, -s * 1.5); x.quadraticCurveTo(-s * 0.7, -s * 0.5, 0, 0)
      x.fillStyle = c; x.fill(); line(x, [[0, 0], [0, -s * 1.2]], '#14532D', 5); x.restore()
    }
    leaf(900, 1330, 130, 0.5, '#C8F56A'); leaf(890, 1330, 120, -0.5, '#8FD14F')
    label(x, e, { x: TX, y: 1319, font: BL, size: 34, color: '#C8F56A', max: 660 })
  } },
  tarim: { bg: '#4A5A12', font: BL, ink: '#fff', acc: '#FFE08A', size: 70, top: 1380, art: (x, e) => {
    melt(x, (y) => { for (let i = -14; i < 15; i++) poly(y, [[540 + i * 70, 1200], [540 + i * 70 + 26, 1200], [540 + i * 190 + 70, H], [540 + i * 190, H]], '#5C6F18') }, { v: [1230, 1650] })
    for (let k = 0; k < 3; k++) {
      const a = 830 + k * 70, b = 1330
      line(x, [[a, b], [a + 10, b - 250]], '#FFE08A', 7)
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { x.save(); x.translate(a + 5 + i * 0.8, b - 110 - i * 26); x.rotate(s * 0.6); x.beginPath(); x.ellipse(0, -16, 9, 21, 0, 0, 7); x.fillStyle = '#FFD25A'; x.fill(); x.restore() }
    }
    label(x, e, { x: TX, y: 1316, font: BL, size: 28, color: '#3A4710', pill: '#FFE08A', max: 640 })
  } },
  oyun: { bg: '#12062B', font: BL, upper: true, ink: '#fff', acc: '#22D3EE', size: 68, top: 1370, art: (x, e) => {
    const s = 36
    for (let r = 0; r < 12; r++) for (let i = 0; i < 30; i++) { const z = (i * 73 + r * 151 + ((i * r) % 17) * 29) % 100, k = r / 11; if (z < k * 46 && !(r === 11 && i * s < 780)) { x.globalAlpha = 0.25 + k * 0.6; box(x, i * s, 900 + r * s, s, s, z % 7 === 0 ? '#22D3EE' : z % 5 === 0 ? '#7C3AED' : '#12062B') } }
    x.globalAlpha = 1
    x.font = `38px ${BL}`
    rr(x, TX - 14, 1296, Math.min(600, x.measureText(e.lab).width + 30), 62, 10, '#12062B')
    rr(x, 726, 1284, 276, 84, 10, '#12062B')
    const hp = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000']
    for (let k = 0; k < 3; k++) hp.forEach((r, j) => [...r].forEach((v, i) => { if (v === '1') box(x, 740 + k * 86 + i * 10, 1296 + j * 10, 10, 10, k < 2 ? '#FF3D81' : '#ffffff40') }))
    label(x, { ...e, loc: null }, { x: TX, y: 1329, font: BL, size: 38, color: '#22D3EE', max: 600 })
  } },
  magazin: { bg: '#C2185B', font: CB, ink: '#fff', acc: '#FFE3A3', size: 76, top: 1390, art: (x, e) => {
    for (let i = 0; i < 22; i++) star(x, (i * 263) % W, 1010 + ((i * 89) % 250), 8 + (i % 12), '#FFE3A399')
    star(x, 900, 1270, 70, '#FFE3A3'); star(x, 990, 1360, 34, '#fff'); star(x, 820, 1350, 24, '#fff')
    label(x, e, { x: TX, y: 1328, font: CB, size: 50, color: '#FFE3A3', lab: e.category, max: 660 })
  } },
  spor: { bg: '#0B1F3F', font: AN, upper: true, ink: '#fff', acc: '#FF8A00', size: 88, top: 1360, art: (x, e) => {
    melt(x, (y) => { for (const [o, w, c] of [[0, 34, '#FF8A00'], [60, 16, '#ffffff'], [96, 10, '#FF8A00'], [-70, 8, '#ffffff']] as const) poly(y, [[0, 1330 - o], [W, 1150 - o], [W, 1150 - o - w], [0, 1330 - o - w]], c) }, { h: [300, 1080] })
    const f = fitText(x, e.lab, BL, [40, 34, 28], 560)
    x.font = `${f.size}px ${BL}`
    const w = x.measureText(f.s).width
    x.save(); x.transform(1, 0, -0.25, 1, 0, 0); rr(x, TX + 330, 1250, w + 64, 62, 8, '#FF8A00'); x.restore()
    text(x, f.s, TX + 44, 1283, `${f.size}px ${BL}`, '#0B1F3F', 'left', 'middle')
  } },
  futbol: { bg: '#0A5A2B', font: BL, ink: '#fff', acc: '#C6F432', size: 70, top: (e) => (scoreOf(e) ? 1440 : 1350), art: (x, e) => {
    melt(x, (y) => { for (let i = 0; i < 8; i += 2) box(y, i * 135 + 135, 1200, 135, H, '#128A44'); y.beginPath(); y.arc(540, 1235, 300, 0, 7); y.strokeStyle = '#fff9'; y.lineWidth = 7; y.stroke() }, { v: [1250, 1700], a: 0.6 })
    const s = scoreOf(e)
    if (!s) return void label(x, e, { x: TX, y: 1296, font: BL, size: 34, color: '#0A3A1C', pill: '#C6F432', max: 820 })
    rr(x, 100, 1210, 880, 120, 60, '#07170DEE')
    const mid = `${s.a}-${s.b}`
    box(x, 455, 1210, 170, 120, '#C6F432')
    const m = fitText(x, mid, BL, [64, 56, 48], 158)
    text(x, m.s, 540, 1272, `${m.size}px ${BL}`, '#07170D', 'center', 'middle')
    for (const [n, a] of [[s.home!, 290], [s.away!, 790]] as const) { const f = fitText(x, up(n), BL, [38, 32, 27, 23], 290); text(x, f.s, a, 1272, `${f.size}px ${BL}`, '#fff', 'center', 'middle') }
    label(x, e, { x: 540, y: 1389, font: BL, size: 32, color: '#C6F432', center: true })
  } },
  kultur: { bg: '#F4EADB', font: CB, ink: '#3B2412', acc: '#9A5B13', size: 74, top: 1410, light: true, art: (x, e) => {
    const f = fitText(x, e.lab, CB, [32, 28, 24], 330)
    x.font = `${f.size}px ${CB}`
    const hw = Math.max(170, x.measureText(f.s).width / 2 + 36)
    for (const s of [-1, 1]) {
      const a = 540 + s * (hw + 40)
      for (const k of [0, 1]) { x.beginPath(); x.moveTo(a, 1313); x.bezierCurveTo(a + s * 90, 1313 + (k ? 60 : -60), a + s * 170, 1313 + (k ? 50 : -50), a + s * 190, 1313); x.strokeStyle = '#B8862F'; x.lineWidth = 5; x.stroke() }
      star(x, a + s * 215, 1313, 20, '#B8862F')
    }
    rr(x, 540 - hw, 1270, hw * 2, 84, 42, '#C99A3C')
    text(x, f.s, 540, 1313, `${f.size}px ${CB}`, '#3B2412', 'center', 'middle')
  } },
  muzik: { bg: '#1B0530', font: BL, ink: '#fff', acc: '#FF6AD5', size: 72, top: 1380, art: (x, e) => {
    melt(x, (y) => { for (let i = 0; i < 30; i++) { const h = 60 + Math.abs(Math.sin(i * 1.3) * Math.cos(i * 0.4)) * 240; rr(y, i * 36 + 4, 1285 - h, 27, h, 13, grad(y, 1000, 1285, '#FFC233', '#FF6AD5', '#8B2BE2')) } mask(y, 1120, 1290) }, { v: [900, 1060] })
    disc(x, TX + 32, 1330, 32, '#FF6AD5'); poly(x, [[TX + 23, 1313], [TX + 23, 1347], [TX + 51, 1330]], '#1B0530')
    label(x, e, { x: TX + 82, y: 1331, font: BL, size: 34, color: '#FF6AD5', max: 740 })
  } },
  sinema: { bg: '#0B0909', font: AN, ink: '#F7E9C4', acc: '#F5C542', size: 84, top: 1410, art: (x, e) => {
    melt(x, (y) => { for (const a of [14, W - 50]) for (let i = 0; i < 18; i++) rr(y, a, 850 + i * 62, 36, 40, 8, '#F7E9C4') }, { v: [900, 1400] })
    const f = fitText(x, e.lab, BL, [34, 30, 26], 460)
    x.font = `${f.size}px ${BL}`
    const w = Math.max(170, x.measureText(f.s).width + 36)
    x.save(); x.translate(TX, 1300); x.rotate(-0.12); rr(x, 0, -46, w, 30, 4, '#F7E9C4')
    for (let a = 6; a + 40 < w; a += 46) poly(x, [[a, -46], [a + 22, -46], [a + 8, -16], [a - 14, -16]], '#0B0909')
    x.restore()
    rr(x, TX, 1290, w, 78, 6, '#F7E9C4')
    text(x, f.s, TX + w / 2, 1331, `${f.size}px ${BL}`, '#0B0909', 'center', 'middle')
  } },
  yasam: { bg: '#FFF1E6', font: XB, ink: '#5A2A1C', acc: '#D9534F', size: 66, top: 1390, light: true, art: (x, e) => {
    melt(x, (y) => {
      const w = (a: number, c: string, p: number) => { y.beginPath(); y.moveTo(0, a); y.bezierCurveTo(280, a - 120 + p, 560, a + 120 - p, W, a - 50); y.lineTo(W, H); y.lineTo(0, H); y.fillStyle = c; y.fill() }
      w(1130, '#F2A48A', 0); w(1210, '#F9CDB8', 20); w(1290, '#FFF1E6', 30)
    }, { v: [1050, 1480], a: 0.75 })
    x.save(); x.translate(TX + 34, 1330); x.beginPath(); x.moveTo(0, 28); x.bezierCurveTo(-60, -14, -26, -50, 0, -20); x.bezierCurveTo(26, -50, 60, -14, 0, 28); x.fillStyle = '#D9534F'; x.fill(); x.restore()
    label(x, e, { x: TX + 84, y: 1327, font: XB, size: 44, color: '#D9534F', locColor: '#5A2A1C', lab: e.category.toLocaleLowerCase('tr-TR'), max: 740 })
  } },
  yasam_hikaye: { bg: '#EAE3F7', font: CB, ink: '#33245C', acc: '#C8401B', size: 72, top: 1410, light: true, art: (x, e) => {
    // defter sayfası: sağda ince dikey çizgiler, solda iri tırnak
    melt(x, (y) => { for (let i = 0; i < 9; i++) line(y, [[W - 40 - i * 46, 1120], [W - 40 - i * 46, H]], '#B7A4E0', 3) }, { v: [1180, 1500], a: 0.4 })
    for (const a of [TX + 46, TX + 168]) { disc(x, a, 1296, 48, '#E4572E'); x.beginPath(); x.moveTo(a - 48, 1298); x.bezierCurveTo(a - 52, 1226, a - 14, 1180, a + 40, 1168); x.lineTo(a + 46, 1192); x.bezierCurveTo(a + 10, 1206, a - 8, 1226, a - 6, 1256); x.closePath(); x.fillStyle = '#E4572E'; x.fill() }
    const w = label(x, { ...e, loc: null }, { x: TX + 250, y: 1296, font: CB, size: 44, color: '#33245C', lab: e.category, max: 440 })
    // fırça darbesi altı çizgi
    x.beginPath(); x.moveTo(TX + 250, 1334); x.bezierCurveTo(TX + 320, 1322, TX + 250 + w * 0.6, 1342, TX + 250 + w, 1326); x.strokeStyle = '#E4572E'; x.lineWidth = 8; x.lineCap = 'round'; x.stroke()
    if (e.loc) { const f = fitText(x, e.loc, XB, [28, 24], 260); text(x, f.s, TX + 250, 1372, `${f.size}px ${XB}`, '#6A58A0') }
  } },
  yasam_ev: { bg: '#D6F0E4', font: XB, ink: '#0F3D33', acc: '#B93C0A', size: 68, top: 1400, light: true, art: (x, e) => {
    melt(x, (y) => { for (let r = 0; r < 17; r++) for (let i = 0; i < 24; i++) disc(y, 22 + i * 46, 1140 + r * 46, 4, '#5FB697') }, { v: [1250, 1600], a: 0.55 })
    // iğneli not kâğıdı, onay kutuları
    x.save(); x.translate(850, 1240); x.rotate(0.08)
    x.shadowColor = '#0004'; x.shadowBlur = 22; x.shadowOffsetY = 8; box(x, -120, -130, 240, 250, '#FFF6C9'); x.shadowBlur = 0; x.shadowOffsetY = 0; x.shadowColor = 'transparent'
    for (let i = 0; i < 3; i++) {
      const b = -70 + i * 62
      x.beginPath(); x.roundRect(-92, b, 40, 40, 8); x.strokeStyle = '#0F3D33'; x.lineWidth = 5; x.stroke()
      if (i < 2) line(x, [[-84, b + 20], [-72, b + 32], [-44, b - 6]], '#E8590C', 9)
      rr(x, -32, b + 14, [122, 92, 110][i]!, 12, 6, '#0F3D3355')
    }
    disc(x, 3, -123, 19, '#0003'); disc(x, 0, -128, 18, '#E8590C'); disc(x, -5, -133, 6, '#ffffffaa')
    x.restore()
    label(x, e, { x: TX, y: 1340, font: BL, size: 30, color: '#fff', pill: '#0F6B55', locColor: '#0F3D33', max: 560 })
  } },
  yasam_moda: { bg: '#F7CDD6', font: SE, ink: '#3A0D1E', acc: '#A80F3A', size: 74, top: 1410, center: true, light: true, art: (x, e) => {
    // mezura: altta eriyen bant
    melt(x, (y) => { y.translate(0, 1846); y.rotate(-0.03); box(y, -20, 0, W + 60, 62, '#FFF3C4'); for (let i = 0; i < 46; i++) box(y, i * 25, 0, 4, i % 4 ? 20 : 38, '#3A0D1E') }, { v: [1780, 1850], a: 0.6 })
    // askı
    x.save(); x.translate(540, 1205); x.strokeStyle = '#3A0D1E'; x.lineWidth = 10; x.lineCap = 'round'; x.lineJoin = 'round'
    x.shadowColor = '#F7CDD6'; x.shadowBlur = 26
    x.beginPath(); x.moveTo(-26, -70); x.bezierCurveTo(-26, -112, 30, -108, 28, -68); x.bezierCurveTo(26, -42, 0, -44, 0, -16); x.stroke()
    x.beginPath(); x.moveTo(0, -16); x.lineTo(-190, 78); x.quadraticCurveTo(-206, 100, -176, 100); x.lineTo(176, 100); x.quadraticCurveTo(206, 100, 190, 78); x.closePath(); x.stroke()
    x.restore()
    label(x, e, { x: 540, y: 1365, font: XB, size: 32, color: '#A80F3A', center: true, max: 700 })
  } },
  yasam_aile: { bg: '#CBE7FB', font: BL, ink: '#14335C', acc: '#B81D57', size: 66, top: 1395, light: true, art: (x, e) => {
    melt(x, (y) => { for (const [a, b, r] of [[60, 1860, 90], [190, 1880, 110], [350, 1890, 90], [760, 1890, 90], [900, 1870, 115], [1050, 1880, 100]] as const) disc(y, a, b, r, '#fff') }, { v: [1740, 1860], a: 0.7 })
    // balonlar
    for (const [a, b, c, s] of [[640, 1120, '#FF6B6B', 1], [735, 1070, '#FFC93C', 1.1], [560, 1195, '#4DABF7', 0.8]] as const) {
      x.beginPath(); x.moveTo(a, b + 66 * s); x.quadraticCurveTo(a + 22, b + 130, 650, 1322); x.strokeStyle = '#14335C99'; x.lineWidth = 4; x.stroke()
      x.beginPath(); x.ellipse(a, b, 48 * s, 60 * s, 0, 0, 7); x.fillStyle = c; x.fill()
      poly(x, [[a - 9, b + 70 * s], [a + 9, b + 70 * s], [a, b + 56 * s]], c)
      x.beginPath(); x.ellipse(a - 16 * s, b - 22 * s, 9 * s, 16 * s, 0.5, 0, 7); x.fillStyle = '#ffffff90'; x.fill()
    }
    // oyuncak bloklar
    const block = (a: number, b: number, c: string, r: number, draw: Draw) => { x.save(); x.translate(a, b); x.rotate(r); rr(x, -48, -48, 96, 96, 14, c); rr(x, -36, -36, 72, 72, 8, '#ffffffd9'); draw(x); x.restore() }
    block(782, 1300, '#4DABF7', 0, (y) => disc(y, 0, 0, 22, '#4DABF7'))
    block(884, 1300, '#FF6B6B', 0, (y) => star(y, 0, 0, 30, '#FF6B6B'))
    block(836, 1200, '#51B36A', -0.08, (y) => poly(y, [[0, -24], [26, 20], [-26, 20]], '#51B36A'))
    label(x, e, { x: TX, y: 1340, font: BL, size: 34, color: '#B81D57', locColor: '#14335C', max: 480 })
  } },
  astroloji: { bg: '#140F35', font: CB, ink: '#F8E7B8', acc: '#E9C46A', size: 70, top: 1410, center: true, art: (x, e) => {
    for (let i = 0; i < 26; i++) star(x, (i * 211) % W, 1060 + ((i * 97) % 800), 6 + (i % 9), '#E9C46A40')
    x.save(); x.translate(540, 1236)
    for (const r of [130, 104]) { x.beginPath(); x.arc(0, 0, r, 0, 7); x.fillStyle = r > 110 ? '#140F35aa' : '#231a58'; x.fill(); x.strokeStyle = '#E9C46A'; x.lineWidth = 5; x.stroke() }
    for (let i = 0; i < 12; i++) { x.rotate(Math.PI / 6); line(x, [[0, -104], [0, -130]], '#E9C46A', 4) }
    const z = zodiacPath(e.headline)
    if (z) { x.strokeStyle = '#E9C46A'; x.lineWidth = 11; x.lineCap = 'round'; x.lineJoin = 'round'; x.stroke(new Path2D(z)) } else star(x, 0, 0, 76, '#E9C46A')
    x.restore()
  } },
  gastronomi: { bg: '#FFF6E6', font: CB, ink: '#4A1E0E', acc: '#B91C1C', size: 76, top: 1400, light: true, art: (x, e) => {
    melt(x, (y) => { const s = 45; for (let r = 0; r < 7; r++) for (let i = 0; i < 24; i++) { y.globalAlpha = i % 2 && r % 2 ? 1 : i % 2 || r % 2 ? 0.5 : 0; box(y, i * s, 1605 + r * s, s, s, '#C81E1E') } }, { v: [1700, 1980], a: 0.7 })
    x.strokeStyle = '#B91C1C'; x.lineWidth = 7; x.lineCap = 'round'
    for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(850 + i * 44, 1330); x.bezierCurveTo(820 + i * 44, 1290, 880 + i * 44, 1260, 850 + i * 44, 1215); x.stroke() }
    label(x, e, { x: TX, y: 1357, font: CB, size: 42, color: '#B91C1C', locColor: '#4A1E0E', lab: e.category, max: 720 })
  } },
  otomobil: { bg: '#23262B', font: BL, ink: '#fff', acc: '#FF7A1A', size: 72, top: 1380, art: (x, e) => {
    melt(x, (y) => { for (let i = 0; i < 6; i++) { const a = 1420 + i * 86, w = 16 + i * 9; poly(y, [[990 - w / 2, a], [990 + w / 2, a], [990 + w / 2 + 6, a + 50 + i * 5], [990 - w / 2 - 6, a + 50 + i * 5]], '#FFC400') } }, { v: [1400, 1800] })
    x.lineWidth = 22; x.lineCap = 'round'
    x.beginPath(); x.arc(860, 1240, 118, Math.PI * 0.8, Math.PI * 2.2); x.strokeStyle = '#ffffff30'; x.stroke()
    x.beginPath(); x.arc(860, 1240, 118, Math.PI * 0.8, Math.PI * 1.85); x.strokeStyle = '#FF7A1A'; x.stroke()
    for (let i = 0; i < 9; i++) { const q = Math.PI * (0.8 + i * 0.175); line(x, [[860 + Math.cos(q) * 80, 1240 + Math.sin(q) * 80], [860 + Math.cos(q) * 94, 1240 + Math.sin(q) * 94]], '#fff', 5) }
    line(x, [[860, 1240], [918, 1175]], '#FF7A1A', 10); disc(x, 860, 1240, 16, '#fff')
    label(x, e, { x: TX, y: 1319, font: BL, size: 34, color: '#FF7A1A', max: 620 })
  } },
  meteoroloji: { bg: '#0B63B8', font: BL, ink: '#fff', acc: '#FFD24A', size: 66, top: (e) => (e.facts.temp ? 1400 : 1360), art: (x, e) => {
    const k = e.facts.cond?.key
    if (k === 'gunes') { x.save(); x.translate(880, 1180); for (let i = 0; i < 12; i++) { x.rotate(Math.PI / 6); line(x, [[0, -120], [0, -158]], '#FFD24A', 12) } disc(x, 0, 0, 92, '#FFD24A'); x.restore() }
    melt(x, (y) => { for (const [a, b, r] of [[40, 1250, 110], [190, 1210, 130], [370, 1250, 110], [540, 1225, 120], [720, 1250, 110], [900, 1215, 130], [1060, 1250, 110]] as const) disc(y, a, b, r, '#5FA8E6') }, { v: [1400, 1120], a: 0.45 })
    if (k === 'yagmur' || k === 'firtina') for (let i = 0; i < 44; i++) { const a = (i * 157) % W, b = 1420 + ((i * 83) % 480); line(x, [[a, b], [a - 8, b + 34]], '#ffffff2a', 5) }
    if (k === 'kar') for (let i = 0; i < 50; i++) disc(x, (i * 157) % W, 1150 + ((i * 83) % 740), 4 + (i % 5), '#ffffff50')
    if (!e.facts.temp) return void label(x, e, { x: TX, y: 1306, font: BL, size: 34, color: '#FFD24A', max: 820 })
    const f = fitText(x, e.facts.temp, BL, [150, 120, 96], 380)
    const w = text(x, f.s, TX, 1350, `${f.size}px ${BL}`, '#fff')
    const loc = e.loc ?? e.lab
    const l = fitText(x, loc, XB, [32, 28, 24], 480)
    text(x, l.s, TX + w + 36, 1290, `${l.size}px ${XB}`, '#FFD24A')
    if (e.facts.cond) text(x, e.facts.cond.label, TX + w + 36, 1336, `32px ${MD}`, '#fff')
  } },
  deprem: { bg: '#3A0D08', font: BL, ink: '#fff', acc: '#FFB020', size: 68, top: 1420, art: (x, e) => {
    const p: Pt[] = []
    for (let i = 0; i <= 108; i++) { const q = Math.exp(-(((i - 78) / 12) ** 2)); p.push([i * 10, 1312 + (i % 2 ? 1 : -1) * (4 + q * 84)]) }
    const mag = e.facts.nums.find((n) => n.kind === 'mag')?.value
    melt(x, (y) => line(y, p, '#FF5A36', 6), { h: [280, 700] })
    if (!mag) return void label(x, e, { x: TX, y: 1314, font: BL, size: 38, color: '#3A0D08', pill: '#FFB020', max: 480 })
    rr(x, TX, 1262, 180, 100, 20, '#FFB020')
    const f = fitText(x, mag, BL, [76, 64, 52], 160)
    text(x, f.s, TX + 90, 1314, `${f.size}px ${BL}`, '#3A0D08', 'center', 'middle')
  } },
  turizm: { bg: '#FBF3E2', font: CB, ink: '#1F3A4D', acc: '#D7263D', size: 74, top: 1390, light: true, art: (x, e) => {
    melt(x, (y) => { for (let i = -1; i < 19; i++) poly(y, [[i * 62, H], [i * 62 + 31, H], [i * 62 + 61, H - 44], [i * 62 + 30, H - 44]], i % 2 ? '#D7263D' : '#1B6CA8') }, { v: [1870, 1880] })
    x.save(); x.translate(850, 1250); x.rotate(0.07)
    x.shadowColor = '#0005'; x.shadowBlur = 24; box(x, -100, -130, 200, 250, '#fff'); x.shadowBlur = 0; x.shadowColor = 'transparent'
    box(x, -82, -110, 164, 170, '#8fd0e8'); disc(x, 30, -60, 26, '#FFC233')
    poly(x, [[-82, 60], [-20, -30], [40, 60]], '#1B6CA8'); poly(x, [[0, 60], [50, -5], [82, 60]], '#124a75')
    const n = placeName(e)
    if (n) { const f = fitText(x, up(n), BL, [30, 25, 20], 176); if (!f.s.endsWith('…')) text(x, f.s, 0, 98, `${f.size}px ${BL}`, '#1F3A4D', 'center') }
    x.restore()
    x.save(); x.globalAlpha *= 0.55; x.strokeStyle = '#1F3A4D'; x.lineWidth = 5
    for (const r of [60, 44]) { x.beginPath(); x.arc(700, 1256, r, 0, 7); x.stroke() }
    x.restore()
    label(x, { ...e, loc: null }, { x: TX, y: 1322, font: CB, size: 40, color: '#D7263D', max: 520 })
  } },
  din: { bg: '#0A4A3C', font: SE, ink: '#fff', acc: '#E9C46A', size: 70, top: 1420, center: true, art: (x, e) => {
    melt(x, (y) => {
      for (let i = 0; i < 5; i++) { const a = i * 216 + 108; y.beginPath(); y.moveTo(a - 80, 1330); y.lineTo(a - 80, 1230); y.quadraticCurveTo(a - 80, 1180, a, 1140); y.quadraticCurveTo(a + 80, 1180, a + 80, 1230); y.lineTo(a + 80, 1330); y.strokeStyle = '#E9C46A'; y.lineWidth = 5; y.stroke() }
      mask(y, 1200, 1330)
    }, { v: [1040, 1200] })
    star(x, 540, 1290, 24, '#E9C46A')
    label(x, e, { x: 540, y: 1359, font: SE, size: 32, color: '#E9C46A', center: true })
  } },
  etkinlik: { bg: '#FFD23F', font: BL, ink: '#1E1B16', acc: '#B0124F', size: 66, top: 1380, tx: (e) => (e.facts.date ? 300 : TX), light: true, art: (x, e) => {
    for (let i = 0; i < 46; i++) { const a = (i * i * 37 + i * 211) % W, b = 1010 + ((i * i * 53 + i * 71) % 290); x.save(); x.translate(a, b); x.rotate(i); x.globalAlpha = 0.35 + ((b - 1010) / 310) * 0.6; box(x, -8, -5, 18, 10, ['#C2185B', '#25318A', '#3BCEAC', '#fff'][i % 4]!); x.restore() }
    const d = e.facts.date
    if (d) {
      rr(x, TX, 1330, 180, 210, 24, '#fff'); rr(x, TX, 1330, 180, 56, [24, 24, 0, 0], '#C2185B')
      text(x, up(d.mon), TX + 90, 1360, `28px ${BL}`, '#fff', 'center', 'middle')
      text(x, d.day, TX + 90, 1464, `100px ${BL}`, '#1E1B16', 'center', 'middle')
    }
    label(x, e, { x: d ? 300 : TX, y: d ? 1349 : 1334, font: BL, size: 32, color: '#B0124F', locColor: '#1E1B16', max: d ? 600 : 800 })
  } },
}

export type DesignFrame = { t: number; /** altyazı parçası ve görünürlüğü */ chunk?: string | null; chunkK?: number; /** karede görsel / video çizildi mi */ hasMedia: boolean; /** 1 = görünür, 0 = söndü */ out?: number }
export type DesignRenderer = { draw(ctx: SKRSContext2D, f: DesignFrame): void; /** altyazının taban çizgisi */ captionY: number; /** görselin yüksekliği (üstten) */ mediaH: number; /** dikey fotoğrafta yüzler üstte kalsın */ faceTop: boolean; /** kendi kapanışı (yoksa ortak kapanış kartı) */ end?: (ctx: SKRSContext2D, et: number) => void }

const stems = (s: string) => new Set(s.toLocaleLowerCase('tr-TR').replace(/['’]\p{L}+/gu, '').split(/[^\p{L}\d]+/u).filter((w) => w.length > 2).map((w) => w.slice(0, 5)))
/** Cümle başlığı tekrar mı ediyor? Başlığın çoğu içinde ve eklediği yeni kelime azsa evet. */
export function repeatsHeadline(sentence: string, headline: string): boolean {
  const h = stems(headline), s = stems(sentence)
  if (!h.size || !s.size) return false
  const shared = [...h].filter((w) => s.has(w)).length
  const ratio = shared / h.size, added = s.size - shared
  return (ratio >= 0.6 && added < 4) || (ratio >= 0.8 && added < 6)
}

/** Kısa açıklama: özetin ilk cümlesi (tek satır, sığmazsa iki satır), yoksa metinden sığan ilk tam cümle; sığan yoksa yazılmaz. */
function dekOf(c: DesignContent, lines: (s: string) => string[], maxLines: number): string[] | null {
  const clean = (s: string) => s.replace(/\s+/g, ' ').trim().replace(/[.…]+$/u, '')
  const list = [clean(c.summary ?? '').split(/(?<=[.!?])(?<!\d\.)\s+(?=[\p{Lu}\d"“«])/u)[0] ?? '', ...c.facts.sentences].map(clean).filter((s) => s.length > 8 && !repeatsHeadline(s, c.headline))
  for (const s of list) {
    const l = lines(s)
    if (l.length <= maxLines) return l
  }
  return null
}

export type DesignBrand = { sign: string | null; url: string | null }
/** Video imzası → bantta ve kapanışta görünen ad / adres. */
export function designBrand(sig: VideoSignature | null | undefined): DesignBrand {
  if (!sig || sig.mode === 'nahaber') return { sign: 'NaHaber', url: 'nahaber.com' }
  const handle = sig.mode === 'custom' ? sig.handle?.trim().replace(/^@/, '') || null : null
  const name = sig.mode === 'custom' ? sig.name?.trim() || null : null
  return { sign: name ?? handle, url: handle ? `@${handle}` : null }
}

/** Sağlık: mevcut Net Bakış düzeni, aynı arayüzle. */
function netDesign(c: DesignContent, brand: DesignBrand): DesignRenderer {
  const items = netItems(c.facts)
  return {
    captionY: 0, mediaH: NET_MEDIA_H, faceTop: true,
    draw(ctx, f) {
      const out = f.out ?? 1
      const y = drawNet(ctx, { t: f.t, headline: c.headline, category: c.category, place: c.place, hasMedia: f.hasMedia, sign: brand.sign, items, out })
      const k = (f.chunkK ?? 1) * out
      if (f.chunk && k > 0) { ctx.save(); ctx.globalAlpha *= k; captionBox(ctx, f.chunk, { x: TX, y: y + 44, width: FW, ink: NET.ink, acc: NET.band, box: '#00000010' }); ctx.restore() }
    },
    end: (ctx, et) => drawNetEnd(ctx, et, { sign: brand.sign, category: c.category, url: brand.url }),
  }
}

/** Anlatım altyazısı: ilk yarı yazı renginde, devamı tasarımın vurgu renginde; tek satır, hafif kutu. */
function captionBox(ctx: SKRSContext2D, chunk: string, o: { x: number; y: number; width: number; ink: string; acc: string; box: string; center?: boolean }) {
  const words = chunk.split(/\s+/).filter(Boolean)
  if (!words.length) return
  let z = 42
  for (const s of [42, 38, 34, 30]) { z = s; ctx.font = `${s}px ${XB}`; if (ctx.measureText(words.join(' ')).width <= o.width) break }
  const cut = words.length > 1 ? Math.max(1, Math.floor(words.length / 2)) : 0
  const a = cut ? `${words.slice(0, cut).join(' ')} ` : ''
  const b = words.slice(cut).join(' ')
  const wa = ctx.measureText(a).width, w = wa + ctx.measureText(b).width
  const x0 = o.center ? o.x - w / 2 : o.x
  rr(ctx, x0 - 16, o.y - 46, w + 32, 66, 12, o.box)
  text(ctx, a, x0, o.y, `${z}px ${XB}`, o.ink)
  text(ctx, b, x0 + wa, o.y, `${z}px ${XB}`, o.acc)
}

export function createCategoryDesign(id: CategoryDesignId, c: DesignContent, brand: DesignBrand = { sign: 'NaHaber', url: 'nahaber.com' }): DesignRenderer {
  if (id === 'saglik') return netDesign(c, brand)
  const d = D[id]
  const env: Env = { ...c, lab: id === 'son_dakika' ? 'SON DAKİKA' : id === 'kaza' ? 'TRAFİK KAZASI' : up(c.category), loc: c.place?.trim() ? up(c.place.trim()) : null }
  const top = typeof d.top === 'function' ? d.top(env) : d.top
  const tx = (typeof d.tx === 'function' ? d.tx(env) : d.tx) ?? TX
  const width = d.center ? 900 : W - tx - SAFE.right + 60
  const head = (d.upper ? up(c.headline) : c.headline).replace(/\s+/g, ' ').trim()
  const mx = createCanvas(8, 8).getContext('2d')
  const wrap = (s: number, max?: number) => { mx.font = `${s}px ${d.font}`; return wrapLines((q) => mx.measureText(q).width, head, width, max) }
  // iki satıra sığıyorsa büyük; sığmazsa küçülerek üç, gerekirse dört satır (başlık kesilmesin)
  let size = d.size
  let lines = wrap(size)
  while (lines.length > 2 && size > d.size - 12) lines = wrap((size -= 4))
  while (lines.length > 3 && size > 48) lines = wrap((size -= 4))
  if (lines.length > 4) while (lines.length > 4 && size > 38) lines = wrap((size -= 2))
  if (lines.length > 4) lines = wrap(size, 4)
  const lh = size * 1.12
  const ax = d.center ? 540 : tx
  const al = d.center ? 'center' as const : 'left' as const
  const y0 = top + size * 0.8
  const dekY = y0 + (lines.length - 1) * lh + Math.max(lh, 64)
  // üç satırlık başlıkta yer kalmazsa açıklama yazılmaz; altyazı her zaman sığar
  const dek = dekY + 78 <= CAP_MAX_Y ? dekOf(c, (s) => { mx.font = `28px ${MD}`; return wrapLines((q) => mx.measureText(q).width, s, width) }, dekY + 114 <= CAP_MAX_Y ? 2 : 1) : null
  const captionY = Math.min(CAP_MAX_Y, dek ? dekY + 42 + dek.length * 36 : dekY + 24)

  const base = layer(soft(d.bg))
  const art = layer((x) => d.art(x, env))
  const headLayer = layer((x) => {
    lines.forEach((l, i) => {
      const y = y0 + i * lh
      if (d.hl) { x.font = `${size}px ${d.font}`; box(x, tx - 8, y - size * 0.42, x.measureText(l).width + 16, size * 0.5, d.hl) }
      text(x, l, ax, y, `${size}px ${d.font}`, d.ink, al)
    })
  })
  const dekLayer = dek ? layer((x) => { const f = fitText(x, dek[0]!, MD, dek.length > 1 ? [28] : [34, 31, 28], width); dek.forEach((s, i) => text(x, s, ax, dekY + i * 36, `${f.size}px ${MD}`, d.light ? `${d.ink}cc` : '#ffffffd0', al)) }) : null
  let artFade: Canvas | null = null
  return {
    captionY, mediaH: DESIGN_MEDIA_H, faceTop: true,
    draw(ctx, f) {
      const out = f.out ?? 1
      ctx.save()
      if (f.hasMedia) ctx.drawImage(base, 0, OY)
      else { box(ctx, 0, 0, W, H, d.bg); ctx.translate(0, NO_MEDIA_DY) }
      const put = (l: Canvas, k: number, rise: number) => {
        if (k <= 0 || out <= 0) return
        ctx.save()
        ctx.globalAlpha *= k * out
        ctx.drawImage(l, 0, OY + (1 - k) ** 2 * rise)
        ctx.restore()
      }
      // ilk karede süsleme ve başlık kısmen görünür (akıştaki küçük resim boş kalmasın)
      put(f.hasMedia ? art : (artFade ??= fadeBottom(art)), 0.4 + 0.6 * span(f.t, 0, 0.45), 18)
      put(headLayer, 0.35 + 0.65 * span(f.t, 0.1, 0.55), 26)
      if (dekLayer) put(dekLayer, span(f.t, 0.6, 1), 18)
      const ck = (f.chunkK ?? 1) * out
      if (f.chunk && ck > 0) { ctx.save(); ctx.globalAlpha *= ck; captionBox(ctx, f.chunk, { x: ax, y: captionY, width, ink: d.ink, acc: d.acc, box: d.light ? '#00000010' : '#ffffff1f', center: d.center }); ctx.restore() }
      ctx.restore()
    },
  }
}
