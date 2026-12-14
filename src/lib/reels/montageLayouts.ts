/**
 * MONTAJ ŞABLONLARI (Aralık 2026): haber videosunun sahne akışı üstüne üç düzen + NaHaber dikey filigranı.
 *
 * - hizli: Hızlı kesim + kelime altyazı. Haber cümlesi 2–3 kelimelik parçalar halinde, sırayla belirir.
 * - bolunmus: Bölünmüş ekran. Üst yarıda sahnenin görüntüsü, alt yarıda başka bir fotoğraf (yoksa aynı görüntü).
 * - kaynak: Kaynak kartı. Haber cümlesi beyaz alıntı kartında; kaynak adı varsa altında yazılır.
 * Her montaj şablonunda sağ üstte NaHaber.com dikey filigranı (logo renkleri: «Na» ve «.com» beyaz, «Haber» marka kırmızısı).
 *
 * Bu dosya yalnız çizim ve geometri içerir; sahne planı ve medya kaynağı renderScenes'te kalır.
 */
import type { Image, SKRSContext2D } from '@napi-rs/canvas'
import { REEL_H, REEL_W, wrapLines } from './timeline'
import { FONT_XB, RED, WHITE } from './reelTheme'

/** sosyal = «Sosyal Haber» (12 Ara): tam ekran video, sola yaslı açılış başlığı, ortalı kelime altyazısı */
export type MontajStyle = 'hizli' | 'bolunmus' | 'kaynak' | 'sosyal'

/** Dikey filigranın sağ kenardaki yazı tabanı (x) ve üst konumu (y). */
/**
 * DİKEY FİLİGRAN (14 Ara 2026): bütün şablonlarda aynı, sağ üst kenarda yukarıdan aşağı «NaHaber.com».
 * Önce yalnız altyazılı haberde 58 px idi; editör isteğiyle tüm şablonlara ve biraz küçük (46 px).
 */
export const MONTAJ_WM = { x: REEL_W - 56, top: 230, size: 46 } as const

/** Haber cümlesini en fazla `perChunk` kelimelik parçalara böler (hızlı kesim). */
export function wordChunks(text: string, perChunk = 3): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const out: string[] = []
  for (let i = 0; i < words.length; i += perChunk) out.push(words.slice(i, i + perChunk).join(' '))
  return out.length ? out : ['']
}

/** Sahnenin yerel ilerlemesine (0–1) göre hangi parçanın gösterildiği. */
export function chunkIndexAt(count: number, local: number): number {
  if (count <= 1) return 0
  return Math.min(count - 1, Math.floor(Math.max(0, Math.min(0.9999, local)) * count))
}

/** Bölünmüş ekranda alt yarının üstüne oturduğu sınır (y). */
export const SPLIT_Y = Math.round(REEL_H / 2)

/**
 * Bütün şablonların ortak filigranı: yalnız NaHaber imzalı videoda (imzasız / özel imzada çizilmez),
 * kapanış kartından önce söner (kapanış kartının kendi markası var).
 */
export function drawBrandWatermark(ctx: SKRSContext2D, t: number, endStart: number, brand: { sig?: unknown }): void {
  if (brand.sig) return
  const k = 1 - Math.max(0, Math.min(1, (t - (endStart - 0.4)) / 0.4))
  if (k > 0) drawVerticalWatermark(ctx, 0.92 * k)
}

/** Sağ üstte dikey NaHaber.com filigranı: metin yukarıdan aşağıya okunur (saat yönünde 90°). */
export function drawVerticalWatermark(ctx: SKRSContext2D, alpha = 1): void {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(MONTAJ_WM.x, MONTAJ_WM.top)
  ctx.rotate(Math.PI / 2)
  ctx.font = `${MONTAJ_WM.size}px ${FONT_XB}`
  ctx.textBaseline = 'alphabetic'
  ctx.shadowColor = 'rgba(0,0,0,0.5)'
  ctx.shadowBlur = 8
  let x = 0
  for (const [txt, color] of [['Na', WHITE], ['Haber', RED], ['.com', WHITE]] as const) {
    ctx.fillStyle = color
    ctx.fillText(txt, x, 0)
    x += ctx.measureText(txt).width
  }
  ctx.restore()
}

/** Hızlı kesim: alttaki kelime parçası (koyu kutuda, büyük beyaz yazı). */
export function drawWordChunk(ctx: SKRSContext2D, chunk: string, alpha: number, accent: string = RED): void {
  if (!chunk || alpha <= 0) return
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.font = `66px ${FONT_XB}`
  const lines = wrapLines((s) => ctx.measureText(s).width, chunk, REEL_W - 200, 3)
  const lh = 80
  const boxH = lines.length * lh + 36
  const top = 1240
  ctx.fillStyle = 'rgba(0,0,0,0.6)'
  roundRect(ctx, 60, top - 18, REEL_W - 120, boxH, 22)
  ctx.fillStyle = accent
  ctx.fillRect(60, top - 18, 10, boxH)
  ctx.fillStyle = WHITE
  ctx.textBaseline = 'top'
  ctx.textAlign = 'center'
  lines.forEach((line, k) => ctx.fillText(line, REEL_W / 2, top + k * lh))
  ctx.restore()
}

/** Bölünmüş ekran: alt yarıya görüntüyü «cover» ile yerleştirir ve ortaya kırmızı çizgi koyar. */
export function drawSplitBottom(ctx: SKRSContext2D, img: Image, zoom = 1): void {
  const w = REEL_W
  const h = REEL_H - SPLIT_Y
  const s = Math.max(w / img.width, h / img.height) * zoom
  const dw = img.width * s
  const dh = img.height * s
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, SPLIT_Y, w, h)
  ctx.clip()
  ctx.drawImage(img, (w - dw) / 2, SPLIT_Y + (h - dh) / 2, dw, dh)
  ctx.restore()
  ctx.fillStyle = RED
  ctx.fillRect(0, SPLIT_Y - 5, w, 10)
}

/** Kaynak kartı: beyaz kart, koyu alıntı metni ve isteğe bağlı kaynak satırı. */
export function drawSourceCard(ctx: SKRSContext2D, quote: string, source: string | null, alpha: number): void {
  if (alpha <= 0 || !quote) return
  ctx.save()
  ctx.globalAlpha = alpha
  const cardW = REEL_W - 180
  const x = 90
  ctx.font = `50px ${FONT_XB}`
  const lines = wrapLines((s) => ctx.measureText(s).width, quote, cardW - 100, 6)
  const lh = 66
  const cardH = lines.length * lh + (source ? 170 : 110)
  const top = 1000 - cardH / 2
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = 24
  ctx.fillStyle = WHITE
  roundRect(ctx, x, top, cardW, cardH, 28)
  ctx.shadowBlur = 0
  ctx.fillStyle = RED
  ctx.fillRect(x + 50, top + 40, 80, 8)
  ctx.fillStyle = '#111111'
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  lines.forEach((line, k) => ctx.fillText(line, x + 50, top + 80 + k * lh))
  if (source) {
    ctx.font = `34px ${FONT_XB}`
    ctx.fillStyle = '#555555'
    ctx.fillText(`${source} hesabından açıklama`, x + 50, top + cardH - 70)
  }
  ctx.restore()
}

function roundRect(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
  ctx.fill()
}

/** SOSYAL HABER: açılış başlığı — sola yaslı, kalın beyaz, gölgeli; kutu yok (sağdaki filigrana değmez). */
export function drawSocialHeadline(ctx: SKRSContext2D, headline: string, alpha: number): void {
  if (!headline || alpha <= 0) return
  ctx.save()
  ctx.globalAlpha = Math.min(1, alpha)
  let size = 68
  let lines: string[] = []
  for (const s of [68, 62, 56]) {
    size = s
    ctx.font = `${s}px ${FONT_XB}`
    lines = wrapLines((x) => ctx.measureText(x).width, headline, REEL_W - 210, 4)
    if (lines.length <= 3) break
  }
  const lh = Math.round(size * 1.18)
  const bottom = 1440
  const top = bottom - lines.length * lh
  ctx.fillStyle = WHITE
  ctx.textBaseline = 'top'
  ctx.shadowColor = 'rgba(0,0,0,0.75)'
  ctx.shadowBlur = 14
  ctx.shadowOffsetY = 2
  lines.forEach((l, i) => ctx.fillText(l, 62, top + i * lh))
  ctx.restore()
}

/** SOSYAL HABER: anlatım altyazısı — ortalı, kalın beyaz, gölgeli, en çok 2 satır. */
export function drawSocialChunk(ctx: SKRSContext2D, chunk: string, alpha: number): void {
  if (!chunk || alpha <= 0) return
  ctx.save()
  ctx.globalAlpha = Math.min(1, alpha)
  ctx.font = `60px ${FONT_XB}`
  const lines = wrapLines((x) => ctx.measureText(x).width, chunk, REEL_W - 220, 2)
  const lh = 74
  const top = 1330
  ctx.fillStyle = WHITE
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.shadowColor = 'rgba(0,0,0,0.8)'
  ctx.shadowBlur = 14
  ctx.shadowOffsetY = 2
  lines.forEach((l, i) => ctx.fillText(l, REEL_W / 2, top + i * lh))
  ctx.restore()
}
