/**
 * ASAYİŞ TASARIMLARI (Aralık 2026) — «Dosya»dan ayrı altı tarz; her birinde spiker kartı (konuşurken halka atar)
 * ve karaoke altyazı (vurgu kelime şablon renginde). NaHaber kimliği; başka kanal / marka görünümü yok.
 *  • OLAY YERİ      — tam ekran gri tonlu görüntü, kayarak gelen sarı «OLAY YERİ · GİRİLMEZ» şeritleri, yer damgası
 *  • OLAY AKIŞI     — lacivert pano, aşağı uzayan zaman çizelgesi; saatli adımlar konuşmayla açılır (son adım sarı)
 *  • OLAY HARİTASI  — koyu temsili sokak haritası, düşen kırmızı iğne + nabız halkası, yer kartı
 *  • OPERASYON      — üstte karartılmış görüntü, kehribar rakam kartları (sayarak açılır)
 *  • MAHKEME        — krem kâğıt, bordo serif başlık, alıntı kutusu, damga gibi basılan karar rozeti
 *  • UYARI          — turuncu «DİKKAT» bandı, örnek mesaj balonu, sırayla gelen korunma maddeleri
 * Bilgiler haber metninden çıkar (asayisFacts); metinde olmayan saat / rakam / tarih gösterilmez.
 * Saf çizim (I/O yok).
 */
import type { Image, SKRSContext2D } from '@napi-rs/canvas'
import { FONT_BLACK, FONT_CASLON, FONT_CASLON_B, FONT_MD, FONT_XB, SAFE, SHOW_PRESENTER_CARD, presenterCard, roundRectPath, span } from './reelTheme'
import { REEL_H, REEL_W } from './timeline'
import { chunkAt, emphasisIndex, fitLines, up } from './newsStyles'
import type { CatFrame } from './newsStyles3'
import type { AsayisFacts } from './asayisFacts'

export const ASAYIS_STYLES = ['olay_yeri', 'olay_akisi', 'olay_haritasi', 'operasyon', 'mahkeme', 'uyari'] as const
export type AsayisStyle = (typeof ASAYIS_STYLES)[number]
export const isAsayisStyle = (v: unknown): v is AsayisStyle => typeof v === 'string' && (ASAYIS_STYLES as readonly string[]).includes(v)

/** Spiker kartı (renderDynamic verir: ad, unvan, fotoğraf, o karedeki ses düzeyi). */
export type PresenterFrame = { name: string; title: string | null; photo: Image | null; level: number }
export type AsayisFrame = CatFrame & { style: AsayisStyle; facts?: AsayisFacts | null; presenter?: PresenterFrame | null }

/** Operasyon: görüntünün oturduğu üst bölüm. */
export const OPERASYON_BOX = { top: 0, h: 760 } as const

const TX = SAFE.x
const TW = REEL_W - SAFE.x - SAFE.right
/** spiker kartı ve altyazı bölgesi (içerik bunun üstünde biter) */
export const PRES_Y = 1236
export const CONTENT_END = 1196

export type Look = { bg: string; accent: string; accent2: string; ink: string; sub: string; tone: string; subBox: boolean }
const LOOK: Record<AsayisStyle, Look> = {
  olay_yeri: { bg: '#0E0F12', accent: '#FFD21F', accent2: '#FFD21F', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'ciddi ton', subBox: false },
  olay_akisi: { bg: '#0B1D3A', accent: '#7FB2FF', accent2: '#FFD21F', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'adım adım', subBox: false },
  olay_haritasi: { bg: '#16181D', accent: '#FF7A6B', accent2: '#E5484D', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'bilgilendirici', subBox: false },
  operasyon: { bg: '#1C2127', accent: '#EF9F27', accent2: '#EF9F27', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'resmî ton', subBox: false },
  mahkeme: { bg: '#F3EEE4', accent: '#7A1F2B', accent2: '#7A1F2B', ink: '#1E1A17', sub: '#1E1A17', tone: 'ağırbaşlı', subBox: false },
  uyari: { bg: '#1A1208', accent: '#F26B1D', accent2: '#FFB37A', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'samimi, uyarıcı', subBox: false },
}

export const outK = (f: CatFrame, d = 0.4) => 1 - span(f.t, f.textOut, f.textOut + d)

/** Konuşmanın başı / sonu (altyazı parçalarından); konuşma yoksa sabit tempo. */
function voiceSpan(f: CatFrame): { a: number; b: number } {
  if (!f.chunks.length) return { a: 0.8, b: Math.max(4, f.textOut - 1) }
  return { a: f.chunks[0]!.start, b: f.chunks[f.chunks.length - 1]!.end }
}
/** i. öğenin (n tane) konuşmayla açıldığı an. */
export function revealAt(f: CatFrame, i: number, n: number, lead = 0.6): number {
  const { a, b } = voiceSpan(f)
  return Math.max(lead + i * 0.35, a + ((b - a) * i) / Math.max(1, n) - 0.15)
}

export function label(ctx: SKRSContext2D, text: string, x: number, y: number, color: string, size = 30, spacing = 3) {
  ctx.font = `${size}px ${FONT_XB}`
  ctx.fillStyle = color
  ctx.textBaseline = 'top'
  let cx = x
  for (const ch of text) {
    ctx.fillText(ch, cx, y)
    cx += ctx.measureText(ch).width + spacing
  }
}

export function headlineBlock(ctx: SKRSContext2D, text: string, y: number, font: (s: number) => string, sizes: number[], color: string, maxLines = 3, k = 1): number {
  const { size, lines } = fitLines(ctx, text, font, sizes, TW + 20, maxLines)
  const lh = Math.round(size * 1.14)
  ctx.save()
  ctx.globalAlpha *= k
  ctx.font = font(size)
  ctx.fillStyle = color
  ctx.textBaseline = 'top'
  lines.forEach((l, i) => ctx.fillText(l, TX, y + i * lh + (1 - k) * 24))
  ctx.restore()
  return y + lines.length * lh
}

export function presenter(ctx: SKRSContext2D, f: CatFrame, lk: Look) {
  const p = f.presenter
  if (!p || !SHOW_PRESENTER_CARD) return
  const k = span(f.t, 0.35, 0.7) * outK(f)
  if (k <= 0) return
  const title = `${p.title?.trim() || 'Spiker'} · ${lk.tone}`
  presenterCard(ctx, { name: p.name, title }, p.photo, lk.accent, TX + 8, PRES_Y, p.level, k)
  // ses çubukları (kartın sağında)
  ctx.save()
  ctx.font = `30px ${FONT_XB}`
  const nw = ctx.measureText(p.name).width
  ctx.font = `22px ${FONT_MD}`
  const tw = ctx.measureText(title).width
  const x0 = TX + 8 + 80 + 28 + Math.max(nw, tw) + 40
  ctx.globalAlpha *= k
  ctx.fillStyle = lk.accent
  for (let i = 0; i < 4; i++) {
    const wob = 0.35 + 0.65 * Math.abs(Math.sin(f.t * 9 + i * 1.7))
    const h = 10 + 42 * p.level * wob
    roundRectPath(ctx, x0 + i * 14, PRES_Y + 40 - h / 2, 8, h, 4)
    ctx.fill()
  }
  ctx.restore()
}

/** Karaoke altyazı: konuşulan parça altta; vurgu kelime şablon renginde. */
export function karaoke(ctx: SKRSContext2D, f: CatFrame, lk: Look, bottom: number = SAFE.bottom, top?: number) {
  const c = chunkAt(f.chunks, f.t)
  if (!c) return
  ctx.save()
  const { size, lines } = fitLines(ctx, c.text, (s) => `${s}px ${FONT_XB}`, [48, 44, 40], TW, 2)
  const lh = Math.round(size * 1.22)
  const y0 = top ?? bottom - lines.length * lh
  ctx.globalAlpha *= span(f.t, c.start, c.start + 0.12) * outK(f)
  const words = c.text.split(/\s+/).filter(Boolean)
  const em = words.length > 2 ? emphasisIndex(words) : -1
  ctx.font = `${size}px ${FONT_XB}`
  ctx.textBaseline = 'top'
  const sp = ctx.measureText(' ').width
  if (top !== undefined) {
    // alt bölüm altyazısı (12 Ara onaylı tasarım): hafif kutu içinde
    const bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 44
    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    roundRectPath(ctx, TX - 18, y0 - 16, Math.min(bw, TW + 36), lines.length * lh + 28, 18)
    ctx.fill()
  }
  let wi = 0
  lines.forEach((l, li) => {
    let x = TX
    for (const w of l.split(' ')) {
      ctx.fillStyle = wi === em ? lk.accent2 : lk.sub
      if (lk.bg !== '#F3EEE4') {
        ctx.shadowColor = 'rgba(0,0,0,0.6)'
        ctx.shadowBlur = 12
      }
      ctx.fillText(w, x, y0 + li * lh)
      x += ctx.measureText(w).width + sp
      wi++
    }
  })
  ctx.restore()
}

/** Zemin: renk (kapak oranı a) — ilk anlarda görüntü görünür, sonra pano gelir. */
function backdrop(ctx: SKRSContext2D, f: CatFrame, color: string, a: number) {
  ctx.save()
  ctx.globalAlpha *= a * span(f.t, 0.05, 0.45)
  ctx.fillStyle = color
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.restore()
}

function metaText(f: CatFrame): string {
  return [f.place, f.dateLabel].filter(Boolean).join(' · ')
}

// ── OLAY YERİ ───────────────────────────────────────────────────────────────
function tape(ctx: SKRSContext2D, y: number, angle: number, k: number, drift: number) {
  if (k <= 0) return
  ctx.save()
  ctx.translate(REEL_W / 2 - (1 - k) * REEL_W * 1.3, y)
  ctx.rotate(angle)
  ctx.fillStyle = '#FFD21F'
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = 18
  ctx.fillRect(-REEL_W, -38, REEL_W * 2, 76)
  ctx.shadowBlur = 0
  ctx.fillStyle = '#111'
  ctx.font = `40px ${FONT_BLACK}`
  ctx.textBaseline = 'middle'
  const unit = 'OLAY YERİ · GİRİLMEZ · '
  const uw = ctx.measureText(unit).width
  for (let x = -REEL_W - uw + ((drift % uw) + uw) % uw; x < REEL_W; x += uw) ctx.fillText(unit, x, 2)
  ctx.restore()
}

function drawOlayYeri(ctx: SKRSContext2D, f: AsayisFrame, lk: Look) {
  const { t } = f
  // gri ton + karartma + kenar gölgesi
  ctx.save()
  ctx.globalCompositeOperation = 'saturation'
  ctx.globalAlpha *= span(t, 0, 0.6)
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.restore()
  ctx.save()
  const g = ctx.createLinearGradient(0, 0, 0, REEL_H)
  g.addColorStop(0, 'rgba(0,0,0,0.55)')
  g.addColorStop(0.3, 'rgba(0,0,0,0.15)')
  g.addColorStop(0.48, 'rgba(0,0,0,0.35)')
  g.addColorStop(0.7, 'rgba(0,0,0,0.85)')
  g.addColorStop(1, 'rgba(0,0,0,0.9)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  const v = ctx.createRadialGradient(REEL_W / 2, REEL_H * 0.42, REEL_W * 0.35, REEL_W / 2, REEL_H * 0.42, REEL_W * 1.05)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(1, 'rgba(0,0,0,0.6)')
  ctx.fillStyle = v
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.restore()
  const ok = outK(f)
  ctx.save()
  ctx.globalAlpha *= ok
  tape(ctx, 560, -0.13, span(t, 0.25, 0.75), t * 40)
  tape(ctx, 690, 0.09, span(t, 0.45, 0.95), -t * 34 + 200)
  ctx.restore()
  // yer damgası
  const meta = metaText(f)
  const mk = span(t, 0.2, 0.5) * ok
  if (meta && mk > 0) {
    ctx.save()
    ctx.globalAlpha *= mk
    ctx.font = `32px ${FONT_XB}`
    const w = ctx.measureText(meta).width + 96
    ctx.fillStyle = 'rgba(0,0,0,0.6)'
    roundRectPath(ctx, TX, SAFE.top + 30, w, 64, 10)
    ctx.fill()
    ctx.strokeStyle = lk.accent
    ctx.lineWidth = 3
    ctx.stroke()
    pinIcon(ctx, TX + 34, SAFE.top + 62, 13, lk.accent)
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'middle'
    ctx.fillText(meta, TX + 62, SAFE.top + 63)
    ctx.restore()
  }
  // etiket + başlık
  const hk = span(t, 0.55, 0.9) * ok
  if (hk > 0) {
    ctx.save()
    ctx.globalAlpha *= hk
    ctx.font = `30px ${FONT_XB}`
    const tag = up(f.category || 'Asayiş')
    const tw = ctx.measureText(tag).width + 36
    ctx.fillStyle = lk.accent
    roundRectPath(ctx, TX, 870, tw, 52, 8)
    ctx.fill()
    ctx.fillStyle = '#111'
    ctx.textBaseline = 'middle'
    ctx.fillText(tag, TX + 18, 897)
    ctx.restore()
    headlineBlock(ctx, f.headline, 946, (s) => `${s}px ${FONT_XB}`, [72, 64, 58, 52], lk.ink, 3, hk)
  }
}

export function pinIcon(ctx: SKRSContext2D, x: number, y: number, r: number, color: string) {
  ctx.save()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y - r * 0.4, r, Math.PI, 0)
  ctx.lineTo(x, y + r * 1.5)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.arc(x, y - r * 0.4, r, 0, Math.PI)
  ctx.fill()
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.beginPath()
  ctx.arc(x, y - r * 0.4, r * 0.42, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

// ── OLAY AKIŞI ──────────────────────────────────────────────────────────────
function drawOlayAkisi(ctx: SKRSContext2D, f: AsayisFrame, lk: Look) {
  const { t } = f
  backdrop(ctx, f, lk.bg, 0.95)
  const ok = outK(f)
  ctx.save()
  ctx.globalAlpha *= ok * span(t, 0.2, 0.5)
  label(ctx, 'OLAYIN AKIŞI', TX, SAFE.top + 40, lk.accent, 32, 4)
  const hEnd = headlineBlock(ctx, f.headline, SAFE.top + 96, (s) => `${s}px ${FONT_XB}`, [66, 60, 54], lk.ink, 3)
  ctx.restore()
  const steps = f.facts?.steps ?? []
  if (!steps.length) return
  const x = TX + 18
  const top = hEnd + 80
  const gap = Math.min(190, (CONTENT_END - top) / steps.length)
  const reveal = steps.map((_, i) => revealAt(f, i, steps.length))
  // çizgi: son açılan adıma kadar uzar
  const last = reveal.reduce((n, r, i) => (t >= r ? i : n), -1)
  const grow = last < 0 ? 0 : span(t, reveal[last]!, reveal[last]! + 0.4)
  const lineEnd = top + Math.max(0, last - 1 + grow) * gap
  ctx.save()
  ctx.globalAlpha *= ok
  ctx.strokeStyle = 'rgba(127,178,255,0.35)'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo(x, top - 30)
  ctx.lineTo(x, top + (steps.length - 1) * gap + 30)
  ctx.stroke()
  ctx.strokeStyle = lk.accent
  ctx.beginPath()
  ctx.moveTo(x, top - 30)
  ctx.lineTo(x, Math.max(top - 30, lineEnd))
  ctx.stroke()
  steps.forEach((s, i) => {
    const k = span(t, reveal[i]!, reveal[i]! + 0.35)
    if (k <= 0) return
    const y = top + i * gap
    const isLast = i === steps.length - 1
    const col = isLast ? lk.accent2 : lk.accent
    ctx.save()
    ctx.globalAlpha *= k
    ctx.fillStyle = col
    ctx.beginPath()
    ctx.arc(x, y, 14 + 6 * (1 - k), 0, Math.PI * 2)
    ctx.fill()
    ctx.textBaseline = 'middle'
    const tx = x + 50 + (1 - k) * 30
    if (s.time) {
      ctx.font = `54px ${FONT_BLACK}`
      ctx.fillStyle = col
      ctx.fillText(s.time, tx, y - 4)
      ctx.font = `38px ${FONT_XB}`
      ctx.fillStyle = '#fff'
      const { lines } = fitLines(ctx, s.text, (z) => `${z}px ${FONT_XB}`, [38, 34], TW - 70, 2)
      lines.forEach((l, li) => ctx.fillText(l, tx, y + 52 + li * 44))
    } else {
      const { size, lines } = fitLines(ctx, s.text, (z) => `${z}px ${FONT_XB}`, [42, 38, 34], TW - 70, 2)
      ctx.font = `${size}px ${FONT_XB}`
      ctx.fillStyle = isLast ? lk.accent2 : '#fff'
      lines.forEach((l, li) => ctx.fillText(l, tx, y + li * (size * 1.2)))
    }
    ctx.restore()
  })
  ctx.restore()
}

// ── OLAY HARİTASI ───────────────────────────────────────────────────────────
function rng(seed: number) {
  let a = seed || 1
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let r = Math.imul(a ^ (a >>> 15), 1 | a)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

const PIN = { x: REEL_W / 2, y: 650 }

function drawMap(ctx: SKRSContext2D, seed: number) {
  const r = rng(seed)
  ctx.save()
  ctx.lineCap = 'round'
  // bloklar (yapılar)
  ctx.fillStyle = 'rgba(255,255,255,0.025)'
  for (let i = 0; i < 26; i++) {
    const w = 120 + r() * 220
    const h = 90 + r() * 200
    ctx.fillRect(r() * REEL_W - 60, r() * REEL_H - 60, w, h)
  }
  const road = (x1: number, y1: number, x2: number, y2: number, w: number, c: string) => {
    ctx.strokeStyle = c
    ctx.lineWidth = w
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
  }
  for (let i = 0; i < 7; i++) {
    const y = 80 + i * 280 + (r() - 0.5) * 120
    road(-40, y, REEL_W + 40, y + (r() - 0.5) * 260, 10 + r() * 14, '#262A32')
  }
  for (let i = 0; i < 5; i++) {
    const x = 60 + i * 240 + (r() - 0.5) * 120
    road(x, -40, x + (r() - 0.5) * 300, REEL_H + 40, 10 + r() * 14, '#262A32')
  }
  // ana yollar (iğnenin yakınından geçer)
  road(-40, PIN.y + 60 + (r() - 0.5) * 80, REEL_W + 40, PIN.y - 40 + (r() - 0.5) * 120, 30, '#353B46')
  road(PIN.x - 120 + (r() - 0.5) * 80, -40, PIN.x + 60 + (r() - 0.5) * 160, REEL_H + 40, 26, '#353B46')
  // dere / yeşil alan
  ctx.fillStyle = 'rgba(52,120,90,0.14)'
  ctx.beginPath()
  ctx.ellipse(r() * REEL_W, 1500 + r() * 300, 260, 140, r(), 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawOlayHaritasi(ctx: SKRSContext2D, f: AsayisFrame, lk: Look) {
  const { t } = f
  ctx.save()
  ctx.globalAlpha *= span(t, 0.05, 0.45)
  ctx.fillStyle = lk.bg
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  drawMap(ctx, f.facts?.mapSeed ?? 7)
  ctx.restore()
  const ok = outK(f)
  ctx.save()
  ctx.globalAlpha *= ok * span(t, 0.2, 0.5)
  label(ctx, up(f.category), TX, SAFE.top + 40, lk.accent, 32, 4)
  ctx.font = `24px ${FONT_MD}`
  ctx.fillStyle = 'rgba(255,255,255,0.45)'
  ctx.textBaseline = 'top'
  const rep = 'temsili harita'
  ctx.fillText(rep, TX + TW - ctx.measureText(rep).width, SAFE.top + 46)
  ctx.restore()
  // iğne: düşer, zıplar; nabız halkası
  const dk = span(t, 0.45, 0.85)
  if (dk > 0) {
    ctx.save()
    ctx.globalAlpha *= ok
    if (t > 0.85) {
      for (let j = 0; j < 2; j++) {
        const ph = ((t - 0.85 + j * 0.8) % 1.6) / 1.6
        ctx.globalAlpha = ok * 0.5 * (1 - ph)
        ctx.fillStyle = lk.accent2
        ctx.beginPath()
        ctx.ellipse(PIN.x, PIN.y + 70, 40 + 200 * ph, (40 + 200 * ph) * 0.5, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = ok
    }
    const bounce = dk < 1 ? 0 : 0
    const y = PIN.y - (1 - dk) * 520 + bounce
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = 24
    ctx.fillStyle = lk.accent2
    ctx.beginPath()
    ctx.arc(PIN.x, y - 30, 54, Math.PI * 0.85, Math.PI * 0.15)
    ctx.lineTo(PIN.x, y + 70)
    ctx.closePath()
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.fillStyle = '#16181D'
    ctx.beginPath()
    ctx.arc(PIN.x, y - 30, 20, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  // yer kartı
  const ck = span(t, 0.7, 1.05) * ok
  if (ck > 0) {
    const place = [f.place, f.facts?.street].filter(Boolean).join(' · ')
    ctx.save()
    ctx.font = `60px ${FONT_XB}`
    const { size, lines } = fitLines(ctx, f.headline, (s) => `${s}px ${FONT_XB}`, [58, 52, 46], TW - 40, 3)
    const lh = Math.round(size * 1.16)
    const top = 860 + (1 - ck) * 40
    const h = (place ? 64 : 0) + lines.length * lh + 64
    ctx.globalAlpha *= ck
    ctx.fillStyle = 'rgba(31,35,43,0.94)'
    roundRectPath(ctx, TX - 14, top, TW + 40, h, 22)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.textBaseline = 'top'
    let y = top + 32
    if (place) {
      ctx.font = `32px ${FONT_XB}`
      ctx.fillStyle = lk.accent
      ctx.fillText(place, TX + 16, y)
      y += 64
    }
    ctx.font = `${size}px ${FONT_XB}`
    ctx.fillStyle = '#fff'
    lines.forEach((l, i) => ctx.fillText(l, TX + 16, y + i * lh))
    ctx.restore()
  }
}

// ── OPERASYON ───────────────────────────────────────────────────────────────
function countUp(value: string, k: number): string {
  if (!/^\d{1,3}(\.\d{3})*$|^\d+$/.test(value)) return value
  const n = Number(value.replace(/\./g, ''))
  return Math.round(n * k).toLocaleString('tr-TR')
}

function drawOperasyon(ctx: SKRSContext2D, f: AsayisFrame, lk: Look) {
  const { t } = f
  const B = OPERASYON_BOX
  ctx.save()
  ctx.globalAlpha *= span(t, 0.05, 0.45)
  ctx.fillStyle = lk.bg
  ctx.fillRect(0, B.top + B.h, REEL_W, REEL_H - B.top - B.h)
  const g = ctx.createLinearGradient(0, 0, 0, B.top + B.h)
  g.addColorStop(0, 'rgba(28,33,39,0.75)')
  g.addColorStop(0.45, 'rgba(28,33,39,0.55)')
  g.addColorStop(1, lk.bg)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, REEL_W, B.top + B.h + 1)
  ctx.restore()
  const ok = outK(f)
  ctx.save()
  ctx.globalAlpha *= ok * span(t, 0.2, 0.5)
  label(ctx, up(f.category), TX, SAFE.top + 40, lk.accent, 32, 4)
  ctx.restore()
  const hEnd = headlineBlock(ctx, f.headline, SAFE.top + 96, (s) => `${s}px ${FONT_XB}`, [66, 60, 54], lk.ink, 3, span(t, 0.3, 0.6) * ok)
  const stats = f.facts?.stats ?? []
  const top = Math.max(hEnd + 70, 640)
  const cw = (TW + 20 - 20) / 2
  const ch = 210
  const cards = stats.length
    ? stats.map((s, i) => {
        if (stats.length === 1) return { s, x: TX, y: top, w: TW + 20 }
        if (stats.length === 2) return { s, x: TX + i * (cw + 20), y: top, w: cw }
        return i < 2 ? { s, x: TX + i * (cw + 20), y: top, w: cw } : { s, x: TX, y: top + ch + 20, w: TW + 20 }
      })
    : []
  ctx.save()
  ctx.globalAlpha *= ok
  cards.forEach((c, i) => {
    const r0 = revealAt(f, i, cards.length, 0.9)
    const k = span(t, r0, r0 + 0.35)
    if (k <= 0) return
    ctx.save()
    ctx.globalAlpha *= k
    const y = c.y + (1 - k) * 30
    ctx.fillStyle = '#272D35'
    roundRectPath(ctx, c.x, y, c.w, ch, 18)
    ctx.fill()
    ctx.fillStyle = lk.accent
    roundRectPath(ctx, c.x, y, c.w, 8, 4)
    ctx.fill()
    ctx.textBaseline = 'top'
    ctx.font = `96px ${FONT_BLACK}`
    ctx.fillStyle = lk.accent
    ctx.fillText(countUp(c.s.value, span(t, r0, r0 + 0.9)), c.x + 28, y + 26)
    const { size, lines } = fitLines(ctx, c.s.label, (z) => `${z}px ${FONT_MD}`, [34, 30, 26], c.w - 56, 2)
    ctx.font = `${size}px ${FONT_MD}`
    ctx.fillStyle = '#C9CED6'
    lines.forEach((l, li) => ctx.fillText(l, c.x + 28, y + 136 + li * size * 1.1 - (lines.length - 1) * size * 0.5))
    ctx.restore()
  })
  // alt bilgi: yer · tarih
  const meta = metaText(f)
  if (meta) {
    const y = cards.length ? cards[cards.length - 1]!.y + ch + 34 : top
    ctx.globalAlpha *= span(t, 1.2, 1.6)
    ctx.font = `28px ${FONT_MD}`
    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    ctx.textBaseline = 'top'
    if (y < CONTENT_END) ctx.fillText(meta, TX, y)
  }
  ctx.restore()
}

// ── MAHKEME ─────────────────────────────────────────────────────────────────
function scales(ctx: SKRSContext2D, x: number, y: number, color: string) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = 4
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x, y + 70)
  ctx.moveTo(x - 24, y + 72)
  ctx.lineTo(x + 24, y + 72)
  ctx.moveTo(x - 46, y + 12)
  ctx.lineTo(x + 46, y + 12)
  ctx.stroke()
  for (const s of [-1, 1]) {
    const cx = x + s * 46
    ctx.beginPath()
    ctx.moveTo(cx, y + 12)
    ctx.lineTo(cx - 18, y + 46)
    ctx.moveTo(cx, y + 12)
    ctx.lineTo(cx + 18, y + 46)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(cx, y + 46, 20, 0, Math.PI)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.arc(x, y - 4, 6, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function badge(ctx: SKRSContext2D, text: string, x: number, y: number, filled: boolean, color: string, k: number): number {
  ctx.save()
  ctx.font = `34px ${FONT_XB}`
  const w = ctx.measureText(text).width + 52
  const h = 66
  const s = 1 + 0.5 * (1 - k)
  ctx.translate(x + w / 2, y + h / 2)
  ctx.scale(s, s)
  ctx.globalAlpha *= k
  roundRectPath(ctx, -w / 2, -h / 2, w, h, h / 2)
  if (filled) {
    ctx.fillStyle = color
    ctx.fill()
  } else {
    ctx.strokeStyle = color
    ctx.lineWidth = 3
    ctx.stroke()
  }
  ctx.fillStyle = filled ? '#fff' : color
  ctx.textBaseline = 'middle'
  ctx.fillText(text, -w / 2 + 26, 2)
  ctx.restore()
  return w
}

function drawMahkeme(ctx: SKRSContext2D, f: AsayisFrame, lk: Look) {
  const { t } = f
  backdrop(ctx, f, lk.bg, 1)
  const ok = outK(f)
  const c = f.facts?.court
  ctx.save()
  ctx.globalAlpha *= ok * span(t, 0.25, 0.55)
  label(ctx, up(f.category), TX, SAFE.top + 40, lk.accent, 32, 4)
  scales(ctx, TX + TW - 40, SAFE.top + 30, 'rgba(122,31,43,0.35)')
  ctx.restore()
  let y = headlineBlock(ctx, f.headline, SAFE.top + 100, (s) => `${s}px ${FONT_CASLON_B}`, [76, 68, 60], lk.ink, 3, span(t, 0.35, 0.7) * ok)
  y += 44
  // alıntı kutusu
  const qk = span(t, 0.8, 1.15) * ok
  if (c?.quote || c?.court) {
    ctx.save()
    const ql = c.quote ? fitLines(ctx, `“${c.quote}”`, (s) => `italic ${s}px ${FONT_CASLON}`, [46, 42, 38], TW - 40, 3) : { size: 0, lines: [] as string[] }
    const lh = Math.round(ql.size * 1.24)
    const h = 40 + ql.lines.length * lh + (c.court ? 54 : 0) + (ql.lines.length ? 10 : 0)
    if (y + h < CONTENT_END - 90) {
      ctx.globalAlpha *= qk
      ctx.fillStyle = '#E7DFD0'
      ctx.fillRect(TX, y, TW + 20, h)
      ctx.fillStyle = lk.accent
      ctx.fillRect(TX, y, 10, h)
      ctx.textBaseline = 'top'
      ctx.font = `italic ${ql.size}px ${FONT_CASLON}`
      ctx.fillStyle = '#2A2622'
      ql.lines.forEach((l, i) => ctx.fillText(l, TX + 40, y + 24 + i * lh))
      if (c.court) {
        ctx.font = `28px ${FONT_XB}`
        ctx.fillStyle = lk.accent
        ctx.fillText(c.court, TX + 40, y + 30 + ql.lines.length * lh + (ql.lines.length ? 6 : 0))
      }
      y += h + 44
    }
    ctx.restore()
  }
  // karar rozetleri: damga gibi basılır
  let x = TX
  if (c?.status) {
    const r0 = Math.max(1.2, revealAt(f, 1, 3))
    const w = badge(ctx, c.status, x, y, true, lk.accent, span(t, r0, r0 + 0.25) * ok)
    if (c.nextHearing && x + w + 20 + 420 > TX + TW + 20) y += 86
    else x += w + 20
  }
  if (c?.nextHearing) {
    const r0 = Math.max(1.6, revealAt(f, 2, 3))
    badge(ctx, `Sonraki duruşma: ${c.nextHearing}`, c.status && x === TX ? TX : x, y, false, lk.accent, span(t, r0, r0 + 0.25) * ok)
  }
}

// ── UYARI ───────────────────────────────────────────────────────────────────
function warnIcon(ctx: SKRSContext2D, x: number, y: number, s: number, color: string, ink: string) {
  ctx.save()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x, y - s * 0.55)
  ctx.lineTo(x + s * 0.6, y + s * 0.5)
  ctx.lineTo(x - s * 0.6, y + s * 0.5)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = ink
  ctx.fillRect(x - s * 0.05, y - s * 0.2, s * 0.1, s * 0.4)
  ctx.fillRect(x - s * 0.05, y + s * 0.28, s * 0.1, s * 0.1)
  ctx.restore()
}

function drawUyari(ctx: SKRSContext2D, f: AsayisFrame, lk: Look) {
  const { t } = f
  backdrop(ctx, f, lk.bg, 0.96)
  const ok = outK(f)
  const s = f.facts?.scam
  // turuncu bant (tek satır)
  const bk = span(t, 0.2, 0.55) * ok
  if (bk > 0) {
    ctx.save()
    ctx.globalAlpha *= ok
    const y = SAFE.top + 20
    ctx.fillStyle = lk.accent
    ctx.fillRect(-(1 - bk) * REEL_W, y, REEL_W, 96)
    ctx.globalAlpha *= bk
    warnIcon(ctx, TX + 26, y + 48, 46, '#fff', lk.accent)
    const text = up(f.category)
    const { size } = fitLines(ctx, text, (z) => `${z}px ${FONT_XB}`, [48, 44, 40, 36, 32], TW - 50, 1)
    ctx.font = `${size}px ${FONT_XB}`
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, TX + 74, y + 50)
    ctx.restore()
  }
  let y = headlineBlock(ctx, f.headline, SAFE.top + 160, (z) => `${z}px ${FONT_XB}`, [66, 60, 54], lk.ink, 3, span(t, 0.4, 0.75) * ok)
  y += 40
  // örnek mesaj balonu
  if (s?.message) {
    const mk = span(t, 0.8, 1.1) * ok
    ctx.save()
    const { size, lines } = fitLines(ctx, s.message, (z) => `${z}px ${FONT_MD}`, [34, 31, 28], TW - 40, 2)
    const lh = Math.round(size * 1.25)
    const h = 76 + lines.length * lh
    ctx.globalAlpha *= mk
    ctx.fillStyle = 'rgba(242,107,29,0.1)'
    roundRectPath(ctx, TX, y, TW + 20, h, 20)
    ctx.fill()
    ctx.strokeStyle = lk.accent
    ctx.lineWidth = 2.5
    ctx.stroke()
    ctx.textBaseline = 'top'
    ctx.font = `24px ${FONT_XB}`
    ctx.fillStyle = lk.accent
    ctx.fillText(/SMS|KARGO/.test(s.kind) ? 'SMS · bilinmeyen numara' : 'Örnek mesaj', TX + 24, y + 20)
    ctx.font = `${size}px ${FONT_MD}`
    ctx.fillStyle = '#EDE6DC'
    lines.forEach((l, i) => ctx.fillText(l, TX + 24, y + 58 + i * lh))
    ctx.restore()
    y += h + 44
  }
  // korunma maddeleri
  const tips = s?.tips ?? []
  if (!tips.length) return
  ctx.save()
  ctx.globalAlpha *= ok * span(t, 1, 1.3)
  label(ctx, 'ÖNERİLER', TX, y, lk.accent2, 32, 2)
  ctx.restore()
  y += 68
  const gap = Math.min(80, (CONTENT_END - y) / tips.length)
  tips.forEach((tip, i) => {
    const r0 = revealAt(f, i + 1, tips.length + 1, 1.2)
    const k = span(t, r0, r0 + 0.3) * ok
    if (k <= 0) return
    const yy = y + i * gap
    ctx.save()
    ctx.globalAlpha *= k
    ctx.translate((1 - k) * 40, 0)
    ctx.fillStyle = lk.accent
    ctx.beginPath()
    ctx.arc(TX + 26, yy + 26, 26, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.font = `30px ${FONT_BLACK}`
    ctx.textBaseline = 'middle'
    const n = String(i + 1)
    ctx.fillText(n, TX + 26 - ctx.measureText(n).width / 2, yy + 28)
    const { size } = fitLines(ctx, tip, (z) => `${z}px ${FONT_XB}`, [38, 34, 30], TW - 70, 1)
    ctx.font = `${size}px ${FONT_XB}`
    ctx.fillText(tip, TX + 74, yy + 28)
    ctx.restore()
  })
}

export function asayisChunking(s: AsayisStyle): [number, number] {
  switch (s) {
    case 'olay_akisi':
    case 'uyari':
      return [5, 36]
    default:
      return [6, 40]
  }
}

/** Başlık bütün konuşma boyunca kalır (yapılandırılmış panolar). */
export const asayisHeadStays = (_s: AsayisStyle) => true
/** Konuşma bitince pano kalkar; haberin kendi videosu (varsa sesiyle) görünür. */
export const asayisKeepsBackdrop = (_s: AsayisStyle) => false

export function drawAsayisStyle(ctx: SKRSContext2D, f: AsayisFrame): void {
  const lk = LOOK[f.style]
  switch (f.style) {
    case 'olay_yeri':
      drawOlayYeri(ctx, f, lk)
      break
    case 'olay_akisi':
      drawOlayAkisi(ctx, f, lk)
      break
    case 'olay_haritasi':
      drawOlayHaritasi(ctx, f, lk)
      break
    case 'operasyon':
      drawOperasyon(ctx, f, lk)
      break
    case 'mahkeme':
      drawMahkeme(ctx, f, lk)
      break
    case 'uyari':
      drawUyari(ctx, f, lk)
      break
  }
  presenter(ctx, f, lk)
  karaoke(ctx, f, lk)
}
