/**
 * KONU TASARIMLARI — çizim (18 Ara 2026, kullanıcı onaylı örneklerden): 15 konuya ek 17 tasarım.
 * Dolgu ekranın alt dörtte birinde ve görsele eriyerek karışır (liste tasarımlarında dolgu yok, görsel koyulaşır);
 * logo renkleri; simge yok; rakam, skor, tarih, isim yalnız haberde varsa çizilir (topicFacts).
 * Sabit katmanlar video başına bir kez hazırlanır; girişler bitince tek katmana indirilir, karede az iş kalır.
 */
import { createCanvas, type Canvas, type SKRSContext2D } from '@napi-rs/canvas'
import { captionBox, dekOf, type DesignContent, type DesignRenderer } from './designText'
import { FONT_ANTON as AN, FONT_BLACK as BL, FONT_CASLON as CA, FONT_CASLON_B as CB, FONT_MD as MD, FONT_SERIF as SE, FONT_XB as XB, span } from './reelTheme'
import { REEL_H as H, REEL_W as W, wrapLines } from './timeline'
import { SIGNS, topicContent, type TopicContent, type TopicId } from './topicFacts'

type X = SKRSContext2D
type Pt = [number, number]
type Al = 'left' | 'center' | 'right'

const RED = '#E31B23', NAVY = '#071530'
const TX = 84, TW = 830
/** Altyazının inebileceği en alt taban çizgisi */
const CAP_Y = 1796
const up = (s: string) => s.toLocaleUpperCase('tr-TR')
const box = (x: X, a: number, b: number, w: number, h: number, f: string | CanvasGradient) => { x.fillStyle = f as string; x.fillRect(a, b, w, h) }
const rr = (x: X, a: number, b: number, w: number, h: number, r: number, f: string | CanvasGradient) => { x.beginPath(); x.roundRect(a, b, w, h, r); x.fillStyle = f as string; x.fill() }
const poly = (x: X, p: Pt[], f: string) => { x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fillStyle = f; x.fill() }
const line = (x: X, p: Pt[], c: string, w: number, dash: number[] = []) => { x.save(); x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.strokeStyle = c; x.lineWidth = w; x.lineCap = 'round'; x.setLineDash(dash); x.stroke(); x.restore() }
const disc = (x: X, a: number, b: number, r: number, f: string) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fillStyle = f; x.fill() }
const text = (x: X, s: string, a: number, b: number, size: number, font: string, c: string, al: Al = 'left', sp = 0) => {
  x.save(); x.font = `${size}px ${font}`; x.fillStyle = c; x.textAlign = al; x.letterSpacing = `${sp}px`; x.fillText(s, a, b); const w = x.measureText(s).width; x.restore(); return w
}
const widthOf = (x: X, s: string, size: number, font: string, sp = 0) => { x.save(); x.font = `${size}px ${font}`; x.letterSpacing = `${sp}px`; const w = x.measureText(s).width; x.restore(); return w }
/** Genişliğe sığana kadar küçülür */
const fit = (x: X, s: string, size: number, min: number, font: string, max: number, sp = 0) => { let z = size; while (z > min && widthOf(x, s, z, font, sp) > max) z -= 2; return z }
/** Sığan en büyük boy; en küçükte de sığmazsa sonu «…» ile kısalır. Yazı alanından taşmaz. */
const fitText = (x: X, s: string, a: number, b: number, size: number, min: number, font: string, max: number, c: string, al: Al = 'left', sp = 0) => {
  const z = fit(x, s, size, min, font, max, sp); let t = s
  while (t.length > 3 && widthOf(x, t, z, font, sp) > max) t = `${t.replace(/…$/u, '').slice(0, -1).trimEnd()}…`
  return text(x, t, a, b, z, font, c, al, sp)
}
const layer = (d: (x: X) => void): Canvas => { const c = createCanvas(W, H); d(c.getContext('2d')); return c }
/** Katmanı iki nokta arasında eriterek basar (yön: p0 görünmez → p1 tam). */
const melt = (x: X, d: (x: X) => void, p0: Pt, p1: Pt, a = 1) => {
  const c = layer((y) => { y.save(); d(y); y.restore(); y.globalCompositeOperation = 'destination-in'; const g = y.createLinearGradient(...p0, ...p1); for (let i = 0; i <= 10; i++) { const k = i / 10; g.addColorStop(k, `rgba(0,0,0,${k * k * (3 - 2 * k)})`) } box(y, 0, 0, W, H, g) })
  x.save(); x.globalAlpha *= a; x.drawImage(c, 0, 0); x.restore()
}
const twoTone = (x: X, [c, c2]: readonly [string, string]) => { const g = x.createLinearGradient(0, H, W, 1200); g.addColorStop(0.25, c); g.addColorStop(1, c2); return g }
/** Ortak dolgu: 1440'tan aşağısı dolu, üstü görsele karışır. */
const fill = (x: X, c: readonly [string, string], from = 1060, to = 1440) => melt(x, (y) => box(y, 0, 0, W, H, twoTone(y, c)), [0, from], [0, to])
const pill = (x: X, s: string, a: number, y: number, o: { bg: string; c: string; size?: number; max?: number; al?: 'left' | 'center'; sp?: number }) => {
  const z = fit(x, s, o.size ?? 32, 20, BL, (o.max ?? 760) - 52, o.sp), w = widthOf(x, s, z, BL, o.sp) + 52, h = (o.size ?? 32) + 28, x0 = o.al === 'center' ? a - w / 2 : a
  rr(x, x0, y - h / 2, w, h, h / 2, o.bg); text(x, s, x0 + 26, y + z * 0.36, z, BL, o.c, 'left', o.sp)
}

// ---------------------------------------------------------------- başlık

type HeadOpts = { x?: number; y: number; w?: number; size: number; font: string; c?: string; al?: Al; max?: number; lh?: number; min?: number }
/** Önce istenen satır sayısı; çok uzun başlıkta bir-iki satır fazlası (başlık yarıda kesilmez). */
const headFit = (x: X, s: string, o: HeadOpts) => {
  const max = o.max ?? 3
  let z = o.size, l: string[] = []
  fitting: for (const extra of [0, 1, 2]) for (z = o.size; z >= (extra === 2 ? 34 : Math.max(o.min ?? 0, o.size * 0.66)); z -= 2) { l = wrapLines((q) => widthOf(x, q, z, o.font), s, o.w ?? TW); if (l.length <= max + extra) break fitting }
  const lh = z * (o.lh ?? 1.12), y0 = o.y + z * 0.8
  return { z, l, lh, y0, end: y0 + (l.length - 1) * lh }
}
/** Son satırın tabanını döndürür. */
const head = (x: X, s: string, o: HeadOpts) => {
  const f = headFit(x, s, o)
  x.save(); x.shadowColor = '#000a'; x.shadowBlur = 16
  f.l.forEach((q, i) => text(x, q, o.x ?? TX, f.y0 + i * f.lh, f.z, o.font, o.c ?? '#fff', o.al))
  x.restore()
  return f.end
}
/** İşaretlenen söz iki satıra bölünse de her satırdaki parçası boyanır. */
const headMark = (x: X, s: string, o: HeadOpts, mark: string, color: string) => {
  const f = headFit(x, s, o), ws = mark.split(' ')
  f.l.forEach((q, i) => {
    let run = ''
    for (let m = 0; m < ws.length; m++) for (let n = ws.length; n > m; n--) { const k = ws.slice(m, n).join(' '); if (k.length > run.length && ` ${q} `.replace(/[,;:.!?]/gu, ' ').includes(` ${k} `) && (n - m === ws.length || (m === 0 ? q.endsWith(k) : n === ws.length && q.startsWith(k)))) run = k }
    if (!run) return
    const a = widthOf(x, q.slice(0, q.indexOf(run)), f.z, o.font)
    x.save(); x.translate((o.x ?? TX) + a, f.y0 + i * f.lh); x.rotate(-0.012); rr(x, -12, -f.z * 0.84, widthOf(x, run, f.z, o.font) + 24, f.z * 1.08, 8, color); x.restore()
  })
}

// ---------------------------------------------------------------- sahne

type StepOpts = { dur?: number; rise?: number; dx?: number; /** ilk karedeki görünürlük (akıştaki küçük resim boş kalmasın) */ min?: number; /** katmanın kapladığı satırlar */ band?: [number, number]; /** büyükten yerine oturur */ pop?: Pt; /** soldan sağa açılır */ wipe?: boolean }
type Step = Required<Pick<StepOpts, 'rise' | 'dx' | 'min'>> & Pick<StepOpts, 'pop' | 'wipe'> & { cv: Canvas; y: number; t0: number; t1: number }
const smooth = (k: number) => k * k * (3 - 2 * k)

class Stage {
  readonly base = createCanvas(W, H)
  readonly bx = this.base.getContext('2d')
  steps: Step[] = []
  readonly lives: Array<{ d: (x: X, t: number) => void; t0: number }> = []
  /** Görselin kendisine uygulanan işlem (her karede): zeminden önce / sonra */
  pre?: (x: X, t: number) => void
  post?: (x: X, t: number) => void
  private done: Canvas | null = null
  /** Görselin üstüne sabit zemin */
  under(d: (x: X) => void) { this.bx.save(); d(this.bx); this.bx.restore() }
  /** Belirerek gelen katman; çizim fonksiyonunun sonucu (yazının bittiği satır) geri döner. */
  step<T>(t0: number, d: (x: X) => T, o: StepOpts = {}): T {
    const [a, b] = o.band ?? [1000, H]
    const cv = createCanvas(W, Math.round(b - a)), x = cv.getContext('2d')
    x.translate(0, -a)
    const r = d(x)
    this.steps.push({ cv, y: a, t0, t1: t0 + (o.dur ?? 0.45), rise: o.rise ?? 24, dx: o.dx ?? 0, min: o.min ?? 0, pop: o.pop, wipe: o.wipe })
    return r
  }
  /** Video boyunca yavaşça hareket eden parça. */
  live(d: (x: X, t: number) => void, t0 = 0.6) { this.lives.push({ d, t0 }) }
  content(x: X, t: number, live = true) {
    if (!this.done && this.steps.every((s) => t >= s.t1)) {
      this.done = createCanvas(W, H)
      const y = this.done.getContext('2d')
      for (const s of this.steps) y.drawImage(s.cv, 0, s.y)
      this.steps = []
    }
    if (this.done) x.drawImage(this.done, 0, 0)
    for (const s of this.steps) {
      const p = span(t, s.t0, s.t1)
      if (p <= 0 && !s.min) continue
      const k = smooth(p), r = (1 - p) ** 2
      x.save()
      x.globalAlpha *= s.min + (1 - s.min) * k
      if (s.wipe) { x.beginPath(); x.rect(0, 0, W * k, H); x.clip() }
      if (s.pop) { const z = 1 + r * 0.35; x.translate(s.pop[0], s.pop[1]); x.scale(z, z); x.translate(-s.pop[0], -s.pop[1]) }
      x.drawImage(s.cv, s.dx * r, s.y + s.rise * r)
      x.restore()
    }
    if (live) for (const l of this.lives) { const k = span(t, l.t0, l.t0 + 0.6); if (k > 0) { x.save(); x.globalAlpha *= k; l.d(x, t); x.restore() } }
  }
}

type Env = { c: TopicContent; /** haberden sığan kısa açıklama (başlığı tekrar etmeyen tam cümle) */ dek: (w: number, max: number) => string[] | null }
type Cap = { y: number; acc: string; center?: boolean; x?: number }
type Draw = (s: Stage, e: Env) => Cap
type Spec = { /** dolgu renkleri (görselsiz haberde bütün zemin) */ fill: readonly [string, string]; mediaH?: number; draw: Draw }

/** Açıklama: altyazıya yer kalıyorsa en çok iki satır; kalmıyorsa yazılmaz. Son satırın tabanını döndürür. */
const dek = (s: Stage, e: Env, y: number, o: { x?: number; al?: Al; c?: string; w?: number; t?: number } = {}) => {
  const top = y + 66, w = o.w ?? TW, room = CAP_Y - 92 - top
  if (room < 0) return y
  const l = e.dek(w, room >= 38 ? 2 : 1)
  if (!l) return y
  s.step(o.t ?? 0.7, (x) => { const z = l.length > 1 ? 29 : fit(x, l[0]!, 34, 26, MD, w); l.forEach((q, i) => text(x, q, o.x ?? TX, top + i * 38, z, MD, o.c ?? '#ffffffd0', o.al)) }, { rise: 16 })
  return top + (l.length - 1) * 38
}
const capAt = (y: number) => Math.min(CAP_Y, y)

const small = (x: X, w: number, h: number, sy = H) => { const c = createCanvas(w, h), y = c.getContext('2d'); y.imageSmoothingQuality = 'low'; y.drawImage(x.canvas as Canvas, 0, 0, W, sy, 0, 0, w, h); return c }
/** Bulanık zemin: küçültüp büyütmek filtreden çok daha hızlıdır (her karede çalışır). */
const blurred = (x: X, sy = H) => { const a = small(x, 270, 480, sy), b = createCanvas(72, 128), y = b.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(a, 0, 0, 72, 128); return b }
const gray = (x: X) => { x.save(); x.globalCompositeOperation = 'saturation'; box(x, 0, 0, W, H, '#808080'); x.restore() }
/** Liste tasarımı zemini: dolgu yok, görsel aşağı doğru bulanıklaşır ve koyulaşır. */
const listBack = (s: Stage, c: string, from = 500) => {
  s.pre = (x) => {
    const b = blurred(x), y = b.getContext('2d'), g = y.createLinearGradient(0, from / 15, 0, (from + 360) / 15)
    g.addColorStop(0, '#0000'); g.addColorStop(1, '#000')
    y.globalCompositeOperation = 'destination-in'; y.fillStyle = g; y.fillRect(0, 0, 72, 128)
    x.save(); x.imageSmoothingQuality = 'low'; x.drawImage(b, 0, 0, W, H); x.restore()
  }
  s.under((x) => melt(x, (y) => box(y, 0, 0, W, H, c), [0, from - 160], [0, from + 420], 0.86))
}
const listHead = (s: Stage, c: TopicContent, y: number, acc: string) => {
  s.step(0, (x) => fitText(x, up(c.label), TX, y, 34, 24, XB, TW, acc, 'left', 5), { band: [y - 60, y + 30], min: 0.4 })
  return s.step(0.1, (x) => head(x, up(c.headline), { y: y + 28, size: 104, font: AN, max: 1, min: 60 }), { band: [y - 10, y + 190], min: 0.35 })
}
/** Liste haberde yoksa: tasarımın görünümü korunur, liste yerine haberin başlığı ve kısa açıklaması yazılır (uydurma satır yok). */
const listEmpty = (s: Stage, e: Env, y: number) => {
  const end = s.step(0.3, (x) => head(x, e.c.story ?? '', { y: y + 70, size: 66, font: BL, max: 4, lh: 1.16 }), { band: [y, y + 480], min: 0.35 })
  dek(s, e, end + 10)
}
/** Sığmayan satırlar gizlenmez, sayısı yazılır. */
const moreRows = (s: Stage, n: number, y: number, t: number, what: string) => { if (n > 0) s.step(t, (x) => text(x, `ve ${n} ${what} daha`, TX, y, 28, MD, '#ffffffb0'), { band: [y - 50, y + 20] }) }

/** Takımyıldızı çizgileri (gerçek yıldız dizilişlerinin sade hâli): noktalar ve bağlantılar. */
const STARS: Record<(typeof SIGNS)[number], [Pt[], Pt[]]> = {
  Koç: [[[0, 0.35], [0.45, 0.2], [0.82, 0.42], [0.95, 0.68]], [[0, 1], [1, 2], [2, 3]]],
  Boğa: [[[0.05, 0.05], [0.4, 0.42], [0.55, 0.62], [0.66, 0.5], [0.95, 0], [0.5, 0.78], [0.2, 1]], [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [5, 6]]],
  İkizler: [[[0.25, 0], [0.7, 0.05], [0.2, 0.35], [0.72, 0.38], [0.12, 0.72], [0.66, 0.72], [0, 1], [0.3, 0.98], [0.6, 1], [0.95, 0.9]], [[0, 2], [2, 4], [4, 6], [4, 7], [1, 3], [3, 5], [5, 8], [5, 9], [2, 3]]],
  Yengeç: [[[0.5, 0], [0.5, 0.38], [0.48, 0.6], [0.1, 1], [0.9, 0.95]], [[0, 1], [1, 2], [2, 3], [2, 4]]],
  Aslan: [[[0.3, 0.02], [0.14, 0.1], [0.12, 0.3], [0.26, 0.44], [0.2, 0.7], [0.72, 0.72], [1, 0.9], [0.76, 0.46]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 3], [7, 5]]],
  Başak: [[[0.05, 0.1], [0.3, 0.2], [0.48, 0.42], [0.75, 0.3], [0.98, 0.12], [0.42, 0.72], [0.2, 1], [0.72, 0.66], [0.95, 0.85]], [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [5, 6], [3, 7], [7, 8]]],
  Terazi: [[[0.5, 0], [0.12, 0.34], [0.82, 0.38], [0.05, 0.85], [0.72, 0.8], [0.8, 1]], [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4], [4, 5]]],
  Akrep: [[[0.12, 0.11], [0.24, 0.3], [0.39, 0.4], [0.53, 0.58], [0.59, 0.84], [0.73, 1], [0.91, 0.98], [1, 0.79], [0, 0], [0.03, 0.33]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [1, 8], [1, 9]]],
  Yay: [[[0.1, 0.62], [0.3, 0.5], [0.3, 0.82], [0.5, 0.18], [0.62, 0.44], [0.62, 0.78], [0.84, 0.34], [0.88, 0.66], [1, 0.5]], [[0, 1], [0, 2], [1, 2], [1, 3], [3, 4], [1, 4], [4, 5], [2, 5], [4, 6], [6, 8], [8, 7], [7, 5]]],
  Oğlak: [[[0, 0.1], [0.12, 0.28], [0.42, 0.4], [0.75, 0.36], [1, 0.32], [0.78, 0.66], [0.5, 0.95], [0.3, 0.72]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 1]]],
  Kova: [[[0, 0.3], [0.25, 0.14], [0.42, 0.26], [0.55, 0.1], [0.72, 0.28], [0.6, 0.55], [0.82, 0.74], [0.66, 1], [0.3, 0.6], [0.2, 0.9]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [2, 8], [8, 9]]],
  Balık: [[[0, 0.05], [0.14, 0], [0.2, 0.14], [0.08, 0.2], [0.26, 0.46], [0.4, 0.95], [0.6, 0.72], [0.8, 0.58], [0.92, 0.48], [1, 0.6], [0.92, 0.72]], [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 7]]],
}

const F = {
  vefat: ['#0A1020', '#16213D'], sanatci_vefat: ['#3C0616', '#5E0A20'], transfer: ['#071530', '#5E0712'], teknik_direktor: ['#0A1F4A', '#071530'], mac_analizi: ['#06203F', '#0B3A66'], mac_sonucu: ['#B80F1C', '#071C46'],
  haftanin_maclari: ['#061432', '#061432'], puan_durumu: ['#04142E', '#04142E'], toplu_sonuclar: ['#0A1030', '#0A1030'], yorumcu: ['#071530', '#12295C'], dizi: ['#080A14', '#2A0510'], burc: ['#0E0B33', '#3A0F4E'],
  cerceve_galeri: ['#071530', '#0D2147'], cerceve_kose: ['#071530', '#4A0816'], cerceve_baski: ['#0B2350', '#0D2147'], bilim: ['#030B1F', '#06304F'], festival: ['#0B1B55', '#8E0A4A'],
} as const satisfies Record<TopicId, readonly [string, string]>
/** Dolgu renkleri (test: açık renk ve kahverengi yok). */
export const TOPIC_FILLS: ReadonlyArray<[string, string]> = Object.entries(F).flatMap(([id, f]): Array<[string, string]> => f.map((c) => [id, c]))

const D: Record<TopicId, Omit<Spec, 'fill'>> = {
  // SESSİZ ANMA: siyah beyaz görsel, ince kemer, ortalı serif
  vefat: { draw: (s, e) => {
    const { c } = e
    s.pre = gray
    s.under((x) => { box(x, 0, 0, W, H, 'rgba(7,21,48,.18)'); fill(x, F.vefat, 1000) })
    s.step(0, (x) => melt(x, (y) => { for (const [o, w] of [[0, 4], [20, 1.5]] as const) { y.beginPath(); y.moveTo(120 + o, 1500); y.lineTo(120 + o, 640); y.arc(540, 640, 420 - o, Math.PI, 0); y.lineTo(960 - o, 1500); y.strokeStyle = '#fff'; y.lineWidth = w; y.stroke() } }, [0, 1330], [0, 820], 0.75), { band: [200, 1400], dur: 1.6, rise: 0, min: 0.3 })
    s.step(0.1, (x) => { const w = text(x, up(c.label), 540, 1330, 32, XB, '#D5DDEE', 'center', 14); for (const q of [-1, 1]) line(x, [[540 + q * (w / 2 + 30), 1319], [540 + q * (w / 2 + 170), 1319]], '#D5DDEE88', 2) }, { dur: 0.8, rise: 0, min: 0.4 })
    let y = s.step(0.2, (x) => head(x, c.headline, { x: 540, y: 1378, w: 900, size: 76, font: CB, al: 'center', max: 2 }), { dur: 0.8, rise: 12, min: 0.35 })
    if (c.years && y + 170 <= CAP_Y) { const yy = y + 76; s.step(0.9, (x) => text(x, c.years!, 540, yy, 46, CA, '#D5DDEE', 'center', 6), { dur: 0.8, rise: 0 }); y = yy }
    return { y: capAt(dek(s, e, y, { x: 540, al: 'center', t: 1.3 }) + 92), acc: '#AFC3EE', center: true }
  } },
  // SON PERDE: sahne ışığı, perde kıvrımları, isim
  sanatci_vefat: { draw: (s, e) => {
    const { c } = e
    const beam = layer((x) => { x.filter = 'blur(26px)'; const g = x.createLinearGradient(820, 0, 480, 1250); g.addColorStop(0, 'rgba(255,226,160,.62)'); g.addColorStop(1, 'rgba(255,200,120,0)'); x.beginPath(); x.moveTo(860, -60); x.lineTo(980, -60); x.lineTo(900, 1300); x.lineTo(120, 1300); x.closePath(); x.fillStyle = g; x.fill() })
    s.pre = (x, t) => { gray(x); x.save(); x.globalCompositeOperation = 'screen'; x.globalAlpha *= (0.35 + 0.65 * span(t, 0, 1.2)) * (0.92 + 0.08 * Math.sin(t * 0.9)); x.drawImage(beam, 0, 0); x.restore() }
    s.under((x) => {
      melt(x, (y) => box(y, 0, 0, W, H, '#05070F'), [0, 900], [0, 0], 0.35)
      fill(x, F.sanatci_vefat)
      melt(x, (y) => { for (let i = 0; i < 18; i++) { const g2 = y.createLinearGradient(i * 62, 0, i * 62 + 62, 0); g2.addColorStop(0, '#1E020B'); g2.addColorStop(0.45, '#A3112F'); g2.addColorStop(1, '#1E020B'); box(y, i * 62, 1000, 62, H, g2) } }, [0, 1230], [0, 1900], 0.5)
    })
    s.step(0.1, (x) => fitText(x, up(c.label), TX, 1300, 30, 22, XB, TW, '#F0CF86', 'left', 10), { dur: 0.8, rise: 0, min: 0.4 })
    const base = s.step(0.2, (x) => { const z = fit(x, c.name ?? '', 128, 44, CB, 860); fitText(x, c.name ?? '', TX - 4, 1300 + z * 1.02, z, 44, CB, 860, '#FBEBD3'); return 1300 + z * 1.02 }, { dur: 0.9, rise: 12, min: 0.35 })
    const info = !!(c.years || c.role)
    if (info) s.step(0.9, (x) => { const rw = c.years ? text(x, c.years, TX, base + 66, 40, CA, '#F0CF86', 'left', 4) : 0; if (c.role) fitText(x, c.role, TX + rw + (rw ? 28 : 0), base + 66, 34, 26, MD, TW - rw - 28, '#ffffffc8') }, { dur: 0.8, rise: 0 })
    const y = s.step(1.2, (x) => head(x, c.headline, { y: base + (info ? 112 : 50), size: 50, font: SE, max: 2 }), { dur: 0.8, rise: 12 })
    return { y: capAt(Math.max(1772, y + 92)), acc: '#F0CF86' }
  } },
  // İMZA GÜNÜ: eski kulüpten yeni kulübe akan çapraz şerit
  transfer: { draw: (s, e) => {
    const { c } = e, y0 = 1180
    s.under((x) => fill(x, F.transfer))
    s.step(0, (x) => melt(x, (y) => { y.font = `262px ${AN}`; y.strokeStyle = '#fff'; y.lineWidth = 3; y.translate(268, 1090); y.rotate(-Math.PI / 2); y.strokeText('TRANSFER', 0, 0) }, [0, 1130], [0, 860], 0.5), { band: [0, 1200], rise: 90, dur: 0.9, min: 0.2 })
    s.step(0, (x) => melt(x, (y) => poly(y, [[0, y0], [W, y0 - 70], [W, y0 + 40], [0, y0 + 110]], RED), [40, 0], [760, 0]), { dx: 500, rise: 0, dur: 0.6, min: 0.3 })
    // oklar yavaşça eski kulüpten yeni kulübe akar
    s.live((x, t) => { for (let i = 0; i < 5; i++) { const a = 470 + i * 38, b = y0 + 22 - i * 2.4; x.save(); x.globalAlpha *= 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.4 - i * 0.9)); poly(x, [[a, b - 24], [a + 16, b - 24], [a + 34, b], [a + 16, b + 24], [a, b + 24], [a + 18, b]], '#fff'); x.restore() } })
    const club = (n: string, a: number, dy: number, z: number, max: number, col: string) => (x: X) => { x.save(); x.transform(1, -0.065, 0, 1, 0, 0); x.shadowColor = '#000c'; x.shadowBlur = 18; fitText(x, up(n), a, y0 + dy, z, 28, BL, max, col); x.restore() }
    if (c.from) s.step(0.4, club(c.from, TX, 74, 44, 360, '#ffffffd8'), { dx: -40, rise: 0 })
    if (c.to) s.step(0.8, club(c.to, 700, 80, 52, 330, '#fff'), { dx: 60, rise: 0 })
    let y = s.step(0.15, (x) => head(x, up(c.headline), { y: 1330, size: 96, font: AN, max: 2, lh: 1.14 }), { min: 0.35 })
    const top = y + 46
    if (c.facts && top + 92 + 84 <= CAP_Y) {
      let a = TX
      c.facts.forEach(([v, l], i) => { const w = s.step(0.9 + i * 0.2, (x) => { box(x, a, top, 6, 92, RED); text(x, v, a + 24, top + 48, 52, BL, '#fff'); text(x, l, a + 24, top + 88, 26, MD, '#C9D6F2'); return Math.max(widthOf(x, v, 52, BL), widthOf(x, l, 26, MD)) }, { rise: 18 }); a += w + 76 })
      y = top + 92
    } else y = dek(s, e, y)
    return { y: capAt(y + 88), acc: '#FF9AA2' }
  } },
  // BASIN TOPLANTISI: alıntı, basın duvarı deseni, isim künyesi
  teknik_direktor: { draw: (s, { c }) => {
    s.under((x) => { fill(x, F.teknik_direktor); melt(x, (y) => { y.rotate(-0.1); for (let r = 0; r < 11; r++) for (let i = -1; i < 6; i++) { const a = i * 236 + (r % 2) * 118, b = 1250 + r * 84; text(y, 'Na', a, b, 38, BL, '#fff'); text(y, 'Haber', a + widthOf(y, 'Na', 38, BL), b, 38, BL, '#FF4650') } }, [0, 1260], [0, 1880], 0.15) })
    s.step(0, (x) => text(x, '“', TX - 14, 1420, 300, CB, RED), { pop: [TX + 50, 1300], rise: 0, dur: 0.5, min: 0.4 })
    const y = s.step(0.15, (x) => head(x, c.quote ?? c.headline, { y: 1300, size: 68, font: SE, max: 4, lh: 1.16 }), { min: 0.35 }) + 60
    s.step(0.8, (x) => { box(x, TX, y, 8, 92, RED); fitText(x, c.name ?? '', TX + 30, y + (c.role ? 42 : 62), 44, 28, BL, TW - 30, '#fff'); if (c.role) fitText(x, c.role, TX + 30, y + 84, 30, 22, MD, TW - 30, '#B9CBF2') }, { dx: -40, rise: 0 })
    return { y: capAt(Math.max(1772, y + 170)), acc: '#9DBBFF' }
  } },
  // TAKTİK TAHTASI: perspektif saha, pas yolu; haberde varsa istatistik
  mac_analizi: { draw: (s, e) => {
    const { c } = e, q: Pt[] = [[150, 1190], [390, 1110], [640, 1165], [860, 1050]]
    s.under((x) => {
      fill(x, F.mac_analizi)
      melt(x, (y) => { const P = (u: number, v: number): Pt => { const k = 1 / (1 + (1 - v) * 1.5); return [540 + (u - 0.5) * 1750 * k, 1130 + (k - 0.4) / 0.6 * 900] }; const L = (p: Pt[]) => line(y, p.map(([a, b]) => P(a, b)), '#fff', 4)
        L([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]); L([[0, 0.5], [1, 0.5]]); L([[0.22, 0], [0.22, 0.2], [0.78, 0.2], [0.78, 0]]); L(Array.from({ length: 41 }, (_, i) => [0.5 + Math.cos(i / 20 * Math.PI) * 0.15, 0.5 + Math.sin(i / 20 * Math.PI) * 0.12] as Pt)) }, [0, 1120], [0, 1420], 0.2)
    })
    s.step(0, (x) => { for (let i = 0; i < 3; i++) line(x, [q[i]!, q[i + 1]!], '#FFD23F', 6, [2, 18]); q.forEach(([a, b], i) => { disc(x, a, b, 24, i === 3 ? RED : '#fff'); disc(x, a, b, 13, i === 3 ? '#fff' : NAVY) }) }, { band: [1000, 1240], wipe: true, rise: 0, dur: 1.4, min: 0.4 })
    // top pas yolunda dolaşır
    s.live((x, t) => { const p = ((t - 1.6) / 5) % 1 * 3, i = Math.min(2, Math.floor(p)), k = smooth(p - i), [a, b] = [q[i]!, q[i + 1]!]; x.globalAlpha *= Math.min(1, p * 5, (3 - p) * 5); disc(x, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 12, '#FFD23F') }, 1.6)
    s.step(0.1, (x) => pill(x, up(c.label), TX, 1300, { bg: '#FFD23F', c: NAVY }), { min: 0.4 })
    const y = s.step(0.15, (x) => head(x, c.headline, { y: 1352, size: 64, font: BL, max: 2 }), { min: 0.35 })
    if (!c.stats || !c.teams) return { y: capAt(dek(s, e, y) + 92), acc: '#FFD23F' }
    let yy = y + 34
    s.step(0.6, (x) => { fitText(x, c.teams![0], TX, yy + 22, 26, 20, XB, 380, '#FF8A90'); fitText(x, c.teams![1], TX + TW, yy + 22, 26, 20, XB, 380, '#9DBBFF', 'right') })
    yy += 34
    c.stats.filter((_, i) => yy + (i + 1) * 76 <= 1742).forEach(([n, a, b], i) => { const t = a + b || 1, w = TW * a / t; s.step(0.8 + i * 0.25, (x) => { text(x, `${a}`, TX, yy + 34, 34, BL, '#fff'); text(x, n, TX + TW / 2, yy + 32, 26, MD, '#CFE0FF', 'center'); text(x, `${b}`, TX + TW, yy + 34, 34, BL, '#9DBBFF', 'right'); rr(x, TX, yy + 46, w - 5, 12, 6, RED); rr(x, TX + w + 5, yy + 46, TW - w - 5, 12, 6, '#8FB0E8') }, { wipe: true, rise: 0, dur: 0.7 }); yy += 76 })
    return { y: CAP_Y, acc: '#FFD23F' }
  } },
  // DEV SKOR
  mac_sonucu: { draw: (s, e) => {
    const { c } = e, sa = c.sa ?? 0, sb = c.sb ?? 0
    s.under((x) => melt(x, (y) => { box(y, 0, 0, W, H, '#071C46'); poly(y, [[0, 900], [640, 900], [430, H], [0, H]], '#B80F1C') }, [0, 1060], [0, 1440]))
    s.step(0, (x) => pill(x, up(c.label), 540, 1150, { bg: '#fff', c: NAVY, al: 'center', size: 30, sp: 3 }), { min: 0.4 })
    const num = (n: number, a: number, al: Al, win: boolean) => (x: X) => { x.save(); x.shadowColor = '#0009'; x.shadowBlur = 30; text(x, `${n}`, a, 1500, fit(x, `${n}`, 350, 150, AN, 350), AN, win ? '#fff' : '#ffffff9a', al); x.restore() }
    s.step(0.15, num(sa, 430, 'right', sa >= sb), { pop: [300, 1370], rise: 0, dur: 0.5, min: 0.35 })
    s.step(0.35, num(sb, 650, 'left', sb >= sa), { pop: [780, 1370], rise: 0, dur: 0.5, min: 0.35 })
    s.step(0.3, (x) => box(x, 505, 1350, 70, 16, '#FFD23F'), { rise: 0, min: 0.4 })
    for (const [n, a, g] of [[c.home, 262, c.goals?.[0]], [c.away, 800, c.goals?.[1]]] as const) {
      s.step(0.5, (x) => fitText(x, up(n ?? ''), a, 1582, 50, 28, BL, a < 540 ? 390 : 400, '#fff', 'center'), { dx: a < 540 ? -50 : 50, rise: 0, min: 0.3 })
      ;(g ?? []).slice(0, 3).forEach((q, i) => s.step(0.9 + i * 0.2, (x) => fitText(x, q, a, 1630 + i * 38, 29, 22, MD, 390, '#ffffffd0', 'center'), { rise: 14 }))
    }
    if (!c.goals) dek(s, e, 1588, { x: 540, al: 'center', w: 860 })
    return { y: CAP_Y, acc: '#FFD23F', center: true }
  } },
  // MAÇ PROGRAMI
  haftanin_maclari: { mediaH: H, draw: (s, e) => {
    const { c } = e
    listBack(s, F.haftanin_maclari[0])
    const rows = c.rows ?? []
    let y = listHead(s, c, 730, '#FF8A90') + 44, d = '', n = 0
    if (!rows.length) { listEmpty(s, e, y - 44); return { y: CAP_Y, acc: '#FF9AA2' } }
    for (const r of rows) {
      const newDay = !!r.day && r.day !== d
      if (y + (newDay ? 54 : 0) + 88 > (n === rows.length - 1 ? 1740 : 1700)) break
      const t = 0.5 + n * 0.16
      if (newDay) { d = r.day!; const yy = y; s.step(t - 0.05, (x) => { const w = text(x, up(d), TX, yy + 34, 28, XB, '#9DBBFF', 'left', 4); line(x, [[TX + w + 22, yy + 25], [TX + TW, yy + 25]], '#9DBBFF44', 2) }, { band: [yy, yy + 54], rise: 0 }); y += 54 }
      const yy = y
      s.step(t, (x) => {
        rr(x, TX, yy, TW, 88, 16, '#ffffff14'); rr(x, TX, yy, 150, 88, 16, RED); text(x, r.time ?? '', TX + 75, yy + 58, 42, BL, '#fff', 'center')
        const m = TX + 150 + (TW - 150) / 2, z = Math.min(fit(x, r.a, 36, 26, XB, 296), fit(x, r.b ?? '', 36, 26, XB, 296))
        fitText(x, r.a, m - 24, yy + 57, z, z, XB, 296, '#fff', 'right'); box(x, m - 9, yy + 43, 18, 4, '#ffffff88'); fitText(x, r.b ?? '', m + 24, yy + 57, z, z, XB, 296, '#fff')
      }, { band: [yy, yy + 92], dx: 70, rise: 0 })
      y += 100; n++
    }
    moreRows(s, rows.length - n, y + 24, 0.6 + n * 0.16, 'maç')
    return { y: CAP_Y, acc: '#FF9AA2' }
  } },
  // LİG TABLOSU
  puan_durumu: { mediaH: H, draw: (s, e) => {
    const { c } = e
    listBack(s, F.puan_durumu[0], 450)
    if (!(c.rows ?? []).length) { listEmpty(s, e, listHead(s, c, 670, '#FFD23F')); return { y: CAP_Y, acc: '#FFD23F' } }
    const b = listHead(s, c, 670, '#FFD23F'), heads = c.heads ?? [], R = TX + TW, off = 3 - heads.length, cols = [630, 732, 846], nameW = cols[off]! - TX - 92 - 46
    let y = b + 40
    const hy = y
    s.step(0.4, (x) => heads.forEach((h, i) => text(x, h === 'P' ? 'PUAN' : h, cols[i + off]!, hy + 26, 24, XB, '#ffffff99', 'center')), { band: [hy - 4, hy + 40], rise: 0 })
    y += 44
    const rows = c.rows ?? [], show = rows.slice(0, 8)
    show.forEach((r, i) => {
      const lead = i === 0, h = lead ? 108 : 92, yy = y
      s.step(0.5 + i * 0.13, (x) => {
        if (lead) { const g = x.createLinearGradient(TX, 0, R, 0); g.addColorStop(0, RED); g.addColorStop(1, '#8E0A1C'); rr(x, TX - 14, yy, R - TX + 28, h, 18, g) } else line(x, [[TX, yy + h], [R, yy + h]], '#ffffff22', 2)
        const m = yy + h / 2 + 13
        text(x, `${i + 1}`, TX + 38, m + 2, lead ? 50 : 38, AN, lead ? '#fff' : '#9DBBFF', 'center'); fitText(x, r.a, TX + 92, m, lead ? 42 : 36, 28, XB, nameW, '#fff')
        ;(r.cells ?? []).forEach((v, j) => { const k = j + off; text(x, v, cols[k]!, m, k === 2 ? (lead ? 48 : 40) : 32, k === 2 ? BL : MD, k === 2 ? (lead ? '#fff' : '#FFD23F') : '#ffffffc0', 'center') })
      }, { band: [yy - 2, yy + h + 4], dx: 70, rise: 0 })
      y += h + 4
    })
    return { y: CAP_Y, acc: '#FFD23F' }
  } },
  // SKOR DUVARI
  toplu_sonuclar: { mediaH: H, draw: (s, e) => {
    const { c } = e
    listBack(s, F.toplu_sonuclar[0])
    const y0 = listHead(s, c, 700, '#FF8A90') + 52, cw = 408, ch = 190, rows = c.rows ?? [], show = rows.slice(0, 8)
    if (!rows.length) { listEmpty(s, e, y0 - 52); return { y: CAP_Y, acc: '#FF9AA2' } }
    show.forEach((r, i) => {
      const a = TX + (i % 2) * (cw + 14), y = y0 + (i >> 1) * (ch + 18)
      s.step(0.5 + i * 0.14, (x) => {
        const g = x.createLinearGradient(a, y, a + cw, y + ch); g.addColorStop(0, '#ffffff24'); g.addColorStop(1, '#ffffff0c'); rr(x, a, y, cw, ch, 20, g)
        ;([[r.a, r.sa ?? 0, r.sb ?? 0], [r.b ?? '', r.sb ?? 0, r.sa ?? 0]] as const).forEach(([n, p, o], k) => { const yy = y + 14 + k * 84, win = p > o, cc = p < o ? '#ffffff80' : '#fff'; rr(x, a + cw - 92, yy, 78, 78, 14, win ? RED : '#ffffff1c'); text(x, `${p}`, a + cw - 53, yy + 59 - (p > 9 ? 4 : 0), fit(x, `${p}`, 54, 30, AN, 70), AN, cc, 'center'); fitText(x, n, a + 24, yy + 51, 36, 26, XB, cw - 136, cc) })
      }, { band: [y, y + ch], pop: [a + cw / 2, y + ch / 2], rise: 0 })
    })
    moreRows(s, rows.length - show.length, y0 + 4 * (ch + 18) + 22, 0.6 + show.length * 0.14, 'maç')
    return { y: CAP_Y, acc: '#FF9AA2' }
  } },
  // YORUM MASASI: fosforlu kalem, isim bandı
  yorumcu: { draw: (s, e) => {
    const { c } = e
    s.under((x) => { fill(x, F.yorumcu); melt(x, (y) => { for (let i = 0; i < 4; i++) poly(y, [[620 + i * 130, 1060], [700 + i * 130, 1060], [380 + i * 130, H], [300 + i * 130, H]], '#fff') }, [0, 1120], [0, 1860], 0.08) })
    s.step(0, (x) => {
      const nz = fit(x, c.name ?? '', 46, 24, BL, 480), w = Math.min(570, Math.max(widthOf(x, c.name ?? '', nz, BL), Math.min(480, widthOf(x, c.role ?? '', 28, MD))) + 90)
      const lw = widthOf(x, up(c.label), 30, BL, 3); poly(x, [[TX + w + 8, 1170], [TX + w + lw + 84, 1170], [TX + w + lw + 48, 1290], [TX + w - 28, 1290]], '#fff'); text(x, up(c.label), TX + w + 28, 1241, 30, BL, NAVY, 'left', 3)
      poly(x, [[0, 1170], [TX + w, 1170], [TX + w - 36, 1290], [0, 1290]], RED); fitText(x, c.name ?? '', TX, c.role ? 1226 : 1246, nz, nz, BL, 480, '#fff'); if (c.role) fitText(x, c.role, TX, 1268, 28, 22, MD, 480, '#ffffffe0')
    }, { dx: -260, rise: 0, dur: 0.6, min: 0.35 })
    const q = c.quote ?? c.headline, o: HeadOpts = { y: 1350, size: 76, font: BL, max: 4, lh: 1.2 }
    if (c.mark) s.step(0.9, (x) => headMark(x, q, o, c.mark!, '#D0101C'), { wipe: true, rise: 0, dur: 0.8 })
    const y = s.step(0.15, (x) => head(x, q, o), { min: 0.35 })
    return { y: capAt(Math.max(1772, dek(s, e, y) + 90)), acc: '#FFE36E' }
  } },
  // YENİ BÖLÜM: dev dizi adı, oynatma çizgisi
  dizi: { draw: (s, { c }) => {
    s.under((x) => { melt(x, (y) => { for (let i = 0; i < H; i += 6) box(y, 0, i, W, 2, '#000') }, [0, 1400], [0, 600], 0.1); fill(x, F.dizi) })
    s.step(0, (x) => text(x, up(c.label), TX, 1255, 30, XB, '#FF5A64', 'left', 9), { min: 0.4 })
    const n = s.step(0.1, (x) => { const z = fit(x, up(c.name ?? ''), 190, 56, AN, 860); x.save(); x.shadowColor = '#FF1E2D'; x.shadowBlur = 46; fitText(x, up(c.name ?? ''), TX - 4, 1280 + z * 0.98, z, 56, AN, 860, '#fff'); x.restore(); return 1280 + z * 0.98 }, { rise: 34, dur: 0.7, min: 0.35 })
    let y = n
    if (c.meta) { y = n + 62; s.step(0.7, (x) => { let a = TX; c.meta!.forEach((m, i) => { if (i) { disc(x, a + 4, y - 10, 4, '#ffffff77'); a += 28 } a += text(x, m, a, y, 32, XB, i ? '#ffffffc8' : '#7CF0A6') + 20 }) }, { rise: 14 }) }
    y = s.step(0.5, (x) => head(x, c.headline, { y: y + 40, size: 48, font: XB, max: 2 })) + 40
    s.live((x, t) => { const w = TW + 66, p = w * (0.06 + 0.86 * (1 - Math.exp(-t / 14))); rr(x, TX, y, w, 8, 4, '#ffffff33'); rr(x, TX, y, p, 8, 4, RED); disc(x, TX + p, y + 4, 14, RED) }, 0.6)
    return { y: capAt(Math.max(1780, y + 92)), acc: '#FF8A90' }
  } },
  // GÖK HARİTASI: burç halkası; takımyıldızı yalnız haberde tek burç varsa
  burc: { draw: (s, e) => {
    const { c } = e, k = SIGNS.indexOf(c.sign as (typeof SIGNS)[number])
    s.under((x) => {
      fill(x, F.burc)
      melt(x, (y) => { y.translate(540, 2080); for (const [r, w] of [[950, 3], [860, 2], [1010, 1]] as const) { y.beginPath(); y.arc(0, 0, r, 0, 7); y.strokeStyle = '#E9C46A'; y.lineWidth = w; y.stroke() }
        for (let i = 0; i < 120; i++) { y.save(); y.rotate(i / 120 * Math.PI * 2); box(y, -1, -950, 2, i % 10 ? 12 : 90, '#E9C46A'); y.restore() }
        for (let i = -3; i <= 3; i++) { y.save(); y.rotate(i / 12 * Math.PI * 2 * 0.72); const n = up(SIGNS[(Math.max(0, k) + i + 12) % 12]!); if (i || k < 0) text(y, n, 0, -890, 30, XB, '#E9C46A99', 'center', 5); y.restore() } }, [0, 1060], [0, 1170], 0.9)
    })
    if (k >= 0) {
      const [p, g] = STARS[SIGNS[k]!], P = p.map(([a, b]): Pt => [170 + a * 660, 470 + b * 430])
      s.step(0.2, (x) => { x.save(); x.shadowColor = '#fff'; x.shadowBlur = 24; for (const [a, b] of g) line(x, [P[a]!, P[b]!], '#ffffff88', 3); P.forEach(([a, b], i) => disc(x, a, b, i === 3 ? 13 : 8, '#fff')); x.restore() }, { band: [400, 1000], wipe: true, rise: 0, dur: 1.8, min: 0.3 })
      s.live((x, t) => P.forEach(([a, b], i) => { x.save(); x.globalAlpha *= 0.12 + 0.12 * Math.sin(t * 1.3 + i * 1.9); disc(x, a, b, 24, '#FFF1C9'); x.restore() }), 2)
      s.step(0.1, (x) => { x.shadowColor = '#FFD98A'; x.shadowBlur = 40; text(x, up(c.sign!), 540, 1196, 40, BL, '#FFF1C9', 'center', 10) }, { min: 0.4, rise: 0 })
    }
    s.step(0.1, (x) => text(x, c.label, 540, 1345, 40, CA, '#E9C46A', 'center', 2), { min: 0.4, rise: 0 })
    const y = s.step(0.2, (x) => head(x, c.headline, { x: 540, y: 1378, w: 900, size: 76, font: CB, c: '#FFF4DA', al: 'center', max: 2 }), { min: 0.35 })
    return { y: capAt(dek(s, e, y, { x: 540, al: 'center' }) + 96), acc: '#F3CF7A', center: true }
  } },
  // GALERİ ÇERÇEVESİ: görsel beyaz çerçevede, arkada kendi bulanık hâli
  cerceve_galeri: { mediaH: 1326, draw: (s, e) => {
    const { c } = e
    s.pre = (x) => { const shot = createCanvas(W, 1326); shot.getContext('2d').drawImage(x.canvas as Canvas, 0, 0); const b = blurred(x, 1326); x.save(); x.imageSmoothingQuality = 'low'; x.drawImage(b, -60, -60, W + 120, H + 120); x.restore(); box(x, 0, 0, W, H, 'rgba(5,12,30,.5)'); s.post = (y) => { y.save(); y.beginPath(); y.roundRect(76, 202, 868, 1066, 20); y.clip(); y.imageSmoothingQuality = 'medium'; y.drawImage(shot, 76, 202, 868, 1066); y.restore() } }
    s.under((x) => { fill(x, F.cerceve_galeri, 1100); x.shadowColor = '#000b'; x.shadowBlur = 60; x.shadowOffsetY = 20; rr(x, 64, 190, 892, 1090, 30, '#fff') })
    s.step(0, (x) => pill(x, up(c.label), 120, 1280, { bg: RED, c: '#fff', size: 34 }), { min: 0.4, dx: -40, rise: 0 })
    const y = s.step(0.15, (x) => head(x, c.headline, { y: 1372, size: 70, font: BL, max: 3 }), { min: 0.35 })
    return { y: capAt(dek(s, e, y) + 94), acc: '#FF9AA2' }
  } },
  // KESİK ÇERÇEVE: ekranı saran çizgi çizilerek gelir
  cerceve_kose: { draw: (s, e) => {
    const { c } = e
    s.under((x) => fill(x, F.cerceve_kose))
    const P: Pt[] = [[560, 150], [48, 150], [48, 1290]], G: Pt[] = [[760, 1830], [960, 1830], [960, 640]]
    const path = (x: X, p: Pt[], k: number) => { let left = k * p.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - p[i]![0], q[1] - p[i]![1]), 0); x.beginPath(); x.moveTo(...p[0]!); for (let i = 1; i < p.length && left > 0; i++) { const [a, b] = [p[i - 1]!, p[i]!], d = Math.hypot(b[0] - a[0], b[1] - a[1]), f = Math.min(1, left / d); x.lineTo(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f); left -= d } }
    s.live((x, t) => { const k = 0.25 + 0.75 * smooth(span(t, 0, 1.6)); x.lineJoin = 'miter'; for (const [p, cc] of [[P, '#fff'], [G, RED]] as const) { path(x, p, k); x.strokeStyle = '#00000040'; x.lineWidth = 18; x.stroke(); x.strokeStyle = cc; x.lineWidth = 12; x.stroke() } }, -0.6)
    s.step(0.1, (x) => fitText(x, up(c.label), 48, 1352, 40, 26, BL, 800, '#FF5A64', 'left', 4), { min: 0.4 })
    const y = s.step(0.2, (x) => head(x, up(c.headline), { x: 48, y: 1384, w: 860, size: 84, font: AN, max: 3, lh: 1.16 }), { min: 0.35 })
    return { y: capAt(dek(s, e, y, { x: 48 }) + 94), acc: '#FF9AA2', x: 64 }
  } },
  // FOTOĞRAF BASKISI: üst üste eğik baskılar
  cerceve_baski: { mediaH: 1306, draw: (s, e) => {
    const { c } = e
    const card = createCanvas(900, 1130), k = card.getContext('2d')
    k.shadowColor = '#000b'; k.shadowBlur = 44; k.shadowOffsetY = 16; box(k, 50, 50, 800, 1030, '#fff')
    const face = createCanvas(800, 160), f = face.getContext('2d')
    const mw = c.meta?.[0] ? text(f, c.meta[0], 766, 96, 30, MD, '#5B6785', 'right') : 0
    fitText(f, c.label, 34, 98, 42, 26, CB, 720 - mw - 24, NAVY)
    s.pre = (x) => {
      const shot = createCanvas(W, 1306); shot.getContext('2d').drawImage(x.canvas as Canvas, 0, 0)
      const b = blurred(x, 1306); x.save(); x.imageSmoothingQuality = 'low'; x.drawImage(b, -60, -60, W + 120, H + 120); x.restore(); box(x, 0, 0, W, H, 'rgba(5,12,30,.62)')
      s.post = (y, t) => {
        const pr = (a: number, dx: number, dy: number, dim: string | null, t0: number) => { const p = smooth(span(t, t0, t0 + 0.7)); y.save(); y.translate(505 + dx, 730 + dy); y.rotate(a * (0.25 + 0.75 * p)); y.imageSmoothingQuality = dim ? 'low' : 'medium'; y.drawImage(card, -450, -550); y.drawImage(shot, -372, -472, 744, 900); if (dim) box(y, -372, -472, 744, 900, dim); else y.drawImage(face, -400, 400); y.restore() }
        pr(0.085, 26, 4, 'rgba(5,12,30,.5)', 0.1); pr(-0.07, -18, 10, 'rgba(5,12,30,.35)', 0.2); pr(-0.018, 0, 0, null, 0)
      }
    }
    s.under((x) => fill(x, F.cerceve_baski, 1100))
    const y = s.step(0.15, (x) => head(x, c.headline, { y: 1372, size: 74, font: CB, max: 3 }), { min: 0.35 })
    return { y: capAt(dek(s, e, y) + 94), acc: '#9DBBFF' }
  } },
  // YÖRÜNGE: halkalar, dolanan gök cisimleri, haberdeki ana ölçü
  bilim: { draw: (s, e) => {
    const { c } = e
    s.under((x) => {
      melt(x, (y) => { y.translate(800, 1290); y.rotate(-0.35); for (let i = 0; i < 5; i++) { y.beginPath(); y.ellipse(0, 0, 250 + i * 150, 90 + i * 58, 0, 0, 7); y.strokeStyle = '#7CF5FF'; y.lineWidth = i === 2 ? 5 : 2; y.setLineDash(i % 2 ? [3, 14] : []); y.stroke() } }, [0, 760], [0, 1120], 0.62)
      fill(x, F.bilim)
      melt(x, (y) => { for (let i = 0; i < 46; i++) box(y, 0, 420 + i * 20, i % 5 ? 22 : 46, 3, '#7CF5FF') }, [0, 400], [0, 800], 0.75)
    })
    s.live((x, t) => { const r = -0.35; for (const [i, q, v] of [[0, 3.6, 0.1], [2, 2.75, 0.05], [3, 4.4, 0.035]] as const) { const u = q + (t - 0) * v, a = Math.cos(u) * (250 + i * 150), b = Math.sin(u) * (90 + i * 58), px = 800 + a * Math.cos(r) - b * Math.sin(r), py = 1290 + a * Math.sin(r) + b * Math.cos(r); x.save(); x.globalAlpha *= Math.max(0, Math.min(1, (py - 720) / 200)) * Math.max(0, Math.min(1, (1260 - py) / 90)); disc(x, px, py, 13, i === 2 ? '#FF4650' : '#fff'); x.restore() } }, 0)
    let y0 = 1300
    s.step(0, (x) => text(x, up(c.label), TX, y0, 32, XB, '#7CF5FF', 'left', 7), { min: 0.4 })
    if (c.big) { const [n, u] = c.big; s.step(0.1, (x) => { const uw = widthOf(x, u, 48, XB), z = fit(x, n, 140, 70, BL, TW - uw - 20, -4), w = text(x, n, TX - 4, y0 + 138, z, BL, '#fff', 'left', -4); text(x, u, TX + w + 18, y0 + 138, 48, XB, '#7CF5FF') }, { min: 0.35, pop: [TX, 1430], rise: 0, dur: 0.6 }); y0 += 150 }
    const y = s.step(0.3, (x) => head(x, c.headline, { y: y0 + 24, size: 62, font: XB, max: 2 }), { min: 0.35 })
    return { y: capAt(Math.max(1772, dek(s, e, y) + 90)), acc: '#7CF5FF' }
  } },
  // IŞIK ŞENLİĞİ: ampul dizileri, afiş yazısı, tarih
  festival: { draw: (s, e) => {
    const { c } = e, C = ['#FFD23F', '#FF4650', '#FFFFFF', '#6FB4FF']
    s.under((x) => {
      melt(x, (y) => { const g = y.createLinearGradient(0, H, W, 1150); g.addColorStop(0, '#0B1B55'); g.addColorStop(0.5, '#8E0A4A'); g.addColorStop(1, '#E31B23'); box(y, 0, 0, W, H, g) }, [0, 1060], [0, 1440])
      melt(x, (y) => { for (let i = 0; i < 26; i++) { y.save(); y.translate(540, 2050); y.rotate((i - 12.5) * 0.13); poly(y, [[-12, 0], [12, 0], [44, -1000], [-44, -1000]], '#fff'); y.restore() } }, [0, 1180], [0, 1900], 0.12)
    })
    // ampuller iki grup hâlinde yavaşça parlayıp söner (yanıp sönme yok)
    const glow = [0, 1].map(() => createCanvas(W, 640))
    s.under((x) => { for (const [a, b, d, o] of [[70, 250, 330, 0], [330, 60, 120, 2]] as const) { const q = (t: number): Pt => [t * W, a + (b - a) * t + Math.sin(t * Math.PI) * d]; line(x, Array.from({ length: 41 }, (_, i) => q(i / 40)), '#0B1436', 5); for (let i = 1; i < 13; i++) { const [u, v] = q(i / 13), cc = C[(i + o) % 4]!; if (u > 930) continue; box(x, u - 6, v, 12, 14, '#0B1436'); x.beginPath(); x.ellipse(u, v + 34, 17, 23, 0, 0, 7); x.fillStyle = cc; x.fill(); const y = glow[i % 2]!.getContext('2d'); y.save(); y.shadowColor = cc; y.shadowBlur = 46; y.beginPath(); y.ellipse(u, v + 34, 17, 23, 0, 0, 7); y.fillStyle = cc; y.fill(); y.fill(); y.restore() } } })
    s.live((x, t) => glow.forEach((g, i) => { x.save(); x.globalAlpha *= 0.68 + 0.32 * Math.sin(t * 1.5 + i * Math.PI); x.drawImage(g, 0, 0); x.restore() }), 0)
    const fw = c.date ? 620 : 830, L = c.date ? TX + 226 : TX
    s.step(0, (x) => text(x, up(c.label), L, 1278, 32, BL, '#FFD23F', 'left', 6), { min: 0.4 })
    if (c.date) s.step(0.4, (x) => { text(x, c.date![0], TX + 92, 1440, fit(x, c.date![0], 118, 60, AN, 190), AN, '#FFD23F', 'center'); text(x, up(c.date![1]), TX + 92, 1494, fit(x, up(c.date![1]), 38, 24, BL, 190), BL, '#fff', 'center'); box(x, TX + 200, 1330, 4, 180, '#ffffff66') }, { dx: -50, rise: 0 })
    const end = s.step(0.1, (x) => {
      let fz = 112, l: string[] = []
      for (; fz >= 48; fz -= 4) { l = wrapLines((q) => widthOf(x, q, fz, AN), up(c.headline), fw); if (l.length * fz <= 340) break }
      const fy = (i: number) => 1312 + fz + i * fz * 1.13
      l.forEach((q, i) => text(x, q, L, fy(i), fz, AN, i % 2 ? '#FFD23F' : '#fff'))
      return fy(l.length - 1)
    }, { rise: 34, min: 0.35 })
    return { y: capAt(Math.max(1790, dek(s, e, end + 12) + 92)), acc: '#FFD23F' }
  } },
}

/** Görselsiz haberde içerik yukarı alınır (alt yarı boş renk kalmasın). Süslemesi ekranın tamamını kaplayan tasarım yerinde kalır. */
const NO_MEDIA_DY = -300
const FULL_ART: ReadonlySet<TopicId> = new Set<TopicId>(['vefat', 'transfer', 'burc', 'festival', 'cerceve_kose', 'haftanin_maclari', 'puan_durumu', 'toplu_sonuclar'])

/** Konu tasarımı; haberde zorunlu bilgi yoksa null (çağıran yedek tasarımı çizer). */
export function createTopicDesign(id: TopicId, d: DesignContent): DesignRenderer | null {
  const c = topicContent(id, d)
  if (!c) return null
  const spec = D[id], s = new Stage()
  const m = createCanvas(8, 8).getContext('2d')
  // alıntı tasarımında açıklama alıntıyı da tekrar etmesin
  const src = c.quote ? { ...d, headline: `${d.headline} ${c.quote}` } : d
  const cap = spec.draw(s, { c, dek: (w, max) => dekOf(src, (q) => wrapLines((z) => widthOf(m, z, 29, MD), q, w), max) })
  return {
    captionY: cap.y, mediaH: spec.mediaH ?? 1450, faceTop: true,
    draw(ctx, f) {
      const out = f.out ?? 1
      ctx.save()
      if (f.hasMedia) { s.pre?.(ctx, f.t); ctx.drawImage(s.base, 0, 0); s.post?.(ctx, f.t) } else { box(ctx, 0, 0, W, H, twoTone(ctx, F[id])); if (!FULL_ART.has(id)) ctx.translate(0, NO_MEDIA_DY) }
      if (out > 0) {
        ctx.save(); ctx.globalAlpha *= out; s.content(ctx, f.t, f.hasMedia || id !== 'bilim'); ctx.restore()
        const k = (f.chunkK ?? 1) * out
        if (f.chunk && k > 0) { ctx.save(); ctx.globalAlpha *= k; captionBox(ctx, f.chunk, { x: cap.center ? 540 : cap.x ?? TX, y: cap.y, width: TW, ink: '#fff', acc: cap.acc, box: '#ffffff1f', center: cap.center }); ctx.restore() }
      }
      ctx.restore()
    },
  }
}
