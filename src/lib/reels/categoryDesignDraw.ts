/**
 * KATEGORİ TASARIMLARI — çizim (17 Ara 2026, kullanıcı onaylı örneklerden).
 * Zemin rengi görsele doğru azalarak karışır: kesik kenar, çerçeve, tam boy şerit yok.
 * Rakam, skor, derece, tarih ve burç yalnız haber metninde varsa çizilir (kalipFacts; uydurma yok).
 * Değişmeyen katmanlar video başına bir kez hazırlanır; karede yalnız saydamlık ve altyazı.
 */
import { createCanvas, type Canvas, type SKRSContext2D } from '@napi-rs/canvas'
import { FONT_ANTON as AN, FONT_BLACK as BL, FONT_CASLON_B as CB, FONT_MD as MD, FONT_SERIF as SE, FONT_XB as XB, SAFE, span, type VideoSignature } from './reelTheme'
import { REEL_H as H, REEL_W as W, wrapLines } from './timeline'
import { NET, NET_MEDIA_H, drawNet, drawNetEnd, netItems } from './netLayout'
import { captionBox, dekOf, designLabel, type DesignContent, type DesignRenderer } from './designText'
import type { CategoryDesignId } from './categoryDesigns'
import { createTopicDesign, TOPIC_FILLS } from './topicDesignDraw'
import { isTopicId, TOPIC_FALLBACK, type TopicId } from './topicFacts'
import { isPublicSiteClosed } from '@/lib/siteMode'

/**
 * Dolgu: yalnız ekranın alttaki dörtte biri (480 piksel) tam dolu; üstü görsele azalarak karışır.
 * Renkler NaHaber logosundan: lacivert, kırmızı ve bunların koyu tonları. Kahverengi ve açık renk dolgu kullanılmaz.
 */
export const FILL_Y = 1440
const FADE_Y = 1060
/** Görsel dolgunun altına kadar iner (kenarı görünmez) */
export const DESIGN_MEDIA_H = 1450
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
/** Dolgu rengi; `c2` varsa soldan sağa ikinci renge döner. */
const fillOf = (x: X, c: string, c2?: string) => { if (!c2) return c; const g = x.createLinearGradient(0, H, W, FADE_Y); g.addColorStop(0.25, c); g.addColorStop(1, c2); return g }
const soft = (c: string, c2?: string): Draw => (x) => {
  box(x, 0, FADE_Y, W, H - FADE_Y, fillOf(x, c, c2))
  x.globalCompositeOperation = 'destination-in'
  const g = x.createLinearGradient(0, FADE_Y, 0, FILL_Y)
  for (let i = 0; i <= 16; i++) { const k = i / 16; g.addColorStop(k, `rgba(0,0,0,${k * k * (3 - 2 * k)})`) }
  box(x, 0, OY, W, H - OY, g)
}

/** Görselsiz haberde katman yukarı kayar; alt kenarı kesik durmasın diye eriyerek biter. */
const fadeBottom = (src: Canvas): Canvas => layer((x) => {
  x.drawImage(src, 0, OY)
  x.globalCompositeOperation = 'destination-in'
  box(x, 0, OY, W, H - OY, '#000')
  x.globalCompositeOperation = 'destination-out'
  box(x, 0, H - 260, W, 260, grad(x, H - 260, H - 10, '#0000', '#000'))
})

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
  bg: string; bg2?: string; font: string; upper?: boolean; ink: string; acc: string; size: number
  top: number | ((e: Env) => number); tx?: number | ((e: Env) => number); center?: boolean; light?: boolean; hl?: string
  art: (x: X, e: Env) => void
  /** ekranın altına sabit süsleme (yazı kısaysa içerikle birlikte aşağı kaymaz) */
  floor?: (x: X) => void
}

const scoreOf = (e: Env) => (e.facts.score?.home && e.facts.score.away ? e.facts.score : null)

const D: Record<Exclude<CategoryDesignId, 'saglik' | TopicId>, Design> = {
  son_dakika: { bg: '#C4001A', bg2: '#8E0014', font: AN, upper: true, ink: '#fff', acc: '#FFD400', size: 84, top: 1370, art: (x, e) => {
    melt(x, (y) => { y.translate(0, 1298); y.rotate(-0.12); text(y, `${e.lab}  ${e.lab}  ${e.lab}`, -20, 640, `150px ${AN}`, '#fff') }, { v: [1650, 1900], a: 0.2 })
    x.font = `40px ${BL}`
    const w = Math.min(560, x.measureText(e.lab).width)
    rr(x, TX, 1220, w + 64, 84, 42, '#fff')
    const f = fitText(x, e.lab, BL, [40, 34, 28], 560)
    text(x, f.s, TX + 32, 1264, `${f.size}px ${BL}`, '#C4001A', 'left', 'middle')
    if (e.loc) { x.font = `30px ${XB}`; if (x.measureText(e.loc).width < 340) text(x, e.loc, TX + w + 90, 1264, `30px ${XB}`, '#fff', 'left', 'middle') }
  } },
  gundem: { bg: '#071630', font: BL, ink: '#fff', acc: '#FF5A64', size: 68, top: 1300, tx: 116, art: (x, e) => {
    melt(x, (y) => box(y, TX, 1150, 10, 430, '#E31B23'), { v: [1150, 1330] })
    label(x, e, { x: TX + 32, y: 1235, font: XB, size: 28, color: '#fff', pill: '#E31B23', max: 760 })
  } },
  yerel: { bg: '#0A2550', font: XB, ink: '#fff', acc: '#FFD98A', size: 64, top: 1390, floor: (x) => {
    melt(x, (y) => { for (let i = -4; i < 24; i++) line(y, [[i * 62, H], [i * 62 + 330, 1440]], '#FFD98A', 3) }, { v: [1480, 1860], a: 0.16 })
  }, art: (x, e) => {
    label(x, { ...e, loc: null }, { x: TX, y: 1333, font: XB, size: 32, color: '#0A2550', pill: '#FFD98A', lab: e.loc ?? e.lab, max: 760 })
  } },

  asayis: { bg: '#0A0D14', font: BL, ink: '#fff', acc: '#FFC400', size: 72, top: 1350, art: (x, e) => {
    melt(x, (y) => { y.translate(W / 2, 1190); y.rotate(-0.2); box(y, -700, -34, 1400, 68, '#FFC400'); for (let i = -9; i < 10; i++) poly(y, [[i * 150 - 30, -34], [i * 150 + 30, -34], [i * 150 - 10, 34], [i * 150 - 70, 34]], '#111') }, { h: [300, 900] })
    label(x, e, { x: TX, y: 1300, font: BL, size: 28, color: '#111', pill: '#FFC400', max: 800 })
  } },
  kaza: { bg: '#0D1426', bg2: '#8E0A1C', font: BL, ink: '#fff', acc: '#FFB3B9', size: 70, top: 1372, art: (x, e) => {
    // viraj yön levhaları: kırmızı-beyaz, sola doğru görsele karışır
    melt(x, (y) => {
      y.translate(0, 1168); y.rotate(-0.05)
      box(y, 200, 0, 1000, 92, '#fff')
      for (let i = 0; i < 12; i++) { const a = 230 + i * 84; poly(y, [[a, 0], [a + 42, 0], [a + 80, 46], [a + 42, 92], [a, 92], [a + 38, 46]], '#D0021B') }
    }, { h: [330, 820] })
    // fren izi
    melt(x, (y) => { for (const o of [0, 120]) { y.beginPath(); y.moveTo(640 + o, H + 20); y.bezierCurveTo(700 + o, 1760, 980 + o, 1640, 930 + o, 1380); y.strokeStyle = '#fff'; y.lineWidth = 40; y.setLineDash([16, 9]); y.stroke() } }, { v: [1380, 1800], a: 0.1 })
    label(x, e, { x: TX, y: 1318, font: BL, size: 34, color: '#fff', pill: '#E31B23', locColor: '#fff', max: 820 })
  } },
  siyaset: { bg: '#0B1B3D', bg2: '#5E1024', font: SE, ink: '#fff', acc: '#FFB3B9', size: 68, top: 1380, floor: (x) => {
    x.save(); x.globalAlpha *= 0.13
    for (let r = 0; r < 7; r++) for (let i = 0; i <= 26 + r * 4; i++) { const q = Math.PI * (i / (26 + r * 4)); disc(x, 540 - Math.cos(q) * (300 + r * 64), 1960 - Math.sin(q) * (150 + r * 46), 9, '#fff') }
    x.restore()
  }, art: (x, e) => {
    const w = label(x, e, { x: 540, y: 1330, font: XB, size: 30, color: '#fff', center: true, max: 560 })
    for (const s of [-1, 1]) line(x, [[540 + s * (w / 2 + 34), 1330], [540 + s * (w / 2 + 190), 1330]], '#FF2A36', 5)
  } },

  dunya: { bg: '#062A4F', font: BL, ink: '#fff', acc: '#8CC4FF', size: 64, top: 1330, art: (x, e) => {
    melt(x, (y) => {
      y.beginPath(); y.arc(540, 2240, 1120, 0, 7); y.clip(); y.strokeStyle = '#8CC4FF'; y.lineWidth = 3
      for (let i = -4; i < 5; i++) { y.beginPath(); y.ellipse(540, 2240, Math.abs(i) * 250 + 1, 1120, 0, 0, 7); y.stroke() }
      for (let i = 0; i < 7; i++) { y.beginPath(); y.ellipse(540, 1180 + i * 150, 1200, 60 + i * 20, 0, 0, Math.PI); y.stroke() }
    }, { v: [1060, 1500], a: 0.4 })
    label(x, e, { x: 540, y: 1230, font: BL, size: 32, color: '#062A4F', pill: '#8CC4FF', center: true, pad: 34, h: 60 })
  } },
  ekonomi: { bg: '#08101F', font: BL, ink: '#fff', acc: '#F2B31A', size: 68, top: 1370, floor: (x) => {
    melt(x, (y) => { for (let i = 0; i < 6; i++) line(y, [[0, 1500 + i * 76], [W, 1500 + i * 76]], '#F2B31A', 2) }, { v: [1460, 1800], a: 0.22 })
  }, art: (x, e) => {
    const w = label(x, e, { x: TX, y: 1325, font: BL, size: 32, color: '#F2B31A', max: 800 })
    rr(x, TX, 1354, w, 6, 3, '#F2B31A')
  } },

  emlak: { bg: '#0E2F66', font: XB, ink: '#fff', acc: '#FFD166', size: 68, top: 1380, art: (x, e) => {
    melt(x, (y) => { for (let i = 0; i < 28; i++) line(y, [[i * 40, 1100], [i * 40, H]], '#6E9BDC', 2); for (let i = 0; i < 21; i++) line(y, [[0, 1100 + i * 40], [W, 1100 + i * 40]], '#6E9BDC', 2) }, { v: [1150, 1500], a: 0.35 })
    label(x, e, { x: TX, y: 1330, font: BL, size: 34, color: '#FFD166', locColor: '#FFFFFF', max: 820 })
  } },
  kariyer: { bg: '#123C8C', font: BL, ink: '#fff', acc: '#FFE08A', size: 68, top: 1350, floor: (x) => {
    melt(x, (y) => { for (let i = 0; i < 7; i++) poly(y, [[i * 190 - 60, H], [i * 190 + 10, H], [i * 190 + 190, 1440], [i * 190 + 120, 1440]], '#fff') }, { v: [1460, 1900], a: 0.09 })
  }, art: (x, e) => {
    box(x, TX, 1264, 10, 60, '#FFE08A')
    label(x, e, { x: TX + 30, y: 1294, font: BL, size: 38, color: '#FFE08A', max: 780 })
  } },

  teknoloji: { bg: '#060B24', font: XB, ink: '#fff', acc: '#7CF5FF', size: 66, top: 1340, floor: (x) => {
    melt(x, (y) => {
      for (const [b, c] of [[1560, 240], [1640, 420], [1720, 150], [1800, 330]] as const) { line(y, [[0, b], [c, b], [c + 70, b + 70], [c + 70, H]], '#7CF5FF', 3); line(y, [[W, b - 30], [W - c, b - 30], [W - c - 70, b + 40], [W - c - 70, H]], '#7CF5FF', 3) }
    }, { v: [1480, 1860], a: 0.2 })
  }, art: (x, e) => {
    label(x, e, { x: TX, y: 1290, font: XB, size: 34, color: '#7CF5FF', lab: `< ${designLabel(e).toLocaleLowerCase('tr-TR')} />`, max: 820 })
  } },

  egitim: { bg: '#0C2A57', font: XB, ink: '#fff', acc: '#FFE36E', size: 68, top: 1380, tx: 170, hl: '#E31B23', art: (x, e) => {
    melt(x, (y) => { for (let i = 0; i < 14; i++) line(y, [[0, 1218 + i * 56], [W, 1218 + i * 56]], '#4F7FC055', 3); line(y, [[140, 1100], [140, H]], '#FF5A64', 4) }, { v: [1180, 1420] })
    label(x, e, { x: 170, y: 1331, font: BL, size: 32, color: '#FFE36E', locColor: '#fff', max: 780 })
  } },
  cevre: { bg: '#06283B', font: XB, ink: '#fff', acc: '#C8F56A', size: 68, top: 1370, art: (x, e) => {
    melt(x, (y) => { hills(y, 1180, 50, '#17705F', 0.3); hills(y, 1260, 42, '#06283B', 2) }, { v: [1060, 1330], a: 0.8 })
    label(x, e, { x: TX, y: 1319, font: BL, size: 34, color: '#C8F56A', max: 820 })
  } },
  tarim: { bg: '#0A1F3A', font: BL, ink: '#fff', acc: '#FFE08A', size: 70, top: 1380, art: (x, e) => {
    melt(x, (y) => { for (let i = -14; i < 15; i++) poly(y, [[540 + i * 70, 1200], [540 + i * 70 + 26, 1200], [540 + i * 190 + 70, H], [540 + i * 190, H]], '#17406F') }, { v: [1230, 1650] })
    label(x, e, { x: TX, y: 1316, font: BL, size: 28, color: '#0A1F3A', pill: '#FFE08A', max: 820 })
  } },
  oyun: { bg: '#0B0A2A', font: BL, upper: true, ink: '#fff', acc: '#22D3EE', size: 68, top: 1370, art: (x, e) => {
    const s = 36
    for (let r = 0; r < 12; r++) for (let i = 0; i < 30; i++) { const z = (i * 73 + r * 151 + ((i * r) % 17) * 29) % 100, k = r / 11; if (z < k * 46 && !(r === 11 && i * s < 780)) { x.globalAlpha = 0.25 + k * 0.6; box(x, i * s, 900 + r * s, s, s, z % 7 === 0 ? '#22D3EE' : z % 5 === 0 ? '#7C3AED' : '#0B0A2A') } }
    x.globalAlpha = 1
    x.font = `38px ${BL}`
    rr(x, TX - 14, 1296, Math.min(600, x.measureText(e.lab).width + 30), 62, 10, '#0B0A2A')
    label(x, { ...e, loc: null }, { x: TX, y: 1329, font: BL, size: 38, color: '#22D3EE', max: 600 })
  } },
  magazin: { bg: '#A8062C', bg2: '#4A0A34', font: CB, ink: '#fff', acc: '#FFE3A3', size: 76, top: 1390, floor: (x) => {
    melt(x, (y) => { for (let i = 0; i < 12; i++) line(y, [[i * 130 - 200, H], [i * 130 + 260, 1440]], '#FFE3A3', i % 3 ? 2 : 6) }, { h: [300, 1080], a: 0.2 })
  }, art: (x, e) => {
    label(x, e, { x: TX, y: 1328, font: CB, size: 50, color: '#FFE3A3', lab: designLabel(e), max: 820 })
  } },

  spor: { bg: '#0B1F3F', font: AN, upper: true, ink: '#fff', acc: '#FF8088', size: 88, top: 1360, art: (x, e) => {
    melt(x, (y) => { for (const [o, w, c] of [[0, 34, '#E31B23'], [60, 16, '#ffffff'], [96, 10, '#E31B23'], [-70, 8, '#ffffff']] as const) poly(y, [[0, 1330 - o], [W, 1150 - o], [W, 1150 - o - w], [0, 1330 - o - w]], c) }, { h: [300, 1080] })
    const f = fitText(x, e.lab, BL, [40, 34, 28], 560)
    x.font = `${f.size}px ${BL}`
    const w = x.measureText(f.s).width
    x.save(); x.transform(1, 0, -0.25, 1, 0, 0); rr(x, TX + 330, 1250, w + 64, 62, 8, '#E31B23'); x.restore()
    text(x, f.s, TX + 44, 1283, `${f.size}px ${BL}`, '#fff', 'left', 'middle')
  } },
  futbol: { bg: '#05242B', font: BL, ink: '#fff', acc: '#C6F432', size: 70, top: (e) => (scoreOf(e) ? 1440 : 1350), art: (x, e) => {
    melt(x, (y) => { for (let i = 0; i < 8; i += 2) box(y, i * 135 + 135, 1200, 135, H, '#12805A'); y.beginPath(); y.arc(540, 1235, 300, 0, 7); y.strokeStyle = '#fff9'; y.lineWidth = 7; y.stroke() }, { v: [1250, 1700], a: 0.6 })
    const s = scoreOf(e)
    if (!s) return void label(x, e, { x: TX, y: 1296, font: BL, size: 34, color: '#05242B', pill: '#C6F432', max: 820 })
    rr(x, 100, 1210, 880, 120, 60, '#07170DEE')
    const mid = `${s.a}-${s.b}`
    box(x, 455, 1210, 170, 120, '#C6F432')
    const m = fitText(x, mid, BL, [64, 56, 48], 158)
    text(x, m.s, 540, 1272, `${m.size}px ${BL}`, '#07170D', 'center', 'middle')
    for (const [n, a] of [[s.home!, 290], [s.away!, 790]] as const) { const f = fitText(x, up(n), BL, [38, 32, 27, 23], 290); text(x, f.s, a, 1272, `${f.size}px ${BL}`, '#fff', 'center', 'middle') }
    label(x, e, { x: 540, y: 1389, font: BL, size: 32, color: '#C6F432', center: true })
  } },
  kultur: { bg: '#3A0A22', bg2: '#0B1436', font: CB, ink: '#FBEBD3', acc: '#E9C46A', size: 74, top: 1410, art: (x, e) => {
    const f = fitText(x, e.lab, CB, [32, 28, 24], 330)
    x.font = `${f.size}px ${CB}`
    const hw = x.measureText(f.s).width / 2 + 40
    for (const s of [-1, 1]) for (const d of [-7, 7]) line(x, [[540 + s * (hw + 26), 1323 + d], [540 + s * (hw + 250 - Math.abs(d - 7) * 4), 1323 + d]], '#E9C46A', 3)
    rr(x, 540 - hw, 1286, hw * 2, 74, 37, '#E9C46A')
    text(x, f.s, 540, 1324, `${f.size}px ${CB}`, '#3A0A22', 'center', 'middle')
  } },

  muzik: { bg: '#160A33', bg2: '#5A0A3C', font: BL, ink: '#fff', acc: '#FF6AD5', size: 72, top: 1380, floor: (x) => {
    melt(x, (y) => { for (let i = 0; i < 30; i++) { const h = 60 + Math.abs(Math.sin(i * 1.3) * Math.cos(i * 0.4)) * 330; rr(y, i * 36 + 4, H + 20 - h, 27, h, 13, grad(y, 1560, H, '#FFC233', '#FF6AD5', '#8B2BE2')) } }, { v: [1500, 1900], a: 0.4 })
  }, art: (x, e) => {
    label(x, e, { x: TX, y: 1327, font: BL, size: 34, color: '#160A33', pill: '#FF6AD5', max: 820 })
  } },

  sinema: { bg: '#0B0909', font: AN, ink: '#F7E9C4', acc: '#F5C542', size: 84, top: 1410, floor: (x) => {
    melt(x, (y) => { for (const a of [14, W - 50]) for (let i = 0; i < 8; i++) rr(y, a, 1440 + i * 62, 36, 40, 8, '#F7E9C4') }, { v: [1400, 1700], a: 0.5 })
  }, art: (x, e) => {
    const f = fitText(x, e.lab, BL, [34, 30, 26], 460)
    x.font = `${f.size}px ${BL}`
    const w = x.measureText(f.s).width + 44
    rr(x, TX, 1290, w, 70, 6, '#F7E9C4')
    text(x, f.s, TX + w / 2, 1327, `${f.size}px ${BL}`, '#0B0909', 'center', 'middle')
  } },

  yasam: { bg: '#0B2A55', font: XB, ink: '#fff', acc: '#FF9AA2', size: 66, top: 1390, art: (x, e) => {
    melt(x, (y) => {
      const w = (a: number, c: string, p: number) => { y.beginPath(); y.moveTo(0, a); y.bezierCurveTo(280, a - 120 + p, 560, a + 120 - p, W, a - 50); y.lineTo(W, H); y.lineTo(0, H); y.fillStyle = c; y.fill() }
      w(1130, '#E31B23', 0); w(1210, '#8E0F3A', 20); w(1290, '#0B2A55', 30)
    }, { v: [1050, 1480], a: 0.75 })
    label(x, e, { x: TX, y: 1327, font: XB, size: 44, color: '#fff', lab: designLabel(e).toLocaleLowerCase('tr-TR'), max: 820 })
  } },
  yasam_hikaye: { bg: '#141B4A', font: CB, ink: '#fff', acc: '#FF9AA2', size: 72, top: 1410, art: (x, e) => {
    // sağda ince dikey çizgiler
    melt(x, (y) => { for (let i = 0; i < 9; i++) line(y, [[W - 40 - i * 46, 1120], [W - 40 - i * 46, H]], '#7F8EE0', 3) }, { v: [1180, 1500], a: 0.4 })
    const w = label(x, e, { x: TX, y: 1318, font: CB, size: 44, color: '#FFFFFF', lab: designLabel(e), max: 820 })
    // fırça darbesi altı çizgi
    x.beginPath(); x.moveTo(TX, 1356); x.bezierCurveTo(TX + 70, 1344, TX + w * 0.6, 1364, TX + w, 1348); x.strokeStyle = '#E31B23'; x.lineWidth = 8; x.lineCap = 'round'; x.stroke()
  } },
  yasam_ev: { bg: '#0A3350', font: XB, ink: '#fff', acc: '#FFD166', size: 68, top: 1400, art: (x, e) => {
    melt(x, (y) => { for (let r = 0; r < 17; r++) for (let i = 0; i < 24; i++) disc(y, 22 + i * 46, 1140 + r * 46, 4, '#5FB0D6') }, { v: [1250, 1600], a: 0.55 })
    label(x, e, { x: TX, y: 1340, font: BL, size: 30, color: '#fff', pill: '#E31B23', max: 820 })
  } },
  yasam_moda: { bg: '#7A0A2A', bg2: '#2E0A34', font: SE, ink: '#fff', acc: '#FFC2CF', size: 74, top: 1410, center: true, floor: (x) => {
    melt(x, (y) => { for (let i = 0; i < 40; i++) line(y, [[i * 28 - 10, 1440], [i * 28 - 10, H]], '#FFC2CF', 2) }, { v: [1500, 1900], a: 0.2 })
  }, art: (x, e) => {
    const w = label(x, e, { x: 540, y: 1358, font: XB, size: 32, color: '#FFC2CF', center: true, max: 700 })
    line(x, [[540 - w / 2, 1318], [540 + w / 2, 1318]], '#FFC2CF', 3)
  } },

  yasam_aile: { bg: '#1450A8', font: BL, ink: '#fff', acc: '#FFE08A', size: 66, top: 1395, floor: (x) => {
    for (const [a, b, r] of [[930, 1560, 150], [1060, 1780, 190], [760, 1860, 120], [120, 1900, 130], [430, 1930, 90]] as const) disc(x, a, b, r, '#ffffff12')
  }, art: (x, e) => {
    label(x, e, { x: TX, y: 1340, font: BL, size: 32, color: '#1450A8', pill: '#FFE08A', max: 820 })
  } },

  astroloji: { bg: '#140F35', font: CB, ink: '#F8E7B8', acc: '#E9C46A', size: 70, top: 1410, center: true, floor: (x) => {
    for (let i = 0; i < 60; i++) disc(x, (i * 211) % W, 1430 + ((i * 97) % 480), 2 + (i % 3), '#E9C46A55')
  }, art: (x, e) => {
    label(x, e, { x: 540, y: 1358, font: CB, size: 38, color: '#E9C46A', lab: designLabel(e), center: true, max: 700 })
  } },

  gastronomi: { bg: '#A30F1E', bg2: '#5E0A1E', font: CB, ink: '#fff', acc: '#FFE3A3', size: 76, top: 1400, floor: (x) => {
    melt(x, (y) => { const s = 45; for (let r = 0; r < 7; r++) for (let i = 0; i < 24; i++) { y.globalAlpha = i % 2 && r % 2 ? 1 : i % 2 || r % 2 ? 0.5 : 0; box(y, i * s, 1605 + r * s, s, s, '#fff') } }, { v: [1700, 1980], a: 0.22 })
  }, art: (x, e) => {
    label(x, e, { x: TX, y: 1357, font: CB, size: 42, color: '#FFE3A3', lab: designLabel(e), max: 720 })
  } },
  otomobil: { bg: '#111827', font: BL, ink: '#fff', acc: '#FF7A1A', size: 72, top: 1380, art: (x, e) => {
    melt(x, (y) => { for (let i = 0; i < 6; i++) { const a = 1420 + i * 86, w = 16 + i * 9; poly(y, [[990 - w / 2, a], [990 + w / 2, a], [990 + w / 2 + 6, a + 50 + i * 5], [990 - w / 2 - 6, a + 50 + i * 5]], '#FFC400') } }, { v: [1400, 1800] })
    label(x, e, { x: TX, y: 1319, font: BL, size: 34, color: '#FF7A1A', max: 820 })
  } },
  meteoroloji: { bg: '#0B3F86', font: BL, ink: '#fff', acc: '#FFD24A', size: 66, top: (e) => (e.facts.temp ? 1400 : 1360), floor: (x) => {
    melt(x, (y) => { for (let i = 0; i < 7; i++) { y.beginPath(); y.moveTo(-20, 1500 + i * 66); y.bezierCurveTo(300, 1420 + i * 66, 640, 1600 + i * 60, W + 20, 1480 + i * 66); y.strokeStyle = '#9CC8FF'; y.lineWidth = 3; y.stroke() } }, { v: [1460, 1800], a: 0.25 })
  }, art: (x, e) => {
    if (!e.facts.temp) return void label(x, e, { x: TX, y: 1306, font: BL, size: 34, color: '#FFD24A', max: 820 })
    const f = fitText(x, e.facts.temp, BL, [150, 120, 96], 380)
    const w = text(x, f.s, TX, 1350, `${f.size}px ${BL}`, '#fff')
    const loc = e.loc ?? e.lab
    const l = fitText(x, loc, XB, [32, 28, 24], 480)
    text(x, l.s, TX + w + 36, 1290, `${l.size}px ${XB}`, '#FFD24A')
    if (e.facts.cond) text(x, e.facts.cond.label, TX + w + 36, 1336, `32px ${MD}`, '#fff')
  } },
  yangin: { bg: '#0D1426', bg2: '#7E0A14', font: BL, ink: '#fff', acc: '#FFB36B', size: 70, top: 1380, floor: (x) => {
    // kıvılcımlar: alttan yukarı seyrelen küçük noktalar
    melt(x, (y) => { for (let i = 0; i < 60; i++) { const a = (i * 157) % W, b = 1880 - ((i * 97) % 520); disc(y, a, b, 2 + (i % 3), i % 4 ? '#FF9A3C' : '#FFD27A') } }, { v: [1360, 1880], a: 0.35 })
  }, art: (x, e) => {
    // alev dilleri: yan yana yükselen sivri dalgalar, sola doğru görsele karışır
    melt(x, (y) => {
      for (const [c, hgt, ph] of [['#B3121F', 300, 0], ['#E8431E', 220, 1.7], ['#FF8A2A', 140, 3.1]] as Array<[string, number, number]>) {
        const p: Pt[] = [[0, H]]
        for (let i = 0; i <= W; i += 12) { const k = Math.abs(Math.sin(i / 58 + ph)); p.push([i, H - 120 - hgt * k ** 3 - 30 * Math.sin(i / 23 + ph)]) }
        p.push([W, H]); poly(y, p, c)
      }
    }, { h: [260, 900], a: 0.32 })
    label(x, e, { x: TX, y: 1322, font: BL, size: 32, color: '#2A0608', pill: '#FFB36B', max: 820 })
  } },
  sel: { bg: '#0A1F44', bg2: '#0B3F86', font: BL, ink: '#fff', acc: '#9CD3FF', size: 68, top: 1390, floor: (x) => {
    // eğik yağmur çizgileri
    melt(x, (y) => { for (let i = 0; i < 46; i++) { const a = (i * 89) % (W + 200) - 100, b = 1300 + ((i * 61) % 560); line(y, [[a, b], [a - 26, b + 70]], '#BFE3FF', 3) } }, { v: [1280, 1760], a: 0.22 })
    // alttan yükselen su katmanları
    for (const [c, yy, ph, al] of [['#1E5FA8', 1760, 0, 0.5], ['#2F7BC8', 1810, 2, 0.45], ['#7FC0F0', 1860, 4, 0.35]] as Array<[string, number, number, number]>) {
      melt(x, (y) => { const p: Pt[] = [[0, H]]; for (let i = 0; i <= W; i += 16) p.push([i, yy + Math.sin(i / 90 + ph) * 16 + Math.sin(i / 37 + ph) * 6]); p.push([W, H]); poly(y, p, c) }, { v: [yy - 40, H], a: al })
    }
  }, art: (x, e) => {
    label(x, e, { x: TX, y: 1316, font: BL, size: 32, color: '#0A1F44', pill: '#9CD3FF', max: 820 })
  } },
  hayvancilik: { bg: '#0A1F3A', font: BL, ink: '#fff', acc: '#D9F08A', size: 70, top: 1380, art: (x, e) => {
    // mera tepeleri ve önde ahşap çit
    melt(x, (y) => {
      hills(y, 1170, 46, '#1F5A4A', 0.8); hills(y, 1235, 34, '#0A1F3A', 2.4)
      for (let i = 0; i < 9; i++) { const a = 120 + i * 120; rr(y, a, 1140, 14, 110, 4, '#E8D9B0') }
      for (const b of [1162, 1206]) box(y, 100, b, 1000, 9, '#E8D9B0')
    }, { h: [300, 950], a: 0.5 })
    label(x, e, { x: TX, y: 1316, font: BL, size: 30, color: '#0A1F3A', pill: '#D9F08A', max: 820 })
  } },
  deprem: { bg: '#0B1022', bg2: '#7A0A16', font: BL, ink: '#fff', acc: '#FFB020', size: 68, top: 1420, floor: (x) => {
    const p: Pt[] = []
    for (let i = 0; i <= 108; i++) { const q = Math.exp(-(((i - 78) / 12) ** 2)); p.push([i * 10, 1830 + (i % 2 ? 1 : -1) * (3 + q * 66)]) }
    melt(x, (y) => line(y, p, '#FF8A70', 4), { h: [200, 800], a: 0.35 })
  }, art: (x, e) => {
    const mag = e.facts.nums.find((n) => n.kind === 'mag')?.value
    if (!mag) return void label(x, e, { x: TX, y: 1314, font: BL, size: 38, color: '#0B1022', pill: '#FFB020', max: 480 })
    rr(x, TX, 1262, 180, 100, 20, '#FFB020')
    const f = fitText(x, mag, BL, [76, 64, 52], 160)
    text(x, f.s, TX + 90, 1314, `${f.size}px ${BL}`, '#0B1022', 'center', 'middle')
  } },
  turizm: { bg: '#08365E', font: CB, ink: '#fff', acc: '#FFD166', size: 74, top: 1390, floor: (x) => {
    melt(x, (y) => { for (let i = -1; i < 19; i++) poly(y, [[i * 62, H], [i * 62 + 31, H], [i * 62 + 61, H - 44], [i * 62 + 30, H - 44]], i % 2 ? '#E31B23' : '#fff') }, { v: [1870, 1880] })
  }, art: (x, e) => {
    label(x, e, { x: TX, y: 1335, font: CB, size: 40, color: '#FFD166', max: 820 })
  } },
  turizm_sektor: { bg: '#0A1C40', bg2: '#A30F22', font: BL, ink: '#fff', acc: '#FFD166', size: 70, top: 1380, floor: (x) => {
    melt(x, (y) => { for (let r = 0; r < 8; r++) for (let i = 0; i < 18; i++) if ((i * 7 + r * 5) % 4) box(y, 24 + i * 60, 1450 + r * 60, 26, 34, '#FFD166') }, { h: [420, 1080], a: 0.14 })
  }, art: (x, e) => {
    label(x, e, { x: TX, y: 1330, font: BL, size: 32, color: '#fff', pill: '#E31B23', max: 820 })
  } },

  turizm_deniz: { bg: '#06386B', font: CB, ink: '#fff', acc: '#FFD166', size: 76, top: 1410, floor: (x) => {
    const wave = (b: number, c: string, ph: number): Draw => (y) => { y.beginPath(); y.moveTo(-40, b); for (let i = 0; i < 8; i++) { const a = i * 160 - 40 + ph; y.quadraticCurveTo(a + 40, b - 34, a + 80, b); y.quadraticCurveTo(a + 120, b + 24, a + 160, b) } y.lineTo(W + 200, H); y.lineTo(-40, H); y.closePath(); y.fillStyle = c; y.fill() }
    melt(x, (y) => { wave(1800, '#1767A8', -60)(y); wave(1840, '#2E8FD0', -130)(y); wave(1882, '#1767A8', -20)(y) }, { v: [1760, 1860], a: 0.6 })
  }, art: (x, e) => {
    label(x, e, { x: TX, y: 1356, font: XB, size: 34, color: '#FFD166', max: 820 })
  } },
  turizm_ucus: { bg: '#7A0717', bg2: '#0B1B45', font: XB, ink: '#fff', acc: '#FFB3B9', size: 70, top: 1390, floor: (x) => {
    melt(x, (y) => { for (let i = 0; i < 4; i++) { y.beginPath(); y.moveTo(-40, 1900 - i * 46); y.bezierCurveTo(330, 1560 - i * 46, 740, 1500 - i * 30, W + 40, 1700 - i * 60); y.strokeStyle = '#fff'; y.lineWidth = 4; y.lineCap = 'round'; y.setLineDash([4, 22]); y.stroke() } }, { h: [200, 1000], a: 0.22 })
  }, art: (x, e) => {
    rr(x, TX, 1312, 58, 10, 5, '#E31B23'); rr(x, TX + 70, 1312, 22, 10, 5, '#fff')
    label(x, e, { x: TX + 116, y: 1318, font: BL, size: 34, color: '#fff', max: 700 })
  } },

  din: { bg: '#062E3A', font: SE, ink: '#fff', acc: '#E9C46A', size: 70, top: 1420, center: true, floor: (x) => {
    melt(x, (y) => { for (let i = 0; i < 5; i++) { const a = i * 216 + 108; y.beginPath(); y.moveTo(a - 88, H); y.lineTo(a - 88, 1740); y.quadraticCurveTo(a - 88, 1680, a, 1630); y.quadraticCurveTo(a + 88, 1680, a + 88, 1740); y.lineTo(a + 88, H); y.strokeStyle = '#E9C46A'; y.lineWidth = 4; y.stroke() } }, { v: [1580, 1900], a: 0.22 })
  }, art: (x, e) => {
    const w = label(x, e, { x: 540, y: 1359, font: SE, size: 32, color: '#E9C46A', center: true })
    for (const s of [-1, 1]) line(x, [[540 + s * (w / 2 + 30), 1360], [540 + s * (w / 2 + 130), 1360]], '#E9C46A', 3)
  } },

  etkinlik: { bg: '#0F2A6B', bg2: '#8E0A2C', font: BL, ink: '#fff', acc: '#FFD23F', size: 66, top: 1380, tx: (e) => (e.facts.date ? 300 : TX), floor: (x) => {
    for (let i = 0; i < 46; i++) { const a = (i * i * 37 + i * 211) % W, b = 1450 + ((i * i * 53 + i * 71) % 460); x.save(); x.translate(a, b); x.rotate(i); x.globalAlpha = 0.16; box(x, -8, -5, 18, 10, ['#FF2A36', '#FFD23F', '#8CC4FF', '#fff'][i % 4]!); x.restore() }
  }, art: (x, e) => {
    const d = e.facts.date
    if (d) {
      text(x, d.day, TX + 82, 1420, `120px ${BL}`, '#FFD23F', 'center', 'middle')
      text(x, up(d.mon), TX + 82, 1505, `32px ${BL}`, '#fff', 'center', 'middle')
      box(x, TX + 184, 1350, 5, 190, '#FFD23F')
    }
    label(x, e, { x: d ? 300 : TX, y: d ? 1349 : 1334, font: BL, size: 32, color: '#FFD23F', max: d ? 600 : 800 })
  } },

}

export { repeatsHeadline, type DesignContent, type DesignFrame, type DesignRenderer } from './designText'

export type DesignBrand = { sign: string | null; url: string | null }
/** Video imzası → bantta ve kapanışta görünen ad / adres. */
export function designBrand(sig: VideoSignature | null | undefined): DesignBrand {
  if (!sig || sig.mode === 'nahaber') return isPublicSiteClosed() ? { sign: null, url: null } : { sign: 'NaHaber', url: 'nahaber.com' }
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
      const y = drawNet(ctx, { t: f.t, headline: c.headline, category: designLabel(c), place: c.place, hasMedia: f.hasMedia, sign: brand.sign, items, out })
      const k = (f.chunkK ?? 1) * out
      if (f.chunk && k > 0) { ctx.save(); ctx.globalAlpha *= k; captionBox(ctx, f.chunk, { x: TX, y: y + 44, width: FW, ink: NET.ink, acc: NET.line, box: '#ffffff1f' }); ctx.restore() }
    },
    end: (ctx, et) => drawNetEnd(ctx, et, { sign: brand.sign, category: designLabel(c), url: brand.url }),
  }
}

/** Her tasarımın dolgu renkleri (test: açık renk ve kahverengi yok). */
export const DESIGN_FILLS: ReadonlyArray<[string, string]> = [['saglik', NET.paper], ...TOPIC_FILLS, ...Object.entries(D).flatMap(([id, d]): Array<[string, string]> => (d.bg2 ? [[id, d.bg], [id, d.bg2]] : [[id, d.bg]]))]

export function createCategoryDesign(id: CategoryDesignId, c: DesignContent, brand: DesignBrand = designBrand(null)): DesignRenderer {
  // KONU TASARIMI: gereken bilgi (skor, tablo, söz) haberde yoksa sıradaki daha sade tasarım
  if (isTopicId(id)) return createTopicDesign(id, c) ?? createCategoryDesign(TOPIC_FALLBACK[id], c, brand)
  if (id === 'saglik') return netDesign(c, brand)
  const d = D[id]
  const env: Env = { ...c, lab: up(designLabel(c)), loc: c.place?.trim() ? up(c.place.trim()) : null }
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
  let y0 = top + size * 0.8
  let dekY = y0 + (lines.length - 1) * lh + Math.max(lh, 64)
  // üç satırlık başlıkta yer kalmazsa açıklama yazılmaz; altyazı her zaman sığar
  const dek = dekY + 78 <= CAP_MAX_Y ? dekOf(c, (s) => { mx.font = `28px ${MD}`; return wrapLines((q) => mx.measureText(q).width, s, width) }, dekY + 114 <= CAP_MAX_Y ? 2 : 1) : null
  let captionY = Math.min(CAP_MAX_Y, dek ? dekY + 42 + dek.length * 36 : dekY + 24)
  // içerik, altyazı güvenli alandan çıkmayacak kadar aşağı alınır: görsel olabildiğince açık kalır
  const dy = Math.min(90, CAP_MAX_Y - captionY)
  y0 += dy; dekY += dy; captionY += dy

  const base = layer(soft(d.bg, d.bg2))
  const art = layer((x) => { d.floor?.(x); x.translate(0, dy); d.art(x, env) })
  const headLayer = layer((x) => {
    // geçişin üstüne gelen yazı her fotoğrafta okunsun
    x.shadowColor = `${d.bg}cc`; x.shadowBlur = 18
    lines.forEach((l, i) => {
      const y = y0 + i * lh
      if (d.hl) { x.font = `${size}px ${d.font}`; box(x, tx - 8, y + size * 0.02, x.measureText(l).width + 16, size * 0.13, d.hl) }
      text(x, l, ax, y, `${size}px ${d.font}`, d.ink, al)
    })
  })
  const dekLayer = dek ? layer((x) => { const f = fitText(x, dek[0]!, MD, dek.length > 1 ? [28] : [34, 31, 28], width); dek.forEach((s, i) => text(x, s, ax, dekY + i * 36, `${f.size}px ${MD}`, d.light ? `${d.ink}cc` : '#ffffffd0', al)) }) : null
  let artFade: Canvas | null = null
  return {
    captionY, mediaH: DESIGN_MEDIA_H, faceTop: true, bg: d.bg, bg2: d.bg2,
    draw(ctx, f) {
      const out = f.out ?? 1
      ctx.save()
      if (f.hasMedia) ctx.drawImage(base, 0, OY)
      else { box(ctx, 0, 0, W, H, fillOf(ctx, d.bg, d.bg2)); ctx.translate(0, NO_MEDIA_DY) }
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
