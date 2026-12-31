/**
 * TURİZM TASARIMLARI (Aralık 2026) — dokuz tarz; her birinde kendi sesi, spiker kartı ve karaoke altyazı
 * (ortak parçalar newsStyles5'ten). Mevcut Keşif / Kartpostal / Rota'ya ek.
 *  İŞ DÜNYASI  • SEKTÖR PANOSU — büyük rakam, yüzde değişim çipi, geçen yıl / bu yıl çubukları
 *              • DOLULUK       — dolan halka gösterge, bölge ve dönem kutuları
 *              • YATIRIM       — mavi kareli zeminde kendini çizen bina, tutar, yatak / açılış / istihdam çipleri
 *  GÜNCEL      • KALKIŞ PANOSU — harfleri tek tek dönen pano: varış yeri ve durum
 *              • BİNİŞ KARTI   — nereden → nereye, tarih, ulaşım türü, barkod
 *              • TABELA        — kahverengi turistik tabela: yer adı ve simgesi, ziyaret saati, durum
 *  GEZİ        • POLAROID      — düşen üç polaroid kare, altlarında notlar (haberde çok görsel varsa her karede ayrı)
 *              • GEZİ REHBERİ  — «… ne yapılır» başlığı, GÖR / YE / KAL / YAP maddeleri
 *              • RETRO AFİŞ    — eski seyahat afişi: güneş ışınları, iri yer adı, sıcak tonlu görüntü
 * Çipler haber metninden çıkar (turizmFacts); metinde olmayan çip çizilmez. Saf çizim (I/O yok).
 */
import { createCanvas, type Canvas, type Image, type SKRSContext2D } from '@napi-rs/canvas'
import { houseText, FONT_BLACK, FONT_CASLON, FONT_CASLON_B, FONT_MD, FONT_XB, SAFE, roundRectPath, span } from './reelTheme'
import { REEL_H, REEL_W } from './timeline'
import { fitLines, up } from './newsStyles'
import type { CatFrame } from './newsStyles3'
import { CONTENT_END, headlineBlock, karaoke, label, outK, presenter, type Look } from './newsStyles5'
import type { TurizmFacts } from './turizmFacts'

export const TURIZM_STYLES = ['sektor_panosu', 'doluluk', 'yatirim', 'kalkis_panosu', 'binis_karti', 'turistik_tabela', 'polaroid', 'gezi_rehberi', 'retro_afis'] as const
export type TurizmStyle = (typeof TURIZM_STYLES)[number]
export const isTurizmStyle = (v: unknown): v is TurizmStyle => typeof v === 'string' && (TURIZM_STYLES as readonly string[]).includes(v)

/** Görüntünün oturduğu bölgeler (tam genişlik; kenarları tarz boyar). */
export const TURIZM_BOX: Record<TurizmStyle, { top: number; h: number }> = {
  sektor_panosu: { top: 330, h: 260 },
  doluluk: { top: 0, h: 760 },
  yatirim: { top: 330, h: 420 },
  kalkis_panosu: { top: 0, h: 640 },
  binis_karti: { top: 330, h: 300 },
  turistik_tabela: { top: 0, h: 1000 },
  polaroid: { top: 0, h: REEL_H },
  gezi_rehberi: { top: 0, h: 600 },
  retro_afis: { top: 726, h: 314 },
}

const TX = SAFE.x
const TW = REEL_W - SAFE.x - SAFE.right
const FULLW = REEL_W - 2 * SAFE.x // 912
const LIGHT = '#F3EEE4'

const LOOK: Record<TurizmStyle, Look> = {
  sektor_panosu: { bg: '#0A1B2A', accent: '#2DD4BF', accent2: '#5EEAD4', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'kurumsal', subBox: false },
  doluluk: { bg: '#1B1035', accent: '#F472B6', accent2: '#F9A8D4', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'enerjik', subBox: false },
  yatirim: { bg: '#0B2545', accent: '#FBBF24', accent2: '#FBBF24', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'ağırbaşlı', subBox: false },
  kalkis_panosu: { bg: '#111111', accent: '#FACC15', accent2: '#FACC15', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'hızlı', subBox: false },
  binis_karti: { bg: '#0A2F35', accent: '#FB923C', accent2: '#FDBA74', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'canlı', subBox: false },
  turistik_tabela: { bg: '#2A1A0E', accent: '#FDE68A', accent2: '#FDE68A', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'sıcak', subBox: false },
  polaroid: { bg: LIGHT, accent: '#E11D48', accent2: '#E11D48', ink: '#111111', sub: '#111111', tone: 'samimi', subBox: true },
  gezi_rehberi: { bg: '#0F2E1D', accent: '#A3E635', accent2: '#BEF264', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'neşeli', subBox: false },
  retro_afis: { bg: LIGHT, accent: '#E4572E', accent2: '#E4572E', ink: '#1E3A5F', sub: '#1E3A5F', tone: 'sakin', subBox: true },
}

export type TurizmFrame = CatFrame & { style: TurizmStyle; turizm?: TurizmFacts | null; photos?: Image[] | null }

const fadeIn = (f: CatFrame) => span(f.t, 0.05, 0.45)
const ease = (k: number) => 1 - (1 - k) ** 3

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

/** Kutunun dışını boyar (köşe yarıçapı r); görüntü kutunun içinde kalır. */
function paintOutside(ctx: SKRSContext2D, fill: string | CanvasGradient | Canvas, x: number, y: number, w: number, h: number, r: number) {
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
  if (typeof fill === 'object' && 'getContext' in fill) ctx.drawImage(fill, 0, 0)
  else {
    ctx.fillStyle = fill as string
    ctx.fillRect(0, 0, REEL_W, REEL_H)
  }
  ctx.restore()
}

/** Görüntü kutusunun altında kalan bölge: üstten koyulaşan geçiş + düz zemin. */
function fadeBelow(ctx: SKRSContext2D, f: CatFrame, bg: string, h: number, topA = 0.55) {
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  const g = ctx.createLinearGradient(0, 0, 0, h + 10)
  g.addColorStop(0, hexA(bg, topA))
  g.addColorStop(0.35, hexA(bg, 0.05))
  g.addColorStop(0.62, hexA(bg, 0.35))
  g.addColorStop(0.98, bg)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, REEL_W, h + 10)
  ctx.fillStyle = bg
  ctx.fillRect(0, h + 8, REEL_W, REEL_H - h)
  ctx.restore()
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

function textAt(ctx: SKRSContext2D, text: string, x: number, y: number, font: string, color: string, base: CanvasTextBaseline = 'top') {
  ctx.font = font
  ctx.fillStyle = color
  ctx.textBaseline = base
  ctx.fillText(text, x, y)
}

function topLabel(ctx: SKRSContext2D, f: CatFrame, text: string, color: string, onPhoto = false) {
  ctx.save()
  ctx.globalAlpha *= outK(f) * span(f.t, 0.2, 0.5)
  if (onPhoto) {
    ctx.font = `32px ${FONT_XB}`
    const w = ctx.measureText(text).width + text.length * 4 + 36
    ctx.fillStyle = 'rgba(0,0,0,0.6)'
    roundRectPath(ctx, TX - 18, SAFE.top + 30, w, 58, 12)
    ctx.fill()
  }
  label(ctx, text, TX, SAFE.top + 44, color, 32, 4)
  ctx.restore()
}

/** Görüntüyü kutuya «cover» sığdırır; fx / fy odak (0..1). */
function drawCover(ctx: SKRSContext2D, img: Image | Canvas, x: number, y: number, w: number, h: number, fx = 0.5, fy = 0.5, srcRect?: { x: number; y: number; w: number; h: number }) {
  const sw0 = srcRect?.w ?? img.width
  const sh0 = srcRect?.h ?? img.height
  const s = Math.max(w / sw0, h / sh0)
  const sw = w / s
  const sh = h / s
  const sx = (srcRect?.x ?? 0) + (sw0 - sw) * fx
  const sy = (srcRect?.y ?? 0) + (sh0 - sh) * fy
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
}

const fmtNum = (v: string) => v

// ── SEKTÖR PANOSU ───────────────────────────────────────────────────────────
function drawSektor(ctx: SKRSContext2D, f: TurizmFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const d = f.turizm
  const B = TURIZM_BOX.sektor_panosu
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  paintOutside(ctx, lk.bg, TX, B.top, FULLW, B.h, 20)
  ctx.restore()
  topLabel(ctx, f, 'TURİZM · EKONOMİ', lk.accent)
  let y = B.top + B.h + 40
  const kpi = d?.money ?? d?.count
  if (kpi) {
    const k = span(t, 0.6, 1.1) * ok
    ctx.save()
    ctx.globalAlpha *= k
    const dy = (1 - ease(k)) * 30
    const { size } = fitLines(ctx, kpi.value, (s) => `${s}px ${FONT_BLACK}`, [150, 130, 110], 520, 1)
    textAt(ctx, kpi.value, TX, y + dy, `${size}px ${FONT_BLACK}`, '#fff')
    ctx.font = `${size}px ${FONT_BLACK}`
    const vw = ctx.measureText(kpi.value).width
    textAt(ctx, kpi.unit, TX + vw + 14, y + dy + size * 0.42, `64px ${FONT_XB}`, '#99F6E4')
    ctx.font = `64px ${FONT_XB}`
    const uw = ctx.measureText(kpi.unit).width
    if (d?.change) {
      const ck = span(t, 1, 1.3) * ok
      ctx.globalAlpha = ck
      const txt = `${d.change.up ? '▲' : '▼'} %${d.change.pct}`
      const cx = Math.min(TX + vw + uw + 40, TX + FULLW - 230)
      const cy = cx > TX + vw + uw + 20 ? y + 20 : y + size + 70
      pill(ctx, txt, cx, cy, { bg: d.change.up ? '#14532D' : '#7F1D1D', fg: d.change.up ? '#4ADE80' : '#FCA5A5', size: 40, r: 14, font: FONT_BLACK })
    }
    ctx.restore()
    y += size + 30
    if (d?.previous) {
      const bk = span(t, 1.1, 1.9) * ok
      const pv = Number(d.previous.replace(/\./g, '').replace(',', '.'))
      const cv = Number(kpi.value.replace(/\./g, '').replace(',', '.'))
      if (pv > 0 && cv > 0) {
        const max = Math.max(pv, cv)
        const bw = (FULLW - 30) / 2
        const H = 150
        ;[
          ['Geçen yıl', d.previous, pv, '#334155'],
          ['Bu yıl', kpi.value, cv, lk.accent],
        ].forEach(([lab, val, v, c], i) => {
          const h = H * ((v as number) / max) * ease(bk)
          const x = TX + i * (bw + 30)
          ctx.save()
          ctx.globalAlpha *= ok * span(t, 1.05, 1.3)
          ctx.fillStyle = c as string
          roundRectPath(ctx, x, y + H - h, bw, h, 10)
          ctx.fill()
          textAt(ctx, lab as string, x, y + H + 10, `28px ${FONT_XB}`, '#CBD5E1')
          ctx.font = `28px ${FONT_XB}`
          textAt(ctx, val as string, x + bw - ctx.measureText(val as string).width, y + H + 10, `28px ${FONT_XB}`, '#CBD5E1')
          ctx.restore()
        })
        y += H + 60
      }
    }
  }
  headlineBlock(ctx, f.headline, Math.max(y + 10, 820), (s) => `${s}px ${FONT_XB}`, [56, 52, 46], lk.ink, kpi ? 2 : 3, span(t, 1.3, 1.65) * ok)
}

// ── DOLULUK ─────────────────────────────────────────────────────────────────
function drawDoluluk(ctx: SKRSContext2D, f: TurizmFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const d = f.turizm
  fadeBelow(ctx, f, lk.bg, TURIZM_BOX.doluluk.h, 0.5)
  topLabel(ctx, f, 'TURİZM · SEKTÖR', '#F9A8D4', true)
  let y = 820
  if (d?.occupancy) {
    const gk = span(t, 0.6, 1) * ok
    const cx = TX + 190
    const cy = 750
    const r = 160
    ctx.save()
    ctx.globalAlpha *= gk
    ctx.fillStyle = hexA(lk.bg, 0.75)
    ctx.beginPath()
    ctx.arc(cx, cy, r + 30, 0, Math.PI * 2)
    ctx.fill()
    ctx.lineWidth = 34
    ctx.lineCap = 'round'
    ctx.strokeStyle = 'rgba(255,255,255,0.1)'
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.stroke()
    const fill = (d.occupancy / 100) * ease(span(t, 0.8, 2.2))
    ctx.strokeStyle = lk.accent
    ctx.beginPath()
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.001, fill))
    ctx.stroke()
    const num = `%${Math.round(d.occupancy * ease(span(t, 0.8, 2.2)))}`
    ctx.font = `110px ${FONT_BLACK}`
    textAt(ctx, num, cx - ctx.measureText(num).width / 2, cy - 70, `110px ${FONT_BLACK}`, '#fff')
    ctx.font = `28px ${FONT_XB}`
    const lab = 'DOLULUK'
    textAt(ctx, lab, cx - ctx.measureText(lab).width / 2, cy + 46, `28px ${FONT_XB}`, '#F9A8D4')
    ctx.restore()
    // yan kutular
    const boxes = [d.place ? ['BÖLGE', d.place] : null, d.period ? ['DÖNEM', d.period] : null].filter(Boolean) as string[][]
    boxes.forEach(([a, b], i) => {
      const k = span(t, 1 + i * 0.2, 1.35 + i * 0.2) * ok
      const bx = TX + 420 + (1 - k) * 80
      const by = 640 + i * 120
      ctx.save()
      ctx.globalAlpha *= k
      const { size, lines } = fitLines(ctx, b!, (s) => `${s}px ${FONT_XB}`, [34, 30, 26], 440, 1)
      ctx.font = `${size}px ${FONT_XB}`
      const w = Math.max(ctx.measureText(lines[0]!).width, 120) + 48
      ctx.fillStyle = 'rgba(255,255,255,0.08)'
      roundRectPath(ctx, bx, by, w, 100, 16)
      ctx.fill()
      label(ctx, a!, bx + 24, by + 16, '#F9A8D4', 22, 3)
      textAt(ctx, lines[0]!, bx + 24, by + 48, `${size}px ${FONT_XB}`, '#fff')
      ctx.restore()
    })
    y = 990
  }
  headlineBlock(ctx, f.headline, y, (s) => `${s}px ${FONT_XB}`, [60, 54, 48], lk.ink, 3, span(t, 1.2, 1.55) * ok)
}

// ── YATIRIM ─────────────────────────────────────────────────────────────────
const YT = { x: 560, w: 436 }
let gridBg: Canvas | null = null
/** mavi kareli zemin (tam boy, bir kez çizilir) */
function gridCanvas(bg: string): Canvas {
  if (gridBg) return gridBg
  const c = createCanvas(REEL_W, REEL_H)
  const g = c.getContext('2d')
  g.fillStyle = bg
  g.fillRect(0, 0, REEL_W, REEL_H)
  g.fillStyle = 'rgba(255,255,255,0.05)'
  for (let y = 0; y < REEL_H; y += 60) g.fillRect(0, y, REEL_W, 2)
  for (let x = 0; x < REEL_W; x += 60) g.fillRect(x, 0, 2, REEL_H)
  gridBg = c
  return c
}

function drawYatirim(ctx: SKRSContext2D, f: TurizmFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const d = f.turizm
  const B = TURIZM_BOX.yatirim
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  paintOutside(ctx, gridCanvas(lk.bg), YT.x, B.top, YT.w, B.h, 16)
  ctx.strokeStyle = lk.accent
  ctx.lineWidth = 4
  roundRectPath(ctx, YT.x, B.top, YT.w, B.h, 16)
  ctx.stroke()
  ctx.restore()
  topLabel(ctx, f, 'TURİZM · YATIRIM', lk.accent)
  // kendini çizen bina (çizgiler sırayla uzar)
  const dk = span(t, 0.3, 2.6) * ok
  const ox = 70
  const oy = B.top
  const segs: Array<[number, number, number, number]> = [
    [40, 380, 420, 380], [70, 380, 70, 160], [70, 160, 200, 160], [200, 160, 200, 380], [200, 380, 200, 90], [200, 90, 330, 90], [330, 90, 330, 380],
    [330, 200, 400, 200], [400, 200, 400, 380],
    ...[190, 230, 270, 310].map((yy) => [90, yy, 180, yy] as [number, number, number, number]),
    ...[120, 160, 200, 240, 280, 320].map((yy) => [220, yy, 310, yy] as [number, number, number, number]),
    ...[230, 270, 310].map((yy) => [345, yy, 385, yy] as [number, number, number, number]),
  ]
  const total = segs.reduce((a, [x1, y1, x2, y2]) => a + Math.hypot(x2 - x1, y2 - y1), 0)
  let left = total * dk
  ctx.save()
  ctx.strokeStyle = '#7DD3FC'
  ctx.lineWidth = 4
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (const [x1, y1, x2, y2] of segs) {
    if (left <= 0) break
    const len = Math.hypot(x2 - x1, y2 - y1)
    const k = Math.min(1, left / len)
    ctx.moveTo(ox + x1, oy + y1)
    ctx.lineTo(ox + x1 + (x2 - x1) * k, oy + y1 + (y2 - y1) * k)
    left -= len
  }
  ctx.stroke()
  ctx.restore()
  let y = B.top + B.h + 30
  if (d?.money) {
    const k = span(t, 1, 1.4) * ok
    ctx.save()
    ctx.globalAlpha *= k
    const cur = d.money.unit.match(/[₺$€£]/)?.[0] ?? ''
    const amt = cur === '₺' ? `₺${d.money.value} ${d.money.unit.replace('₺', '').trim()}` : `${d.money.value} ${d.money.unit}`
    const { size } = fitLines(ctx, amt.trim(), (s) => `${s}px ${FONT_BLACK}`, [110, 96, 84, 72], FULLW, 1)
    textAt(ctx, amt.trim(), TX, y + (1 - ease(k)) * 30, `${size}px ${FONT_BLACK}`, lk.accent)
    y += size + 10
    if (d.place) {
      textAt(ctx, `${d.place} · turizm yatırımı`, TX, y, `30px ${FONT_XB}`, '#BFDBFE')
      y += 46
    }
    ctx.restore()
  }
  const chips = [d?.beds, d?.openingYear ? `Açılış: ${d.openingYear}` : null, d?.jobs].filter(Boolean) as string[]
  if (chips.length) {
    const k = span(t, 1.3, 1.6) * ok
    ctx.save()
    ctx.globalAlpha *= k
    let x = TX - (1 - k) * 50
    for (const c of chips) x += pill(ctx, c, x, y + 10, { stroke: '#7DD3FC', fg: '#E0F2FE', size: 28, r: 12 }) + 14
    ctx.restore()
    y += 80
  }
  headlineBlock(ctx, f.headline, Math.max(y + 20, 900), (s) => `${s}px ${FONT_XB}`, [54, 50, 44], lk.ink, 2, span(t, 1.5, 1.85) * ok)
}

// ── KALKIŞ PANOSU ───────────────────────────────────────────────────────────
const FLAP_CHARS = 'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ0123456789'
function flapRow(ctx: SKRSContext2D, text: string, x: number, y: number, t: number, t0: number, color: string, cw: number, ch: number, seed: number) {
  ctx.font = `${Math.round(ch * 0.66)}px ${FONT_BLACK}`
  ctx.textBaseline = 'middle'
  for (let i = 0; i < text.length; i++) {
    const cx = x + i * (cw + 6)
    ctx.fillStyle = '#000'
    roundRectPath(ctx, cx, y, cw, ch, 6)
    ctx.fill()
    const settle = t0 + i * 0.06 + 0.35
    let c = text[i]!
    if (t < settle && c !== ' ') {
      if (t < t0) c = ' '
      else c = FLAP_CHARS[Math.floor((t * 24 + i * 7 + seed) % FLAP_CHARS.length)]!
    }
    if (c !== ' ') {
      ctx.fillStyle = t < settle ? '#9CA3AF' : color
      ctx.fillText(c, cx + cw / 2 - ctx.measureText(c).width / 2, y + ch / 2 + 2)
    }
    ctx.fillStyle = '#222'
    ctx.fillRect(cx, y + ch / 2 - 1, cw, 2)
  }
}

function drawKalkis(ctx: SKRSContext2D, f: TurizmFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const d = f.turizm
  fadeBelow(ctx, f, lk.bg, TURIZM_BOX.kalkis_panosu.h, 0.5)
  topLabel(ctx, f, 'TURİZM · GÜNCEL', lk.accent, true)
  const dest = (d?.placeUpper ?? 'TÜRKİYE').slice(0, 16)
  const status = (d?.status ?? 'GÜNCEL').slice(0, 16)
  const bx = 60
  const bw = REEL_W - 120
  const by = 660
  const cw = Math.min(50, Math.floor((bw - 52 - 15 * 6) / 16))
  const ch = 72
  const bh = 26 + 34 + ch + 12 + ch + 14 + 34 + 18
  const k = span(t, 0.4, 0.8) * ok
  ctx.save()
  ctx.globalAlpha *= k
  ctx.fillStyle = '#1C1C1C'
  roundRectPath(ctx, bx, by, bw, bh, 18)
  ctx.fill()
  ctx.strokeStyle = '#333'
  ctx.lineWidth = 4
  ctx.stroke()
  label(ctx, 'VARIŞ NOKTASI', bx + 26, by + 26, lk.accent, 22, 3)
  ctx.font = `22px ${FONT_XB}`
  label(ctx, 'DURUM', bx + bw - 26 - 110, by + 26, lk.accent, 22, 3)
  flapRow(ctx, dest, bx + 26, by + 26 + 34, t, 0.6, '#fff', cw, ch, 3)
  flapRow(ctx, status, bx + 26, by + 26 + 34 + ch + 12, t, 0.9, '#4ADE80', cw, ch, 11)
  const fy = by + 26 + 34 + ch * 2 + 12 + 14
  if (d?.dateLabel) label(ctx, up(d.dateLabel), bx + 26, fy, lk.accent, 22, 3)
  ctx.restore()
  headlineBlock(ctx, f.headline, by + bh + 36, (s) => `${s}px ${FONT_XB}`, [58, 52, 46], lk.ink, 3, span(t, 1.6, 1.95) * ok)
}

// ── BİNİŞ KARTI ─────────────────────────────────────────────────────────────
const BK = { x: TX, y: 330, w: FULLW, h: 710 }
function drawBinis(ctx: SKRSContext2D, f: TurizmFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const d = f.turizm
  const ph = TURIZM_BOX.binis_karti
  const k = span(t, 0.3, 0.8) * ok
  const dy = (1 - ease(k)) * 60
  // zemin + kart (görüntü kartın üst kısmında)
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  const g = ctx.createLinearGradient(0, 0, 0, REEL_H)
  g.addColorStop(0, '#0E3B43')
  g.addColorStop(1, '#07262C')
  paintOutside(ctx, g, BK.x, ph.top, BK.w, ph.h, 30)
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= k
  // kartın görüntü altındaki gövdesi
  ctx.fillStyle = '#FFF7ED'
  ctx.beginPath()
  ctx.moveTo(BK.x, ph.top + ph.h - 30 + dy)
  ctx.lineTo(BK.x + BK.w, ph.top + ph.h - 30 + dy)
  ctx.lineTo(BK.x + BK.w, BK.y + BK.h - 30 + dy)
  ctx.arcTo(BK.x + BK.w, BK.y + BK.h + dy, BK.x + BK.w - 30, BK.y + BK.h + dy, 30)
  ctx.lineTo(BK.x + 30, BK.y + BK.h + dy)
  ctx.arcTo(BK.x, BK.y + BK.h + dy, BK.x, BK.y + BK.h - 30 + dy, 30)
  ctx.closePath()
  ctx.fill()
  // turuncu şerit
  const sy = ph.top + ph.h + dy
  ctx.fillStyle = lk.accent
  ctx.fillRect(BK.x, sy, BK.w, 70)
  label(ctx, up(f.category), BK.x + 36, sy + 22, '#fff', 28, 4)
  ctx.font = `28px ${FONT_BLACK}`
  label(ctx, houseText('NaHaber'), BK.x + BK.w - 36 - ctx.measureText('NaHaber').width - 30, sy + 22, '#fff', 28, 2)
  let y = sy + 100
  const to = d?.route?.[1] ?? d?.place ?? null
  const from = d?.route?.[0] ?? null
  if (to) {
    const L = (s: string) => up(s.length > 7 ? s.slice(0, 3) : s)
    label(ctx, 'NEREDEN', BK.x + 36, y, '#9A3412', 22, 2)
    ctx.font = `22px ${FONT_XB}`
    const nw = ctx.measureText('NEREYE').width + 12
    label(ctx, 'NEREYE', BK.x + BK.w - 36 - nw, y, '#9A3412', 22, 2)
    const a = from ? L(from) : '—'
    const b = L(to)
    textAt(ctx, a, BK.x + 36, y + 40, `68px ${FONT_BLACK}`, '#111')
    ctx.font = `68px ${FONT_BLACK}`
    const aw = ctx.measureText(a).width
    const bw = ctx.measureText(b).width
    textAt(ctx, b, BK.x + BK.w - 36 - bw, y + 40, `68px ${FONT_BLACK}`, '#111')
    // kesik çizgi + ilerleyen nokta
    const x0 = BK.x + 36 + aw + 24
    const x1 = BK.x + BK.w - 36 - bw - 24
    const ly = y + 76
    ctx.strokeStyle = lk.accent
    ctx.lineWidth = 4
    ctx.setLineDash([16, 12])
    ctx.beginPath()
    ctx.moveTo(x0, ly)
    ctx.lineTo(x1, ly)
    ctx.stroke()
    ctx.setLineDash([])
    const px = x0 + (x1 - x0) * ease(span(t, 0.9, 2.2))
    ctx.fillStyle = lk.accent
    ctx.beginPath()
    ctx.moveTo(px + 18, ly)
    ctx.lineTo(px - 10, ly - 14)
    ctx.lineTo(px - 4, ly)
    ctx.lineTo(px - 10, ly + 14)
    ctx.closePath()
    ctx.fill()
    y += 130
  }
  const meta = [d?.dateLabel ? ['TARİH', d.dateLabel] : null, d?.transport ? ['ULAŞIM', d.transport] : null].filter(Boolean) as string[][]
  let mx = BK.x + 36
  for (const [a, b] of meta) {
    label(ctx, a!, mx, y, '#78716C', 22, 2)
    textAt(ctx, b!, mx, y + 30, `36px ${FONT_BLACK}`, '#111')
    ctx.font = `36px ${FONT_BLACK}`
    mx += Math.max(ctx.measureText(b!).width, 120) + 50
  }
  // çentikler + barkod
  const ny = BK.y + BK.h - 130 + dy
  ctx.fillStyle = '#0A2F35'
  for (const nx of [BK.x, BK.x + BK.w]) {
    ctx.beginPath()
    ctx.arc(nx, ny, 25, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#111'
  let bx = BK.x + 36
  let i = 0
  while (bx < BK.x + BK.w - 40) {
    const w = [4, 2, 6, 3][(i * 7 + 3) % 4]!
    ctx.fillRect(bx, BK.y + BK.h - 86 + dy, w, 56)
    bx += w + [3, 4, 2][(i * 5) % 3]!
    i++
  }
  ctx.restore()
  headlineBlock(ctx, f.headline, BK.y + BK.h + 28, (s) => `${s}px ${FONT_XB}`, [52, 48, 44], lk.ink, 2, span(t, 1.3, 1.65) * ok)
}

// ── TURİSTİK TABELA ─────────────────────────────────────────────────────────
function pictogram(ctx: SKRSContext2D, kind: string, x: number, y: number, s: number) {
  ctx.save()
  ctx.strokeStyle = '#fff'
  ctx.fillStyle = '#fff'
  ctx.lineWidth = 5
  roundRectPath(ctx, x, y, s, s, 12)
  ctx.stroke()
  const p = s / 160
  ctx.translate(x, y)
  ctx.scale(p, p)
  if (kind === 'antik' || kind === 'muze') {
    ctx.beginPath()
    ctx.moveTo(80, 24)
    ctx.lineTo(132, 48)
    ctx.lineTo(28, 48)
    ctx.closePath()
    ctx.fill()
    for (let i = 0; i < 4; i++) ctx.fillRect(36 + i * 24, 56, 14, 70)
    ctx.fillRect(28, 128, 104, 10)
  } else if (kind === 'kale') {
    ctx.fillRect(34, 60, 92, 76)
    for (let i = 0; i < 5; i++) ctx.fillRect(34 + i * 20, 44, 12, 18)
    ctx.fillStyle = '#7B4A26'
    ctx.beginPath()
    ctx.arc(80, 112, 14, Math.PI, 0)
    ctx.fillRect(66, 112, 28, 24)
    ctx.fill()
  } else if (kind === 'cami') {
    ctx.beginPath()
    ctx.arc(80, 92, 40, Math.PI, 0)
    ctx.fill()
    ctx.fillRect(40, 92, 80, 44)
    ctx.fillRect(126, 34, 10, 102)
    ctx.beginPath()
    ctx.moveTo(131, 20)
    ctx.lineTo(138, 36)
    ctx.lineTo(124, 36)
    ctx.closePath()
    ctx.fill()
  } else {
    ctx.beginPath()
    ctx.moveTo(14, 136)
    ctx.lineTo(62, 56)
    ctx.lineTo(92, 100)
    ctx.lineTo(110, 76)
    ctx.lineTo(146, 136)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.arc(118, 40, 14, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function drawTabela(ctx: SKRSContext2D, f: TurizmFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const d = f.turizm
  fadeBelow(ctx, f, lk.bg, TURIZM_BOX.turistik_tabela.h, 0.35)
  topLabel(ctx, f, 'TURİZM · GÜNCEL', lk.accent, true)
  let y = 860
  const name = d?.site?.name ?? d?.place ?? null
  if (name) {
    const k = span(t, 0.5, 0.95) * ok
    const sx = TX
    const sw = FULLW
    const pic = 150
    const { size, lines } = fitLines(ctx, up(name), (s) => `${s}px ${FONT_BLACK}`, [64, 56, 48, 42], sw - pic - 110, 2)
    const lh = Math.round(size * 1.05)
    const sub = d?.site && d.place ? d.place : null
    const sh = Math.max(pic + 56, lines.length * lh + (sub ? 50 : 0) + 56)
    const sy = 520
    ctx.save()
    ctx.globalAlpha *= k
    const sc = 0.85 + 0.15 * ease(k)
    ctx.translate(sx + sw / 2, sy + sh / 2)
    ctx.scale(sc, sc)
    ctx.translate(-(sx + sw / 2), -(sy + sh / 2))
    ctx.shadowColor = 'rgba(0,0,0,0.6)'
    ctx.shadowBlur = 50
    ctx.fillStyle = '#7B4A26'
    roundRectPath(ctx, sx, sy, sw, sh, 22)
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 8
    roundRectPath(ctx, sx + 4, sy + 4, sw - 8, sh - 8, 20)
    ctx.stroke()
    pictogram(ctx, d?.site?.kind ?? 'doga', sx + 36, sy + (sh - pic) / 2, pic)
    const tx = sx + 36 + pic + 32
    const ty = sy + (sh - (lines.length * lh + (sub ? 50 : 0))) / 2
    lines.forEach((l, i) => textAt(ctx, l, tx, ty + i * lh, `${size}px ${FONT_BLACK}`, '#fff'))
    if (sub) textAt(ctx, sub, tx, ty + lines.length * lh + 8, `32px ${FONT_XB}`, '#FDE68A')
    ctx.restore()
    y = sy + sh + 30
  }
  const chips = [d?.hours, d?.visit].filter(Boolean) as string[]
  if (chips.length) {
    const k = span(t, 1, 1.3) * ok
    ctx.save()
    ctx.globalAlpha *= k
    let x = TX - (1 - k) * 50
    chips.forEach((c, i) => {
      x += pill(ctx, c, x, y, i === 0 && d?.hours ? { bg: '#fff', fg: '#7B4A26', size: 32, r: 12, font: FONT_BLACK } : { bg: '#7B4A26', stroke: '#fff', fg: '#fff', size: 32, r: 12 }) + 16
    })
    ctx.restore()
    y += 96
  }
  headlineBlock(ctx, f.headline, Math.max(y, 860), (s) => `${s}px ${FONT_XB}`, [60, 54, 48], lk.ink, 2, span(t, 1.2, 1.55) * ok)
}

// ── POLAROID ────────────────────────────────────────────────────────────────
const PO: Array<{ x: number; y: number; r: number; w: number; at: number; fx: number; fy: number }> = [
  { x: 40, y: 340, r: -8, w: 400, at: 0.3, fx: 0.2, fy: 0.4 },
  { x: 640, y: 350, r: 8, w: 400, at: 0.8, fx: 0.8, fy: 0.3 },
  { x: 340, y: 300, r: 2, w: 380, at: 1.3, fx: 0.5, fy: 0.7 },
]
let snap: Canvas | null = null

function drawPolaroid(ctx: SKRSContext2D, f: TurizmFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const d = f.turizm
  // video ya da tek görsel: o anki kareden üç farklı kesit (zemin boyanmadan önce kopyalanır)
  const photos = f.photos?.length ? f.photos : null
  if (!photos) {
    snap ??= createCanvas(REEL_W, REEL_H)
    const s = snap.getContext('2d')
    s.drawImage(ctx.canvas as unknown as Canvas, 0, 0)
  }
  ctx.save()
  ctx.globalAlpha *= Math.max(0.0001, span(t, 0, 0.3))
  ctx.fillStyle = '#E9E4DA'
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.restore()
  topLabel(ctx, f, 'GEZİ', lk.accent)
  const notes = d?.notes ?? []
  // ortadaki (3.) karede yer adı: notlar [kelime, yer, kelime] sırasıyla 1-3-2 karelere
  const capOf = (i: number) => (i === 2 ? notes[1] : i === 1 ? notes[2] : notes[0]) ?? null
  PO.forEach((p, i) => {
    const k = span(t, p.at, p.at + 0.6) * ok
    if (k <= 0) return
    const pad = 22
    const ih = Math.round(p.w * 0.75)
    const h = pad + ih + 80
    ctx.save()
    ctx.globalAlpha *= Math.min(1, k * 2)
    ctx.translate(p.x + p.w / 2, p.y + h / 2 - (1 - ease(k)) * 300)
    ctx.rotate((p.r * Math.PI) / 180)
    ctx.shadowColor = 'rgba(0,0,0,0.25)'
    ctx.shadowBlur = 40
    ctx.shadowOffsetY = 14
    ctx.fillStyle = '#fff'
    ctx.fillRect(-p.w / 2, -h / 2, p.w, h)
    ctx.shadowColor = 'transparent'
    const ix = -p.w / 2 + pad
    const iy = -h / 2 + pad
    const iw = p.w - pad * 2
    if (photos) drawCover(ctx, photos[i % photos.length]!, ix, iy, iw, ih, photos.length > 1 ? 0.5 : p.fx, photos.length > 1 ? 0.5 : p.fy)
    else if (snap) drawCover(ctx, snap, ix, iy, iw, ih, p.fx, p.fy, { x: 0, y: 200, w: REEL_W, h: 1300 })
    const cap = capOf(i)
    if (cap) {
      const { size, lines } = fitLines(ctx, cap, (s) => `${s}px ${FONT_CASLON}`, [42, 36, 30], iw, 1)
      ctx.font = `${size}px ${FONT_CASLON}`
      ctx.fillStyle = '#333'
      ctx.textBaseline = 'middle'
      ctx.fillText(lines[0]!, -ctx.measureText(lines[0]!).width / 2, h / 2 - 40)
    }
    ctx.restore()
  })
  headlineBlock(ctx, f.headline, 850, (s) => `${s}px ${FONT_CASLON_B}`, [66, 58, 52], '#111', 3, span(t, 1.8, 2.15) * ok)
}

// ── GEZİ REHBERİ ────────────────────────────────────────────────────────────
function drawRehber(ctx: SKRSContext2D, f: TurizmFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const d = f.turizm
  fadeBelow(ctx, f, lk.bg, TURIZM_BOX.gezi_rehberi.h, 0.5)
  topLabel(ctx, f, 'GEZİ REHBERİ', '#BEF264', true)
  let y = headlineBlock(ctx, f.headline, 560, (s) => `${s}px ${FONT_BLACK}`, [76, 68, 60, 54], lk.ink, 2, span(t, 0.5, 0.85) * ok) + 40
  for (const [i, it] of (d?.guide ?? []).entries()) {
    if (y > CONTENT_END - 80) break
    const k = span(t, 1 + i * 0.4, 1.35 + i * 0.4) * ok
    if (k <= 0) continue
    const { size, lines } = fitLines(ctx, it.text, (s) => `${s}px ${FONT_XB}`, [36, 32, 28], FULLW - 200, 2)
    const lh = Math.round(size * 1.18)
    const h = Math.max(88, lines.length * lh + 32)
    ctx.save()
    ctx.globalAlpha *= k
    ctx.translate(-(1 - ease(k)) * 60, 0)
    ctx.fillStyle = 'rgba(255,255,255,0.07)'
    roundRectPath(ctx, TX, y, FULLW, h, 20)
    ctx.fill()
    ctx.fillStyle = lk.accent
    roundRectPath(ctx, TX + 20, y + (h - 56) / 2, 120, 56, 12)
    ctx.fill()
    ctx.font = `30px ${FONT_BLACK}`
    textAt(ctx, it.tag, TX + 80 - ctx.measureText(it.tag).width / 2, y + h / 2 + 2, `30px ${FONT_BLACK}`, '#0F2E1D', 'middle')
    const ty = y + (h - lines.length * lh) / 2
    lines.forEach((l, li) => textAt(ctx, l, TX + 164, ty + li * lh, `${size}px ${FONT_XB}`, '#fff'))
    ctx.restore()
    y += h + 16
  }
}

// ── RETRO AFİŞ ──────────────────────────────────────────────────────────────
const RA = { x: TX, y: 300, w: FULLW, h: 740, b: 10 }
function drawRetro(ctx: SKRSContext2D, f: TurizmFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const d = f.turizm
  const ph = TURIZM_BOX.retro_afis
  const k = span(t, 0.2, 0.7)
  // görüntüye sıcak, eski baskı tonu (yalnız afiş içindeki bant)
  ctx.save()
  ctx.beginPath()
  ctx.rect(RA.x, ph.top, RA.w, ph.h)
  ctx.clip()
  ctx.globalCompositeOperation = 'color'
  ctx.fillStyle = 'rgba(30,58,95,0.75)'
  ctx.fillRect(RA.x, ph.top, RA.w, ph.h)
  ctx.globalCompositeOperation = 'multiply'
  ctx.fillStyle = '#F6AE2D'
  ctx.fillRect(RA.x, ph.top, RA.w, ph.h)
  ctx.globalCompositeOperation = 'source-over'
  ctx.restore()
  // zemin: afişin dışı
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  paintOutside(ctx, lk.bg, RA.x, ph.top, RA.w, ph.h, 0)
  ctx.restore()
  // gökyüzü, ışınlar, güneş (afiş üst kısmı)
  ctx.save()
  ctx.globalAlpha *= k
  ctx.beginPath()
  ctx.rect(RA.x, RA.y, RA.w, ph.top - RA.y)
  ctx.clip()
  const g = ctx.createLinearGradient(0, RA.y, 0, ph.top)
  g.addColorStop(0, '#F6AE2D')
  g.addColorStop(1, '#E4572E')
  ctx.fillStyle = g
  ctx.fillRect(RA.x, RA.y, RA.w, ph.top - RA.y)
  const cx = REEL_W / 2
  const cy = ph.top + 10
  ctx.fillStyle = 'rgba(255,255,255,0.2)'
  const rot = t * 0.08
  for (let i = 0; i < 24; i++) {
    const a = rot + (i * Math.PI * 2) / 24
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + Math.cos(a) * 1400, cy + Math.sin(a) * 1400)
    ctx.lineTo(cx + Math.cos(a + 0.13) * 1400, cy + Math.sin(a + 0.13) * 1400)
    ctx.closePath()
    ctx.fill()
  }
  ctx.fillStyle = '#FFE8A3'
  ctx.beginPath()
  ctx.arc(cx, cy - 20 + (1 - ease(k)) * 120, 110, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  // çerçeve
  ctx.save()
  ctx.globalAlpha *= k
  ctx.strokeStyle = '#1E3A5F'
  ctx.lineWidth = RA.b
  roundRectPath(ctx, RA.x - RA.b / 2, RA.y - RA.b / 2, RA.w + RA.b, RA.h + RA.b, 12)
  ctx.stroke()
  ctx.restore()
  // yer adı + slogan
  const name = d?.placeUpper ?? null
  if (name) {
    const nk = span(t, 0.7, 1.2) * ok
    ctx.save()
    ctx.globalAlpha *= nk
    const { size, lines } = fitLines(ctx, name, (s) => `${s}px ${FONT_CASLON_B}`, [190, 160, 130, 110, 90], RA.w - 60, 1)
    ctx.font = `${size}px ${FONT_CASLON_B}`
    const w = ctx.measureText(lines[0]!).width
    const sc = 0.9 + 0.1 * ease(nk)
    ctx.translate(REEL_W / 2, RA.y + 40 + size / 2)
    ctx.scale(sc, sc)
    textAt(ctx, lines[0]!, -w / 2, 0, `${size}px ${FONT_CASLON_B}`, '#1E3A5F', 'middle')
    ctx.restore()
    if (d?.tagline) {
      ctx.save()
      ctx.globalAlpha *= span(t, 1.1, 1.5) * ok
      const { size: ts, lines: tl } = fitLines(ctx, d.tagline, (s) => `${s}px ${FONT_CASLON_B}`, [42, 36, 32], RA.w - 80, 1)
      ctx.font = `${ts}px ${FONT_CASLON_B}`
      ctx.shadowColor = 'rgba(0,0,0,0.25)'
      ctx.shadowBlur = 8
      textAt(ctx, tl[0]!, REEL_W / 2 - ctx.measureText(tl[0]!).width / 2, RA.y + 40 + size + 10, `${ts}px ${FONT_CASLON_B}`, '#fff')
      ctx.restore()
    }
  }
  headlineBlock(ctx, f.headline, RA.y + RA.h + 30, (s) => `${s}px ${FONT_XB}`, [46, 42, 38], lk.ink, 2, span(t, 1.3, 1.65) * ok)
}

export function turizmChunking(_s: TurizmStyle): [number, number] {
  return [5, 36]
}
export const turizmHeadStays = (_s: TurizmStyle) => true
export const turizmKeepsBackdrop = (_s: TurizmStyle) => false

export function drawTurizmStyle(ctx: SKRSContext2D, f: TurizmFrame): void {
  const lk = LOOK[f.style]
  switch (f.style) {
    case 'sektor_panosu':
      drawSektor(ctx, f, lk)
      break
    case 'doluluk':
      drawDoluluk(ctx, f, lk)
      break
    case 'yatirim':
      drawYatirim(ctx, f, lk)
      break
    case 'kalkis_panosu':
      drawKalkis(ctx, f, lk)
      break
    case 'binis_karti':
      drawBinis(ctx, f, lk)
      break
    case 'turistik_tabela':
      drawTabela(ctx, f, lk)
      break
    case 'polaroid':
      drawPolaroid(ctx, f, lk)
      break
    case 'gezi_rehberi':
      drawRehber(ctx, f, lk)
      break
    case 'retro_afis':
      drawRetro(ctx, f, lk)
      break
  }
  presenter(ctx, f, lk)
  karaoke(ctx, f, lk)
}

void fmtNum
void FONT_MD
