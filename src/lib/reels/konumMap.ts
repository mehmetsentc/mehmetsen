import 'server-only'

/**
 * KONUM ŞABLONU — çizim (1080×1920). «81 İl / Konum» tasarım yönü:
 *  - açılış: lacivert ekranda noktalı Türkiye haritası, ilin üstüne düşen iğne + dalga halkaları,
 *    iğneden açılan mercan kartta başlık; sonra panel yukarı kayar, haberin görüntüsü başlar
 *  - sahnelerde: sol üstte plaka + il etiketi, sağ üstte yuvarlak «konum merceği» (ilin yakın haritası)
 * Harita: `turkeyProvincePaths` (81 il sınırı, bakış kutusu 1000×338) → nokta ızgarası.
 */
import { createCanvas, Path2D, type Canvas, type SKRSContext2D } from '@napi-rs/canvas'
import { TURKEY_PROVINCE_PATHS } from '@/constants/turkeyProvincePaths'
import { REEL_H, REEL_W, ease } from './timeline'
import { FONT_ANTON, FONT_XB, WHITE, span } from './reelTheme'
import { KONUM_COLORS as C, konumLabel, plateLabel, type KonumPlace } from './konumLook'

export const KONUM_INTRO_SECONDS = 2.9
const VIEW_W = 1000
const VIEW_H = 338

let pathCache: Array<{ slug: string; path: Path2D }> | null = null
function paths(): Array<{ slug: string; path: Path2D }> {
  pathCache ??= TURKEY_PROVINCE_PATHS.map((p) => ({ slug: p.slug, path: new Path2D(p.d) }))
  return pathCache
}

export type KonumMap = {
  /** noktalı harita (genişlik `width`) */
  canvas: Canvas
  scale: number
  /** iğne noktası (harita içinde px) */
  pin: { x: number; y: number } | null
}

/** Noktalı harita: Türkiye noktaları soluk mavi, haberin ili mercan. */
export function buildKonumMap(k: KonumPlace | null, width: number, step: number): KonumMap {
  const scale = width / VIEW_W
  const h = Math.ceil(VIEW_H * scale)
  const mask = createCanvas(width, h)
  const mx = mask.getContext('2d')
  mx.scale(scale, scale)
  mx.fillStyle = '#ffffff'
  for (const p of paths()) mx.fill(p.path)
  const target = createCanvas(width, h)
  const tx = target.getContext('2d')
  tx.scale(scale, scale)
  tx.fillStyle = '#ffffff'
  const tp = k ? paths().find((p) => p.slug === k.slug) : undefined
  if (tp) tx.fill(tp.path)
  const all = mx.getImageData(0, 0, width, h).data
  const hit = tx.getImageData(0, 0, width, h).data

  const out = createCanvas(width, h)
  const o = out.getContext('2d')
  const r = Math.max(1.6, step * 0.26)
  for (let y = Math.floor(step / 2); y < h; y += step) {
    for (let x = Math.floor(step / 2); x < width; x += step) {
      const i = (y * width + x) * 4 + 3
      if (!all[i]) continue
      const mine = hit[i]! > 0
      o.fillStyle = mine ? C.coral : C.dot
      o.beginPath()
      o.arc(x, y, mine ? r * 1.25 : r, 0, Math.PI * 2)
      o.fill()
    }
  }
  if (tp) {
    o.save()
    o.scale(scale, scale)
    o.strokeStyle = C.coral
    o.lineWidth = 1.6 / scale
    o.stroke(tp.path)
    o.restore()
  }
  return { canvas: out, scale, pin: k ? { x: k.cx * scale, y: k.cy * scale } : null }
}

function pinShape(ctx: SKRSContext2D, x: number, y: number, s: number): void {
  // iğne: ucu (x, y) noktasında
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.fillStyle = C.coral
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(-4, -10, -22, -28, -22, -46)
  ctx.arc(0, -46, 22, Math.PI, 0)
  ctx.bezierCurveTo(22, -28, 4, -10, 0, 0)
  ctx.fill()
  ctx.fillStyle = C.navy
  ctx.beginPath()
  ctx.arc(0, -46, 8, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function pulse(ctx: SKRSContext2D, x: number, y: number, t: number, maxR: number): void {
  for (let k = 0; k < 3; k++) {
    const ph = (t * 0.6 + k / 3) % 1
    ctx.save()
    ctx.globalAlpha = (1 - ph) * 0.55
    ctx.strokeStyle = C.coral
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(x, y, 10 + ph * maxR, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }
}

/** Plaka kutusu + il etiketi (sol üst, logonun sağında). */
export function drawKonumBadge(ctx: SKRSContext2D, k: KonumPlace | null, x: number, y: number, alpha = 1): void {
  if (alpha <= 0) return
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.textBaseline = 'middle'
  let cx = x
  if (k) {
    ctx.font = `40px ${FONT_ANTON}`
    const pl = plateLabel(k.plate)
    const w = ctx.measureText(pl).width + 22
    ctx.fillStyle = WHITE
    ctx.beginPath()
    ctx.roundRect(cx, y - 26, w, 52, 6)
    ctx.fill()
    ctx.fillStyle = C.navy
    ctx.fillText(pl, cx + 11, y + 2)
    cx += w + 16
  }
  ctx.font = `28px ${FONT_XB}`
  ctx.fillStyle = WHITE
  ctx.shadowColor = 'rgba(0,0,0,0.6)'
  ctx.shadowBlur = 10
  ctx.fillText(konumLabel(k), cx, y + 1)
  ctx.restore()
}

/**
 * Açılış paneli (0 → KONUM_INTRO_SECONDS). Sahne zaten çizilmiş olmalı: panel sonunda yukarı kayarak onu açar.
 * Başlık mercan kartta, iğneden açılır.
 */
export function drawKonumIntro(
  ctx: SKRSContext2D,
  t: number,
  map: KonumMap,
  k: KonumPlace | null,
  headline: string,
  chip: string,
  wrap: (text: string, maxW: number) => string[],
): void {
  if (t >= KONUM_INTRO_SECONDS) return
  const exit = ease(span(t, KONUM_INTRO_SECONDS - 0.5, KONUM_INTRO_SECONDS))
  const dy = -Math.round(exit * REEL_H)
  ctx.save()
  ctx.translate(0, dy)
  ctx.fillStyle = C.navy
  ctx.fillRect(0, 0, REEL_W, REEL_H)

  // harita: ilin çevresine yavaşça yakınlaşır
  const z = 1 + (map.pin ? 0.55 : 0.08) * ease(span(t, 0.2, KONUM_INTRO_SECONDS - 0.4))
  const mw = map.canvas.width
  const mh = map.canvas.height
  const fx = map.pin ? map.pin.x : mw / 2
  const fy = map.pin ? map.pin.y : mh / 2
  // harita ekranın üst yarısında ortalanır; yakınlaştıkça il ortaya kayar
  const k0 = ease(span(t, 0.2, KONUM_INTRO_SECONDS - 0.4))
  const ax = (REEL_W - mw) / 2 + fx + (REEL_W / 2 - ((REEL_W - mw) / 2 + fx)) * k0
  const ay = 640 - mh / 2 + fy + (640 - (640 - mh / 2 + fy)) * k0
  ctx.save()
  ctx.translate(ax, ay)
  ctx.scale(z, z)
  ctx.translate(-fx, -fy)
  ctx.globalAlpha = ease(span(t, 0, 0.35))
  ctx.drawImage(map.canvas, 0, 0)
  ctx.globalAlpha = 1
  if (map.pin) {
    const drop = span(t, 0.25, 0.75)
    if (drop > 0) {
      pulse(ctx, map.pin.x, map.pin.y, t, 110 / z)
      const bounce = drop < 1 ? -(1 - ease(drop)) * 220 : -Math.max(0, Math.sin(span(t, 0.75, 1.0) * Math.PI)) * 18
      ctx.globalAlpha = Math.min(1, drop * 3)
      pinShape(ctx, map.pin.x, map.pin.y + bounce / z, 1.7 / z)
      ctx.globalAlpha = 1
    }
  }
  ctx.restore()

  // sol üst: plaka + il
  drawKonumBadge(ctx, k, 150, 86, ease(span(t, 0.1, 0.45)))

  // mercan kart: iğneden sonra soldan sağa açılır
  const reveal = ease(span(t, 0.85, 1.35))
  if (reveal > 0) {
    const x = 60
    const w = REEL_W - 60 - 150
    let size = 104
    let lines: string[] = []
    for (const s of [104, 92, 80, 70]) {
      size = s
      ctx.font = `${s}px ${FONT_ANTON}`
      lines = wrap(headline.toLocaleUpperCase('tr-TR'), w - 64)
      if (lines.length <= 4) break
    }
    const lh = Math.round(size * 1.02)
    const h = 34 + 30 + 18 + lines.length * lh + 34
    const y = 1500 - h
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, w * reveal, h)
    ctx.clip()
    ctx.fillStyle = C.coral
    ctx.fillRect(x, y, w, h)
    ctx.fillStyle = WHITE
    ctx.textBaseline = 'top'
    ctx.font = `26px ${FONT_XB}`
    ctx.fillText(chip, x + 32, y + 34)
    ctx.font = `${size}px ${FONT_ANTON}`
    lines.forEach((ln, i) => ctx.fillText(ln, x + 32, y + 34 + 30 + 18 + i * lh))
    ctx.restore()
  }
  ctx.restore()
}

/** Konum merceği: sağ üstte yuvarlak yakın harita + nabız atan nokta. */
export function drawKonumLens(ctx: SKRSContext2D, t: number, lens: KonumMap, alpha: number): void {
  if (alpha <= 0 || !lens.pin) return
  const r = 92
  const cx = REEL_W - 60 - r
  const cy = 96 + r
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fillStyle = C.navy
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.drawImage(lens.canvas, cx - lens.pin.x, cy - lens.pin.y)
  ctx.restore()
  ctx.lineWidth = 6
  ctx.strokeStyle = C.coral
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.stroke()
  const ph = (t * 0.8) % 1
  ctx.globalAlpha = alpha * (1 - ph) * 0.8
  ctx.fillStyle = C.coral
  ctx.beginPath()
  ctx.arc(cx, cy, 8 + ph * 26, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = alpha
  ctx.beginPath()
  ctx.arc(cx, cy, 10, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}
