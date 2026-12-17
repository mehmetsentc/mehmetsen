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
import type { Canvas, Image, SKRSContext2D } from '@napi-rs/canvas'
import { REEL_H, REEL_W, wrapLines } from './timeline'
import { FONT_CASLON_B, FONT_MD, FONT_XB, RED, WHITE } from './reelTheme'
import type { Person, Post } from './montageExtras'

/** sosyal = «Sosyal Haber» (12 Ara): tam ekran video, sola yaslı açılış başlığı, ortalı kelime altyazısı */
export type MontajStyle = 'hizli' | 'bolunmus' | 'kaynak' | 'sosyal'
  /** 17 Ara 2026: gazete yazılı manşet · konuşan kişi · dikkat halkası · gönderi kartı */
  | 'cizgili' | 'konusan' | 'halka' | 'gonderi'
/** Görüntünün bütün ekranı doldurduğu düzenler (alt lacivert bölüm yok). */
export const isFullFrame = (m: MontajStyle | undefined): boolean => m === 'sosyal' || m === 'cizgili' || m === 'konusan' || m === 'halka' || m === 'gonderi'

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
  const top = 1490 // dolgu alanının içinde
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

/** Bölünmüş ekran: alt yarıya görüntüyü «cover» ile yerleştirir; `k` (0–1) açılışta alttan geliş, ortada beyaz çizgi. */
export function drawSplitBottom(ctx: SKRSContext2D, img: Image | Canvas, zoom = 1, k = 1): void {
  const w = REEL_W
  const h = REEL_H - SPLIT_Y
  const s = Math.max(w / img.width, h / img.height) * zoom
  const dw = img.width * s
  const dh = img.height * s
  ctx.save()
  // dikey karede yüzler üst bölümdedir: kırpma yukarıdan başlar, yazı yüzün altında kalır
  ctx.beginPath()
  ctx.rect(0, SPLIT_Y, w, h)
  ctx.clip()
  ctx.drawImage(img as Image, (w - dw) / 2, SPLIT_Y + (h - dh) * 0.28 + h * (1 - k), dw, dh)
  ctx.restore()
  ctx.fillStyle = WHITE
  ctx.fillRect(0, SPLIT_Y - 5, w * k, 10)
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
  // kart görselin alt kısmına ve dolguya oturur; altta boş zemin kalmaz
  const top = 1380 - cardH / 2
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

/** Harf harf silinme: `gone` (0–1) ilerledikçe harfler dağınık kaybolur; sıra her karede aynıdır (altın oran dizisi). */
export function letterErased(i: number, gone: number): boolean {
  return gone >= 1 || ((i + 1) * 0.6180339887) % 1 < gone
}

/** SOSYAL HABER: açılış başlığı — sola yaslı, kalın beyaz, gölgeli; kutu yok (sağdaki filigrana değmez). */
export function drawSocialHeadline(ctx: SKRSContext2D, headline: string, alpha: number, gone = 0, bottom = 1440): void {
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
  const top = bottom - lines.length * lh
  ctx.fillStyle = WHITE
  ctx.textBaseline = 'top'
  ctx.shadowColor = 'rgba(0,0,0,0.75)'
  ctx.shadowBlur = 14
  ctx.shadowOffsetY = 2
  if (gone <= 0) lines.forEach((l, i) => ctx.fillText(l, 62, top + i * lh))
  else {
    let n = 0
    lines.forEach((l, i) => {
      for (let k = 0; k < l.length; k++, n++) if (!letterErased(n, gone)) ctx.fillText(l[k]!, 62 + ctx.measureText(l.slice(0, k)).width, top + i * lh)
    })
  }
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

const ease = (x: number) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3
/** Gazete manşetinin alt sınırı; altında tek satır anlatım yeri kalır (Instagram yazı alanının üstünde). */
const SERIF_BOTTOM = 1400
export const SERIF_CAPTION_Y = 1428

/**
 * ÇİZGİLİ MANŞET: kırmızı çizgi soldan çekilir, gazete yazısıyla başlık kelime kelime soldan gelir.
 * `t` = başlığın başlamasından beri geçen saniye. Uzun başlık küçülür, en çok 4 satır.
 */
export function drawSerifHeadline(ctx: SKRSContext2D, headline: string, t: number, alpha = 1): void {
  if (!headline || t <= 0 || alpha <= 0) return
  ctx.save()
  let size = 74
  let lines: string[] = []
  for (const s of [74, 66, 58, 50]) {
    size = s
    ctx.font = `${s}px ${FONT_CASLON_B}`
    lines = wrapLines((x) => ctx.measureText(x).width, headline, REEL_W - 250, 4)
    if (lines.length <= 3 && !(lines.at(-1) ?? '').endsWith('…')) break
  }
  const lh = Math.round(size * 1.26)
  const top = SERIF_BOTTOM - lines.length * lh
  ctx.globalAlpha = alpha
  ctx.fillStyle = RED
  ctx.fillRect(62, top - 34, 400 * ease(t / 0.6), 6)
  slideWords(ctx, lines, 62, top, lh, t - 0.25, alpha)
  ctx.restore()
}

/** Kelimeler sırayla, soldan kayıp belirerek gelir (yazı tipi ve boyutu çağıran ayarlar). */
function slideWords(ctx: SKRSContext2D, lines: string[], x: number, y: number, lh: number, t: number, alpha: number): void {
  ctx.fillStyle = WHITE
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  ctx.shadowColor = 'rgba(0,0,0,0.55)'
  ctx.shadowBlur = 14
  let i = 0
  lines.forEach((l, li) => {
    let cx = x
    for (const w of l.split(' ')) {
      const k = ease((t - i * 0.09) / 0.45)
      if (k > 0) {
        ctx.globalAlpha = k * alpha
        ctx.fillText(w, cx - (1 - k) * 90, y + li * lh)
      }
      cx += ctx.measureText(`${w} `).width
      i++
    }
  })
}

/** Manşetin altındaki tek satır anlatım (seslendirmeyle akar). */
export function drawSerifCaption(ctx: SKRSContext2D, chunk: string, alpha: number): void {
  if (!chunk || alpha <= 0) return
  ctx.save()
  ctx.globalAlpha = Math.min(1, alpha)
  for (const s of [42, 36, 30]) {
    ctx.font = `${s}px ${FONT_XB}`
    if (ctx.measureText(chunk).width <= REEL_W - 250) break
  }
  ctx.fillStyle = 'rgba(255,255,255,0.86)'
  ctx.textBaseline = 'top'
  ctx.shadowColor = 'rgba(0,0,0,0.6)'
  ctx.shadowBlur = 10
  ctx.fillText(chunk, 62, SERIF_CAPTION_Y)
  ctx.restore()
}

/** KONUŞAN KİŞİ: ad ve unvan soldan gelir. */
export function drawPersonName(ctx: SKRSContext2D, p: Person, t: number, alpha = 1): void {
  if (t <= 0 || alpha <= 0) return
  ctx.save()
  let size = 78
  for (const s of [78, 66, 56, 46]) {
    size = s
    ctx.font = `${s}px ${FONT_CASLON_B}`
    if (ctx.measureText(p.name).width <= REEL_W - 250) break
  }
  ctx.font = `44px ${FONT_MD}`
  const title = p.title ? wrapLines((x) => ctx.measureText(x).width, p.title, REEL_W - 250, 2) : []
  const top = 1430 - title.length * 56 - size * 1.3
  ctx.font = `${size}px ${FONT_CASLON_B}`
  slideWords(ctx, [p.name], 62, top, size, t, alpha)
  ctx.font = `44px ${FONT_MD}`
  slideWords(ctx, title, 62, top + size * 1.3, 56, t - 0.2, alpha)
  ctx.restore()
}

/** DİKKAT HALKASI: `k` (0–1) çizilme, `t` hafif nabız. Konum ve yarıçap ekran pikselidir (ringView). */
export function drawRing(ctx: SKRSContext2D, ring: { x: number; y: number; r: number }, k: number, t: number, alpha = 1): void {
  if (k <= 0 || alpha <= 0) return
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.strokeStyle = '#ff2a2a'
  ctx.lineWidth = 10
  ctx.lineCap = 'round'
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = 12
  ctx.beginPath()
  ctx.arc(ring.x, ring.y, ring.r * (1 + 0.02 * Math.sin(t * 4)), -Math.PI * 0.8, -Math.PI * 0.8 + Math.PI * 2 * ease(k))
  ctx.stroke()
  ctx.restore()
}

/** GÖNDERİ KARTI: beyaz kart belirir ve yavaşça büyür. `t` = kartın başlamasından beri geçen saniye. */
export function drawPostCard(ctx: SKRSContext2D, p: Post, t: number, alpha = 1): void {
  if (!p.text || t <= 0 || alpha <= 0) return
  const k = ease(t / 0.6)
  const w = 840
  const pad = 46
  const head = p.author ? 128 : 0
  let size = 46
  let lines: string[] = []
  ctx.save()
  for (const s of [46, 40, 34]) {
    size = s
    ctx.font = `${s}px ${FONT_MD}`
    lines = wrapLines((x) => ctx.measureText(x).width, p.text, w - pad * 2, 9)
    if (lines.length <= 7) break
  }
  const lh = Math.round(size * 1.36)
  const h = pad * 2 + head + lines.length * lh + (p.date ? 62 : 0)
  // altındaki anlatım altyazısına (1330) değmez
  const cy = Math.min(900, 1270 - h / 2)
  const z = (0.94 + 0.06 * k) * (1 + 0.035 * Math.min(1, t / 8))
  ctx.globalAlpha = k * alpha
  ctx.translate(REEL_W / 2 - 24, cy)
  ctx.scale(z, z)
  ctx.translate(-w / 2, -h / 2)
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = 44
  ctx.fillStyle = WHITE
  roundRect(ctx, 0, 0, w, h, 34)
  ctx.shadowBlur = 0
  ctx.textBaseline = 'top'
  let y = pad
  if (p.author) {
    ctx.fillStyle = '#0b2a5b'
    ctx.beginPath()
    ctx.arc(pad + 46, y + 46, 46, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = WHITE
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `44px ${FONT_XB}`
    ctx.fillText(p.author.charAt(0).toLocaleUpperCase('tr-TR'), pad + 46, y + 48)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillStyle = '#111111'
    ctx.font = `40px ${FONT_XB}`
    ctx.fillText(wrapLines((x) => ctx.measureText(x).width, p.author, w - pad * 2 - 116, 1)[0] ?? '', pad + 116, y + (p.handle ? 2 : 24))
    if (p.handle) {
      ctx.fillStyle = '#5b6474'
      ctx.font = `32px ${FONT_MD}`
      ctx.fillText(wrapLines((x) => ctx.measureText(x).width, p.handle, w - pad * 2 - 116, 1)[0] ?? '', pad + 116, y + 54)
    }
    y += head
  }
  ctx.fillStyle = '#111111'
  ctx.font = `${size}px ${FONT_MD}`
  lines.forEach((l, i) => ctx.fillText(l, pad, y + i * lh))
  if (p.date) {
    ctx.fillStyle = '#737b8a'
    ctx.font = `30px ${FONT_MD}`
    ctx.fillText(p.date, pad, y + lines.length * lh + 22)
  }
  ctx.restore()
}
