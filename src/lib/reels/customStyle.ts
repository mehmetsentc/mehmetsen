/**
 * KENDİ ŞABLONUN — çizim (sunucu, @napi-rs/canvas). Görüntü renderDynamic'te fotoğraf kutusuna
 * oturtulur; burada kutunun dışı (zemin), ögeler ve yazılar kare kare çizilir.
 */
import type { SKRSContext2D } from '@napi-rs/canvas'
import { houseText, FONT_ANTON, FONT_SERIF, FONT_XB, roundRectPath, span } from './reelTheme'
import { REEL_H, REEL_W } from './timeline'
import { chunkAt, fitLines, up } from './newsStyles'
import type { CatFrame } from './newsStyles3'
import { customPhotoBox, fillPlaceholders, type CustomElement, type CustomFont, type CustomTemplate } from './customTemplate'

const FONT: Record<CustomFont, string> = { inter: FONT_XB, anton: FONT_ANTON, serif: FONT_SERIF }

/** Altyazı / başlık kelime grupları: kutunun genişliğine göre (dar kutuda daha kısa gruplar). */
export function customChunking(t: CustomTemplate): [number, number] {
  const c = t.elements.find((e) => e.kind === 'caption')
  if (!c) return [6, 40]
  const chars = Math.max(10, Math.round((c.w / (c.size * 0.55)) * Math.max(1, Math.floor(c.h / (c.size * 1.25)))))
  return [Math.max(2, Math.min(9, Math.round(chars / 7))), Math.min(70, chars)]
}

function clipOutside(ctx: SKRSContext2D, b: { x: number; y: number; w: number; h: number }, r: number) {
  // roundRectPath yeni yol açar; dış dikdörtgeni ekleyip evenodd ile kırp
  roundRectPath(ctx, b.x, b.y, b.w, b.h, r)
  ctx.rect(0, 0, REEL_W, REEL_H)
  ctx.clip('evenodd')
}

function textBlock(ctx: SKRSContext2D, e: CustomElement, text: string, alpha: number) {
  if (!text || alpha <= 0) return
  const s = e.upper ? up(text) : text
  const pad = e.bg ? Math.round(e.size * 0.35) : 0
  const sizes = [1, 0.9, 0.8, 0.7, 0.6, 0.5].map((k) => Math.max(14, Math.round(e.size * k)))
  const fit = (z: number) => Math.max(1, Math.floor((e.h - 2 * pad) / (z * 1.18)))
  let size = sizes[sizes.length - 1]!
  let lines: string[] = []
  for (const z of sizes) {
    const r = fitLines(ctx, s, (q) => `${q}px ${FONT[e.font]}`, [z], e.w - 2 * pad, fit(z))
    size = r.size
    lines = r.lines
    if (lines.length <= fit(z)) break
  }
  lines = lines.slice(0, Math.max(1, fit(size)))
  ctx.save()
  ctx.globalAlpha *= alpha * (e.opacity / 100)
  ctx.font = `${size}px ${FONT[e.font]}`
  ctx.textBaseline = 'top'
  const lh = Math.round(size * 1.18)
  const widths = lines.map((l) => ctx.measureText(l).width)
  const blockW = Math.min(e.w, Math.max(...widths) + 2 * pad)
  const blockH = lines.length * lh + 2 * pad
  const bx = e.align === 'left' ? e.x : e.align === 'right' ? e.x + e.w - blockW : e.x + (e.w - blockW) / 2
  if (e.bg) {
    ctx.fillStyle = e.bg
    roundRectPath(ctx, bx, e.y, blockW, blockH, Math.min(e.radius, blockH / 2))
    ctx.fill()
  } else {
    ctx.shadowColor = 'rgba(0,0,0,0.55)'
    ctx.shadowBlur = 12
    ctx.shadowOffsetY = 3
  }
  ctx.fillStyle = e.color
  lines.forEach((l, i) => {
    const w = widths[i]!
    const x = e.align === 'left' ? bx + pad : e.align === 'right' ? bx + blockW - pad - w : bx + (blockW - w) / 2
    ctx.fillText(l, x, e.y + pad + i * lh + size * 0.04)
  })
  ctx.restore()
}

export function drawCustomStyle(ctx: SKRSContext2D, f: CatFrame, tpl: CustomTemplate): void {
  const { t } = f
  const out = 1 - span(t, f.textOut, f.textOut + 0.4)
  const pb = customPhotoBox(tpl)
  const photoEl = tpl.elements.find((e) => e.kind === 'photo')
  // zemin: fotoğraf kutusunun dışı
  if (!pb.full) {
    ctx.save()
    clipOutside(ctx, pb, photoEl?.radius ?? 0)
    if (tpl.backdrop === 'zemin' || !f.hasMedia) {
      const g = ctx.createLinearGradient(0, 0, 0, REEL_H)
      g.addColorStop(0, tpl.bg.color1)
      g.addColorStop(1, tpl.bg.color2)
      ctx.fillStyle = g
    } else ctx.fillStyle = 'rgba(0,0,0,0.55)'
    ctx.fillRect(0, 0, REEL_W, REEL_H)
    ctx.restore()
  } else if (!f.hasMedia) {
    const g = ctx.createLinearGradient(0, 0, 0, REEL_H)
    g.addColorStop(0, tpl.bg.color1)
    g.addColorStop(1, tpl.bg.color2)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, REEL_W, REEL_H)
  }
  const vals = { category: f.category, place: f.place, dateLabel: f.dateLabel }
  tpl.elements.forEach((e, i) => {
    // giriş: sırayla belirip hafifçe yükselir
    const k = span(t, 0.15 + i * 0.12, 0.5 + i * 0.12)
    if (k <= 0) return
    const a = k * (e.kind === 'photo' ? 1 : out)
    ctx.save()
    ctx.translate(0, (1 - k) * 24)
    switch (e.kind) {
      case 'photo':
        if (e.border && e.borderW > 0) {
          ctx.globalAlpha *= a
          ctx.strokeStyle = e.border
          ctx.lineWidth = e.borderW
          roundRectPath(ctx, e.x - e.borderW / 2, e.y - e.borderW / 2, e.w + e.borderW, e.h + e.borderW, e.radius + e.borderW / 2)
          ctx.stroke()
        }
        break
      case 'shape':
        ctx.globalAlpha *= a * (e.opacity / 100)
        ctx.fillStyle = e.color
        roundRectPath(ctx, e.x, e.y, e.w, e.h, Math.min(e.radius, e.h / 2, e.w / 2))
        ctx.fill()
        if (e.border && e.borderW > 0) {
          ctx.strokeStyle = e.border
          ctx.lineWidth = e.borderW
          ctx.stroke()
        }
        break
      case 'logo':
        ctx.globalAlpha *= a * (e.opacity / 100)
        if (f.mark) {
          const s = Math.min(e.w / f.mark.width, e.h / f.mark.height)
          ctx.drawImage(f.mark, e.x + (e.w - f.mark.width * s) / 2, e.y + (e.h - f.mark.height * s) / 2, f.mark.width * s, f.mark.height * s)
        } else {
          ctx.font = `${Math.round(e.h * 0.4)}px ${FONT_XB}`
          ctx.fillStyle = e.color
          ctx.textBaseline = 'middle'
          ctx.fillText(houseText('NaHaber'), e.x, e.y + e.h / 2)
        }
        break
      case 'headline':
        textBlock(ctx, e, f.headline, a)
        break
      case 'caption': {
        const c = chunkAt(f.chunks, t)
        if (c) textBlock(ctx, e, c.text, a * span(t, c.start, c.start + 0.12))
        break
      }
      case 'chip':
      case 'text':
        textBlock(ctx, e, fillPlaceholders(e.text, vals), a)
        break
    }
    ctx.restore()
  })
}
