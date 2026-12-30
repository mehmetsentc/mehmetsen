/** Spikerli haber ve skeç üst katmanları (saydam PNG): etiket, isim bandı, manşet bandı, altyazı, kapanış kartı. */
import 'server-only'
import { createCanvas, type SKRSContext2D } from '@napi-rs/canvas'
import { FONT_MD, FONT_XB, NAVY, ensureFonts, loadBrand, roundRectPath } from '@/lib/reels/reelTheme'

const W = 1080
const H = 1920
const upper = (s: string) => s.toLocaleUpperCase('tr-TR')

function wrap(x: SKRSContext2D, text: string, max: number): string[] {
  const out: string[] = []
  let cur = ''
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const t = cur ? `${cur} ${w}` : w
    if (cur && x.measureText(t).width > max) { out.push(cur); cur = w } else cur = t
  }
  if (cur) out.push(cur)
  return out
}
/** Metni en çok `lines` satıra sığan en büyük puntoyla böler. */
function fit(x: SKRSContext2D, text: string, size: number, min: number, max: number, lines: number): { size: number; rows: string[] } {
  for (let s = size; ; s -= 2) {
    x.font = `${s}px ${FONT_XB}`
    const rows = wrap(x, text, max)
    if (s <= min) return { size: s, rows: rows.slice(0, lines) }
    if (rows.length <= lines && rows.every((r) => x.measureText(r).width <= max)) return { size: s, rows }
  }
}
async function layer(draw: (x: SKRSContext2D) => void | Promise<void>): Promise<Buffer> {
  ensureFonts(process.cwd())
  const c = createCanvas(W, H)
  await draw(c.getContext('2d'))
  return c.encode('png')
}

export const captionLayer = (text: string, y: number) => layer((x) => {
  const f = fit(x, text, 70, 44, W - 220, 2)
  const lh = f.size * 1.18
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.lineJoin = 'round'
  f.rows.forEach((r, i) => {
    const ty = y + (i - (f.rows.length - 1) / 2) * lh
    x.shadowColor = 'rgba(0,0,0,.75)'; x.shadowBlur = 12; x.shadowOffsetY = 4
    x.strokeStyle = '#000'; x.lineWidth = 9
    x.strokeText(r, W / 2, ty)
    x.shadowColor = 'transparent'
    x.fillStyle = '#fff'
    x.fillText(r, W / 2, ty)
  })
})

export const chromeLayer = (tag: string | null, note: string, accent: string, logo: boolean) => layer(async (x) => {
  if (logo) x.drawImage((await loadBrand(process.cwd())).tile, W - 116 - 56, 150, 116, 116)
  let y = 160
  x.textBaseline = 'middle'
  if (tag) {
    x.font = `38px ${FONT_XB}`
    const t = upper(tag).slice(0, 24)
    x.fillStyle = accent
    roundRectPath(x, 56, y, x.measureText(t).width + 48, 64, 14)
    x.fill()
    x.fillStyle = '#fff'
    x.fillText(t, 80, y + 33)
    y += 80
  }
  x.font = `26px ${FONT_MD}`
  x.fillStyle = 'rgba(0,0,0,.6)'
  roundRectPath(x, 56, y, x.measureText(note).width + 32, 44, 10)
  x.fill()
  x.fillStyle = '#fff'
  x.fillText(note, 72, y + 23)
})

export const nameLayer = (name: string, role: string, accent: string) => layer((x) => {
  x.textBaseline = 'middle'
  x.font = `54px ${FONT_XB}`
  const a = x.measureText(name).width
  x.font = `34px ${FONT_MD}`
  const w = Math.max(a, x.measureText(role).width) + 90
  x.fillStyle = accent; x.fillRect(56, 1380, 14, 140)
  x.fillStyle = '#fff'; x.fillRect(70, 1380, w - 14, 82)
  x.fillStyle = NAVY; x.fillRect(70, 1462, w - 54, 58)
  x.fillStyle = '#fff'; x.fillText(role, 100, 1492)
  x.font = `54px ${FONT_XB}`
  x.fillStyle = NAVY; x.fillText(name, 100, 1422)
})

export const bandLayer = (headline: string, accent: string) => layer((x) => {
  const f = fit(x, upper(headline), 54, 34, W - 140, 2)
  const lh = f.size * 1.15
  const h = lh * f.rows.length + 44
  x.fillStyle = accent; x.fillRect(0, H / 2 - h / 2, W, h)
  x.fillStyle = NAVY; x.fillRect(0, H / 2 + h / 2, W, 8)
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'
  f.rows.forEach((r, i) => x.fillText(r, W / 2, H / 2 + (i - (f.rows.length - 1) / 2) * lh))
})

export const titleLayer = (title: string) => layer((x) => {
  const f = fit(x, title, 60, 38, W - 260, 2)
  const lh = f.size * 1.2
  const h = lh * f.rows.length + 40
  x.fillStyle = '#fff'
  roundRectPath(x, 90, 300, W - 180, h, 22)
  x.fill()
  x.strokeStyle = '#111'; x.lineWidth = 6; x.stroke()
  x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle'
  f.rows.forEach((r, i) => x.fillText(r, W / 2, 300 + h / 2 + (i - (f.rows.length - 1) / 2) * lh))
})

export const outroCard = (text: string, accent: string) => layer(async (x) => {
  x.fillStyle = NAVY; x.fillRect(0, 0, W, H)
  x.drawImage((await loadBrand(process.cwd())).tile, (W - 300) / 2, 520, 300, 300)
  const f = fit(x, text, 76, 48, W - 200, 3)
  const lh = f.size * 1.2
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'
  f.rows.forEach((r, i) => x.fillText(r, W / 2, 940 + i * lh))
  const y = 940 + f.rows.length * lh
  x.fillStyle = accent; x.fillRect(W / 2 - 90, y, 180, 10)
  x.font = `40px ${FONT_MD}`; x.fillStyle = '#dce2f0'
  x.fillText('nahaber.com', W / 2, y + 70)
})
