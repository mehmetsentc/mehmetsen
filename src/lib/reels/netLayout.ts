/**
 * NET BAKIŞ (17 Ara 2026) — sağlık haberleri için sakin, lacivert zeminli şablon.
 * Görsel bulanık başlar, yalnız ortadaki şerit nettir; sonra tamamı netleşir. Başlık soldan, kısa maddeler
 * sağdan girer ve altları çizilir; başlığın üstünde yeşil etiket bandı (görsele karışarak biter), sonda lacivert kapanış.
 * Saf çizim. Maddeler yalnız haber metninde geçen sıralamadan ya da rakamlardan gelir (uydurma yok).
 */
import { createCanvas, type Canvas, type SKRSContext2D } from '@napi-rs/canvas'
import { FONT_MD, FONT_XB, SAFE, span } from './reelTheme'
import { REEL_H, REEL_W } from './timeline'
import { fitLines, up } from './newsStyles'
import type { KalipFacts } from './kalipFacts'

/** görselin yüksekliği (üstten) */
export const NET_MEDIA_H = 1450
export const NET = { paper: '#08294A', ink: '#FFFFFF', band: '#15803D', mint: '#08294A', line: '#6EE7A0' } as const
const BAND_Y = 1600 // kapanışta bandın geldiği yer
const LABEL_Y = 1318
/** altyazının en alt taban çizgisi (uygulama arayüzünün üstünde) */
const CAP_MAX_Y = 1772
const BAND_H = 64
const FULLW = REEL_W - 2 * SAFE.x
const ease = (k: number) => 1 - (1 - k) ** 3

const ITEM_MAX = 26
const okItem = (s: string) => s.length >= 3 && s.length <= ITEM_MAX && s.split(' ').length <= 3 && !/[.:;!?"“”«»()]/u.test(s)
const cap = (s: string) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1)

/** «…: a, b, c ve d gibi» sıralaması. Sınırı belli olmayan baş ve son parça alınmaz (yarım sözcük yazılmasın). */
export function listedItems(sentence: string): string[] {
  const s = sentence.replace(/\s+/g, ' ').replace(/[.!?…]+$/u, '').trim()
  const parts = s.split(/,\s+/u)
  if (parts.length < 2) return []
  const out: string[] = []
  const first = /(?::|\barasında|\bolarak|\bbaşında)\s+([^:]+)$/u.exec(parts[0]!)
  if (first) out.push(first[1]!.trim())
  for (const p of parts.slice(1, -1)) out.push(p.trim())
  const last = /^(.+?)\s+(?:ve|ile|veya|ya da)\s+(.+)$/u.exec(parts[parts.length - 1]!)
  if (last) {
    out.push(last[1]!.trim())
    const tail = /^(.+?)\s+(?:gibi|bulunuyor|yer alıyor|sayılıyor|görülüyor|geliyor|öne çıkıyor|var)(?:\s|$)/u.exec(last[2]!)
    if (tail) out.push(tail[1]!.trim())
  }
  // araya yan cümle girmişse bu bir sıralama değildir
  return out.length >= 2 && out.every(okItem) ? out.slice(0, 3).map(cap) : []
}

/** Ekrandaki kısa maddeler: önce metindeki sıralama, yoksa etiketi temiz rakamlar; ikisi de yoksa boş. */
export function netItems(kf: Pick<KalipFacts, 'sentences' | 'nums'>): string[] {
  for (const s of kf.sentences) {
    const l = listedItems(s)
    if (l.length) return l
  }
  const nums = kf.nums
    .filter((n) => n.kind === 'count' && !!n.label && !/\d/u.test(n.label))
    .map((n) => `${n.value} ${n.label}`)
    .filter((s) => s.length <= ITEM_MAX)
  return nums.length >= 2 ? nums.slice(0, 3) : []
}

function oneLine(ctx: SKRSContext2D, text: string, size: number, width: number): number {
  ctx.font = `${size}px ${FONT_XB}`
  const w = ctx.measureText(text).width
  const s = w > width ? Math.max(16, Math.floor((size * width) / w)) : size
  ctx.font = `${s}px ${FONT_XB}`
  return ctx.measureText(text).width
}

/** Kapanış bandı: ortada imza, altında kategori. İmzasız videoda yalnız kategori yazılır. */
function band(ctx: SKRSContext2D, o: { y: number; h: number; sign: string | null; category: string }) {
  ctx.fillStyle = NET.band
  ctx.fillRect(0, o.y - o.h / 2, REEL_W, o.h)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#FFFFFF'
  const s = [o.sign, o.category].filter(Boolean).map((v) => up(v!)).join('  ·  ')
  oneLine(ctx, s, 54, REEL_W - SAFE.x * 2)
  ctx.fillText(s, REEL_W / 2, o.y + 2)
}

/** Başlığın üstündeki etiket: sağa doğru görsele karışan yeşil bant; kategori ve varsa yer. Simge yok. */
function netLabel(ctx: SKRSContext2D, f: Pick<NetFrame, 'category' | 'place'>) {
  const g = ctx.createLinearGradient(0, 0, REEL_W, 0)
  g.addColorStop(0, NET.band)
  g.addColorStop(0.45, NET.band)
  g.addColorStop(1, 'rgba(21,128,61,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, LABEL_Y - 32, REEL_W, 64)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#FFFFFF'
  const x = SAFE.x
  const w = oneLine(ctx, up(f.category), 36, 420)
  ctx.fillText(up(f.category), x, LABEL_Y + 2)
  const place = f.place?.trim()
  if (!place) return
  oneLine(ctx, up(place), 26, 250)
  ctx.globalAlpha *= 0.85
  ctx.fillText(up(place), x + w + 22, LABEL_Y + 2)
  ctx.globalAlpha /= 0.85
}

let blurCv: { small: Canvas; tiny: Canvas; strip: Canvas } | null = null
/** Görseli bulanıklaştırır; ortadaki şerit net kalır. k=1 tam bulanık, 0 net. */
function focusBlur(ctx: SKRSContext2D, k: number) {
  if (k <= 0) return
  blurCv ??= { small: createCanvas(216, 180), tiny: createCanvas(54, 45), strip: createCanvas(REEL_W, 110) }
  const { small, tiny, strip } = blurCv
  const src = ctx.canvas
  const y = Math.round(NET_MEDIA_H * 0.43)
  strip.getContext('2d').drawImage(src, 0, y, REEL_W, 110, 0, 0, REEL_W, 110)
  small.getContext('2d').drawImage(src, 0, 0, REEL_W, NET_MEDIA_H, 0, 0, 216, 180)
  const tc = tiny.getContext('2d')
  tc.imageSmoothingQuality = 'high'
  tc.drawImage(small, 0, 0, 54, 45)
  ctx.save()
  ctx.globalAlpha *= k
  ctx.imageSmoothingQuality = 'high'
  ctx.filter = 'blur(14px)'
  ctx.drawImage(tiny, 0, 0, REEL_W, NET_MEDIA_H)
  ctx.filter = 'none'
  ctx.restore()
  ctx.drawImage(strip, 0, y)
}

export type NetFrame = {
  t: number
  headline: string
  category: string
  place?: string | null
  hasMedia: boolean
  sign: string | null
  items: string[]
  out: number
}

/** Kareyi çizer; altyazının başlayacağı y'yi döndürür. */
export function drawNet(ctx: SKRSContext2D, f: NetFrame): number {
  const { t } = f
  const top = 1440 // tam dolgu yalnız ekranın alttaki dörtte birinde
  if (f.hasMedia) {
    focusBlur(ctx, 1 - span(t, 1.3, 2))
    // dolgu görsele azalarak karışır (keskin kenar yok)
    const g = ctx.createLinearGradient(0, top - 400, 0, top)
    for (const [k, a] of [[0, 0], [0.3, 0.1], [0.6, 0.48], [0.82, 0.85], [1, 1]] as const) g.addColorStop(k, `rgba(8,41,74,${a})`)
    ctx.fillStyle = g
    ctx.fillRect(0, top - 400, REEL_W, 400)
    ctx.fillStyle = NET.paper
    ctx.fillRect(0, top, REEL_W, REEL_H - top)
  } else {
    ctx.fillStyle = NET.paper
    ctx.fillRect(0, 0, REEL_W, REEL_H)
  }

  let y = 1400
  // fotoğraf yoksa yazılar yukarı alınır (üstte büyük boşluk kalmasın)
  const lift = f.hasMedia ? 0 : 380
  ctx.save()
  ctx.translate(0, -lift)
  ctx.globalAlpha *= f.out
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  // başlık: soldan satır satır
  const { size, lines } = fitLines(ctx, f.headline, (s) => `${s}px ${FONT_MD}`, [64, 58, 52, 46, 42], FULLW, 4)
  const lh = Math.round(size * 1.16)
  lines.forEach((l, i) => {
    const k = ease(span(t, 0.5 + i * 0.12, 1.1 + i * 0.12))
    if (k <= 0) return
    ctx.font = `${size}px ${FONT_MD}`
    ctx.fillStyle = NET.ink
    ctx.fillText(l, SAFE.x - (1 - k) * REEL_W, y + i * lh)
  })
  y += lines.length * lh + 18
  // altyazıya yer kalmayacak maddeler çizilmez (çağıran, dönen y'nin 44 altına yazar)
  const items = f.items.slice(0, Math.max(0, Math.floor((CAP_MAX_Y - 44 - 20 - y) / 58)))
  // maddeler: sağdan, sonra altları çizilir
  items.forEach((it, i) => {
    const k = ease(span(t, 2.1 + i * 0.35, 2.7 + i * 0.35))
    if (k > 0) {
      ctx.font = `42px ${FONT_MD}`
      ctx.fillStyle = NET.line
      const w = ctx.measureText(it).width
      const x = REEL_W - SAFE.right - w + (1 - k) * REEL_W
      ctx.fillText(it, x, y)
      const u = ease(span(t, 3.3 + i * 0.25, 3.9 + i * 0.25))
      if (u > 0) {
        ctx.fillStyle = NET.line
        ctx.fillRect(x, y + 50, w * u, 3)
      }
    }
    y += 58
  })
  ctx.restore()

  ctx.save()
  ctx.translate(0, -lift)
  netLabel(ctx, f)
  ctx.restore()
  return y + 20 - lift
}

/** Kapanış: lacivert zemin, ortada yeşil bant, altında imzanın adresi. */
export function drawNetEnd(ctx: SKRSContext2D, et: number, o: { sign: string | null; category: string; url: string | null }): void {
  if (et < 0) return
  const k = span(et, 0, 0.25)
  ctx.save()
  ctx.globalAlpha *= k
  ctx.fillStyle = NET.mint
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  const e = ease(span(et, 0, 0.5))
  band(ctx, { y: BAND_Y + (900 - BAND_Y) * e, h: BAND_H + 60 * e, sign: o.sign, category: o.category })
  if (o.url) {
    ctx.globalAlpha *= span(et, 0.3, 0.6)
    ctx.font = `44px ${FONT_MD}`
    ctx.fillStyle = NET.ink
    ctx.textBaseline = 'top'
    ctx.textAlign = 'center'
    ctx.fillText(o.url, REEL_W / 2, 1060)
  }
  ctx.restore()
}
