/**
 * MAGAZİN · KÜLTÜR TASARIMLARI (Aralık 2026) — altı tarz; her birinde kendi sesi, spiker kartı ve karaoke altyazı
 * (ortak parçalar newsStyles5'ten). NaHaber kimliği; başka kanal / dizi / film markası görünümü yok.
 *  • PAPARAZZİ   (magazin)  — tam ekran görüntü, patlayan foto flaşları, parıltılar, pembe çerçeve, vurgulu başlık
 *  • BÖLÜM KARTI (dizi / TV) — mor zemin, görüntü TV ekranı çerçevesinde; bölüm, «final / yeni bölüm», yayın saati
 *  • PROFİL      (sanatçı)  — siyah-altın; yuvarlak portre, dönen kesikli halka, serif sanatçı adı, alıntı balonu
 *  • SAHNE BİLETİ (konser)  — sallanan sahne ışıkları, ekolayzer, kalabalık silueti; bilet kartı (tarih, saat, mekân)
 *  • VİZYON      (sinema)   — film şeridi kenarları, sinema oranında görüntü, iri afiş başlığı; tür / süre çipleri
 *  • PERDE       (tiyatro)  — açılan kadife perde, spot ışığı; krem oyun programı (sahne, tarih, yöneten)
 * Çipler haber metninden çıkar (kulturFacts); metinde olmayan çip çizilmez. Saf çizim (I/O yok).
 */
import type { SKRSContext2D } from '@napi-rs/canvas'
import { FONT_ANTON, FONT_BLACK, FONT_CASLON, FONT_CASLON_B, FONT_MD, FONT_XB, SAFE, roundRectPath, span } from './reelTheme'
import { REEL_H, REEL_W } from './timeline'
import { emphasisIndex, fitLines, up } from './newsStyles'
import type { CatFrame } from './newsStyles3'
import { CONTENT_END, headlineBlock, karaoke, label, outK, presenter, type Look } from './newsStyles5'
import type { KulturFacts } from './kulturFacts'

export const KULTUR_STYLES = ['paparazzi', 'dizi_tv', 'sanatci', 'konser', 'sinema', 'tiyatro'] as const
export type KulturStyle = (typeof KULTUR_STYLES)[number]
export const isKulturStyle = (v: unknown): v is KulturStyle => typeof v === 'string' && (KULTUR_STYLES as readonly string[]).includes(v)

/** Görüntünün oturduğu bölgeler (tam genişlik; kenarları tarz boyar). */
export const KULTUR_BOX: Record<KulturStyle, { top: number; h: number }> = {
  paparazzi: { top: 0, h: REEL_H },
  dizi_tv: { top: 388, h: 504 },
  sanatci: { top: 390, h: 480 },
  konser: { top: 0, h: 900 },
  sinema: { top: 380, h: 540 },
  tiyatro: { top: 0, h: 860 },
}

const TX = SAFE.x
const TW = REEL_W - SAFE.x - SAFE.right

const LOOK: Record<KulturStyle, Look> = {
  paparazzi: { bg: '#12060C', accent: '#FF2E7E', accent2: '#FF6FA6', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'neşeli', subBox: false },
  dizi_tv: { bg: '#120E24', accent: '#9D86FF', accent2: '#B9A8FF', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'sıcak', subBox: false },
  sanatci: { bg: '#0F0D0A', accent: '#E8B54A', accent2: '#E8B54A', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'sakin', subBox: false },
  konser: { bg: '#07070F', accent: '#22D3EE', accent2: '#22D3EE', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'enerjik', subBox: false },
  sinema: { bg: '#0A0A0A', accent: '#FFB020', accent2: '#FFB020', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'fragman', subBox: false },
  tiyatro: { bg: '#1A0508', accent: '#D4A24C', accent2: '#E7BE6E', ink: '#FFFFFF', sub: '#FFFFFF', tone: 'ağırbaşlı', subBox: false },
}

export type KulturFrame = CatFrame & { style: KulturStyle; kultur?: KulturFacts | null }

const fadeIn = (f: CatFrame) => span(f.t, 0.05, 0.45)

/** Dikdörtgenin dışını boyamak için kırpma. */
function clipOutsideRect(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r = 0) {
  ctx.beginPath()
  ctx.rect(0, 0, REEL_W, REEL_H)
  if (r > 0) {
    // ters yönde yuvarlak köşeli dikdörtgen
    ctx.moveTo(x + r, y)
    ctx.arcTo(x, y, x, y + r, r)
    ctx.lineTo(x, y + h - r)
    ctx.arcTo(x, y + h, x + r, y + h, r)
    ctx.lineTo(x + w - r, y + h)
    ctx.arcTo(x + w, y + h, x + w, y + h - r, r)
    ctx.lineTo(x + w, y + r)
    ctx.arcTo(x + w, y, x + w - r, y, r)
    ctx.closePath()
  } else {
    ctx.moveTo(x, y)
    ctx.lineTo(x, y + h)
    ctx.lineTo(x + w, y + h)
    ctx.lineTo(x + w, y)
    ctx.closePath()
  }
  ctx.clip('evenodd')
}

function pill(ctx: SKRSContext2D, text: string, x: number, y: number, o: { bg?: string; stroke?: string; fg: string; size?: number; r?: number }): number {
  const size = o.size ?? 32
  ctx.font = `${size}px ${FONT_XB}`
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

function seed(s: string): () => number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  let a = h >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let r = Math.imul(a ^ (a >>> 15), 1 | a)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

// ── PAPARAZZİ ───────────────────────────────────────────────────────────────
function sparkle(ctx: SKRSContext2D, x: number, y: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x, y - r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.quadraticCurveTo(x, y, x, y + r)
  ctx.quadraticCurveTo(x, y, x - r, y)
  ctx.quadraticCurveTo(x, y, x, y - r)
  ctx.fill()
}

function drawPaparazzi(ctx: SKRSContext2D, f: KulturFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  ctx.save()
  // pembe ton + alttan koyulaşma
  ctx.globalAlpha *= fadeIn(f)
  ctx.fillStyle = 'rgba(90,10,50,0.22)'
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  const g = ctx.createLinearGradient(0, 0, 0, REEL_H)
  g.addColorStop(0, 'rgba(18,6,12,0.45)')
  g.addColorStop(0.3, 'rgba(18,6,12,0)')
  g.addColorStop(0.42, 'rgba(18,6,12,0.35)')
  g.addColorStop(0.6, 'rgba(18,6,12,0.88)')
  g.addColorStop(1, lk.bg)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.restore()
  // foto flaşları
  const r = seed(f.headline)
  ctx.save()
  ctx.globalAlpha *= ok
  for (let i = 0; i < 4; i++) {
    const x = 120 + r() * 840
    const y = 280 + r() * 480
    const ph = (t + i * 0.63 + r() * 0.4) % 2.3
    const a = t < 0.3 ? 0 : Math.exp(-ph * 9)
    if (a < 0.02) continue
    const rg = ctx.createRadialGradient(x, y, 0, x, y, 170)
    rg.addColorStop(0, `rgba(255,255,255,${a})`)
    rg.addColorStop(0.3, `rgba(255,255,255,${a * 0.55})`)
    rg.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = rg
    ctx.fillRect(x - 170, y - 170, 340, 340)
  }
  // parıltılar
  ctx.fillStyle = '#FFD1E3'
  for (let i = 0; i < 4; i++) {
    const x = 140 + r() * 800
    const y = 300 + r() * 520
    const k = 0.45 + 0.55 * Math.abs(Math.sin(t * 2.2 + i * 1.3))
    ctx.globalAlpha = ok * k * span(t, 0.3, 0.7)
    sparkle(ctx, x, y, 18 + 14 * k)
  }
  ctx.restore()
  // pembe çerçeve (üst kenarda kırık)
  ctx.save()
  ctx.globalAlpha *= ok * span(t, 0.15, 0.45)
  ctx.strokeStyle = lk.accent
  ctx.lineWidth = 10
  const m = 36
  ctx.beginPath()
  ctx.moveTo(REEL_W * 0.6, m)
  ctx.lineTo(m, m)
  ctx.lineTo(m, REEL_H - m)
  ctx.lineTo(REEL_W - m, REEL_H - m)
  ctx.lineTo(REEL_W - m, m + 14)
  ctx.lineTo(REEL_W * 0.6, m + 14)
  ctx.stroke()
  ctx.restore()
  // etiketler
  const tk = span(t, 0.5, 0.8) * ok
  if (tk > 0) {
    ctx.save()
    ctx.globalAlpha *= tk
    ctx.translate(-(1 - tk) * 60, 0)
    const w = pill(ctx, up(f.category && !/magazin/i.test(f.category) ? f.category : 'Magazin'), TX, 800, { bg: lk.accent, fg: '#fff', size: 32 })
    if (f.place) pill(ctx, up(f.place), TX + w + 16, 800, { stroke: lk.accent, fg: '#FF9CC2', size: 32 })
    ctx.restore()
  }
  // başlık: vurgu kelimenin altında pembe bant
  const hk = span(t, 0.7, 1.05) * ok
  if (hk > 0) {
    ctx.save()
    ctx.globalAlpha *= hk
    const { size, lines } = fitLines(ctx, f.headline, (s) => `${s}px ${FONT_XB}`, [76, 68, 60, 54], TW + 20, 3)
    const lh = Math.round(size * 1.14)
    const words = f.headline.split(/\s+/).filter(Boolean)
    const em = words.length > 2 ? emphasisIndex(words) : -1
    ctx.font = `${size}px ${FONT_XB}`
    ctx.textBaseline = 'top'
    const sp = ctx.measureText(' ').width
    let wi = 0
    const y0 = 880 + (1 - hk) * 30
    lines.forEach((l, li) => {
      let x = TX
      for (const w of l.split(' ')) {
        const ww = ctx.measureText(w).width
        if (wi === em) {
          ctx.fillStyle = lk.accent
          ctx.fillRect(x - 6, y0 + li * lh + size * 0.58, (ww + 12) * span(t, 1, 1.35), size * 0.42)
        }
        ctx.fillStyle = '#fff'
        ctx.fillText(w, x, y0 + li * lh)
        x += ww + sp
        wi++
      }
    })
    ctx.restore()
  }
}

// ── BÖLÜM KARTI (dizi / TV) ─────────────────────────────────────────────────
const SCR = { x: 84, y: 370, w: 912, h: 540, b: 18 }

function drawDiziTv(ctx: SKRSContext2D, f: KulturFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const k = f.kultur
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  clipOutsideRect(ctx, SCR.x + SCR.b, SCR.y + SCR.b, SCR.w - 2 * SCR.b, SCR.h - 2 * SCR.b, 16)
  const g = ctx.createRadialGradient(REEL_W / 2, 560, 60, REEL_W / 2, 560, 1300)
  g.addColorStop(0, '#2b1f5c')
  g.addColorStop(0.5, lk.bg)
  g.addColorStop(1, '#0a0716')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.restore()
  // ekran çerçevesi
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  ctx.shadowColor = 'rgba(0,0,0,0.6)'
  ctx.shadowBlur = 50
  ctx.strokeStyle = '#2A2350'
  ctx.lineWidth = SCR.b
  roundRectPath(ctx, SCR.x + SCR.b / 2, SCR.y + SCR.b / 2, SCR.w - SCR.b, SCR.h - SCR.b, 26)
  ctx.stroke()
  ctx.shadowBlur = 0
  ctx.strokeStyle = '#4a3d8a'
  ctx.lineWidth = 3
  roundRectPath(ctx, SCR.x - 1, SCR.y - 1, SCR.w + 2, SCR.h + 2, 34)
  ctx.stroke()
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= ok
  ctx.save()
  ctx.globalAlpha *= span(t, 0.2, 0.5)
  label(ctx, up(f.category), TX, SAFE.top + 44, lk.accent, 32, 4)
  ctx.restore()
  if (k?.episode) {
    ctx.save()
    ctx.globalAlpha *= span(t, 0.5, 0.8)
    pill(ctx, up(k.episode), SCR.x + 40, SCR.y + 40, { bg: 'rgba(0,0,0,0.66)', fg: '#fff', size: 28, r: 10 })
    ctx.restore()
  }
  // ilerleme çubuğu
  ctx.fillStyle = 'rgba(255,255,255,0.13)'
  roundRectPath(ctx, SCR.x, 930, SCR.w, 10, 5)
  ctx.fill()
  ctx.fillStyle = '#7C5CFF'
  roundRectPath(ctx, SCR.x, 930, Math.max(10, SCR.w * 0.64 * span(t, 0.5, 1.9)), 10, 5)
  ctx.fill()
  // çipler
  let y = 980
  const ck = span(t, 0.7, 1) * ok
  const chips = [k?.showTag, k?.airTime].filter(Boolean) as string[]
  if (chips.length) {
    ctx.save()
    ctx.globalAlpha = ck
    let x = TX - (1 - ck) * 50
    chips.forEach((c, i) => {
      x += pill(ctx, c, x, y, i === 0 && k?.showTag ? { bg: '#7C5CFF', fg: '#fff', size: 32, r: 12 } : { bg: 'rgba(255,255,255,0.08)', fg: '#D6CCFF', size: 32, r: 12 }) + 14
    })
    ctx.restore()
    y += 86
  }
  ctx.restore()
  headlineBlock(ctx, f.headline, y, (s) => `${s}px ${FONT_XB}`, [64, 58, 52], lk.ink, chips.length ? 2 : 3, span(t, 0.85, 1.2) * ok)
}

// ── PROFİL (sanatçı) ────────────────────────────────────────────────────────
const CIRC = { x: REEL_W / 2, y: 630, r: 240 }

function drawSanatci(ctx: SKRSContext2D, f: KulturFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const k = f.kultur
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  ctx.beginPath()
  ctx.rect(0, 0, REEL_W, REEL_H)
  ctx.arc(CIRC.x, CIRC.y, CIRC.r, 0, Math.PI * 2, true)
  ctx.clip('evenodd')
  ctx.fillStyle = lk.bg
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  const g = ctx.createRadialGradient(CIRC.x, CIRC.y, CIRC.r, CIRC.x, CIRC.y, 700)
  g.addColorStop(0, 'rgba(232,181,74,0.16)')
  g.addColorStop(1, 'rgba(232,181,74,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  ctx.strokeStyle = lk.accent
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.arc(CIRC.x, CIRC.y, CIRC.r + 4, 0, Math.PI * 2)
  ctx.stroke()
  ctx.globalAlpha *= 0.55 * ok
  ctx.lineWidth = 4
  ctx.setLineDash([18, 14])
  ctx.lineDashOffset = -t * 24
  ctx.beginPath()
  ctx.arc(CIRC.x, CIRC.y, CIRC.r + 34, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= ok * span(t, 0.2, 0.5)
  label(ctx, up(f.category), TX, SAFE.top + 44, lk.accent, 32, 4)
  ctx.restore()
  // ad + başlık (ortalı)
  const center = (text: string, y: number, font: (s: number) => string, sizes: number[], color: string, maxLines: number, a: number): number => {
    const { size, lines } = fitLines(ctx, text, font, sizes, TW + 40, maxLines)
    const lh = Math.round(size * 1.16)
    ctx.save()
    ctx.globalAlpha *= a
    ctx.font = font(size)
    ctx.fillStyle = color
    ctx.textBaseline = 'top'
    lines.forEach((l, i) => ctx.fillText(l, REEL_W / 2 - ctx.measureText(l).width / 2 - 20, y + i * lh + (1 - a) * 24))
    ctx.restore()
    return y + lines.length * lh
  }
  const nk = span(t, 0.6, 0.95) * ok
  if (k?.artist) {
    const ye = center(k.artist, 940, (s) => `${s}px ${FONT_CASLON_B}`, [96, 86, 76], '#F6E7C6', 1, nk)
    // başlık sanatçı adıyla başlıyorsa ad tekrar yazılmaz («Deniz Yalın yeni albümünü …» → «Yeni albümünü …»)
    const rest = f.headline.startsWith(`${k.artist} `) ? f.headline.slice(k.artist.length + 1) : f.headline
    const sub = rest === f.headline ? rest : rest.charAt(0).toLocaleUpperCase('tr-TR') + rest.slice(1)
    center(sub, ye + 14, (s) => `${s}px ${FONT_XB}`, [44, 40, 36], 'rgba(255,255,255,0.88)', 2, span(t, 0.8, 1.15) * ok)
  } else {
    center(f.headline, 940, (s) => `${s}px ${FONT_CASLON_B}`, [72, 64, 58], '#F6E7C6', 3, nk)
  }
  // alıntı balonu
  if (k?.quote) {
    const qk = span(t, 1.2, 1.55) * ok
    if (qk > 0) {
      ctx.save()
      const { size, lines } = fitLines(ctx, `“${k.quote}”`, (s) => `italic ${s}px ${FONT_CASLON}`, [40, 36, 32], 500, 3)
      ctx.font = `italic ${size}px ${FONT_CASLON}`
      const lh = Math.round(size * 1.22)
      const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 56
      const h = lines.length * lh + 36
      const x = TX + TW + 20 - w + (1 - qk) * 80
      const y = 760
      ctx.globalAlpha *= qk
      ctx.fillStyle = lk.accent
      ctx.beginPath()
      ctx.moveTo(x + 28, y)
      ctx.arcTo(x + w, y, x + w, y + h, 28)
      ctx.arcTo(x + w, y + h, x, y + h, 4)
      ctx.arcTo(x, y + h, x, y, 28)
      ctx.arcTo(x, y, x + w, y, 28)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#1a1206'
      ctx.textBaseline = 'top'
      lines.forEach((l, i) => ctx.fillText(l, x + 28, y + 18 + i * lh))
      ctx.restore()
    }
  }
}

// ── SAHNE BİLETİ (konser) ───────────────────────────────────────────────────
const STAGE_H = 900
const TK = { x: 84, y: 820, w: 912, h: 360, stub: 252 }

function drawKonser(ctx: SKRSContext2D, f: KulturFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const k = f.kultur
  const a0 = fadeIn(f)
  ctx.save()
  ctx.globalAlpha *= a0
  // sahne: görüntü kararır, alta doğru zemine karışır
  ctx.fillStyle = 'rgba(7,7,15,0.5)'
  ctx.fillRect(0, 0, REEL_W, STAGE_H)
  const g = ctx.createLinearGradient(0, STAGE_H - 360, 0, STAGE_H)
  g.addColorStop(0, 'rgba(7,7,15,0)')
  g.addColorStop(1, lk.bg)
  ctx.fillStyle = g
  ctx.fillRect(0, STAGE_H - 360, REEL_W, 360)
  ctx.fillStyle = lk.bg
  ctx.fillRect(0, STAGE_H, REEL_W, REEL_H - STAGE_H)
  // ışık hüzmeleri
  ctx.globalCompositeOperation = 'lighter'
  const beams: Array<[number, string, number]> = [[250, '34,211,238', 0], [540, '168,85,247', 1.1], [830, '34,211,238', 2.2]]
  for (const [x, c, ph] of beams) {
    ctx.save()
    ctx.translate(x, -40)
    ctx.rotate(Math.sin(t * 1.1 + ph) * 0.24)
    const bg = ctx.createLinearGradient(0, 0, 0, 980)
    bg.addColorStop(0, `rgba(${c},0.5)`)
    bg.addColorStop(1, `rgba(${c},0)`)
    ctx.fillStyle = bg
    ctx.beginPath()
    ctx.moveTo(-14, 0)
    ctx.lineTo(14, 0)
    ctx.lineTo(150, 980)
    ctx.lineTo(-150, 980)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  ctx.globalCompositeOperation = 'source-over'
  // ekolayzer
  ctx.globalAlpha = a0 * ok * 0.85
  const n = 12
  const bw = (TW + 20 - (n - 1) * 10) / n
  for (let i = 0; i < n; i++) {
    const h = 30 + 130 * Math.abs(Math.sin(t * (3.2 + (i % 4) * 0.7) + i * 1.9))
    const eg = ctx.createLinearGradient(0, 700 - h, 0, 700)
    eg.addColorStop(0, '#22D3EE')
    eg.addColorStop(1, '#A855F7')
    ctx.fillStyle = eg
    roundRectPath(ctx, TX + i * (bw + 10), 700 - h, bw, h, 6)
    ctx.fill()
  }
  // kalabalık silueti
  ctx.globalAlpha = a0
  ctx.fillStyle = '#000'
  for (let x = -20, i = 0; x < REEL_W + 60; x += 70, i++) {
    const r = 34 + ((i * 37) % 17)
    ctx.beginPath()
    ctx.arc(x, 780 + ((i * 53) % 30), r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillRect(0, 800, REEL_W, 100)
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= ok * span(t, 0.2, 0.5)
  ctx.fillStyle = 'rgba(7,7,15,0.78)'
  roundRectPath(ctx, TX - 16, SAFE.top + 28, 210, 64, 12)
  ctx.fill()
  label(ctx, up(f.category), TX, SAFE.top + 44, lk.accent, 32, 4)
  ctx.restore()
  // bilet
  const tk = span(t, 0.5, 0.9) * ok
  if (tk > 0) {
    const stub = k?.day ? TK.stub : 0
    const y = TK.y + (1 - tk) * 40
    ctx.save()
    ctx.globalAlpha *= tk
    ctx.shadowColor = 'rgba(0,0,0,0.7)'
    ctx.shadowBlur = 40
    ctx.fillStyle = '#14142A'
    roundRectPath(ctx, TK.x, y, TK.w, TK.h, 24)
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.strokeStyle = 'rgba(168,85,247,0.35)'
    ctx.lineWidth = 2
    ctx.stroke()
    const sx = TK.x + TK.w - stub
    if (stub) {
      ctx.fillStyle = lk.bg
      for (const cy of [y, y + TK.h]) {
        ctx.beginPath()
        ctx.arc(sx, cy, 22, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'
      ctx.lineWidth = 4
      ctx.setLineDash([12, 10])
      ctx.beginPath()
      ctx.moveTo(sx, y + 30)
      ctx.lineTo(sx, y + TK.h - 30)
      ctx.stroke()
      ctx.setLineDash([])
      const cx = sx + stub / 2
      ctx.textBaseline = 'top'
      ctx.font = `110px ${FONT_BLACK}`
      ctx.fillStyle = lk.accent
      ctx.fillText(k!.day!, cx - ctx.measureText(k!.day!).width / 2, y + 62)
      ctx.font = `40px ${FONT_XB}`
      ctx.fillStyle = '#C084FC'
      const mo = up(k!.month!)
      ctx.fillText(mo, cx - ctx.measureText(mo).width / 2, y + 190)
      if (k!.time) {
        ctx.font = `32px ${FONT_MD}`
        ctx.fillStyle = 'rgba(255,255,255,0.8)'
        ctx.fillText(k!.time, cx - ctx.measureText(k!.time).width / 2, y + 250)
      }
    }
    const lw = TK.w - stub - 72
    const { size, lines } = fitLines(ctx, f.headline, (s) => `${s}px ${FONT_XB}`, [54, 48, 44, 40], lw, 3)
    const lh = Math.round(size * 1.12)
    const venue = [k?.venue, f.place && !(k?.venue ?? '').includes(f.place) ? f.place : null].filter(Boolean).join(' · ')
    const blockH = lines.length * lh + (venue ? 52 : 0)
    let yy = y + (TK.h - blockH) / 2
    ctx.font = `${size}px ${FONT_XB}`
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'top'
    lines.forEach((l, i) => ctx.fillText(l, TK.x + 36, yy + i * lh))
    yy += lines.length * lh + 16
    if (venue) {
      const { size: vs, lines: vl } = fitLines(ctx, venue, (s) => `${s}px ${FONT_MD}`, [30, 27, 24], lw, 1)
      ctx.font = `${vs}px ${FONT_MD}`
      ctx.fillStyle = '#A5B4FC'
      ctx.fillText(vl[0]!, TK.x + 36, yy)
    }
    ctx.restore()
  }
  if (k?.ticketSale) {
    const sk = span(t, 1.3, 1.55) * ok
    if (sk > 0) {
      ctx.save()
      ctx.translate(TK.x + TK.w - 190, TK.y - 14)
      ctx.rotate(0.07)
      ctx.scale(1 + (1 - sk), 1 + (1 - sk))
      ctx.globalAlpha *= sk
      ctx.font = `30px ${FONT_BLACK}`
      const text = 'BİLETLER SATIŞTA'
      const w = ctx.measureText(text).width + 44
      pill(ctx, text, -w / 2, -26, { bg: '#A855F7', fg: '#fff', size: 30, r: 12 })
      ctx.restore()
    }
  }
}

// ── VİZYON (sinema) ─────────────────────────────────────────────────────────
const FILM = { x: 56, top: KULTUR_BOX.sinema.top, h: KULTUR_BOX.sinema.h }

function drawSinema(ctx: SKRSContext2D, f: KulturFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const k = f.kultur
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  clipOutsideRect(ctx, FILM.x, FILM.top, REEL_W - 2 * FILM.x, FILM.h)
  ctx.fillStyle = lk.bg
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.restore()
  // film şeridi kenarları (delikler kayar)
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, FILM.x, REEL_H)
  ctx.fillRect(REEL_W - FILM.x, 0, FILM.x, REEL_H)
  ctx.fillStyle = '#2a2a2a'
  const off = (t * 70) % 92
  for (let y = -92 + off; y < REEL_H; y += 92) {
    roundRectPath(ctx, 16, y, 24, 30, 4)
    ctx.fill()
    roundRectPath(ctx, REEL_W - 40, y, 24, 30, 4)
    ctx.fill()
  }
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= ok * span(t, 0.2, 0.5)
  const date = k?.day ? `${k.day} ${k.month}` : null
  const w = pill(ctx, k?.vizyon ? 'VİZYONDA' : 'SİNEMA', TX, SAFE.top + 32, { bg: lk.accent, fg: '#111', size: 32, r: 4 })
  if (date) {
    ctx.font = `32px ${FONT_XB}`
    ctx.fillStyle = lk.accent
    ctx.textBaseline = 'middle'
    ctx.fillText(date, TX + w + 20, SAFE.top + 32 + 29)
  }
  ctx.restore()
  // afiş başlığı
  const hk = span(t, 0.6, 0.95) * ok
  let y = FILM.top + FILM.h + 40
  if (hk > 0) {
    ctx.save()
    const { size, lines } = fitLines(ctx, up(f.headline), (s) => `${s}px ${FONT_ANTON}`, [96, 86, 76, 68], TW + 20, 2)
    const lh = Math.round(size * 1.04)
    ctx.globalAlpha *= hk
    ctx.font = `${size}px ${FONT_ANTON}`
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'top'
    lines.forEach((l, i) => ctx.fillText(l, TX, y + i * lh + (1 - hk) * 24))
    ctx.restore()
    y += lines.length * lh + 22
  }
  const meta = [k?.genre, k?.duration].filter(Boolean) as string[]
  if (meta.length && y < CONTENT_END - 40) {
    ctx.save()
    const mk = span(t, 1, 1.3) * ok
    ctx.globalAlpha *= mk
    let x = TX - (1 - mk) * 40
    for (const m of meta) x += pill(ctx, m, x, y, { stroke: 'rgba(255,176,32,0.55)', fg: '#FFD58A', size: 28, r: 8 }) + 14
    ctx.restore()
  }
}

// ── PERDE (tiyatro) ─────────────────────────────────────────────────────────
const STAGE_T = KULTUR_BOX.tiyatro.h

function curtain(ctx: SKRSContext2D, x: number, w: number) {
  const g = ctx.createLinearGradient(x, 0, x + w, 0)
  const folds = Math.max(3, Math.round(w / 60))
  for (let i = 0; i <= folds; i++) {
    g.addColorStop(i / folds, i % 2 ? '#6a1220' : '#a32a3a')
  }
  ctx.fillStyle = g
  ctx.fillRect(x, 0, w, STAGE_T)
  const s = ctx.createLinearGradient(0, STAGE_T - 160, 0, STAGE_T)
  s.addColorStop(0, 'rgba(0,0,0,0)')
  s.addColorStop(1, 'rgba(0,0,0,0.5)')
  ctx.fillStyle = s
  ctx.fillRect(x, STAGE_T - 160, w, 160)
}

function drawTiyatro(ctx: SKRSContext2D, f: KulturFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const k = f.kultur
  const a0 = fadeIn(f)
  ctx.save()
  ctx.globalAlpha *= a0
  // spot ışığı: ortası açık, kenarlar koyu
  const sg = ctx.createRadialGradient(REEL_W / 2, STAGE_T * 0.45, 120, REEL_W / 2, STAGE_T * 0.45, 640)
  sg.addColorStop(0, 'rgba(255,214,150,0.12)')
  sg.addColorStop(0.55, 'rgba(26,5,8,0.25)')
  sg.addColorStop(1, 'rgba(26,5,8,0.92)')
  ctx.fillStyle = sg
  ctx.fillRect(0, 0, REEL_W, STAGE_T)
  ctx.fillStyle = lk.bg
  ctx.fillRect(0, STAGE_T, REEL_W, REEL_H - STAGE_T)
  // perde açılır (560 → 230)
  const cw = 230 + 330 * (1 - span(t, 0.2, 1.8))
  curtain(ctx, 0, cw)
  curtain(ctx, REEL_W - cw, cw)
  // saçak
  ctx.fillStyle = '#7a1726'
  ctx.fillRect(0, 0, REEL_W, 56)
  for (let x = 0; x < REEL_W + 75; x += 150) {
    ctx.beginPath()
    ctx.arc(x + 75, 56, 75, 0, Math.PI)
    ctx.fill()
  }
  ctx.fillStyle = lk.accent
  ctx.fillRect(0, 52, REEL_W, 6)
  ctx.restore()
  // oyun programı kartı
  const bk = span(t, 1.1, 1.5) * ok
  if (bk <= 0) return
  const lines: Array<[string, string]> = []
  const where = [k?.venue, k?.dateRange].filter(Boolean).join(' · ')
  if (where) lines.push(['Sahne:', where])
  if (k?.director) lines.push(['Yöneten:', k.director])
  ctx.save()
  const tl = fitLines(ctx, f.headline, (s) => `${s}px ${FONT_CASLON_B}`, [66, 58, 52], TW - 60, 2)
  const tlh = Math.round(tl.size * 1.12)
  const h = 36 + 34 + 16 + tl.lines.length * tlh + 14 + lines.length * 44 + 36
  const y = 800 + (1 - bk) * 40
  ctx.globalAlpha *= bk
  ctx.shadowColor = 'rgba(0,0,0,0.7)'
  ctx.shadowBlur = 50
  ctx.fillStyle = '#F4EBDD'
  roundRectPath(ctx, TX, y, TW + 20, h, 6)
  ctx.fill()
  ctx.shadowBlur = 0
  ctx.fillStyle = '#8B1E2D'
  ctx.fillRect(TX, y, TW + 20, 10)
  label(ctx, k?.premiere ? 'TİYATRO · PRÖMİYER' : 'TİYATRO', TX + 44, y + 40, '#8B1E2D', 28, 4)
  ctx.font = `${tl.size}px ${FONT_CASLON_B}`
  ctx.fillStyle = '#2a1a14'
  ctx.textBaseline = 'top'
  let yy = y + 40 + 34 + 16
  tl.lines.forEach((l, i) => ctx.fillText(l, TX + 44, yy + i * tlh))
  yy += tl.lines.length * tlh + 14
  for (const [a, b] of lines) {
    ctx.font = `30px ${FONT_XB}`
    ctx.fillStyle = '#8B1E2D'
    ctx.fillText(a, TX + 44, yy)
    const aw = ctx.measureText(a).width + 12
    const { size } = fitLines(ctx, b, (s) => `${s}px ${FONT_MD}`, [30, 27, 24], TW - 60 - aw, 1)
    ctx.font = `${size}px ${FONT_MD}`
    ctx.fillStyle = '#5a4636'
    ctx.fillText(b, TX + 44 + aw, yy + (30 - size) / 2)
    yy += 44
  }
  ctx.restore()
}

export function kulturChunking(_s: KulturStyle): [number, number] {
  return [5, 36]
}
export const kulturHeadStays = (_s: KulturStyle) => true
export const kulturKeepsBackdrop = (_s: KulturStyle) => false

export function drawKulturStyle(ctx: SKRSContext2D, f: KulturFrame): void {
  const lk = LOOK[f.style]
  switch (f.style) {
    case 'paparazzi':
      drawPaparazzi(ctx, f, lk)
      break
    case 'dizi_tv':
      drawDiziTv(ctx, f, lk)
      break
    case 'sanatci':
      drawSanatci(ctx, f, lk)
      break
    case 'konser':
      drawKonser(ctx, f, lk)
      break
    case 'sinema':
      drawSinema(ctx, f, lk)
      break
    case 'tiyatro':
      drawTiyatro(ctx, f, lk)
      break
  }
  presenter(ctx, f, lk)
  karaoke(ctx, f, lk)
}
