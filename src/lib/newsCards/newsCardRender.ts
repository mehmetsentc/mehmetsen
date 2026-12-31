import 'server-only'

/**
 * Haber kart şablonları — çizim (@napi-rs/canvas → JPEG).
 * Boyut: 4:5 (1080×1350), 9:16 (1080×1920), 1:1 (1080×1080). İmza: NaHaber / imzasız / özel.
 */
import { createCanvas, loadImage, type Image, type SKRSContext2D } from '@napi-rs/canvas'
import { FONT_MD, FONT_XB, roundRectPath } from '@/lib/reels/reelTheme'
import { wrapLines } from '@/lib/reels/timeline'
import { AD_FONT_BEBAS, AD_FONT_SERIF, ensureAdFonts } from '@/lib/adStudio/adText'
import { hexA } from '@/lib/listStudio/eventOverlays'
import { NEWS_CARD_INFO, cardFrames, type CardSignature, type NewsCardContent, type NewsCardTemplate } from './newsCardModel'
import { isPublicSiteClosed } from '@/lib/siteMode'

type Ctx = SKRSContext2D
export type CardAspect = '4:5' | '9:16' | '1:1'
export const cardDims = (a: CardAspect): [number, number] => (a === '9:16' ? [1080, 1920] : a === '1:1' ? [1080, 1080] : [1080, 1350])

type Env = { ctx: Ctx; W: number; H: number; pal: { accent: string; bg: string; text: string }; c: NewsCardContent; sig: CardSignature; photo: Image | null }

const up = (s: string) => s.toLocaleUpperCase('tr-TR')

function txt(ctx: Ctx, t: string, x: number, y: number, size: number, font: string, color: string, align: 'left' | 'center' | 'right' = 'left', maxW?: number) {
  ctx.font = `${size}px ${font}`
  ctx.fillStyle = color
  let s = t
  if (maxW) while (s.length > 3 && ctx.measureText(s).width > maxW) s = s.slice(0, -2) + '…'
  const w = ctx.measureText(s).width
  ctx.fillText(s, align === 'center' ? x - w / 2 : align === 'right' ? x - w : x, y)
  return w
}
/** çok satır; dönen değer son satırın altı */
function para(ctx: Ctx, t: string, x: number, y: number, size: number, font: string, color: string, maxW: number, max: number, lh = 1.2, align: 'left' | 'center' = 'left'): number {
  ctx.font = `${size}px ${font}`
  ctx.fillStyle = color
  for (const l of wrapLines((m) => ctx.measureText(m).width, t, maxW, max)) {
    const w = ctx.measureText(l).width
    ctx.fillText(l, align === 'center' ? x - w / 2 : x, y)
    y += size * lh
  }
  return y
}
/** başlık: sığana kadar küçült */
function fitPara(ctx: Ctx, t: string, x: number, y: number, start: number, min: number, font: string, color: string, maxW: number, maxLines: number, lh = 1.0, align: 'left' | 'center' = 'left'): number {
  let size = start
  for (; size > min; size -= 4) {
    ctx.font = `${size}px ${font}`
    const ls = wrapLines((m) => ctx.measureText(m).width, t, maxW, maxLines + 1)
    if (ls.length <= maxLines) break
  }
  return para(ctx, t, x, y + size * 0.85, size, font, color, maxW, maxLines, lh, align)
}
function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
  roundRectPath(ctx, x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
}
function coverImg(ctx: Ctx, img: Image, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.width, h / img.height)
  const sw = w / s
  const sh = h / s
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h)
}
function signature(e: Env, color: string, y?: number) {
  const { ctx, W, H, sig } = e
  if (sig.mode === 'none' || (sig.mode === 'nahaber' && isPublicSiteClosed())) return
  const t = sig.mode === 'custom' ? (sig.handle ? `@${sig.handle.replace(/^@/, '')}` : sig.name || '') : 'nahaber.com'
  if (!t) return
  txt(ctx, t, W - 56, y ?? H - 52, 30, FONT_XB, color, 'right', W * 0.6)
}
function sourceLine(e: Env, color: string, y: number) {
  if (e.c.source) txt(e.ctx, `Kaynak: ${e.c.source}`, 56, y, 26, FONT_MD, color, 'left', e.W * 0.55)
}
function kicker(e: Env, x: number, y: number, color: string) {
  txt(e.ctx, e.c.kicker, x, y, 30, FONT_XB, color, 'left', e.W - 2 * x)
}

// ── Sağlık bilgisi seti ─────────────────────────────────────────────────────
function saglikCover(e: Env, n: number, total: number) {
  const { ctx, W, H, pal, c } = e
  ctx.fillStyle = pal.bg
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = hexA(pal.accent, 0.18)
  ctx.beginPath()
  ctx.arc(W - 120, 120, 320, 0, Math.PI * 2)
  ctx.fill()
  rr(ctx, 56, 52, 60, 60, 14, pal.accent)
  ctx.fillStyle = '#fff'
  ctx.fillRect(81, 62, 10, 40)
  ctx.fillRect(66, 77, 40, 10)
  txt(ctx, c.kicker, 134, 96, 32, FONT_XB, pal.text)
  txt(ctx, `${n} / ${total}`, W - 56, 96, 28, FONT_XB, hexA(pal.text, 0.6), 'right')
  const count = c.items.length
  let y = H * 0.22
  if (count >= 2) {
    txt(ctx, String(count), 50, y + 300, 380, AD_FONT_BEBAS, pal.accent)
    y += 340
  }
  y = fitPara(ctx, up(c.headline), 56, y, 104, 60, AD_FONT_BEBAS, pal.text, W - 112, 4, 0.98)
  if (c.sub) para(ctx, c.sub, 56, y + 30, 34, FONT_MD, hexA(pal.text, 0.85), W - 112, 3, 1.35)
  rr(ctx, 56, H - 200, 70, 7, 3, pal.accent)
  txt(ctx, 'Kaydırın', 140, H - 188, 30, FONT_XB, pal.text)
  ctx.fillStyle = pal.text
  ctx.fillRect(0, H - 110, W, 110)
  sourceLine(e, pal.bg, H - 44)
  signature(e, pal.bg, H - 44)
}
function saglikItem(e: Env, i: number, n: number, total: number) {
  const { ctx, W, H, pal, c, photo } = e
  const it = c.items[i]!
  ctx.fillStyle = pal.bg
  ctx.fillRect(0, 0, W, H)
  txt(ctx, c.kicker, 56, 96, 30, FONT_XB, pal.accent)
  txt(ctx, `${n} / ${total}`, W - 56, 96, 28, FONT_XB, hexA(pal.text, 0.6), 'right')
  const ph = Math.round(H * 0.36)
  roundRectPath(ctx, 56, 140, W - 112, ph, 40)
  ctx.save()
  ctx.clip()
  if (photo) {
    coverImg(ctx, photo, 56, 140, W - 112, ph)
    ctx.fillStyle = hexA(pal.accent, 0.25)
    ctx.fillRect(56, 140, W - 112, ph)
  } else {
    ctx.fillStyle = pal.accent
    ctx.fillRect(56, 140, W - 112, ph)
    ctx.fillStyle = 'rgba(255,255,255,.85)'
    ctx.beginPath()
    ctx.arc(W / 2, 140 + ph / 2, ph * 0.22, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  let y = 140 + ph + 110
  const num = String(i + 1).padStart(2, '0')
  const nw = txt(ctx, num, 56, y, 140, AD_FONT_BEBAS, pal.accent)
  if (it.title) fitPara(ctx, up(it.title), 56 + nw + 24, y - 100, 72, 44, AD_FONT_BEBAS, pal.text, W - 112 - nw - 24, 2, 0.95)
  y += 50
  const body = it.text || it.title
  const bs = body.length < 90 ? 50 : body.length < 160 ? 42 : 38
  para(ctx, body, 56, y + 20, bs, FONT_MD, pal.text, W - 112, e.H > 1500 ? 9 : 6, 1.38)
  ctx.fillStyle = hexA(pal.text, 0.12)
  ctx.fillRect(56, H - 60, W - 112, 8)
  ctx.fillStyle = pal.accent
  ctx.fillRect(56, H - 60, ((W - 112) * n) / total, 8)
}
function noteCard(e: Env, n: number, total: number) {
  const { ctx, W, H, pal, c } = e
  ctx.fillStyle = pal.text
  ctx.fillRect(0, 0, W, H)
  txt(ctx, `${n} / ${total}`, W - 56, 96, 28, FONT_XB, hexA(pal.bg, 0.6), 'right')
  let y = fitPara(ctx, up(c.headline), 56, H * 0.25, 84, 50, AD_FONT_BEBAS, pal.bg, W - 112, 4, 1)
  if (c.source) y = para(ctx, `Kaynak: ${c.source}`, 56, y + 60, 34, FONT_XB, pal.accent, W - 112, 2, 1.3)
  if (c.note) para(ctx, c.note, 56, y + 30, 32, FONT_MD, hexA(pal.bg, 0.8), W - 112, 4, 1.4)
  signature(e, pal.bg)
}

// ── Doğru mu yanlış mı ──────────────────────────────────────────────────────
function dogruYanlis(e: Env) {
  const { ctx, W, H, pal, c } = e
  ctx.fillStyle = pal.bg
  ctx.fillRect(0, 0, W, H)
  kicker(e, 56, 96, hexA(pal.text, 0.8))
  let y = fitPara(ctx, `“${up(c.headline)}”`, 56, 150, 96, 54, AD_FONT_BEBAS, pal.text, W - 112, 5, 1.02)
  y += 40
  const bw = (W - 112 - 24) / 2
  for (const [i, v] of (['dogru', 'yanlis'] as const).entries()) {
    const on = c.verdict === v
    const x = 56 + i * (bw + 24)
    rr(ctx, x, y, bw, 96, 24, on ? pal.accent : hexA(pal.text, 0.08))
    txt(ctx, v === 'dogru' ? 'DOĞRU' : 'YANLIŞ', x + bw / 2, y + 62, 40, FONT_XB, on ? '#111' : hexA(pal.text, 0.5), 'center')
  }
  y += 170
  const expl = c.items.map((x) => x.text || x.title).filter(Boolean).join(' ') || c.sub
  y = para(ctx, expl, 56, y, 38, FONT_MD, pal.text, W - 112, H > 1500 ? 10 : 7, 1.42)
  if (c.note) para(ctx, c.note, 56, H - 110, 26, FONT_MD, hexA(pal.text, 0.6), W * 0.55, 2, 1.3)
  signature(e, pal.text)
}

// ── Mevsimsel rehber ────────────────────────────────────────────────────────
function mevsimListe(e: Env) {
  const { ctx, W, H, pal, c } = e
  ctx.fillStyle = pal.bg
  ctx.fillRect(0, 0, W, H)
  kicker(e, 56, 96, pal.accent)
  let y = fitPara(ctx, up(c.headline), 56, 130, 110, 60, AD_FONT_BEBAS, pal.text, W - 112, 3, 0.95)
  y += 30
  const n = Math.max(1, Math.min(5, c.items.length))
  const room = H - y - 150
  const rowH = Math.min(240, (room - (n - 1) * 22) / n)
  for (const it of c.items.slice(0, 5)) {
    rr(ctx, 56, y, W - 112, rowH, 26, '#ffffff')
    rr(ctx, 84, y + 30, 40, 40, 10, pal.accent)
    let ty = y + 62
    if (it.title) {
      txt(ctx, it.title, 148, ty, 34, FONT_XB, pal.text, 'left', W - 260)
      ty += 44
    }
    para(ctx, it.text || '', 148, ty, 30, FONT_MD, pal.text, W - 260, Math.max(1, Math.floor((rowH - (ty - y) - 10) / 38)), 1.25)
    y += rowH + 22
  }
  ctx.fillStyle = pal.accent
  ctx.fillRect(0, H - 100, W, 100)
  txt(ctx, 'Kaydedin, paylaşın', 56, H - 38, 30, FONT_XB, '#fff')
  signature(e, '#fff', H - 38)
}

// ── Tarım takvimi ───────────────────────────────────────────────────────────
function tarim(e: Env) {
  const { ctx, W, H, pal, c } = e
  ctx.fillStyle = pal.bg
  ctx.fillRect(0, 0, W, H)
  const top = Math.round(H * 0.36)
  ctx.fillStyle = pal.accent
  ctx.fillRect(0, 0, W, top)
  kicker(e, 56, 96, '#fff')
  fitPara(ctx, up(c.headline), 56, 130, 120, 60, AD_FONT_BEBAS, '#fff', W - 112, 3, 0.95)
  const items = c.items.slice(0, 4)
  const cols = 2
  const gw = (W - 112 - 24) / cols
  const rows = Math.ceil(items.length / cols) || 1
  const gh = Math.min(330, (H - top - 230 - (rows - 1) * 24) / rows)
  items.forEach((it, i) => {
    const x = 56 + (i % cols) * (gw + 24)
    const y = top + 60 + Math.floor(i / cols) * (gh + 24)
    rr(ctx, x, y, gw, gh, 26, '#fff')
    let ty = y + 60
    if (it.title) {
      ty = para(ctx, it.title, x + 28, ty, 36, FONT_XB, pal.text, gw - 56, 2, 1.15)
      ty += 6
    }
    para(ctx, it.text, x + 28, ty, 28, FONT_MD, hexA(pal.text, 0.8), gw - 56, Math.max(1, Math.floor((gh - (ty - y) - 20) / 36)), 1.28)
  })
  if (c.note) para(ctx, c.note, 56, H - 120, 26, FONT_MD, hexA(pal.text, 0.7), W - 112, 2, 1.3)
  signature(e, pal.text, H - 44)
}

// ── Hava durumu ─────────────────────────────────────────────────────────────
function hava(e: Env) {
  const { ctx, W, H, pal, c, photo } = e
  ctx.fillStyle = pal.bg
  ctx.fillRect(0, 0, W, H)
  if (photo) {
    coverImg(ctx, photo, 0, 0, W, H)
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, hexA(pal.bg, 0.55))
    g.addColorStop(1, hexA(pal.bg, 0.95))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }
  const w = c.weather
  kicker(e, 56, 96, pal.accent)
  if (w?.place) txt(ctx, up(w.place), 56, 220, 120, AD_FONT_BEBAS, pal.text, 'left', W - 112)
  if (w?.temp) txt(ctx, w.temp, 40, H * 0.52, H > 1500 ? 420 : 340, AD_FONT_BEBAS, pal.text)
  if (w?.cond) txt(ctx, w.cond, 60, H * 0.52 + 80, 56, FONT_XB, pal.accent, 'left', W - 120)
  let y = H * 0.52 + 140
  if (w?.alert) {
    const col = /KIRMIZI/.test(w.alert) ? '#dc2626' : /TURUNCU/.test(w.alert) ? '#f97316' : '#facc15'
    rr(ctx, 56, y, Math.min(W - 112, 40 + w.alert.length * 22), 70, 16, col)
    txt(ctx, w.alert, 80, y + 48, 34, FONT_XB, '#111')
    y += 110
  }
  para(ctx, c.headline, 56, y + 20, 38, FONT_XB, pal.text, W - 112, 3, 1.25)
  sourceLine(e, hexA(pal.text, 0.7), H - 52)
  signature(e, pal.text)
}

// ── Vefat / anma ────────────────────────────────────────────────────────────
function vefat(e: Env) {
  const { ctx, W, H, pal, c, photo } = e
  ctx.fillStyle = pal.bg
  ctx.fillRect(0, 0, W, H)
  let y = H * 0.16
  if (photo) {
    const r = Math.min(W, H) * 0.2
    ctx.save()
    ctx.beginPath()
    ctx.arc(W / 2, y + r, r, 0, Math.PI * 2)
    ctx.clip()
    coverImg(ctx, photo, W / 2 - r, y, r * 2, r * 2)
    // gri ton
    const id = ctx.getImageData(W / 2 - r, y, r * 2, r * 2)
    for (let i = 0; i < id.data.length; i += 4) {
      const g = id.data[i]! * 0.3 + id.data[i + 1]! * 0.59 + id.data[i + 2]! * 0.11
      id.data[i] = id.data[i + 1] = id.data[i + 2] = g
    }
    ctx.putImageData(id, W / 2 - r, y)
    ctx.restore()
    y += r * 2 + 80
  } else y = H * 0.34
  ctx.fillStyle = pal.accent
  ctx.fillRect(W / 2 - 60, y, 120, 3)
  y = fitPara(ctx, c.headline, W / 2, y + 40, 76, 44, AD_FONT_SERIF, pal.text, W - 160, 4, 1.15, 'center')
  if (c.sub) para(ctx, c.sub, W / 2, y + 30, 32, FONT_MD, hexA(pal.text, 0.7), W - 200, 4, 1.4, 'center')
  signature(e, hexA(pal.text, 0.6))
}

// ── Skor ────────────────────────────────────────────────────────────────────
function skor(e: Env) {
  const { ctx, W, H, pal, c, photo } = e
  ctx.fillStyle = pal.bg
  ctx.fillRect(0, 0, W, H)
  if (photo) {
    coverImg(ctx, photo, 0, 0, W, H)
    ctx.fillStyle = hexA(pal.bg, 0.88)
    ctx.fillRect(0, 0, W, H)
  }
  kicker(e, 56, 96, pal.accent)
  const s = c.score
  const cy = H * 0.42
  if (s) {
    txt(ctx, `${s.hs}`, W * 0.3, cy + 120, 300, AD_FONT_BEBAS, pal.text, 'center')
    txt(ctx, '–', W / 2, cy + 90, 160, AD_FONT_BEBAS, pal.accent, 'center')
    txt(ctx, `${s.as}`, W * 0.7, cy + 120, 300, AD_FONT_BEBAS, pal.text, 'center')
    txt(ctx, up(s.home), W * 0.3, cy + 200, 52, FONT_XB, pal.text, 'center', W * 0.4)
    txt(ctx, up(s.away), W * 0.7, cy + 200, 52, FONT_XB, pal.text, 'center', W * 0.4)
  }
  para(ctx, c.sub || c.headline, 56, H * 0.75, 36, FONT_MD, hexA(pal.text, 0.85), W - 112, 3, 1.35)
  signature(e, pal.text)
}

// ── Rakamlarla ──────────────────────────────────────────────────────────────
function rakam(e: Env) {
  const { ctx, W, H, pal, c } = e
  ctx.fillStyle = pal.bg
  ctx.fillRect(0, 0, W, H)
  kicker(e, 56, 96, pal.accent)
  let y = fitPara(ctx, c.headline, 56, 120, 64, 40, FONT_XB, pal.text, W - 112, 3, 1.12)
  const n = Math.max(1, c.facts.length)
  const room = H - y - 160
  const rowH = room / n
  for (const f of c.facts) {
    ctx.fillStyle = hexA(pal.text, 0.12)
    ctx.fillRect(56, y + 20, W - 112, 2)
    const vs = Math.min(150, rowH * 0.5)
    txt(ctx, f.value, 56, y + 20 + vs + 10, vs, AD_FONT_BEBAS, pal.accent, 'left', W - 112)
    para(ctx, f.label, 56, y + 20 + vs + 60, 32, FONT_MD, hexA(pal.text, 0.85), W - 112, 2, 1.3)
    y += rowH
  }
  sourceLine(e, hexA(pal.text, 0.6), H - 52)
  signature(e, pal.text)
}

// ── Manşet ──────────────────────────────────────────────────────────────────
// ── Manşet tema paleti ──────────────────────────────────────────────────────
type MansetTh = {
  g1: string; g2: string   // gradient üst/alt renk (rgba)
  accent: string            // kicker kutu rengi
  topBand?: string          // üst renkli bant (son dakika vb.)
  topBandText?: string      // üst banttaki sabit metin
  leftStrip?: string        // sol dikey şerit
  bottomBand?: string       // alt sabit bant
  grayscale?: boolean       // fotoğraf gri tonlu
  tint?: string             // üst sağ köşe renk lekesi (rgba)
  kickerFg?: string         // kicker yazı rengi (varsayılan #fff)
  headlineFg?: string       // başlık rengi (varsayılan #fff)
}

export const CARD_THEMES: Record<string, MansetTh> = {
  haber:        { g1: 'rgba(0,0,0,0)',       g2: 'rgba(7,21,58,0.95)',    accent: '#D91B1B' },
  sondakika:    { g1: 'rgba(0,0,0,0)',       g2: 'rgba(0,0,0,0.90)',      accent: '#e31b23', topBand: '#e31b23', topBandText: 'SON DAKİKA' },
  asayis:       { g1: 'rgba(0,0,0,0)',       g2: 'rgba(5,10,30,0.96)',    accent: '#1E3A8A', leftStrip: '#1E3A8A' },
  'kaza-olum':  { g1: 'rgba(0,0,0,0)',       g2: 'rgba(0,0,0,0.95)',      accent: '#374151', grayscale: true },
  anma:         { g1: 'rgba(10,10,10,0)',     g2: 'rgba(10,10,10,0.95)',   accent: '#52525B', grayscale: true, bottomBand: '#111111' },
  etkinlik:     { g1: 'rgba(0,0,0,0)',       g2: 'rgba(88,10,60,0.93)',   accent: '#BE185D', tint: 'rgba(190,24,93,0.18)' },
  saglik:       { g1: 'rgba(0,0,0,0)',       g2: 'rgba(5,80,70,0.93)',    accent: '#0F766E', tint: 'rgba(45,212,191,0.12)' },
  ekonomi:      { g1: 'rgba(0,0,0,0)',       g2: 'rgba(40,25,5,0.95)',    accent: '#B45309' },
  spor:         { g1: 'rgba(0,0,0,0)',       g2: 'rgba(5,40,15,0.95)',    accent: '#15803D', leftStrip: '#15803D' },
  magazin:      { g1: 'rgba(0,0,0,0)',       g2: 'rgba(80,5,50,0.92)',    accent: '#BE185D', tint: 'rgba(244,114,182,0.15)' },
  sinema:       { g1: 'rgba(0,0,0,0)',       g2: 'rgba(60,5,80,0.93)',    accent: '#7E22CE', tint: 'rgba(192,132,252,0.15)' },
  bilgi:        { g1: 'rgba(0,0,0,0)',       g2: 'rgba(15,20,80,0.93)',   accent: '#4338CA' },
  dunya:        { g1: 'rgba(0,0,0,0)',       g2: 'rgba(5,30,100,0.93)',   accent: '#1D4ED8' },
  siyaset:      { g1: 'rgba(0,0,0,0)',       g2: 'rgba(40,5,80,0.93)',    accent: '#4C1D95' },
  tarim:        { g1: 'rgba(0,0,0,0)',       g2: 'rgba(15,45,5,0.95)',    accent: '#4D7C0F' },
  kultur:       { g1: 'rgba(0,0,0,0)',       g2: 'rgba(70,10,120,0.92)', accent: '#7E22CE' },
  hava:         { g1: 'rgba(0,0,0,0)',       g2: 'rgba(2,30,65,0.92)',    accent: '#0369A1', tint: 'rgba(56,189,248,0.12)' },
}

/** Kategori kimliğinden varsayılan tema döndür */
export function themeForCategory(categoryId: string): string {
  const c = categoryId.toLocaleLowerCase('tr-TR')
  if (c === 'sondakika' || c === 'son-dakika') return 'sondakika'
  if (c === 'asayis') return 'asayis'
  if (c === 'kaza' || c === 'olay' || c.includes('kaza')) return 'kaza-olum'
  if (c === 'anma' || c === 'vefat') return 'anma'
  if (c === 'etkinlik' || c === 'festival' || c === 'konser' || c === 'tiyatro') return 'etkinlik'
  if (c === 'sinema') return 'sinema'
  if (c === 'saglik') return 'saglik'
  if (c === 'ekonomi' || c === 'finans' || c === 'borsa') return 'ekonomi'
  if (c === 'spor' || c === 'futbol' || c === 'basketbol' || c === 'voleybol' || c.includes('spor')) return 'spor'
  if (c === 'magazin') return 'magazin'
  if (c === 'teknoloji' || c === 'bilim' || c === 'egitim') return 'bilgi'
  if (c === 'dunya') return 'dunya'
  if (c === 'siyaset') return 'siyaset'
  if (c === 'tarim') return 'tarim'
  if (c === 'kultur' || c === 'kultur-sanat') return 'kultur'
  if (c === 'hava') return 'hava'
  return 'haber'
}

function manset(e: Env) {
  const { ctx, W, H, c, photo } = e
  const th = CARD_THEMES[(c as NewsCardContent & { theme?: string }).theme ?? 'haber'] ?? CARD_THEMES.haber!

  // Zemin
  ctx.fillStyle = '#080808'
  ctx.fillRect(0, 0, W, H)

  // Fotoğraf (opsiyonel grayscale filtresi)
  if (photo) {
    if (th.grayscale) {
      ctx.filter = 'grayscale(100%) brightness(0.65)'
      coverImg(ctx, photo, 0, 0, W, H)
      ctx.filter = 'none'
    } else {
      coverImg(ctx, photo, 0, 0, W, H)
    }
  }

  // Renk lekesi — sağ üst köşe
  if (th.tint) {
    const tg = ctx.createRadialGradient(W, 0, 0, W, 0, W * 0.7)
    tg.addColorStop(0, th.tint)
    tg.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = tg
    ctx.fillRect(0, 0, W, H)
  }

  // Ana gradient overlay (aşağıdan yukarıya)
  const g = ctx.createLinearGradient(0, H * 0.3, 0, H)
  g.addColorStop(0, th.g1)
  g.addColorStop(1, th.g2)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)

  // Sol dikey şerit
  if (th.leftStrip) {
    ctx.fillStyle = th.leftStrip
    ctx.fillRect(0, 0, 20, H)
    ctx.fillStyle = 'rgba(255,255,255,0.1)'
    ctx.fillRect(20, 0, 2, H)
  }

  // Üst bant (son dakika vb.)
  const bandH = 80
  const stripX = th.leftStrip ? 24 : 0
  if (th.topBand) {
    ctx.fillStyle = th.topBand
    ctx.fillRect(0, 0, W, bandH)
    if (th.topBandText) {
      txt(ctx, th.topBandText, W / 2, bandH - 22, 34, FONT_XB, '#fff', 'center')
    }
  }

  // Alt bant (anma)
  if (th.bottomBand) {
    ctx.fillStyle = th.bottomBand
    ctx.fillRect(0, H - 50, W, 50)
  }

  // Kicker kutusu
  const kickerX = 56 + stripX
  const kickerY = H * 0.55
  const kickerW = Math.min(W - 112 - stripX, 60 + c.kicker.length * 20)
  rr(ctx, kickerX, kickerY, kickerW, 62, 10, th.accent)
  txt(ctx, c.kicker, kickerX + 24, kickerY + 44, 30, FONT_XB, th.kickerFg ?? '#fff')

  // Başlık
  const headX = kickerX
  const headY = kickerY + 80
  const headW = W - 112 - stripX
  fitPara(ctx, c.headline, headX, headY, 78, 46, FONT_XB, th.headlineFg ?? '#fff', headW, 5, 1.12)

  signature(e, '#fff')
}

async function loadPhoto(url: string | null): Promise<Image | null> {
  if (!url) return null
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) })
    if (!res.ok) return null
    const b = Buffer.from(await res.arrayBuffer())
    if (b.byteLength > 15 * 1024 * 1024) return null
    return await loadImage(b)
  } catch {
    return null
  }
}

export async function renderNewsCards(
  t: NewsCardTemplate,
  c: NewsCardContent,
  opts: { aspect?: CardAspect; colors?: Partial<{ accent: string; bg: string; text: string }>; signature?: CardSignature; root?: string } = {}
): Promise<Buffer[]> {
  ensureAdFonts(opts.root ?? process.cwd())
  const [W, H] = cardDims(opts.aspect ?? '4:5')
  const info = NEWS_CARD_INFO[t]
  const pal = { accent: opts.colors?.accent ?? info.accent, bg: opts.colors?.bg ?? info.bg, text: opts.colors?.text ?? info.text }
  const needPhoto = ['saglik-seti', 'hava', 'vefat', 'skor', 'manset'].includes(t)
  const photo = needPhoto ? await loadPhoto(c.imageUrl) : null
  const sig = opts.signature ?? { mode: 'nahaber' }
  const total = cardFrames(t, c)
  const draws: Array<(e: Env) => void> = []
  if (t === 'saglik-seti') {
    draws.push((e) => saglikCover(e, 1, total))
    c.items.slice(0, total - 2).forEach((_, i) => draws.push((e) => saglikItem(e, i, i + 2, total)))
    draws.push((e) => noteCard(e, total, total))
  } else {
    const one = { 'dogru-yanlis': dogruYanlis, 'mevsim-liste': mevsimListe, 'tarim-takvimi': tarim, hava, vefat, skor, rakam, manset }[t]
    draws.push(one)
  }
  const out: Buffer[] = []
  for (const d of draws) {
    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')
    d({ ctx, W, H, pal, c, sig, photo })
    out.push(await canvas.encode('jpeg', 90))
  }
  return out
}
