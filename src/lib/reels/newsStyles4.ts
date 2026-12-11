/**
 * SPOR TASARIMLARI (Aralık 2026) — spor haberleri için üç hazır tarz (NaHaber kimliği; kulüp / lig logosu yok):
 *  • MAÇ SONUCU   — çim yeşili zemin, üstte büyük skor tabelası (ev sahibi | skor | konuk), görüntü beyaz
 *                   çerçeveli kartta, altında başlık; cümleler altta şeritte. Skor yoksa başlık tabelada.
 *  • FUTBOL ANALİZ — taktik tahtası: koyu yeşil zemin, tebeşir saha çizgileri, «ANALİZ» etiketi, görüntü hafif
 *                   eğik kartta, cümleler numaralı tebeşir maddeleri.
 *  • SPOR FLAŞ    — tam ekran görüntü, çapraz kayan yeşil-sarı şeritler, eğik iri başlık, nabız gibi «SPOR» etiketi;
 *                   son dakika enerjisi ama «SON DAKİKA» yazısı YOK.
 * Saf çizim (I/O yok).
 */
import type { SKRSContext2D } from '@napi-rs/canvas'
import { FONT_ANTON, FONT_MD, FONT_XB, SAFE, roundRectPath, span } from './reelTheme'
import { REEL_H, REEL_W } from './timeline'
import { chunkAt, fitLines, scrim, sensitivePill, shadowOff, shadowOn, up } from './newsStyles'
import type { CatFrame } from './newsStyles3'
import { parseScore } from './scoreParse'

export const SPORT_STYLES = ['mac_sonucu', 'futbol_analiz', 'spor_flas'] as const
export type SportStyle = (typeof SPORT_STYLES)[number]
export const isSportStyle = (v: unknown): v is SportStyle => typeof v === 'string' && (SPORT_STYLES as readonly string[]).includes(v)

/** Maç sonucu: görüntünün oturduğu çerçeveli kart (tabelanın altı). */
export const MAC_BOX = { x: 70, top: 640, w: REEL_W - 140, h: 560 } as const
/** Futbol analiz: «taktik» kartı. */
export const ANALIZ_BOX = { x: 96, top: 420, w: REEL_W - 192, h: 600 } as const

const TX = SAFE.x
const TW = REEL_W - SAFE.x - SAFE.right
const GREEN = '#0B7A3B'
const PITCH = '#0A3D22'
const PITCH_DEEP = '#062614'
const YELLOW = '#FFC400'
const CHALK = 'rgba(255,255,255,0.16)'

export { parseScore }

const outK = (f: CatFrame, d = 0.4) => 1 - span(f.t, f.textOut, f.textOut + d)

/** Ekranın tamamı eksi dikdörtgen (kutunun dışını boyamak için). */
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

/** Çim: koyu-açık yeşil şeritler. */
function grass(ctx: SKRSContext2D) {
  const g = ctx.createLinearGradient(0, 0, 0, REEL_H)
  g.addColorStop(0, PITCH)
  g.addColorStop(1, PITCH_DEEP)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.fillStyle = 'rgba(255,255,255,0.035)'
  for (let y = 0; y < REEL_H; y += 240) ctx.fillRect(0, y, REEL_W, 120)
}

/** Tebeşir saha çizgileri (orta çizgi, orta yuvarlak, ceza sahaları). */
function pitchLines(ctx: SKRSContext2D, a = 1) {
  ctx.save()
  ctx.globalAlpha *= a
  ctx.strokeStyle = CHALK
  ctx.lineWidth = 5
  const m = 50
  ctx.strokeRect(m, m, REEL_W - 2 * m, REEL_H - 2 * m)
  ctx.beginPath()
  ctx.moveTo(m, REEL_H / 2)
  ctx.lineTo(REEL_W - m, REEL_H / 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(REEL_W / 2, REEL_H / 2, 150, 0, Math.PI * 2)
  ctx.stroke()
  const bw = 560
  const bh = 260
  ctx.strokeRect((REEL_W - bw) / 2, m, bw, bh)
  ctx.strokeRect((REEL_W - bw) / 2, REEL_H - m - bh, bw, bh)
  ctx.restore()
}

function chipBox(ctx: SKRSContext2D, text: string, x: number, y: number, bg: string, fg: string, size = 30): number {
  ctx.font = `${size}px ${FONT_XB}`
  const w = ctx.measureText(text).width + size * 1.2
  const h = size * 1.75
  ctx.fillStyle = bg
  roundRectPath(ctx, x, y, w, h, 10)
  ctx.fill()
  ctx.fillStyle = fg
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + size * 0.6, y + h / 2 + 1)
  return w
}

function metaLine(f: CatFrame): string {
  return [f.place ? up(f.place) : null, f.dateLabel ? up(f.dateLabel) : null].filter(Boolean).join('  ·  ')
}

/** Alt şerit altyazı: koyu bantta beyaz yazı (2 satıra kadar). */
function bottomCaption(ctx: SKRSContext2D, f: CatFrame, accent: string) {
  const c = f.t >= f.headOut + 0.05 || f.t > 0.6 ? chunkAt(f.chunks, f.t) : null
  if (!c) return
  ctx.save()
  const { size, lines } = fitLines(ctx, c.text, (s) => `${s}px ${FONT_XB}`, [50, 46, 42], TW + 20, 2)
  const lh = Math.round(size * 1.22)
  const h = lines.length * lh + 34
  const y = SAFE.bottom - h
  ctx.globalAlpha *= span(f.t, c.start, c.start + 0.12) * outK(f)
  ctx.fillStyle = 'rgba(0,0,0,0.72)'
  roundRectPath(ctx, TX - 24, y, TW + 64, h, 14)
  ctx.fill()
  ctx.fillStyle = accent
  ctx.fillRect(TX - 24, y, 10, h)
  ctx.font = `${size}px ${FONT_XB}`
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'top'
  lines.forEach((l, i) => ctx.fillText(l, TX + 6, y + 17 + i * lh))
  ctx.restore()
}

// ── MAÇ SONUCU ──────────────────────────────────────────────────────────────
function drawMacSonucu(ctx: SKRSContext2D, f: CatFrame) {
  const { t } = f
  const B = MAC_BOX
  ctx.save()
  outsideRect(ctx, B.x, B.top, B.w, B.h)
  grass(ctx)
  pitchLines(ctx, 0.6)
  ctx.restore()
  // çerçeve
  ctx.save()
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 8
  ctx.strokeRect(B.x - 4, B.top - 4, B.w + 8, B.h + 8)
  ctx.fillStyle = YELLOW
  ctx.fillRect(B.x - 8, B.top + B.h + 4, 180, 10)
  ctx.restore()
  // üst satır: MAÇ SONUCU · yer · tarih
  const ck = span(t, 0.1, 0.4) * outK(f)
  if (ck > 0) {
    ctx.save()
    ctx.globalAlpha *= ck
    const w = chipBox(ctx, 'MAÇ SONUCU', TX, SAFE.top - 70, YELLOW, '#111', 30)
    const meta = metaLine(f)
    if (meta) {
      ctx.font = `28px ${FONT_XB}`
      ctx.fillStyle = 'rgba(255,255,255,0.85)'
      ctx.textBaseline = 'middle'
      ctx.fillText(meta, TX + w + 20, SAFE.top - 70 + 27)
    }
    ctx.restore()
  }
  // skor tabelası
  const score = parseScore(f.headline)
  const hk = span(t, 0.25, 0.6) * outK(f)
  const boardY = SAFE.top + 20
  const bw = REEL_W - 2 * 60
  if (hk > 0) {
    ctx.save()
    ctx.globalAlpha *= hk
    const pop = 0.92 + 0.08 * hk
    ctx.translate(REEL_W / 2, boardY + 125)
    ctx.scale(pop, pop)
    if (score) {
      ctx.fillStyle = 'rgba(5,15,10,0.95)'
      roundRectPath(ctx, -bw / 2, -125, bw, 250, 22)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'
      ctx.lineWidth = 4
      ctx.stroke()
      // skor kutusu
      ctx.fillStyle = YELLOW
      roundRectPath(ctx, -130, -100, 260, 200, 18)
      ctx.fill()
      ctx.fillStyle = '#111'
      ctx.font = `150px ${FONT_ANTON}`
      ctx.textBaseline = 'middle'
      // skor rakamları sırayla sayar gibi belirir
      const shown = `${t < 0.55 ? 0 : score.a}-${t < 0.75 ? 0 : score.b}`
      ctx.fillText(shown, -ctx.measureText(shown).width / 2, 8)
      ctx.fillStyle = '#fff'
      const team = (s: string | null, right: boolean) => {
        if (!s) return
        const { size, lines } = fitLines(ctx, up(s), (z) => `${z}px ${FONT_ANTON}`, [56, 48, 42, 36, 30], bw / 2 - 170, 2)
        ctx.font = `${size}px ${FONT_ANTON}`
        const lh = size * 1.05
        lines.forEach((l, i) => {
          const w = ctx.measureText(l).width
          const x = right ? bw / 2 - 28 - w : -bw / 2 + 28
          ctx.fillText(l, x, (i - (lines.length - 1) / 2) * lh + 4)
        })
      }
      team(score.home, false)
      team(score.away, true)
    }
    ctx.restore()
  }
  if (f.sensitive) sensitivePill(ctx, B.top + B.h + 24, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
  // başlık: kartın altında (skor yoksa tabela yerine üstte büyük)
  const ok = outK(f)
  if (ok > 0) {
    ctx.save()
    ctx.globalAlpha *= ok * span(t, 0.45, 0.85)
    shadowOn(ctx, 10, 0.5)
    const top = !score
    const { size, lines } = fitLines(ctx, up(f.headline), (s) => `${s}px ${FONT_ANTON}`, top ? [78, 70, 62, 56] : [62, 56, 50, 46], TW + 40, top ? 3 : 3)
    const lh = Math.round(size * 1.08)
    ctx.font = `${size}px ${FONT_ANTON}`
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'top'
    const y0 = top ? boardY + 10 : B.top + B.h + 40
    lines.forEach((l, i) => ctx.fillText(l, TX, y0 + i * lh))
    shadowOff(ctx)
    ctx.restore()
  }
  bottomCaption(ctx, f, YELLOW)
}

// ── FUTBOL ANALİZ ───────────────────────────────────────────────────────────
function drawFutbolAnaliz(ctx: SKRSContext2D, f: CatFrame) {
  const { t } = f
  const B = ANALIZ_BOX
  ctx.save()
  outsideRect(ctx, B.x, B.top, B.w, B.h)
  grass(ctx)
  pitchLines(ctx, 1)
  // tebeşir oklar ve çarpılar (taktik tahtası)
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'
  ctx.lineWidth = 6
  ctx.lineCap = 'round'
  const draw = span(t, 0.3, 1.6)
  const arrow = (x0: number, y0: number, x1: number, y1: number, k: number) => {
    if (k <= 0) return
    const x = x0 + (x1 - x0) * k
    const y = y0 + (y1 - y0) * k
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.quadraticCurveTo((x0 + x) / 2 + 40, (y0 + y) / 2 - 60, x, y)
    ctx.stroke()
    if (k > 0.95) {
      const a = Math.atan2(y1 - y0, x1 - x0)
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x1 - 26 * Math.cos(a - 0.5), y1 - 26 * Math.sin(a - 0.5))
      ctx.moveTo(x1, y1)
      ctx.lineTo(x1 - 26 * Math.cos(a + 0.5), y1 - 26 * Math.sin(a + 0.5))
      ctx.stroke()
    }
  }
  // altyazı bölgesinin (≈1080–1300) altında kalır; yazının üstünden geçmez
  arrow(170, 1500, 520, 1420, draw)
  arrow(860, 1560, 640, 1440, span(t, 0.9, 2.1))
  for (const [x, y] of [[230, 1580], [820, 1480]] as const) {
    ctx.beginPath()
    ctx.moveTo(x - 18, y - 18)
    ctx.lineTo(x + 18, y + 18)
    ctx.moveTo(x + 18, y - 18)
    ctx.lineTo(x - 18, y + 18)
    ctx.stroke()
  }
  ctx.restore()
  // kart çerçevesi (beyaz kenar + gölge)
  ctx.save()
  shadowOn(ctx, 30, 0.55)
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 10
  ctx.strokeRect(B.x - 5, B.top - 5, B.w + 10, B.h + 10)
  shadowOff(ctx)
  ctx.restore()
  // ANALİZ etiketi + yer/tarih
  const ck = span(t, 0.1, 0.4) * outK(f)
  if (ck > 0) {
    ctx.save()
    ctx.globalAlpha *= ck
    const w = chipBox(ctx, 'ANALİZ', TX, SAFE.top - 70, '#fff', PITCH, 32)
    ctx.font = `28px ${FONT_XB}`
    ctx.fillStyle = YELLOW
    ctx.textBaseline = 'middle'
    ctx.fillText(up(f.category || 'FUTBOL'), TX + w + 20, SAFE.top - 70 + 28)
    ctx.restore()
  }
  if (f.sensitive) sensitivePill(ctx, B.top + B.h + 24, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
  // başlık: kartın üstünde, iki satır
  const ok = outK(f)
  if (ok > 0) {
    ctx.save()
    ctx.globalAlpha *= ok * span(t, 0.3, 0.7)
    const { size, lines } = fitLines(ctx, f.headline, (s) => `${s}px ${FONT_XB}`, [52, 48, 44, 40], TW + 60, 2)
    const lh = Math.round(size * 1.15)
    ctx.font = `${size}px ${FONT_XB}`
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'bottom'
    lines.forEach((l, i) => ctx.fillText(l, TX, B.top - 28 - (lines.length - 1 - i) * lh))
    ctx.restore()
  }
  // cümleler: numaralı tebeşir maddeleri (kartın altında)
  const idx = f.chunks.findIndex((c) => f.t >= c.start && f.t < c.end + 0.05)
  const c = idx >= 0 && f.t > 0.6 ? f.chunks[idx]! : null
  if (c) {
    ctx.save()
    const { size, lines } = fitLines(ctx, c.text, (s) => `${s}px ${FONT_MD}`, [48, 44, 40], TW - 40, 3)
    const lh = Math.round(size * 1.24)
    const y = B.top + B.h + 70
    ctx.globalAlpha *= span(t, c.start, c.start + 0.15) * ok
    // numara dairesi
    ctx.fillStyle = YELLOW
    ctx.beginPath()
    ctx.arc(TX + 30, y + 30, 32, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#111'
    ctx.font = `38px ${FONT_ANTON}`
    ctx.textBaseline = 'middle'
    const n = String(idx + 1)
    ctx.fillText(n, TX + 30 - ctx.measureText(n).width / 2, y + 33)
    ctx.font = `${size}px ${FONT_MD}`
    ctx.fillStyle = '#F1F5F9'
    ctx.textBaseline = 'top'
    lines.forEach((l, i) => ctx.fillText(l, TX + 86, y + i * lh))
    // tebeşir alt çizgi
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(TX + 86, y + lines.length * lh + 8)
    ctx.lineTo(TX + 86 + Math.min(TW - 60, 140 + 400 * span(t, c.start, c.start + 0.6)), y + lines.length * lh + 8)
    ctx.stroke()
    ctx.restore()
  }
}

// ── SPOR FLAŞ ───────────────────────────────────────────────────────────────
function drawSporFlas(ctx: SKRSContext2D, f: CatFrame) {
  const { t } = f
  scrim(ctx, 0.42, 0.86)
  // çapraz kayan şeritler (açılışta ekranı süpürür, sonra kenarda kalır)
  const sweep = span(t, 0, 0.7)
  ctx.save()
  ctx.translate(REEL_W / 2, REEL_H * 0.36)
  ctx.rotate(-0.22)
  const off = (1 - sweep) * 1600
  ctx.fillStyle = GREEN
  ctx.fillRect(-900 + off, -26, 1800, 52)
  ctx.fillStyle = YELLOW
  ctx.fillRect(-900 - off, 40, 1800, 18)
  ctx.restore()
  // SPOR etiketi (nabız), yer · tarih
  const ck = span(t, 0.2, 0.45) * outK(f)
  if (ck > 0) {
    ctx.save()
    ctx.globalAlpha *= ck
    const k = 0.5 + 0.5 * Math.sin(t * 6)
    shadowOn(ctx, 14 + 10 * k, 0.5)
    const w = chipBox(ctx, 'SPOR', TX, SAFE.top - 60, GREEN, '#fff', 34)
    shadowOff(ctx)
    const meta = metaLine(f)
    if (meta) {
      ctx.font = `28px ${FONT_XB}`
      ctx.fillStyle = '#fff'
      ctx.textBaseline = 'middle'
      ctx.fillText(meta, TX + w + 18, SAFE.top - 60 + 30)
    }
    ctx.restore()
  }
  if (f.sensitive) sensitivePill(ctx, SAFE.top + 20, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
  // eğik iri başlık (alt yarı)
  const hk = span(t, 0.35, 0.65) * (1 - span(t, f.headOut - 0.2, f.headOut + 0.2))
  if (hk > 0) {
    ctx.save()
    ctx.globalAlpha *= hk
    const { size, lines } = fitLines(ctx, up(f.headline), (s) => `${s}px ${FONT_ANTON}`, [96, 86, 78, 70, 62], TW + 30, 4)
    const lh = Math.round(size * 1.04)
    const y0 = REEL_H * 0.58 - (lines.length * lh) / 2
    ctx.translate((1 - hk) * -120, 0)
    ctx.transform(1, 0, -0.12, 1, 0, 0)
    ctx.font = `${size}px ${FONT_ANTON}`
    ctx.textBaseline = 'top'
    lines.forEach((l, i) => {
      const y = y0 + i * lh
      const w = ctx.measureText(l).width
      // her satırın altında yeşil vurgu bandı
      ctx.fillStyle = i === 0 ? YELLOW : 'rgba(11,122,59,0.92)'
      ctx.fillRect(TX + y * 0.12 - 14, y + size * 0.12, w + 28, size * 0.9)
      ctx.fillStyle = i === 0 ? '#111' : '#fff'
      ctx.fillText(l, TX + y * 0.12, y)
    })
    ctx.restore()
  }
  // cümleler: kalın beyaz, siyah konturlu, ortada
  const c = f.t >= f.headOut + 0.05 ? chunkAt(f.chunks, f.t) : null
  if (c) {
    ctx.save()
    const { size, lines } = fitLines(ctx, up(c.text), (s) => `${s}px ${FONT_ANTON}`, [84, 76, 68, 60], TW + 20, 3)
    const lh = Math.round(size * 1.08)
    const y0 = REEL_H * 0.6 - (lines.length * lh) / 2
    const pk = span(t, c.start, c.start + 0.12)
    ctx.globalAlpha *= pk * outK(f)
    ctx.font = `${size}px ${FONT_ANTON}`
    ctx.textBaseline = 'top'
    ctx.lineJoin = 'round'
    lines.forEach((l, i) => {
      const w = ctx.measureText(l).width
      const x = (REEL_W - SAFE.right + SAFE.x) / 2 - w / 2
      ctx.lineWidth = 14
      ctx.strokeStyle = 'rgba(0,0,0,0.9)'
      ctx.strokeText(l, x, y0 + i * lh)
      ctx.fillStyle = /\d/.test(l) ? YELLOW : '#fff'
      ctx.fillText(l, x, y0 + i * lh)
    })
    ctx.restore()
  }
}

export function sportChunking(s: SportStyle): [number, number] {
  switch (s) {
    case 'mac_sonucu':
      return [6, 40]
    case 'futbol_analiz':
      return [8, 60]
    case 'spor_flas':
      return [4, 24]
  }
}

/** Başlık cümleler boyunca kalır (tabela / taktik kartı). */
export const sportHeadStays = (s: SportStyle) => s === 'mac_sonucu' || s === 'futbol_analiz'
/** Zemin video bittikten sonra da kalır (kutulu tasarımlar). */
export const sportKeepsBackdrop = (s: SportStyle) => s === 'mac_sonucu' || s === 'futbol_analiz'

export function drawSportStyle(ctx: SKRSContext2D, f: CatFrame & { style: SportStyle }): void {
  switch (f.style) {
    case 'mac_sonucu':
      return drawMacSonucu(ctx, f)
    case 'futbol_analiz':
      return drawFutbolAnaliz(ctx, f)
    case 'spor_flas':
      return drawSporFlas(ctx, f)
  }
}
