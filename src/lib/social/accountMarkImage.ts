import 'server-only'

/** Fotoğraf kartına / kapağa hesabın adını yazar (kartın eski logo / imza yerine). */
import { createCanvas, loadImage, type SKRSContext2D } from '@napi-rs/canvas'
import { ensureFonts, FONT_XB, NAVY, WHITE } from '@/lib/reels/reelTheme'
import { watermarkLayer } from '@/lib/reels/originalOverlay'
import type { MarkSpot } from './accountMarkRules'

/** Yazının altındaki alanın ortalama parlaklığı (0–255). */
function brightness(ctx: SKRSContext2D, x: number, y: number, w: number, h: number): number {
  const d = ctx.getImageData(Math.max(0, Math.round(x)), Math.max(0, Math.round(y)), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))).data
  let sum = 0
  for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!
  return sum / (d.length / 4)
}

export async function stampImage(src: Buffer, spot: MarkSpot, label: string): Promise<Buffer> {
  ensureFonts(process.cwd())
  const img = await loadImage(src)
  const W = img.width
  const H = img.height
  const canvas = createCanvas(W, H)
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0)
  const u = W / 1080
  if (spot === 'dikey') {
    const l = watermarkLayer(W, H, { mode: 'custom', name: label })
    if (l) ctx.drawImage(await loadImage(l.png), l.x, l.y)
    return canvas.encode('jpeg', 92)
  }
  const kart = spot === 'kart'
  const max = W * (kart ? 0.6 : 0.8)
  let size = (kart ? 30 : 50) * u
  ctx.font = `${size}px ${FONT_XB}`
  const w0 = ctx.measureText(label).width
  if (w0 > max) ctx.font = `${(size = (size * max) / w0)}px ${FONT_XB}`
  const w = Math.min(w0, max)
  const x = kart ? W - 56 * u - w : (spot === 'hikaye' ? 84 : 72) * u
  const y = kart ? H - 52 * u - size : (spot === 'hikaye' ? 283 : 72) * u
  const dark = kart && brightness(ctx, x, y, w, size) > 150
  ctx.textBaseline = 'top'
  ctx.fillStyle = dark ? NAVY : WHITE
  if (!dark) {
    ctx.shadowColor = 'rgba(0,0,0,0.55)'
    ctx.shadowBlur = 12 * u
    ctx.shadowOffsetY = 2 * u
  }
  ctx.fillText(label, x, y)
  return canvas.encode('jpeg', 92)
}
