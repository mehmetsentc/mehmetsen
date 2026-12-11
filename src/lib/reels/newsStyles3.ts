/**
 * KATEGORİ TASARIMLARI (Aralık 2026) — Turizm ve Asayiş için yeni tarzlar (NaHaber kimliği, başka marka yok):
 *  • KEŞİF       — tam ekran manzara, konum iğnesiyle büyük yer adı, Anton başlık, güneş sarısı çizgi
 *  • KARTPOSTAL  — kâğıt zemin, görüntü beyaz çerçeveli kartpostalda; pul + posta damgası, el yazısı eğik başlık
 *  • ROTA        — üstte noktalı rota çizgisi ve ilerleyen iğne, başlık beyaz kartta, cümleler «durak» haplarında
 *  • DOSYA       — lacivert dosya panosu, görüntü ataşlı «delil» kutusunda, kırmızı «DOSYA» damgası, daktilo başlık
 * Saf çizim (I/O yok). Renkler kategori paletinden (f.pal) gelir.
 */
import type { SKRSContext2D } from '@napi-rs/canvas'
import { FONT_ANTON, FONT_CASLON, FONT_CASLON_B, FONT_MD, FONT_SERIF, FONT_XB, SAFE, roundRectPath, span } from './reelTheme'
import { REEL_H, REEL_W, wrapLines } from './timeline'
import { chunkAt, fitLines, scrim, sensitivePill, shadowOff, shadowOn, up, type WordChunk } from './newsStyles'
import type { Image } from '@napi-rs/canvas'
import { SPORT_STYLES, drawSportStyle, isSportStyle, sportChunking, sportHeadStays, sportKeepsBackdrop } from './newsStyles4'
import { ASAYIS_STYLES, asayisChunking, asayisHeadStays, asayisKeepsBackdrop, drawAsayisStyle, isAsayisStyle, type PresenterFrame } from './newsStyles5'
import type { AsayisFacts } from './asayisFacts'
import { KULTUR_STYLES, drawKulturStyle, isKulturStyle, kulturChunking, kulturHeadStays, kulturKeepsBackdrop } from './newsStyles6'
import type { KulturFacts } from './kulturFacts'
import { DUNYA_STYLES, drawDunyaStyle, dunyaChunking, dunyaHeadStays, dunyaKeepsBackdrop, isDunyaStyle } from './newsStyles7'
import type { DunyaFacts } from './dunyaFacts'
import { TURIZM_STYLES, drawTurizmStyle, isTurizmStyle, turizmChunking, turizmHeadStays, turizmKeepsBackdrop } from './newsStyles8'
import type { TurizmFacts } from './turizmFacts'
import type { Image as CanvasImage } from '@napi-rs/canvas'

export const CATEGORY_STYLES = ['kesif', 'kartpostal', 'rota', 'dosya', ...SPORT_STYLES, ...ASAYIS_STYLES, ...KULTUR_STYLES, ...DUNYA_STYLES, ...TURIZM_STYLES] as const
export type CategoryStyle = (typeof CATEGORY_STYLES)[number]

/** newsStyles2'deki ExtraFrame ile aynı alanlar (döngüsel içe aktarma olmasın diye yerel tip). */
export type CatFrame = {
  t: number
  style: string
  headline: string
  category: string
  place: string | null
  dateLabel: string | null
  breaking: boolean
  sensitive: boolean
  headOut: number
  textOut: number
  chunks: WordChunk[]
  mark: Image | null
  landscape: boolean
  hasMedia: boolean
  pal: { id: string; main: string; light: string; deep: string; ink: string }
  /** ASAYİŞ tarzları: haber metninden çıkan bilgiler + spiker kartı */
  facts?: AsayisFacts | null
  presenter?: PresenterFrame | null
  /** MAGAZİN · KÜLTÜR tarzları: haber metninden çıkan çipler */
  kultur?: KulturFacts | null
  /** DÜNYA tarzları: ülke, saat, taraflar, maddeler */
  dunya?: DunyaFacts | null
  /** TURİZM tarzları: rakam, yer, rota, maddeler; Polaroid için haberin görselleri */
  turizm?: TurizmFacts | null
  photos?: CanvasImage[] | null
}

/** Kartpostal: görüntünün oturduğu kart (beyaz kenar bunun dışına çizilir). */
export const KARTPOSTAL_BOX = { x: 112, top: 300, w: REEL_W - 224, h: 900 } as const
/** Dosya: «delil» fotoğraf kutusu. */
export const DOSYA_BOX = { x: 84, top: 400, w: REEL_W - 168, h: 640 } as const

const TX = SAFE.x
const TW = REEL_W - SAFE.x - SAFE.right
const RED = '#e31b23'
const PAPER = '#F3EADB'
const INK = '#2A2622'

function hexRgb(h: string): [number, number, number] {
  const m = h.replace('#', '')
  return [parseInt(m.slice(0, 2), 16), parseInt(m.slice(2, 4), 16), parseInt(m.slice(4, 6), 16)]
}
const rgba = (hex: string, a: number) => {
  const [r, g, b] = hexRgb(hex)
  return `rgba(${r},${g},${b},${a})`
}

const outK = (f: CatFrame, d = 0.4) => 1 - span(f.t, f.textOut, f.textOut + d)
const headK = (f: CatFrame, a = 0.25, b = 0.65) => span(f.t, a, b) * (1 - span(f.t, f.headOut - 0.2, f.headOut + 0.2))
const capOf = (f: CatFrame) => (f.t >= f.headOut + 0.05 ? chunkAt(f.chunks, f.t) : null)

/** Ekranın tamamı eksi dikdörtgen: dışını boyamak için (evenodd). */
function outsideRect(ctx: SKRSContext2D, x: number, y: number, w: number, h: number) {
  ctx.beginPath()
  ctx.rect(0, 0, REEL_W, REEL_H)
  ctx.moveTo(x, y)
  ctx.lineTo(x, y + h)
  ctx.lineTo(x + w, y + h)
  ctx.lineTo(x + w, y)
  ctx.closePath()
  ctx.clip('evenodd')
}

/** Konum iğnesi (damla + delik). */
function pin(ctx: SKRSContext2D, x: number, y: number, r: number, color: string) {
  ctx.save()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y - r * 1.25, r, Math.PI * 0.82, Math.PI * 0.18)
  ctx.lineTo(x, y)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(x, y - r * 1.25, r * 0.38, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function pill(ctx: SKRSContext2D, text: string, x: number, y: number, size: number, bg: string, fg: string, font = FONT_XB): number {
  ctx.font = `${size}px ${font}`
  const w = ctx.measureText(text).width + size * 1.1
  const h = size * 1.7
  ctx.fillStyle = bg
  roundRectPath(ctx, x, y, w, h, h / 2)
  ctx.fill()
  ctx.fillStyle = fg
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + size * 0.55, y + h / 2 + 1)
  return w
}

// ── KEŞİF ───────────────────────────────────────────────────────────────────
function drawKesif(ctx: SKRSContext2D, f: CatFrame) {
  const { t } = f
  // üstte hafif, altta güçlü geçiş
  const top = ctx.createLinearGradient(0, 0, 0, SAFE.top + 260)
  top.addColorStop(0, 'rgba(0,0,0,0.45)')
  top.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = top
  ctx.fillRect(0, 0, REEL_W, SAFE.top + 260)
  scrim(ctx, 0.5, 0.82)
  // konum: iğne + büyük yer adı
  const pk = span(t, 0.15, 0.55)
  if (pk > 0) {
    ctx.save()
    ctx.globalAlpha *= pk
    shadowOn(ctx, 14, 0.6)
    pin(ctx, TX + 22, SAFE.top + 18 - 16 * (1 - pk), 22, f.pal.light)
    shadowOn(ctx, 16, 0.7)
    ctx.font = `46px ${FONT_XB}`
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'alphabetic'
    if (f.place) {
      ctx.fillText(up(f.place), TX + 60, SAFE.top + 14)
      ctx.font = `28px ${FONT_MD}`
      ctx.globalAlpha *= 0.88
      ctx.fillText([f.category, f.dateLabel].filter(Boolean).join(' · '), TX + 62, SAFE.top + 58)
    } else {
      // il yoksa büyük yer adı yerine küçük kategori · tarih satırı (kategori adı yer adı gibi görünmesin)
      ctx.font = `30px ${FONT_XB}`
      ctx.fillText([up(f.category || 'GEZİ'), f.dateLabel].filter(Boolean).join('  ·  '), TX + 56, SAFE.top + 8)
    }
    ctx.restore()
    shadowOff(ctx)
  }
  if (f.sensitive) sensitivePill(ctx, SAFE.top + 100, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
  const bottom = SAFE.bottom - 10
  const hk = headK(f)
  if (hk > 0) {
    const { size, lines } = fitLines(ctx, up(f.headline), (s) => `${s}px ${FONT_ANTON}`, [112, 100, 90, 82, 74], TW + 40, 4)
    const lh = Math.round(size * 1.02)
    ctx.save()
    ctx.font = `${size}px ${FONT_ANTON}`
    ctx.textBaseline = 'alphabetic'
    shadowOn(ctx, 22, 0.55)
    lines.forEach((l, i) => {
      const k = span(t, 0.3 + i * 0.12, 0.75 + i * 0.12)
      ctx.globalAlpha = hk * k * outK(f)
      ctx.fillStyle = '#fff'
      ctx.fillText(l, TX - 10, bottom - 60 - (lines.length - 1 - i) * lh + 30 * (1 - k))
    })
    shadowOff(ctx)
    // güneş sarısı çizgi
    ctx.globalAlpha = hk * outK(f)
    ctx.fillStyle = f.pal.light
    ctx.fillRect(TX - 8, bottom - 22, 160 * span(t, 0.6, 1.1), 10)
    ctx.restore()
  }
  const c = capOf(f)
  if (c) {
    ctx.save()
    const { size, lines } = fitLines(ctx, c.text, (s) => `${s}px ${FONT_XB}`, [60, 54, 50], TW + 20, 3)
    const lh = Math.round(size * 1.2)
    ctx.font = `${size}px ${FONT_XB}`
    ctx.textBaseline = 'alphabetic'
    ctx.globalAlpha *= span(t, c.start, c.start + 0.15)
    shadowOn(ctx, 18, 0.8)
    ctx.fillStyle = '#fff'
    lines.forEach((l, i) => ctx.fillText(l, TX - 10, bottom - (lines.length - 1 - i) * lh))
    ctx.restore()
    shadowOff(ctx)
  }
}

// ── KARTPOSTAL ──────────────────────────────────────────────────────────────
function stamp(ctx: SKRSContext2D, x: number, y: number, f: CatFrame) {
  const w = 150
  const h = 180
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(0.06)
  shadowOn(ctx, 10, 0.25)
  ctx.fillStyle = '#fff'
  ctx.fillRect(-w / 2, -h / 2, w, h)
  shadowOff(ctx)
  // tırtıklı kenar: beyaz yarım daireler kâğıt rengiyle oyulur
  ctx.fillStyle = PAPER
  for (let i = 0; i <= 8; i++) {
    for (const [cx, cy] of [
      [-w / 2 + (i * w) / 8, -h / 2],
      [-w / 2 + (i * w) / 8, h / 2],
    ] as const) {
      ctx.beginPath()
      ctx.arc(cx, cy, 6, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  for (let i = 0; i <= 10; i++) {
    for (const cx of [-w / 2, w / 2]) {
      ctx.beginPath()
      ctx.arc(cx, -h / 2 + (i * h) / 10, 6, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.fillStyle = f.pal.main
  ctx.fillRect(-w / 2 + 16, -h / 2 + 16, w - 32, h - 32)
  // güneş + dalga
  ctx.fillStyle = f.pal.light
  ctx.beginPath()
  ctx.arc(0, -16, 26, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 5
  for (const dy of [26, 42]) {
    ctx.beginPath()
    for (let i = 0; i <= 20; i++) {
      const px = -w / 2 + 22 + (i * (w - 44)) / 20
      const py = dy + Math.sin(i * 0.9) * 4
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()
  }
  ctx.font = `20px ${FONT_XB}`
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('NAHABER', -w / 2 + 22, h / 2 - 26)
  ctx.restore()
}

function postmark(ctx: SKRSContext2D, x: number, y: number, text: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(-0.18)
  ctx.strokeStyle = 'rgba(42,38,34,0.7)'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(0, 0, 84, 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(0, 0, 70, 0, Math.PI * 2)
  ctx.stroke()
  ctx.font = `22px ${FONT_XB}`
  ctx.fillStyle = 'rgba(42,38,34,0.75)'
  ctx.textBaseline = 'middle'
  const tw = ctx.measureText(text).width
  ctx.fillText(text, -tw / 2, 0)
  // dalgalı iptal çizgileri
  ctx.lineWidth = 3
  for (const dy of [-24, 24]) {
    ctx.beginPath()
    for (let i = 0; i <= 24; i++) {
      const px = 70 + i * 9
      const py = dy + Math.sin(i * 0.8) * 6
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()
  }
  ctx.restore()
}

/** Türkçe çıkma eki: Kaş → tan, Bodrum → dan, Didim → den, Kapadokya → dan. */
export function ablative(word: string): string {
  const w = word.trim().toLocaleLowerCase('tr-TR')
  const vowels = w.match(/[aıoueiöü]/g)
  const back = !vowels || 'aıou'.includes(vowels[vowels.length - 1]!)
  const hard = /[fstkçşhp]$/.test(w)
  return `${hard ? 't' : 'd'}${back ? 'a' : 'e'}n`
}

function drawKartpostal(ctx: SKRSContext2D, f: CatFrame) {
  const { t } = f
  const B = KARTPOSTAL_BOX
  const pad = 26
  // kâğıt zemin (kart dışı)
  ctx.save()
  outsideRect(ctx, B.x, B.top, B.w, B.h)
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  // ince kâğıt dokusu: yatay çizgiler
  ctx.strokeStyle = 'rgba(42,38,34,0.05)'
  ctx.lineWidth = 2
  for (let y = 40; y < REEL_H; y += 46) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(REEL_W, y)
    ctx.stroke()
  }
  // beyaz kartpostal kenarı + gölge
  shadowOn(ctx, 30, 0.28)
  ctx.fillStyle = '#fff'
  ctx.fillRect(B.x - pad, B.top - pad, B.w + 2 * pad, B.h + 2 * pad + 70)
  shadowOff(ctx)
  ctx.restore()
  // kartın alt beyaz şeridinde yer adı (el yazısı gibi eğik)
  ctx.save()
  ctx.font = `44px ${FONT_CASLON_B}`
  ctx.fillStyle = INK
  ctx.textBaseline = 'alphabetic'
  ctx.transform(1, 0, -0.18, 1, 0, 0)
  const greet = f.place ? `${f.place}'${ablative(f.place)} selamlar` : 'NaHaber’den selamlar'
  ctx.globalAlpha *= span(t, 0.3, 0.8)
  ctx.fillText(greet, B.x + 0.18 * (B.top + B.h + 58), B.top + B.h + 58)
  ctx.restore()
  stamp(ctx, B.x + B.w - 70, B.top + 70, f)
  postmark(ctx, B.x + B.w - 210, B.top + 150, up(f.dateLabel || f.category || 'NAHABER').slice(0, 16))
  if (f.sensitive) sensitivePill(ctx, SAFE.top - 30, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
  // kategori etiketi (sol üst)
  const ck = span(t, 0.1, 0.4) * outK(f)
  if (ck > 0) {
    ctx.save()
    ctx.globalAlpha *= ck
    pill(ctx, up(f.category || 'GEZİ'), B.x - pad, B.top - pad - 84, 28, f.pal.main, '#fff')
    ctx.restore()
  }
  const y0 = B.top + B.h + 140
  const hk = headK(f)
  if (hk > 0) {
    ctx.save()
    ctx.globalAlpha *= hk * outK(f)
    const { size, lines } = fitLines(ctx, f.headline, (s) => `${s}px ${FONT_CASLON_B}`, [70, 64, 58, 52], REEL_W - 2 * (B.x - pad), 4)
    ctx.font = `${size}px ${FONT_CASLON_B}`
    ctx.fillStyle = INK
    ctx.textBaseline = 'top'
    lines.forEach((l, i) => {
      const k = span(t, 0.3 + i * 0.1, 0.7 + i * 0.1)
      ctx.globalAlpha = hk * k * outK(f)
      ctx.fillText(l, B.x - pad, y0 + i * Math.round(size * 1.12) + 16 * (1 - k))
    })
    ctx.restore()
  }
  const c = capOf(f)
  if (c) {
    ctx.save()
    const { size, lines } = fitLines(ctx, c.text, (s) => `${s}px ${FONT_CASLON}`, [58, 52, 48], REEL_W - 2 * (B.x - pad), 3)
    ctx.font = `${size}px ${FONT_CASLON}`
    ctx.fillStyle = INK
    ctx.textBaseline = 'top'
    ctx.globalAlpha *= span(t, c.start, c.start + 0.15)
    lines.forEach((l, i) => ctx.fillText(l, B.x - pad, y0 + i * Math.round(size * 1.18)))
    ctx.restore()
  }
}

// ── ROTA ────────────────────────────────────────────────────────────────────
function drawRota(ctx: SKRSContext2D, f: CatFrame) {
  const { t } = f
  const top = ctx.createLinearGradient(0, 0, 0, SAFE.top + 220)
  top.addColorStop(0, 'rgba(0,0,0,0.55)')
  top.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = top
  ctx.fillRect(0, 0, REEL_W, SAFE.top + 220)
  scrim(ctx, 0.62, 0.55)
  // noktalı rota çizgisi + ilerleyen iğne
  const rk = span(t, 0.1, 0.5)
  const y = SAFE.top + 40
  const x0 = TX
  const x1 = REEL_W - SAFE.right + 40
  const prog = Math.min(1, Math.max(0, t / Math.max(1, f.textOut)))
  if (rk > 0) {
    ctx.save()
    ctx.globalAlpha *= rk
    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    for (let x = x0; x <= x1; x += 22) {
      ctx.beginPath()
      ctx.arc(x, y, 4, 0, Math.PI * 2)
      ctx.fill()
    }
    // geçilen yol: kategori renginde dolu çizgi
    ctx.strokeStyle = f.pal.light
    ctx.lineWidth = 8
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(x0, y)
    ctx.lineTo(x0 + (x1 - x0) * prog, y)
    ctx.stroke()
    // başlangıç ve varış noktaları
    for (const [px, fill] of [
      [x0, f.pal.light],
      [x1, '#fff'],
    ] as const) {
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.arc(px, y, 12, 0, Math.PI * 2)
      ctx.fill()
    }
    shadowOn(ctx, 10, 0.5)
    pin(ctx, x0 + (x1 - x0) * prog, y - 10, 24, f.pal.main)
    shadowOff(ctx)
    ctx.font = `30px ${FONT_XB}`
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'alphabetic'
    shadowOn(ctx, 10, 0.7)
    ctx.fillText(up(f.place || 'ROTA'), x0, y + 62)
    const right = up(f.dateLabel || f.category || '')
    if (right) {
      ctx.font = `26px ${FONT_MD}`
      ctx.fillText(right, x1 - ctx.measureText(right).width, y + 62)
    }
    ctx.restore()
    shadowOff(ctx)
  }
  if (f.sensitive) sensitivePill(ctx, SAFE.top + 110, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
  // başlık: beyaz kart, solda kategori şeridi
  const hk = headK(f)
  if (hk > 0) {
    ctx.save()
    const { size, lines } = fitLines(ctx, f.headline, (s) => `${s}px ${FONT_XB}`, [62, 56, 52, 48], TW - 40, 5)
    const lh = Math.round(size * 1.16)
    const h = lines.length * lh + 64
    const yy = REEL_H * 0.6 - h / 2 + 30 * (1 - hk)
    ctx.globalAlpha *= hk * outK(f)
    shadowOn(ctx, 26, 0.35)
    ctx.fillStyle = '#fff'
    roundRectPath(ctx, TX - 24, yy, TW + 48, h, 26)
    ctx.fill()
    shadowOff(ctx)
    ctx.fillStyle = f.pal.main
    roundRectPath(ctx, TX - 24, yy, 14, h, 7)
    ctx.fill()
    ctx.font = `${size}px ${FONT_XB}`
    ctx.fillStyle = '#111'
    ctx.textBaseline = 'top'
    lines.forEach((l, i) => ctx.fillText(l, TX + 14, yy + 32 + i * lh))
    ctx.restore()
  }
  // cümleler: numaralı «durak» hapları
  const c = capOf(f)
  if (c) {
    const idx = f.chunks.indexOf(c) + 1
    ctx.save()
    ctx.font = `50px ${FONT_XB}`
    const lines = wrapLines((m) => ctx.measureText(m).width, c.text, TW - 90, 3)
    const lh = 66
    const h = lines.length * lh + 44
    const yy = SAFE.bottom - h
    const k = span(t, c.start, c.start + 0.18)
    ctx.globalAlpha *= k
    ctx.fillStyle = rgba(f.pal.ink, 0.86)
    roundRectPath(ctx, TX - 24, yy + 20 * (1 - k), TW + 48, h, 30)
    ctx.fill()
    // durak numarası
    ctx.fillStyle = f.pal.light
    ctx.beginPath()
    ctx.arc(TX + 22, yy + 50 + 20 * (1 - k), 30, 0, Math.PI * 2)
    ctx.fill()
    ctx.font = `30px ${FONT_XB}`
    ctx.fillStyle = f.pal.ink
    ctx.textBaseline = 'middle'
    const n = String(idx)
    ctx.fillText(n, TX + 22 - ctx.measureText(n).width / 2, yy + 52 + 20 * (1 - k))
    ctx.font = `50px ${FONT_XB}`
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'top'
    lines.forEach((l, i) => ctx.fillText(l, TX + 72, yy + 22 + i * lh + 20 * (1 - k)))
    ctx.restore()
  }
}

// ── DOSYA ───────────────────────────────────────────────────────────────────
function drawDosya(ctx: SKRSContext2D, f: CatFrame) {
  const { t } = f
  const B = DOSYA_BOX
  // pano zemini (kutu dışı): koyu lacivert + ince ızgara
  ctx.save()
  outsideRect(ctx, B.x, B.top, B.w, B.h)
  const g = ctx.createLinearGradient(0, 0, 0, REEL_H)
  g.addColorStop(0, f.pal.deep)
  g.addColorStop(1, f.pal.ink)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'
  ctx.lineWidth = 2
  for (let x = 0; x < REEL_W; x += 60) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, REEL_H)
    ctx.stroke()
  }
  for (let y = 0; y < REEL_H; y += 60) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(REEL_W, y)
    ctx.stroke()
  }
  ctx.restore()
  // delil kutusu kenarı + ataş
  ctx.save()
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  ctx.lineWidth = 6
  ctx.strokeRect(B.x - 3, B.top - 3, B.w + 6, B.h + 6)
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 7
  ctx.lineCap = 'round'
  const px = B.x + 70
  const py = B.top - 46
  ctx.beginPath()
  ctx.moveTo(px, py + 110)
  ctx.lineTo(px, py + 14)
  ctx.arc(px + 18, py + 14, 18, Math.PI, 0)
  ctx.lineTo(px + 36, py + 96)
  ctx.arc(px + 24, py + 96, 12, 0, Math.PI)
  ctx.lineTo(px + 12, py + 30)
  ctx.stroke()
  ctx.restore()
  // üst satır: kategori · yer · tarih (daktilo)
  const ck = span(t, 0.1, 0.4) * outK(f)
  if (ck > 0) {
    ctx.save()
    ctx.globalAlpha *= ck
    ctx.font = `28px ${FONT_XB}`
    ctx.fillStyle = f.pal.light
    ctx.textBaseline = 'alphabetic'
    const meta = [up(f.category || 'ASAYİŞ'), f.place ? up(f.place) : null, f.dateLabel ? up(f.dateLabel) : null].filter(Boolean).join('  ·  ')
    ctx.fillText(meta, TX, SAFE.top - 20)
    ctx.fillStyle = 'rgba(255,255,255,0.25)'
    ctx.fillRect(TX, SAFE.top + 2, TW + 60, 2)
    ctx.restore()
  }
  // DOSYA damgası (kutunun sağ üstüne eğik)
  const sk = span(t, 0.45, 0.6)
  if (sk > 0) {
    ctx.save()
    ctx.translate(B.x + B.w - 170, B.top + 70)
    ctx.rotate(-0.12)
    const s = 1 + 0.6 * (1 - sk)
    ctx.scale(s, s)
    ctx.globalAlpha *= sk * outK(f)
    ctx.strokeStyle = RED
    ctx.lineWidth = 7
    roundRectPath(ctx, -130, -46, 260, 92, 10)
    ctx.stroke()
    ctx.font = `60px ${FONT_ANTON}`
    ctx.fillStyle = RED
    ctx.textBaseline = 'middle'
    const w = ctx.measureText('DOSYA').width
    ctx.fillText('DOSYA', -w / 2, 4)
    ctx.restore()
  }
  if (f.sensitive) sensitivePill(ctx, B.top + B.h + 24, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
  // alt bölüm (Instagram yazı alanı): tutanak kâğıdı çizgileri + kırmızı kenar çizgisi — boş lacivert kalmasın
  {
    const fy = SAFE.bottom + 50
    ctx.save()
    ctx.globalAlpha *= 0.9 * span(t, 0.2, 0.6)
    ctx.fillStyle = 'rgba(255,255,255,0.045)'
    ctx.fillRect(B.x, fy, B.w, REEL_H - fy)
    ctx.strokeStyle = 'rgba(255,255,255,0.09)'
    ctx.lineWidth = 2
    for (let y = fy + 56; y < REEL_H; y += 56) {
      ctx.beginPath()
      ctx.moveTo(B.x, y)
      ctx.lineTo(B.x + B.w, y)
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(220,38,38,0.55)'
    ctx.fillRect(B.x + 64, fy, 3, REEL_H - fy)
    ctx.font = `26px ${FONT_XB}`
    ctx.fillStyle = 'rgba(255,255,255,0.32)'
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(['TUTANAK', up(f.category || 'ASAYİŞ'), f.dateLabel ? up(f.dateLabel) : null].filter(Boolean).join('  ·  '), B.x + 90, fy + 42)
    ctx.restore()
  }
  // başlık: daktilo gibi harf harf, imleçle
  const y0 = B.top + B.h + (f.sensitive ? 110 : 54)
  const ok = outK(f)
  const headFit = fitLines(ctx, f.headline, (s) => `${s}px ${FONT_SERIF}`, [60, 54, 50, 46], TW + 40, 4)
  const headBottom = y0 + headFit.lines.length * Math.round(headFit.size * 1.18)
  if (ok > 0) {
    ctx.save()
    ctx.globalAlpha *= ok
    const { size, lines } = headFit
    const lh = Math.round(size * 1.18)
    ctx.font = `${size}px ${FONT_SERIF}`
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'top'
    const total = lines.reduce((n, l) => n + l.length, 0)
    let left = Math.floor(total * span(t, 0.5, 0.5 + Math.min(2.2, total * 0.03)))
    let endX = TX
    let endY = y0
    lines.forEach((l, i) => {
      const part = l.slice(0, Math.max(0, left))
      left -= l.length
      if (!part) return
      ctx.fillText(part, TX, y0 + i * lh)
      endX = TX + ctx.measureText(part).width
      endY = y0 + i * lh
    })
    if (Math.floor(t * 2.4) % 2 === 0) {
      ctx.fillStyle = f.pal.light
      ctx.fillRect(endX + 6, endY + 4, 4, size)
    }
    ctx.restore()
  }
  // cümleler: solda kırmızı çizgili not satırları (başlık kalır; cümleler konuşmayla altta)
  const c = f.t > 0.6 ? chunkAt(f.chunks, f.t) : null
  if (c) {
    ctx.save()
    const { size, lines } = fitLines(ctx, c.text, (s) => `${s}px ${FONT_MD}`, [52, 48, 44, 40], TW + 20, 3)
    const lh = Math.round(size * 1.24)
    // başlığın hemen altında (alta yapışık değil); taşarsa güvenli alanın altına hizalanır
    const yy = Math.min(headBottom + 34, SAFE.bottom - lines.length * lh)
    ctx.globalAlpha *= span(t, c.start, c.start + 0.15) * ok
    ctx.fillStyle = RED
    ctx.fillRect(TX, yy, 8, lines.length * lh - 10)
    ctx.font = `${size}px ${FONT_MD}`
    ctx.fillStyle = '#E5E7EB'
    ctx.textBaseline = 'top'
    lines.forEach((l, i) => ctx.fillText(l, TX + 28, yy + i * lh))
    ctx.restore()
  }
}

export function categoryChunking(s: CategoryStyle): [number, number] {
  if (isSportStyle(s)) return sportChunking(s)
  if (isAsayisStyle(s)) return asayisChunking(s)
  if (isKulturStyle(s)) return kulturChunking(s)
  if (isDunyaStyle(s)) return dunyaChunking(s)
  if (isTurizmStyle(s)) return turizmChunking(s)
  switch (s) {
    case 'kesif':
      return [7, 40]
    case 'kartpostal':
      return [7, 42]
    case 'rota':
      return [6, 38]
    case 'dosya':
      return [6, 44]
  }
}

/** Başlık cümleler boyunca kalır mı (Dosya: başlık üstte, cümleler altta). */
export const categoryHeadStays = (s: CategoryStyle) => s === 'dosya' || (isSportStyle(s) && sportHeadStays(s)) || (isAsayisStyle(s) && asayisHeadStays(s)) || (isKulturStyle(s) && kulturHeadStays(s)) || (isDunyaStyle(s) && dunyaHeadStays(s)) || (isTurizmStyle(s) && turizmHeadStays(s))
/** Zemin video bittikten sonra da kalır (kutulu tasarımlar). */
export const categoryKeepsBackdrop = (s: CategoryStyle) => s === 'kartpostal' || s === 'dosya' || (isSportStyle(s) && sportKeepsBackdrop(s)) || (isAsayisStyle(s) && asayisKeepsBackdrop(s)) || (isKulturStyle(s) && kulturKeepsBackdrop(s)) || (isDunyaStyle(s) && dunyaKeepsBackdrop(s)) || (isTurizmStyle(s) && turizmKeepsBackdrop(s))

export function drawCategoryStyle(ctx: SKRSContext2D, f: CatFrame & { style: CategoryStyle }): void {
  if (isSportStyle(f.style)) return drawSportStyle(ctx, { ...f, style: f.style })
  if (isAsayisStyle(f.style)) return drawAsayisStyle(ctx, { ...f, style: f.style })
  if (isKulturStyle(f.style)) return drawKulturStyle(ctx, { ...f, style: f.style })
  if (isDunyaStyle(f.style)) return drawDunyaStyle(ctx, { ...f, style: f.style })
  if (isTurizmStyle(f.style)) return drawTurizmStyle(ctx, { ...f, style: f.style })
  switch (f.style) {
    case 'kesif':
      return drawKesif(ctx, f)
    case 'kartpostal':
      return drawKartpostal(ctx, f)
    case 'rota':
      return drawRota(ctx, f)
    case 'dosya':
      return drawDosya(ctx, f)
  }
}
