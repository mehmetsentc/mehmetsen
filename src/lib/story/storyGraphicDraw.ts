/**
 * BİLGİ GRAFİĞİ çizimi (pure, tarayıcı + sunucu): aynı kod hem video karelerini (sunucuda,
 * @napi-rs/canvas) hem stüdyodaki önizlemeyi (tarayıcı canvas) çizer.
 */
import { STYLE_THEME, type Frame, type StoryStyle } from './storyProject'
import { numberOf, type GraphicIcon, type StoryGraphic } from './storyGraphic'

/** Tarayıcı ve sunucu bağlamı aynı arayüzü paylaşır (sunucu tarafı tür dönüşümüyle verir). */
export type Ctx = CanvasRenderingContext2D
/** Yazı aileleri: sunucu kendi kayıtlı fontlarını, tarayıcı sistem fontlarını verir. */
export type GraphicFonts = { cap: string; note: string }
let FONTS: GraphicFonts = { cap: '800 Inter, Arial, sans-serif', note: '500 Inter, Arial, sans-serif' }
export function setGraphicFonts(f: GraphicFonts): void {
  FONTS = f
}
/** «800 Inter» → «800 40px Inter» (ağırlık başta kalır). */
const fnt = (size: number, which: 'cap' | 'note'): string => {
  const f = FONTS[which]
  const m = /^(\d{3}|bold|normal)\s+(.*)$/.exec(f)
  return m ? `${m[1]} ${Math.round(size)}px ${m[2]}` : `${Math.round(size)}px ${f}`
}

const clamp = (x: number) => Math.max(0, Math.min(1, x))
const easeOut = (u: number) => 1 - (1 - clamp(u)) ** 3
const backOut = (u: number) => {
  const c = 1.70158
  const v = clamp(u)
  return 1 + (c + 1) * (v - 1) ** 3 + c * (v - 1) ** 2
}
const seg = (t: number, a: number, d: number) => clamp((t - a) / d)

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + k, y)
  ctx.arcTo(x + w, y, x + w, y + h, k)
  ctx.arcTo(x + w, y + h, x, y + h, k)
  ctx.arcTo(x, y + h, x, y, k)
  ctx.arcTo(x, y, x + w, y, k)
  ctx.closePath()
}

/** Basit vektör simgeler (s: simgenin boyu). */
export function drawIcon(ctx: Ctx, icon: GraphicIcon, cx: number, cy: number, s: number, color: string): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.fillStyle = color
  ctx.strokeStyle = color
  ctx.lineWidth = s * 0.06
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const person = (dx: number, k = 1, dress = false) => {
    ctx.beginPath()
    ctx.arc(dx, -s * 0.24 * k, s * 0.17 * k, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    if (dress) {
      ctx.moveTo(dx - s * 0.12 * k, -s * 0.02 * k)
      ctx.lineTo(dx + s * 0.12 * k, -s * 0.02 * k)
      ctx.lineTo(dx + s * 0.3 * k, s * 0.42 * k)
      ctx.lineTo(dx - s * 0.3 * k, s * 0.42 * k)
    } else {
      ctx.moveTo(dx - s * 0.3 * k, s * 0.42 * k)
      ctx.quadraticCurveTo(dx - s * 0.3 * k, -s * 0.02 * k, dx, -s * 0.02 * k)
      ctx.quadraticCurveTo(dx + s * 0.3 * k, -s * 0.02 * k, dx + s * 0.3 * k, s * 0.42 * k)
    }
    ctx.closePath()
    ctx.fill()
  }
  const building = (cross = false, flag = false) => {
    ctx.fillRect(-s * 0.34, -s * 0.3, s * 0.68, s * 0.72)
    ctx.fillStyle = 'rgba(0,0,0,0.55)'
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) ctx.fillRect(-s * 0.26 + c * s * 0.19, -s * 0.2 + r * s * 0.18, s * 0.12, s * 0.1)
    ctx.fillStyle = color
    if (cross) {
      ctx.fillRect(-s * 0.05, -s * 0.5, s * 0.1, s * 0.28)
      ctx.fillRect(-s * 0.14, -s * 0.41, s * 0.28, s * 0.1)
    }
    if (flag) {
      ctx.fillRect(-s * 0.02, -s * 0.52, s * 0.04, s * 0.24)
      ctx.fillRect(s * 0.02, -s * 0.52, s * 0.18, s * 0.1)
    }
  }
  switch (icon) {
    case 'kisi':
      person(0)
      break
    case 'kadin':
      person(0, 1, true)
      break
    case 'grup':
      ctx.globalAlpha = 0.7
      person(-s * 0.26, 0.75)
      person(s * 0.26, 0.75)
      ctx.globalAlpha = 1
      person(0, 0.9)
      break
    case 'polis':
      person(0)
      ctx.fillRect(-s * 0.2, -s * 0.47, s * 0.4, s * 0.09)
      ctx.fillStyle = 'rgba(0,0,0,0.6)'
      ctx.beginPath()
      ctx.arc(s * 0.12, s * 0.17, s * 0.06, 0, Math.PI * 2)
      ctx.fill()
      break
    case 'kart':
      rr(ctx, -s * 0.48, -s * 0.3, s * 0.96, s * 0.6, s * 0.07)
      ctx.fill()
      ctx.fillStyle = 'rgba(0,0,0,0.55)'
      ctx.fillRect(-s * 0.48, -s * 0.16, s * 0.96, s * 0.1)
      ctx.fillStyle = '#E8C35A'
      rr(ctx, -s * 0.36, s * 0.0, s * 0.16, s * 0.12, s * 0.02)
      ctx.fill()
      break
    case 'para':
      for (let k = 0; k < 3; k++) {
        ctx.globalAlpha = 0.55 + k * 0.22
        rr(ctx, -s * 0.44 + k * s * 0.05, -s * 0.2 + k * s * 0.1, s * 0.8, s * 0.36, s * 0.04)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      ctx.fillStyle = 'rgba(0,0,0,0.6)'
      ctx.font = fnt(Math.round(s * 0.3), 'cap')
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('₺', s * 0.06, s * 0.16)
      break
    case 'araba':
      ctx.beginPath()
      ctx.moveTo(-s * 0.5, s * 0.12)
      ctx.lineTo(-s * 0.5, -s * 0.02)
      ctx.lineTo(-s * 0.3, -s * 0.06)
      ctx.lineTo(-s * 0.16, -s * 0.24)
      ctx.lineTo(s * 0.18, -s * 0.24)
      ctx.lineTo(s * 0.34, -s * 0.06)
      ctx.lineTo(s * 0.5, -s * 0.02)
      ctx.lineTo(s * 0.5, s * 0.12)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = 'rgba(0,0,0,0.55)'
      ctx.fillRect(-s * 0.12, -s * 0.19, s * 0.12, s * 0.12)
      ctx.fillRect(s * 0.04, -s * 0.19, s * 0.12, s * 0.12)
      for (const dx of [-s * 0.28, s * 0.28]) {
        ctx.fillStyle = '#111'
        ctx.beginPath()
        ctx.arc(dx, s * 0.14, s * 0.11, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(dx, s * 0.14, s * 0.05, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    case 'ev':
      ctx.beginPath()
      ctx.moveTo(0, -s * 0.45)
      ctx.lineTo(s * 0.46, -s * 0.05)
      ctx.lineTo(s * 0.34, -s * 0.05)
      ctx.lineTo(s * 0.34, s * 0.4)
      ctx.lineTo(-s * 0.34, s * 0.4)
      ctx.lineTo(-s * 0.34, -s * 0.05)
      ctx.lineTo(-s * 0.46, -s * 0.05)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = 'rgba(0,0,0,0.55)'
      ctx.fillRect(-s * 0.08, s * 0.12, s * 0.16, s * 0.28)
      break
    case 'bina':
      building()
      break
    case 'hastane':
      building(true)
      break
    case 'okul':
      building(false, true)
      break
    case 'belge':
      ctx.beginPath()
      ctx.moveTo(-s * 0.3, -s * 0.44)
      ctx.lineTo(s * 0.14, -s * 0.44)
      ctx.lineTo(s * 0.3, -s * 0.28)
      ctx.lineTo(s * 0.3, s * 0.44)
      ctx.lineTo(-s * 0.3, s * 0.44)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = 'rgba(0,0,0,0.5)'
      for (let k = 0; k < 5; k++) ctx.fillRect(-s * 0.2, -s * 0.22 + k * s * 0.13, k % 2 ? s * 0.28 : s * 0.4, s * 0.05)
      break
    case 'terazi':
      ctx.fillRect(-s * 0.03, -s * 0.4, s * 0.06, s * 0.76)
      ctx.fillRect(-s * 0.22, s * 0.34, s * 0.44, s * 0.07)
      ctx.fillRect(-s * 0.42, -s * 0.34, s * 0.84, s * 0.05)
      for (const dx of [-s * 0.36, s * 0.36]) {
        ctx.beginPath()
        ctx.moveTo(dx, -s * 0.3)
        ctx.lineTo(dx - s * 0.14, s * 0.04)
        ctx.moveTo(dx, -s * 0.3)
        ctx.lineTo(dx + s * 0.14, s * 0.04)
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(dx, s * 0.04, s * 0.15, 0, Math.PI)
        ctx.fill()
      }
      break
    case 'telefon':
      rr(ctx, -s * 0.22, -s * 0.44, s * 0.44, s * 0.88, s * 0.08)
      ctx.fill()
      ctx.fillStyle = 'rgba(0,0,0,0.55)'
      rr(ctx, -s * 0.17, -s * 0.36, s * 0.34, s * 0.64, s * 0.03)
      ctx.fill()
      ctx.fillStyle = color
      for (let k = 0; k < 3; k++) {
        rr(ctx, -s * 0.13 + (k % 2) * s * 0.06, -s * 0.3 + k * s * 0.18, s * 0.2, s * 0.11, s * 0.04)
        ctx.fill()
      }
      break
    case 'ucak':
      ctx.beginPath()
      ctx.ellipse(0, 0, s * 0.5, s * 0.08, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(-s * 0.05, 0)
      ctx.lineTo(-s * 0.22, -s * 0.38)
      ctx.lineTo(-s * 0.08, -s * 0.38)
      ctx.lineTo(s * 0.16, 0)
      ctx.lineTo(-s * 0.08, s * 0.38)
      ctx.lineTo(-s * 0.22, s * 0.38)
      ctx.closePath()
      ctx.fill()
      ctx.fillRect(-s * 0.5, -s * 0.18, s * 0.08, s * 0.36)
      break
    case 'saat':
      ctx.lineWidth = s * 0.08
      ctx.beginPath()
      ctx.arc(0, 0, s * 0.4, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(0, -s * 0.26)
      ctx.moveTo(0, 0)
      ctx.lineTo(s * 0.18, s * 0.08)
      ctx.stroke()
      break
    case 'konum':
      ctx.beginPath()
      ctx.arc(0, -s * 0.12, s * 0.3, Math.PI, 0)
      ctx.quadraticCurveTo(s * 0.3, s * 0.12, 0, s * 0.46)
      ctx.quadraticCurveTo(-s * 0.3, s * 0.12, -s * 0.3, -s * 0.12)
      ctx.fill()
      ctx.fillStyle = 'rgba(0,0,0,0.55)'
      ctx.beginPath()
      ctx.arc(0, -s * 0.12, s * 0.11, 0, Math.PI * 2)
      ctx.fill()
      break
    case 'uyari':
      ctx.beginPath()
      ctx.moveTo(0, -s * 0.44)
      ctx.lineTo(s * 0.48, s * 0.4)
      ctx.lineTo(-s * 0.48, s * 0.4)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = 'rgba(0,0,0,0.7)'
      ctx.fillRect(-s * 0.04, -s * 0.16, s * 0.08, s * 0.3)
      ctx.fillRect(-s * 0.04, s * 0.2, s * 0.08, s * 0.08)
      break
    case 'soru':
      ctx.font = fnt(Math.round(s * 0.95), 'cap')
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('?', 0, s * 0.04)
      break
    case 'top':
      ctx.beginPath()
      ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'
      ctx.lineWidth = s * 0.05
      ctx.beginPath()
      ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2)
      ctx.moveTo(-s * 0.42, 0)
      ctx.quadraticCurveTo(0, -s * 0.18, s * 0.42, 0)
      ctx.moveTo(-s * 0.42, 0)
      ctx.quadraticCurveTo(0, s * 0.18, s * 0.42, 0)
      ctx.moveTo(0, -s * 0.42)
      ctx.lineTo(0, s * 0.42)
      ctx.stroke()
      break
    case 'nota':
      ctx.beginPath()
      ctx.ellipse(-s * 0.18, s * 0.28, s * 0.16, s * 0.12, -0.4, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.ellipse(s * 0.26, s * 0.18, s * 0.16, s * 0.12, -0.4, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillRect(-s * 0.06, -s * 0.38, s * 0.07, s * 0.66)
      ctx.fillRect(s * 0.38, -s * 0.48, s * 0.07, s * 0.66)
      ctx.beginPath()
      ctx.moveTo(-s * 0.06, -s * 0.38)
      ctx.lineTo(s * 0.45, -s * 0.48)
      ctx.lineTo(s * 0.45, -s * 0.34)
      ctx.lineTo(-s * 0.06, -s * 0.24)
      ctx.closePath()
      ctx.fill()
      break
    case 'palet':
      ctx.beginPath()
      ctx.ellipse(0, 0, s * 0.46, s * 0.36, 0, 0, Math.PI * 2)
      ctx.fill()
      for (const [dx, dy, c] of [[-0.22, -0.12, '#E30613'], [0.02, -0.2, '#FACC15'], [0.24, -0.08, '#2563EB'], [-0.2, 0.14, '#16A34A']] as const) {
        ctx.fillStyle = c
        ctx.beginPath()
        ctx.arc(dx * s, dy * s, s * 0.07, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = 'rgba(0,0,0,0.6)'
      ctx.beginPath()
      ctx.arc(s * 0.16, s * 0.16, s * 0.07, 0, Math.PI * 2)
      ctx.fill()
      break
    case 'kitap':
      ctx.beginPath()
      ctx.moveTo(0, -s * 0.28)
      ctx.lineTo(-s * 0.46, -s * 0.36)
      ctx.lineTo(-s * 0.46, s * 0.3)
      ctx.lineTo(0, s * 0.38)
      ctx.lineTo(s * 0.46, s * 0.3)
      ctx.lineTo(s * 0.46, -s * 0.36)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = 'rgba(0,0,0,0.55)'
      ctx.fillRect(-s * 0.02, -s * 0.28, s * 0.04, s * 0.66)
      break
    case 'yemek':
      ctx.fillRect(-s * 0.3, -s * 0.42, s * 0.06, s * 0.84)
      for (const dx of [-0.4, -0.27, -0.14]) ctx.fillRect(dx * s, -s * 0.42, s * 0.04, s * 0.26)
      ctx.beginPath()
      ctx.ellipse(s * 0.24, -s * 0.18, s * 0.12, s * 0.24, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillRect(s * 0.21, -s * 0.02, s * 0.06, s * 0.44)
      break
    case 'agac':
      ctx.beginPath()
      ctx.arc(0, -s * 0.12, s * 0.32, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillRect(-s * 0.06, s * 0.1, s * 0.12, s * 0.34)
      break
    case 'kalp':
      ctx.beginPath()
      ctx.moveTo(0, s * 0.38)
      ctx.bezierCurveTo(-s * 0.6, -s * 0.02, -s * 0.3, -s * 0.5, 0, -s * 0.18)
      ctx.bezierCurveTo(s * 0.3, -s * 0.5, s * 0.6, -s * 0.02, 0, s * 0.38)
      ctx.fill()
      break
    case 'grafik':
      for (let k = 0; k < 3; k++) ctx.fillRect(-s * 0.36 + k * s * 0.26, s * 0.4 - (k + 1) * s * 0.24, s * 0.2, (k + 1) * s * 0.24)
      break
  }
  ctx.restore()
}

function arrow(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, p: number, color: string, w: number, dashed: boolean): void {
  if (p <= 0) return
  const x = x0 + (x1 - x0) * p
  const y = y0 + (y1 - y0) * p
  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = w
  ctx.lineCap = 'round'
  if (dashed) ctx.setLineDash([w * 2.2, w * 1.6])
  ctx.beginPath()
  ctx.moveTo(x0, y0)
  ctx.lineTo(x, y)
  ctx.stroke()
  ctx.setLineDash([])
  const a = Math.atan2(y1 - y0, x1 - x0)
  const h = w * 3.2
  ctx.beginPath()
  ctx.moveTo(x + Math.cos(a) * h * 0.4, y + Math.sin(a) * h * 0.4)
  ctx.lineTo(x - Math.cos(a - 0.5) * h, y - Math.sin(a - 0.5) * h)
  ctx.lineTo(x - Math.cos(a + 0.5) * h, y - Math.sin(a + 0.5) * h)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

/** «₺3,8 MN» gibi bir değeri sayarak gösterir: sayı kısmı u oranında, biçim korunur. */
export function countText(text: string, u: number): string {
  const m = text.match(/\d[\d.,]*/)
  const n = numberOf(text)
  if (!m || n === null) return text
  const dec = /,(\d{1,2})$/.exec(m[0])?.[1]?.length ?? 0
  const v = n * clamp(u)
  const s = v.toLocaleString('tr-TR', { minimumFractionDigits: dec, maximumFractionDigits: dec })
  return text.replace(m[0], s)
}

const fit = (ctx: Ctx, text: string, family: 'cap' | 'note', start: number, min: number, maxW: number): number => {
  let size = start
  ctx.font = fnt(size, family)
  while (size > min && ctx.measureText(text).width > maxW) {
    size -= 2
    ctx.font = fnt(size, family)
  }
  return size
}

export type GraphicDraw = { graphic: StoryGraphic; style: StoryStyle; frame: Frame; seed: number }

/** Animasyon süresi (sn): bu süreden sonra son kare tutulur. */
export const graphicAnimSeconds = (g: StoryGraphic) => (g.type === 'soru' ? 3 : g.type === 'liste' ? 2.2 : 1.8)

export function drawGraphic(ctx: Ctx, d: GraphicDraw, t: number): void {
  const F = d.frame
  const W = F.w
  const H = F.h
  const vertical = H > W
  const th = STYLE_THEME[d.style]
  const red = d.style === 'dosya' || d.style === 'haber' ? '#E30613' : (th.colors?.[0] ?? '#E30613')
  const gray = '#8C9099'
  // zemin
  const [c0, c1] = d.style === 'dosya' ? ['#0B0B0D', '#000000'] : (th.cardBg ?? ['#16203F', '#0B1020'])
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H)
  g.addColorStop(0, c0)
  g.addColorStop(1, c1)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  // bölüm etiketi (labelY) üstte kalır; grafik ortada, altyazı bandının üstünde
  const top = vertical ? H * 0.3 : H * 0.26
  const bottom = vertical ? H * 0.625 : H * 0.76
  const left = W * (vertical ? 0.1 : 0.2)
  const right = W - left
  const mid = (top + bottom) / 2
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // başlık: kırmızı çizgi + küçük büyük harf
  const gr = d.graphic
  if (gr.title) {
    ctx.save()
    ctx.globalAlpha = seg(t, 0, 0.25)
    const title = gr.title.toLocaleUpperCase('tr-TR')
    ctx.font = fnt(vertical ? 36 : 32, 'cap')
    const tw = ctx.measureText(title).width
    const ty = top - (vertical ? 70 : 50)
    ctx.fillStyle = red
    ctx.fillRect(W / 2 - tw / 2 - 26, ty - 20, 8, 40)
    ctx.fillStyle = '#FFFFFF'
    ctx.fillText(title, W / 2 + 4, ty + 1)
    ctx.restore()
  }
  switch (gr.type) {
    case 'sutun': {
      const items = gr.items
      const max = Math.max(...items.map((b) => b.value), 1e-9)
      const hi = items.findIndex((b) => b.value === max)
      const base = bottom - 70
      const area = base - top - 90
      const slot = (right - left) / items.length
      const bw = Math.min(slot * 0.55, vertical ? 170 : 200)
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.moveTo(left, base)
      ctx.lineTo(right, base)
      ctx.stroke()
      items.forEach((b, i) => {
        const cx = left + slot * (i + 0.5)
        const u = easeOut(seg(t, 0.15 + i * 0.18, 0.7))
        const h = Math.max(4, area * (b.value / max) * u)
        ctx.fillStyle = i === hi ? red : gray
        ctx.fillRect(cx - bw / 2, base - h, bw, h)
        const label = (b.text ?? b.value.toLocaleString('tr-TR')).toString()
        ctx.fillStyle = '#FFFFFF'
        fit(ctx, label, 'cap', vertical ? 44 : 40, 24, slot * 0.95)
        ctx.globalAlpha = seg(t, 0.15 + i * 0.18, 0.2)
        ctx.fillText(countText(label, u), cx, base - h - 34)
        ctx.globalAlpha = 1
        ctx.fillStyle = 'rgba(255,255,255,0.72)'
        fit(ctx, b.label.toLocaleUpperCase('tr-TR'), 'note', vertical ? 28 : 26, 16, slot * 0.95)
        ctx.fillText(b.label.toLocaleUpperCase('tr-TR'), cx, base + 36)
      })
      if (items.length >= 2 && hi > 0) {
        const p = backOut(seg(t, 1.25, 0.35))
        const ax = left + slot * (hi + 0.5) + bw / 2 + 44
        const ay = base - area * 0.55
        if (p > 0.02) arrow(ctx, ax, ay + 60 * p, ax, ay - 60 * p, 1, red, 12, false)
      }
      break
    }
    case 'sayi': {
      const u = easeOut(seg(t, 0.1, 1.2))
      const s = 0.82 + 0.18 * backOut(seg(t, 0, 0.45))
      ctx.save()
      ctx.translate(W / 2, mid - 30)
      ctx.scale(s, s)
      ctx.fillStyle = '#FFFFFF'
      fit(ctx, gr.value, 'cap', vertical ? 170 : 180, 60, (right - left) * 0.98)
      ctx.fillText(countText(gr.value, u), 0, 0)
      ctx.restore()
      ctx.fillStyle = red
      const bw = (right - left) * 0.42 * easeOut(seg(t, 0.4, 0.5))
      ctx.fillRect(W / 2 - bw / 2, mid + 70, bw, 12)
      if (gr.caption) {
        ctx.globalAlpha = seg(t, 0.6, 0.3)
        ctx.fillStyle = 'rgba(255,255,255,0.85)'
        fit(ctx, gr.caption, 'note', vertical ? 44 : 40, 24, right - left)
        ctx.fillText(gr.caption, W / 2, mid + 140)
        ctx.globalAlpha = 1
      }
      break
    }
    case 'akis': {
      const n = gr.steps.length
      const isz = vertical ? 150 : 140
      const pos: Array<{ x: number; y: number }> = []
      if (vertical && n === 4) {
        const xs = [left + (right - left) * 0.25, left + (right - left) * 0.75]
        const ys = [top + (bottom - top) * 0.25, top + (bottom - top) * 0.72]
        pos.push({ x: xs[0]!, y: ys[0]! }, { x: xs[1]!, y: ys[0]! }, { x: xs[0]!, y: ys[1]! }, { x: xs[1]!, y: ys[1]! })
      } else {
        for (let i = 0; i < n; i++) pos.push({ x: left + ((right - left) * (i + 0.5)) / n, y: mid - 20 })
      }
      gr.steps.forEach((st, i) => {
        const at = 0.1 + i * 0.42
        if (i > 0) {
          const a = pos[i - 1]!
          const b = pos[i]!
          const dx = b.x - a.x
          const dy = b.y - a.y
          const L = Math.hypot(dx, dy) || 1
          const r = isz * 0.62
          arrow(ctx, a.x + (dx / L) * r, a.y + (dy / L) * r, b.x - (dx / L) * r, b.y - (dy / L) * r, easeOut(seg(t, at - 0.3, 0.3)), red, 7, true)
        }
        const p = backOut(seg(t, at, 0.35))
        if (p <= 0) return
        const last = i === n - 1
        ctx.save()
        ctx.translate(pos[i]!.x, pos[i]!.y)
        ctx.scale(p, p)
        drawIcon(ctx, st.icon, 0, 0, isz, last ? red : '#E9EAEE')
        ctx.restore()
        ctx.globalAlpha = seg(t, at + 0.1, 0.25)
        ctx.fillStyle = last ? '#FFFFFF' : 'rgba(255,255,255,0.8)'
        const lab = st.label.toLocaleUpperCase('tr-TR')
        fit(ctx, lab, 'cap', vertical ? 30 : 28, 16, (vertical && n === 4 ? (right - left) / 2 : (right - left) / n) * 0.92)
        ctx.fillText(lab, pos[i]!.x, pos[i]!.y + isz * 0.66)
        ctx.globalAlpha = 1
      })
      break
    }
    case 'liste': {
      const rows = gr.rows
      const cw = Math.min(right - left, vertical ? 760 : 900)
      const cx0 = W / 2 - cw / 2
      const rh = vertical ? 62 : 54
      const hh = vertical ? 78 : 66
      const ch = hh + rows.length * rh + 24
      const cy0 = mid - ch / 2 - 10
      const appear = easeOut(seg(t, 0, 0.3))
      ctx.globalAlpha = appear
      ctx.fillStyle = '#121216'
      rr(ctx, cx0, cy0, cw, ch, 14)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'
      ctx.lineWidth = 3
      rr(ctx, cx0, cy0, cw, ch, 14)
      ctx.stroke()
      ctx.fillStyle = red
      rr(ctx, cx0 + 2, cy0 + 2, cw - 4, hh, 12)
      ctx.fill()
      ctx.fillRect(cx0 + 2, cy0 + hh - 12, cw - 4, 12)
      ctx.fillStyle = '#FFFFFF'
      ctx.textAlign = 'left'
      ctx.font = fnt(vertical ? 32 : 28, 'cap')
      ctx.fillText((gr.title ?? 'BELGE').toLocaleUpperCase('tr-TR').slice(0, 26), cx0 + 28, cy0 + hh / 2 + 2)
      ctx.globalAlpha = 1
      rows.forEach((r, i) => {
        const y = cy0 + hh + 12 + i * rh + rh / 2
        const a = seg(t, 0.25 + i * 0.1, 0.18)
        if (a <= 0) return
        const markP = r.mark ? easeOut(seg(t, 1.15 + i * 0.05, 0.25)) : 0
        if (markP > 0) {
          ctx.fillStyle = red
          ctx.globalAlpha = 0.92
          ctx.fillRect(cx0 + 14, y - rh / 2 + 6, (cw - 28) * markP, rh - 12)
        }
        ctx.globalAlpha = a
        ctx.fillStyle = markP > 0.5 ? '#FFFFFF' : 'rgba(255,255,255,0.85)'
        ctx.textAlign = 'left'
        fit(ctx, r.left, 'cap', vertical ? 30 : 26, 16, cw * 0.58)
        ctx.fillText(r.left, cx0 + 30, y + 1)
        if (r.right) {
          ctx.textAlign = 'right'
          fit(ctx, r.right, 'cap', vertical ? 30 : 26, 16, cw * 0.34)
          ctx.fillText(r.right, cx0 + cw - 30, y + 1)
        }
        ctx.globalAlpha = 1
      })
      // büyüteç satırların üzerinde gezer
      const mp = seg(t, 0.55, 0.9)
      if (mp > 0 && mp < 1) {
        const my = cy0 + hh + 12 + rh / 2 + (rows.length - 1) * rh * easeOut(mp)
        const mx = cx0 + cw * (0.62 + 0.18 * Math.sin(mp * Math.PI * 2))
        ctx.strokeStyle = '#FFFFFF'
        ctx.lineWidth = 6
        ctx.beginPath()
        ctx.arc(mx, my, 34, 0, Math.PI * 2)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(mx + 24, my + 24)
        ctx.lineTo(mx + 58, my + 58)
        ctx.lineWidth = 10
        ctx.stroke()
      }
      if (gr.stamp) {
        const sp = seg(t, 1.6, 0.3)
        if (sp > 0) {
          const s = 1.7 - 0.7 * easeOut(sp)
          ctx.save()
          ctx.globalAlpha = Math.min(1, sp * 2) * 0.95
          ctx.translate(W / 2, cy0 + ch - rh * 0.9)
          ctx.rotate((-7 * Math.PI) / 180)
          ctx.scale(s, s)
          const st = gr.stamp.toLocaleUpperCase('tr-TR')
          ctx.textAlign = 'center'
          fit(ctx, st, 'cap', vertical ? 50 : 44, 22, cw * 0.8)
          const sw = ctx.measureText(st).width + 44
          ctx.fillStyle = 'rgba(255,255,255,0.92)'
          rr(ctx, -sw / 2, -38, sw, 76, 8)
          ctx.fill()
          ctx.strokeStyle = red
          ctx.lineWidth = 6
          rr(ctx, -sw / 2, -38, sw, 76, 8)
          ctx.stroke()
          ctx.fillStyle = red
          ctx.fillText(st, 0, 2)
          ctx.restore()
        }
      }
      ctx.textAlign = 'center'
      break
    }
    case 'soru': {
      let r = d.seed * 9301 + 49297
      const rnd = () => {
        r = (r * 9301 + 49297) % 233280
        return r / 233280
      }
      for (let k = 0; k < 34; k++) {
        const x = rnd() * W
        const y = rnd() * H * 0.78 + H * 0.04
        const size = 40 + rnd() * 150
        const sp = (rnd() - 0.5) * 40
        const rot = (rnd() - 0.5) * 0.8
        const a = 0.12 + rnd() * 0.4
        ctx.save()
        ctx.translate(x + sp * t, y - 14 * t)
        ctx.rotate(rot + t * 0.08 * (rnd() - 0.5))
        ctx.globalAlpha = a * seg(t, rnd() * 0.6, 0.4)
        ctx.fillStyle = '#C9CDD6'
        ctx.font = fnt(Math.round(size), 'cap')
        ctx.fillText('?', 0, 0)
        ctx.restore()
      }
      const p = backOut(seg(t, 0.2, 0.5))
      ctx.save()
      ctx.translate(W / 2, mid - 40)
      ctx.scale(p, p)
      ctx.globalAlpha = 0.95
      ctx.fillStyle = '#FFFFFF'
      ctx.font = fnt(vertical ? 300 : 260, 'cap')
      ctx.fillText('?', 0, 0)
      ctx.restore()
      ctx.globalAlpha = 1
      break
    }
  }
}

