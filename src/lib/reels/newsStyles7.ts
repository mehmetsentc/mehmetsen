/**
 * DÜNYA TASARIMLARI (Aralık 2026) — altı tarz; her birinde kendi sesi, spiker kartı ve karaoke altyazı
 * (ortak parçalar newsStyles5'ten). NaHaber kimliği; başka kanalın görünümü yok.
 *  • KÜRE              — dönen dünya, olay yerine düşen iğne, ülke + şehir, İstanbul'a uzaklık
 *  • CANLI BAĞLANTI    — tam ekran görüntü, «canlı bağlantı», şehir, yerel saat ve Türkiye saati
 *  • ZİRVE             — altın çizgili görüntü şeridi, iki ülke karşılıklı, yer · tarih
 *  • NELER BİLİYORUZ   — açık zemin, köşeleri yuvarlak görüntü, numaralı üç madde
 *  • TÜRKİYE'YE ETKİSİ — dünyadaki gelişme, altında kırmızı kenarlı «Türkiye'ye etkisi» kartı
 *  • KRİZ MASASI       — yeşil tonlu görüntü üstünde dönen radar, bölge, gerilim göstergesi
 * Çipler haber metninden çıkar (dunyaFacts); metinde olmayan çip çizilmez. Saf çizim (I/O yok).
 */
import type { SKRSContext2D } from '@napi-rs/canvas'
import { FONT_BLACK, FONT_MD, FONT_XB, SAFE, roundRectPath, span } from './reelTheme'
import { REEL_H, REEL_W } from './timeline'
import { fitLines, up } from './newsStyles'
import type { CatFrame } from './newsStyles3'
import { CONTENT_END, headlineBlock, karaoke, label, outK, presenter, type Look } from './newsStyles5'
import { TENSION_LABEL, formatKm, type DunyaFacts } from './dunyaFacts'

export const DUNYA_STYLES = ['kure', 'canli_baglanti', 'zirve', 'neler_biliyoruz', 'turkiye_etkisi', 'kriz_masasi'] as const
export type DunyaStyle = (typeof DUNYA_STYLES)[number]
export const isDunyaStyle = (v: unknown): v is DunyaStyle => typeof v === 'string' && (DUNYA_STYLES as readonly string[]).includes(v)

/** Görüntünün oturduğu bölgeler (tam genişlik; kenarları tarz boyar). */
export const DUNYA_BOX: Record<DunyaStyle, { top: number; h: number }> = {
  kure: { top: 0, h: 820 },
  canli_baglanti: { top: 0, h: REEL_H },
  zirve: { top: 330, h: 440 },
  neler_biliyoruz: { top: 330, h: 300 },
  turkiye_etkisi: { top: 330, h: 360 },
  kriz_masasi: { top: 0, h: 900 },
}

const TX = SAFE.x
const TW = REEL_W - SAFE.x - SAFE.right
const LIGHT = '#F3EEE4'

const LOOK: Record<DunyaStyle, Look> = {
  kure: { bg: '#06142B', accent: '#38BDF8', accent2: '#38BDF8', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'ciddi', subBox: false },
  canli_baglanti: { bg: '#000000', accent: '#EF4444', accent2: '#F87171', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'canlı', subBox: false },
  zirve: { bg: '#0E1726', accent: '#C9A227', accent2: '#E5C24A', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'resmi', subBox: false },
  neler_biliyoruz: { bg: LIGHT, accent: '#0F766E', accent2: '#0F766E', ink: '#111111', sub: '#111111', tone: 'açıklayıcı', subBox: true },
  turkiye_etkisi: { bg: '#0B1220', accent: '#60A5FA', accent2: '#60A5FA', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'net', subBox: false },
  kriz_masasi: { bg: '#041A12', accent: '#F59E0B', accent2: '#FBBF24', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'ağır', subBox: false },
}

export type DunyaFrame = CatFrame & { style: DunyaStyle; dunya?: DunyaFacts | null }

const fadeIn = (f: CatFrame) => span(f.t, 0.05, 0.45)

function pill(ctx: SKRSContext2D, text: string, x: number, y: number, o: { bg?: string; stroke?: string; fg: string; size?: number; r?: number; font?: string }): number {
  const size = o.size ?? 32
  ctx.font = `${size}px ${o.font ?? FONT_XB}`
  const w = ctx.measureText(text).width + size * 1.3
  const h = Math.round(size * 1.75)
  roundRectPath(ctx, x, y, w, h, o.r ?? h / 2)
  if (o.bg) {
    ctx.fillStyle = o.bg
    ctx.fill()
  }
  if (o.stroke) {
    ctx.strokeStyle = o.stroke
    ctx.lineWidth = 3
    ctx.stroke()
  }
  ctx.fillStyle = o.fg
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + size * 0.65, y + h / 2 + 1)
  return w
}

/** Kutunun dışını zemin rengiyle boyar (köşe yarıçapı r); görüntü kutunun içinde kalır. */
function paintOutside(ctx: SKRSContext2D, color: string, x: number, y: number, w: number, h: number, r: number) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, REEL_W, REEL_H)
  ctx.moveTo(x + r, y)
  ctx.arcTo(x, y, x, y + r, r)
  ctx.lineTo(x, y + h - r)
  ctx.arcTo(x, y + h, x + r, y + h, r)
  ctx.lineTo(x + w - r, y + h)
  ctx.arcTo(x + w, y + h, x + w, y + h - r, r)
  ctx.lineTo(x + w, y + r)
  ctx.arcTo(x + w, y, x + w - r, y, r)
  ctx.closePath()
  ctx.clip('evenodd')
  ctx.fillStyle = color
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.restore()
}

function textLine(ctx: SKRSContext2D, text: string, x: number, y: number, font: string, color: string) {
  ctx.font = font
  ctx.fillStyle = color
  ctx.textBaseline = 'top'
  ctx.fillText(text, x, y)
}

// ── KÜRE ────────────────────────────────────────────────────────────────────
const GLOBE = { x: 790, y: 560, r: 170 }

function globe(ctx: SKRSContext2D, t: number, k: number) {
  const { x, y, r } = GLOBE
  ctx.save()
  ctx.globalAlpha *= k
  ctx.translate(x, y)
  ctx.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k)
  ctx.shadowColor = 'rgba(56,189,248,0.45)'
  ctx.shadowBlur = 70
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.4, 10, 0, 0, r)
  g.addColorStop(0, '#1e5a8a')
  g.addColorStop(0.55, '#0b2a4a')
  g.addColorStop(1, '#06142B')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.shadowBlur = 0
  ctx.strokeStyle = 'rgba(56,189,248,0.55)'
  ctx.lineWidth = 4
  ctx.stroke()
  ctx.save()
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.clip()
  ctx.lineWidth = 2
  ctx.strokeStyle = 'rgba(56,189,248,0.3)'
  for (const ly of [-0.66, -0.33, 0, 0.33, 0.66]) {
    const w = Math.sqrt(1 - ly * ly) * r
    ctx.beginPath()
    ctx.ellipse(0, ly * r, w, w * 0.08, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  // dönen boylamlar
  for (let i = 0; i < 6; i++) {
    const ph = (t * 0.35 + i / 6) % 1
    const rx = Math.abs(Math.cos(ph * Math.PI)) * r
    ctx.beginPath()
    ctx.ellipse(0, 0, Math.max(1, rx), r, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
  ctx.restore()
}

function drawKure(ctx: SKRSContext2D, f: DunyaFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const d = f.dunya
  const B = DUNYA_BOX.kure
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  const g = ctx.createLinearGradient(0, 0, 0, B.h + 10)
  g.addColorStop(0, 'rgba(6,20,43,0.6)')
  g.addColorStop(0.3, 'rgba(6,20,43,0.2)')
  g.addColorStop(0.6, 'rgba(6,20,43,0.35)')
  g.addColorStop(0.98, lk.bg)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, REEL_W, B.h + 10)
  ctx.fillStyle = lk.bg
  ctx.fillRect(0, B.h + 8, REEL_W, REEL_H - B.h)
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= ok * span(t, 0.2, 0.5)
  label(ctx, up(f.category), TX, SAFE.top + 44, lk.accent, 32, 4)
  ctx.restore()
  globe(ctx, t, span(t, 0.3, 0.9) * ok)
  // iğne
  const pk = span(t, 1, 1.4) * ok
  if (pk > 0 && d?.place) {
    const px = GLOBE.x - 20
    const py = GLOBE.y - 60 - (1 - pk) * 120
    ctx.save()
    ctx.globalAlpha *= pk
    const ph = ((t - 1.4) % 1.6) / 1.6
    if (t > 1.4) {
      ctx.strokeStyle = `rgba(244,63,94,${1 - ph})`
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.arc(px, GLOBE.y - 60 + 26, 12 + ph * 60, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.fillStyle = '#F43F5E'
    ctx.shadowColor = '#F43F5E'
    ctx.shadowBlur = 20
    ctx.beginPath()
    ctx.arc(px, py, 22, Math.PI, 0)
    ctx.lineTo(px, py + 38)
    ctx.closePath()
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(px, py, 8, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  let y = 690
  if (d?.place) {
    const wk = span(t, 1.1, 1.45) * ok
    ctx.save()
    ctx.globalAlpha *= wk
    ctx.translate(-(1 - wk) * 60, 0)
    const { size, lines } = fitLines(ctx, d.place.upper, (s) => `${s}px ${FONT_BLACK}`, [96, 84, 72, 60], 560, 1)
    textLine(ctx, lines[0]!, TX, y, `${size}px ${FONT_BLACK}`, '#fff')
    y += Math.round(size * 1.08)
    if (d.place.city) {
      textLine(ctx, d.place.city, TX, y, `40px ${FONT_XB}`, '#7DD3FC')
      y += 52
    }
    ctx.restore()
    if (d.distance) {
      const dk = span(t, 1.3, 1.65) * ok
      ctx.save()
      ctx.globalAlpha *= dk
      ctx.strokeStyle = '#7DD3FC'
      ctx.lineWidth = 4
      ctx.setLineDash([10, 9])
      ctx.beginPath()
      ctx.moveTo(TX + 6, y + 44)
      ctx.quadraticCurveTo(TX + 100, y - 10 + 10 * (1 - dk), TX + 200, y + 30)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.arc(TX + 6, y + 44, 7, 0, Math.PI * 2)
      ctx.fill()
      textLine(ctx, `İstanbul – ${d.distance.to} ${formatKm(d.distance.km)} km`, TX + 222, y + 14, `32px ${FONT_XB}`, '#BAE6FD')
      ctx.restore()
      y += 80
    }
  }
  headlineBlock(ctx, f.headline, Math.max(y + 16, 940), (s) => `${s}px ${FONT_XB}`, [64, 58, 52], lk.ink, 2, span(t, 1.4, 1.75) * ok)
}

// ── CANLI BAĞLANTI ──────────────────────────────────────────────────────────
function clock(ctx: SKRSContext2D, cx: number, cy: number, t: number, hm: string) {
  const [h, m] = hm.split('.').map(Number)
  ctx.save()
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(cx, cy, 26, 0, Math.PI * 2)
  ctx.stroke()
  const hand = (a: number, len: number, w: number, c: string) => {
    ctx.strokeStyle = c
    ctx.lineWidth = w
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + Math.sin(a) * len, cy - Math.cos(a) * len)
    ctx.stroke()
  }
  hand((((h ?? 0) % 12) + (m ?? 0) / 60) * (Math.PI / 6), 13, 5, '#fff')
  hand(((m ?? 0) / 60) * Math.PI * 2, 19, 4, '#fff')
  hand(t * 1.2, 20, 2, '#EF4444')
  ctx.restore()
}

function drawCanli(ctx: SKRSContext2D, f: DunyaFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const d = f.dunya
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  const g = ctx.createLinearGradient(0, 0, 0, REEL_H)
  g.addColorStop(0, 'rgba(0,0,0,0.5)')
  g.addColorStop(0.2, 'rgba(0,0,0,0)')
  g.addColorStop(0.36, 'rgba(0,0,0,0.1)')
  g.addColorStop(0.55, 'rgba(0,0,0,0.85)')
  g.addColorStop(0.75, '#000')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.restore()
  // canlı çipi + sinyal
  const lk0 = span(t, 0.2, 0.5) * ok
  ctx.save()
  ctx.globalAlpha *= lk0
  ctx.font = `32px ${FONT_BLACK}`
  const w = ctx.measureText('CANLI BAĞLANTI').width + 86
  ctx.fillStyle = lk.accent
  roundRectPath(ctx, TX, SAFE.top + 26, w, 56, 10)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'middle'
  ctx.fillText('CANLI BAĞLANTI', TX + 62, SAFE.top + 26 + 29)
  ctx.globalAlpha *= 0.4 + 0.6 * Math.abs(Math.sin(t * 3))
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(TX + 32, SAFE.top + 26 + 28, 10, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= lk0
  ctx.fillStyle = '#fff'
  for (let i = 0; i < 4; i++) {
    ctx.globalAlpha = lk0 * (Math.sin(t * 4 - i * 0.6) > -0.6 ? 1 : 0.3)
    const h = 14 + i * 11
    roundRectPath(ctx, TX + w + 20 + i * 16, SAFE.top + 26 + 50 - h, 10, h, 2)
    ctx.fill()
  }
  ctx.restore()
  let y = 760
  if (d?.place) {
    const ck = span(t, 0.6, 0.95) * ok
    ctx.save()
    ctx.globalAlpha *= ck
    ctx.translate(-(1 - ck) * 60, 0)
    ctx.font = `46px ${FONT_BLACK}`
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'top'
    const name = up(d.place.city ?? d.place.capital)
    let x = TX
    for (const ch of name) {
      ctx.fillText(ch, x, y)
      x += ctx.measureText(ch).width + 6
    }
    textLine(ctx, d.place.upper, TX, y + 58, `30px ${FONT_XB}`, '#FCA5A5')
    ctx.restore()
    y += 120
    if (d.localTime) {
      const tk = span(t, 0.9, 1.25) * ok
      ctx.save()
      ctx.globalAlpha *= tk
      let x = TX
      const card = (lbl: string, hm: string) => {
        ctx.font = `44px ${FONT_BLACK}`
        const cw = Math.max(ctx.measureText(hm).width, 120) + 120
        ctx.fillStyle = 'rgba(255,255,255,0.08)'
        roundRectPath(ctx, x, y + (1 - tk) * 30, cw, 96, 16)
        ctx.fill()
        ctx.strokeStyle = 'rgba(255,255,255,0.15)'
        ctx.lineWidth = 2
        ctx.stroke()
        clock(ctx, x + 46, y + 48 + (1 - tk) * 30, t, hm)
        textLine(ctx, lbl, x + 90, y + 12 + (1 - tk) * 30, `22px ${FONT_XB}`, 'rgba(255,255,255,0.7)')
        textLine(ctx, hm, x + 90, y + 38 + (1 - tk) * 30, `44px ${FONT_BLACK}`, '#fff')
        x += cw + 20
      }
      card('Yerel saat', d.localTime)
      if (d.localTime !== d.trTime) card('Türkiye', d.trTime)
      ctx.restore()
      y += 130
    }
  }
  headlineBlock(ctx, f.headline, Math.max(y, 960), (s) => `${s}px ${FONT_XB}`, [62, 56, 50], lk.ink, 3, span(t, 1.1, 1.45) * ok)
}

// ── ZİRVE ───────────────────────────────────────────────────────────────────
function drawZirve(ctx: SKRSContext2D, f: DunyaFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const d = f.dunya
  const B = DUNYA_BOX.zirve
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  ctx.beginPath()
  ctx.rect(0, 0, REEL_W, REEL_H)
  ctx.rect(0, B.top, REEL_W, B.h)
  ctx.clip('evenodd')
  const g = ctx.createLinearGradient(0, 0, 0, REEL_H)
  g.addColorStop(0, lk.bg)
  g.addColorStop(1, '#0a1020')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  ctx.fillStyle = lk.accent
  const lw = REEL_W * span(t, 0.2, 0.8)
  ctx.fillRect((REEL_W - lw) / 2, B.top - 4, lw, 4)
  ctx.fillRect((REEL_W - lw) / 2, B.top + B.h, lw, 4)
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= ok * span(t, 0.2, 0.5)
  const parts = [d?.meetKind ?? 'DİPLOMASİ', d?.meetPlace ? up(d.meetPlace) : null, d?.dateLabel ? up(d.dateLabel) : null].filter(Boolean)
  label(ctx, parts.join(' · '), TX, SAFE.top + 44, lk.accent, 32, 4)
  ctx.restore()
  let y = 810
  if (d?.sides) {
    const pk = span(t, 0.6, 1) * ok
    const pw = 330
    const ph = 92
    ctx.save()
    ctx.globalAlpha *= pk
    const plate = (text: string, x: number) => {
      ctx.fillStyle = 'rgba(201,162,39,0.08)'
      roundRectPath(ctx, x, y, pw, ph, 14)
      ctx.fill()
      ctx.strokeStyle = lk.accent
      ctx.lineWidth = 3
      ctx.stroke()
      const { size, lines } = fitLines(ctx, text, (s) => `${s}px ${FONT_BLACK}`, [42, 36, 30, 26], pw - 30, 1)
      ctx.font = `${size}px ${FONT_BLACK}`
      ctx.fillStyle = '#fff'
      ctx.textBaseline = 'middle'
      ctx.fillText(lines[0]!, x + pw / 2 - ctx.measureText(lines[0]!).width / 2, y + ph / 2 + 2)
    }
    plate(d.sides[0], TX - (1 - pk) * 80)
    plate(d.sides[1], REEL_W - TX - pw + (1 - pk) * 80)
    const mk = span(t, 1, 1.3) * ok
    ctx.globalAlpha = mk
    const x0 = TX + pw + 12
    const x1 = REEL_W - TX - pw - 12
    const lg = ctx.createLinearGradient(x0, 0, x1, 0)
    lg.addColorStop(0, lk.accent)
    lg.addColorStop(0.5, '#F5E6A8')
    lg.addColorStop(1, lk.accent)
    ctx.fillStyle = lg
    ctx.fillRect(x0, y + ph / 2 - 2, x1 - x0, 4)
    ctx.fillStyle = lk.accent
    ctx.beginPath()
    ctx.arc((x0 + x1) / 2, y + ph / 2, 26, 0, Math.PI * 2)
    ctx.fill()
    // iki yönlü ok (yazı tipinde ⇄ yok; çizilir)
    const cx = (x0 + x1) / 2
    const cy = y + ph / 2
    ctx.strokeStyle = '#111'
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(cx - 13, cy - 6)
    ctx.lineTo(cx + 13, cy - 6)
    ctx.moveTo(cx + 6, cy - 13)
    ctx.lineTo(cx + 13, cy - 6)
    ctx.lineTo(cx + 6, cy + 1)
    ctx.moveTo(cx + 13, cy + 7)
    ctx.lineTo(cx - 13, cy + 7)
    ctx.moveTo(cx - 6, cy)
    ctx.lineTo(cx - 13, cy + 7)
    ctx.lineTo(cx - 6, cy + 14)
    ctx.stroke()
    ctx.restore()
    y += ph + 44
  }
  headlineBlock(ctx, f.headline, y, (s) => `${s}px ${FONT_XB}`, [64, 58, 52], lk.ink, 3, span(t, 1.2, 1.55) * ok)
}

// ── NELER BİLİYORUZ ─────────────────────────────────────────────────────────
function drawNeler(ctx: SKRSContext2D, f: DunyaFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const d = f.dunya
  const B = DUNYA_BOX.neler_biliyoruz
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  paintOutside(ctx, lk.bg, TX, B.top, TW + 92, B.h, 24)
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= ok * span(t, 0.2, 0.5)
  label(ctx, up(f.category), TX, SAFE.top + 44, lk.accent, 32, 4)
  ctx.restore()
  let y = headlineBlock(ctx, f.headline, B.top + B.h + 30, (s) => `${s}px ${FONT_XB}`, [58, 52, 46], lk.ink, 2, span(t, 0.5, 0.85) * ok) + 30
  const pts = d?.points ?? []
  pts.forEach((p, i) => {
    if (y > CONTENT_END - 60) return
    const k = span(t, 1 + i * 0.4, 1.35 + i * 0.4) * ok
    if (k <= 0) return
    const { size, lines } = fitLines(ctx, p, (s) => `${s}px ${FONT_XB}`, [38, 34, 30], TW - 70, 2)
    const lh = Math.round(size * 1.18)
    const h = Math.max(68, lines.length * lh)
    ctx.save()
    ctx.globalAlpha *= k
    ctx.translate(-(1 - k) * 60, 0)
    ctx.fillStyle = lk.accent
    ctx.beginPath()
    ctx.arc(TX + 34, y + h / 2, 34, 0, Math.PI * 2)
    ctx.fill()
    ctx.font = `36px ${FONT_BLACK}`
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'middle'
    const n = String(i + 1)
    ctx.fillText(n, TX + 34 - ctx.measureText(n).width / 2, y + h / 2 + 2)
    ctx.font = `${size}px ${FONT_XB}`
    ctx.fillStyle = '#222'
    ctx.textBaseline = 'top'
    const ty = y + (h - lines.length * lh) / 2
    lines.forEach((l, li) => ctx.fillText(l, TX + 90, ty + li * lh))
    ctx.restore()
    y += h + 20
  })
}

// ── TÜRKİYE'YE ETKİSİ ───────────────────────────────────────────────────────
function drawTurkiye(ctx: SKRSContext2D, f: DunyaFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const d = f.dunya
  const B = DUNYA_BOX.turkiye_etkisi
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  paintOutside(ctx, lk.bg, TX, B.top, TW + 92, B.h, 20)
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= ok * span(t, 0.2, 0.5)
  label(ctx, up(f.category), TX, SAFE.top + 44, lk.accent, 32, 4)
  ctx.restore()
  let y = headlineBlock(ctx, f.headline, B.top + B.h + 30, (s) => `${s}px ${FONT_XB}`, [56, 50, 46], lk.ink, 2, span(t, 0.5, 0.85) * ok) + 30
  const imp = d?.turkeyImpact
  if (!imp) return
  const ak = span(t, 1.1, 1.4) * ok
  ctx.save()
  ctx.globalAlpha *= ak
  ctx.fillStyle = '#E30A17'
  ctx.beginPath()
  ctx.arc(TX + 32, y + 32, 32 * (0.6 + 0.4 * ak), 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 5
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(TX + 32, y + 16)
  ctx.lineTo(TX + 32, y + 46)
  ctx.moveTo(TX + 20, y + 35)
  ctx.lineTo(TX + 32, y + 47)
  ctx.lineTo(TX + 44, y + 35)
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.13)'
  ctx.fillRect(TX + 84, y + 31, (TW + 8 - 84) * ak, 2)
  ctx.restore()
  y += 90
  const ck = span(t, 1.3, 1.65) * ok
  if (ck <= 0) return
  const room = CONTENT_END - y - 40 - 34 - 10
  const { size, lines } = fitLines(ctx, imp, (s) => `${s}px ${FONT_XB}`, [42, 38, 34, 30], TW - 60, Math.max(1, Math.min(3, Math.floor(room / 46))))
  const lh = Math.round(size * 1.2)
  const h = 24 + 34 + 12 + lines.length * lh + 24
  ctx.save()
  ctx.globalAlpha *= ck
  const yy = y + (1 - ck) * 30
  ctx.fillStyle = '#1A0B0E'
  roundRectPath(ctx, TX, yy, TW + 92, h, 12)
  ctx.fill()
  ctx.fillStyle = '#E30A17'
  ctx.fillRect(TX, yy, 10, h)
  label(ctx, "TÜRKİYE'YE ETKİSİ", TX + 40, yy + 24, '#FF6B73', 28, 4)
  ctx.font = `${size}px ${FONT_XB}`
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'top'
  lines.forEach((l, i) => ctx.fillText(l, TX + 40, yy + 24 + 34 + 12 + i * lh))
  ctx.restore()
}

// ── KRİZ MASASI ─────────────────────────────────────────────────────────────
const RADAR = { x: REEL_W / 2, y: 560, r: 300 }

function drawKriz(ctx: SKRSContext2D, f: DunyaFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const d = f.dunya
  const B = DUNYA_BOX.kriz_masasi
  const a0 = fadeIn(f)
  ctx.save()
  ctx.globalAlpha *= a0
  // görüntüyü yeşile boğ (renk: 'color' karışımı tek renk yapar)
  ctx.globalCompositeOperation = 'color'
  ctx.fillStyle = '#0f3d2a'
  ctx.fillRect(0, 0, REEL_W, B.h)
  ctx.globalCompositeOperation = 'source-over'
  const g = ctx.createLinearGradient(0, 0, 0, B.h + 10)
  g.addColorStop(0, 'rgba(4,26,18,0.65)')
  g.addColorStop(0.4, 'rgba(10,61,38,0.35)')
  g.addColorStop(0.98, lk.bg)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, REEL_W, B.h + 10)
  ctx.fillStyle = lk.bg
  ctx.fillRect(0, B.h + 8, REEL_W, REEL_H - B.h)
  ctx.restore()
  // radar
  const rk = span(t, 0.3, 0.9) * ok
  if (rk > 0) {
    const { x, y, r } = RADAR
    ctx.save()
    ctx.globalAlpha *= rk
    ctx.strokeStyle = 'rgba(34,197,94,0.5)'
    ctx.lineWidth = 3
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath()
      ctx.arc(x, y, (r * i) / 3, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.moveTo(x - r, y)
    ctx.lineTo(x + r, y)
    ctx.moveTo(x, y - r)
    ctx.lineTo(x, y + r)
    ctx.stroke()
    const a = t * 2.1
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.clip()
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = `rgba(34,197,94,${0.32 * (1 - i / 24)})`
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.arc(x, y, r, a - (i + 1) * 0.05, a - i * 0.05)
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()
    // işaretler
    const blips: Array<[number, number]> = [[0.35, -0.38], [-0.4, 0.3]]
    blips.forEach(([bx, by], i) => {
      const k = Math.abs(Math.sin(t * 2.4 + i * 1.7))
      ctx.save()
      ctx.globalAlpha *= rk * (0.35 + 0.65 * k)
      ctx.fillStyle = lk.accent
      ctx.shadowColor = lk.accent
      ctx.shadowBlur = 24
      ctx.beginPath()
      ctx.arc(x + bx * r, y + by * r, 12, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    })
  }
  ctx.save()
  ctx.globalAlpha *= ok * span(t, 0.2, 0.5)
  ctx.fillStyle = 'rgba(4,26,18,0.75)'
  roundRectPath(ctx, TX - 16, SAFE.top + 24, 380, 66, 12)
  ctx.fill()
  ctx.globalAlpha *= 0.35 + 0.65 * Math.abs(Math.sin(t * 4))
  ctx.fillStyle = '#EF4444'
  ctx.beginPath()
  ctx.arc(TX + 6, SAFE.top + 57, 10, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= ok * span(t, 0.2, 0.5)
  label(ctx, up(f.category), TX + 32, SAFE.top + 44, '#4ADE80', 32, 4)
  ctx.restore()
  let y = 800
  if (d?.region) {
    const k = span(t, 0.8, 1.15) * ok
    ctx.save()
    ctx.globalAlpha *= k
    ctx.translate(-(1 - k) * 60, 0)
    label(ctx, up(d.region), TX, y, '#FCD34D', 42, 6)
    ctx.restore()
    y += 70
  }
  if (d) {
    const k = span(t, 1, 1.35) * ok
    ctx.save()
    ctx.globalAlpha *= k
    textLine(ctx, 'GERİLİM', TX, y, `28px ${FONT_XB}`, '#86EFAC')
    ctx.font = `28px ${FONT_XB}`
    let x = TX + ctx.measureText('GERİLİM').width + 22
    for (let i = 1; i <= 5; i++) {
      const on = i <= d.tension && span(t, 1.05 + i * 0.12, 1.2 + i * 0.12) > 0.5
      ctx.fillStyle = on ? (i >= 4 ? '#EF4444' : lk.accent) : 'rgba(255,255,255,0.1)'
      roundRectPath(ctx, x, y + 4, 64, 22, 4)
      ctx.fill()
      x += 76
    }
    textLine(ctx, TENSION_LABEL[d.tension], x + 6, y, `30px ${FONT_BLACK}`, d.tension >= 4 ? '#F87171' : lk.accent)
    ctx.restore()
    y += 70
  }
  headlineBlock(ctx, f.headline, Math.max(y, 940), (s) => `${s}px ${FONT_XB}`, [62, 56, 50], lk.ink, 2, span(t, 1.2, 1.55) * ok)
}

export function dunyaChunking(_s: DunyaStyle): [number, number] {
  return [5, 36]
}
export const dunyaHeadStays = (_s: DunyaStyle) => true
export const dunyaKeepsBackdrop = (_s: DunyaStyle) => false

export function drawDunyaStyle(ctx: SKRSContext2D, f: DunyaFrame): void {
  const lk = LOOK[f.style]
  switch (f.style) {
    case 'kure':
      drawKure(ctx, f, lk)
      break
    case 'canli_baglanti':
      drawCanli(ctx, f, lk)
      break
    case 'zirve':
      drawZirve(ctx, f, lk)
      break
    case 'neler_biliyoruz':
      drawNeler(ctx, f, lk)
      break
    case 'turkiye_etkisi':
      drawTurkiye(ctx, f, lk)
      break
    case 'kriz_masasi':
      drawKriz(ctx, f, lk)
      break
  }
  presenter(ctx, f, lk)
  karaoke(ctx, f, lk)
}
