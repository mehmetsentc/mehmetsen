/**
 * GÖRSEL HAREKETİ ve HAVA EFEKTİ (17 Ara 2026).
 * Fotoğraf hiç durmaz: yavaşça yaklaşır, açılır, yana ve yukarı kayar. Ani sıçrama, sallanma, flaş yok.
 * Kar / yağmur haberinde fotoğrafın üstünde çok hafif kar ya da yağmur; yazıların ve dolgunun altında kalır.
 * Gerçek videoya uygulanmaz (görüntüye olmayan kar / yağmur eklenmesin). Saf modül; rastgelelik yok.
 */
import type { SKRSContext2D } from '@napi-rs/canvas'
import { topicTheme } from './topicTheme'

/** Duraklar: yakınlık ve kayma (−1…1). Kayma yalnız kadraj dışında kalan pay kadar olur; kenar görünmez. */
const STOPS: ReadonlyArray<{ z: number; x: number; y: number }> = [
  { z: 1.02, x: 0, y: 0 },
  { z: 1.13, x: 0.55, y: -0.35 },
  { z: 1.07, x: -0.6, y: 0.1 },
  { z: 1.15, x: -0.1, y: -0.5 },
  { z: 1.05, x: 0.7, y: 0.3 },
  { z: 1.14, x: -0.5, y: 0.45 },
]
/** iki durak arası süre (sn) */
const LEG_S = 5.5
/** kaymanın en çok payı: ekran pikseli */
const MAX_X = 120
const MAX_Y = 56

/** `t`: fotoğrafın ekrana gelişinden beri geçen süre (sn). Fotoğraflar farklı duraktan başlar ki birbirine benzemesin. */
export function photoMove(seed: number, t: number): { z: number; x: number; y: number } {
  const p = Math.max(0, t) / LEG_S
  const n = STOPS.length
  const i = Math.floor(p)
  const f = p - i
  // uçlarda tam durmayan yumuşatma: hareket sürekli, hız değişimi hissedilmez
  const k = f * 0.45 + f * f * (3 - 2 * f) * 0.55
  const at = (j: number) => STOPS[(((seed + j) % n) + n) % n]!
  const a = at(i), b = at(i + 1)
  const mix = (u: number, v: number) => u + (v - u) * k
  return { z: mix(a.z, b.z), x: mix(a.x, b.x), y: mix(a.y, b.y) }
}

/** Fotoğrafı (dx, dy, dw, dh) alanına hareketli çizer; odak noktası (0–1) kadrajda kalır. */
export function drawMovingCover(
  ctx: SKRSContext2D, img: { width: number; height: number }, focus: { x: number; y: number },
  dx: number, dy: number, dw: number, dh: number, seed: number, t: number,
): void {
  const m = photoMove(seed, t)
  const s = Math.max(dw / img.width, dh / img.height) * m.z
  const sw = dw / s, sh = dh / s
  const place = (f: number, len: number, view: number, move: number, max: number) => {
    const spare = len - view
    const base = Math.max(0, Math.min(spare, f * len - view / 2))
    return Math.max(0, Math.min(spare, base + move * Math.min(max / s, spare / 2)))
  }
  ctx.save()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img as never, place(focus.x, img.width, sw, m.x, MAX_X), place(focus.y, img.height, sh, m.y, MAX_Y), sw, sh, dx, dy, dw, dh)
  ctx.restore()
}

export type Weather = 'kar' | 'yagmur'
/** mecaz ve başka anlamlar: gol yağmuru, yağmur ormanı… */
const NOT_RAIN = /(gol|basket|sayı|para|mermi|kurşun|taş|eleştiri|tebrik|ödül|transfer|meteor|yıldız|indirim|zam)\s+yağmuru|yağmur\s+orman/u
const MORE_SNOW = /(?:^|[\s,.;:'"«(])(yoğun kar|kar\s*(sevinci|esareti|uyarısı|bastırdı|bekleniyor|yağıyor|topu|manzara)|karla)(?:[\s,.;:'"»)]|$)/u

/** Haber kar ya da yağmurla mı ilgili? Başlıktan; hava durumu kategorisinde özetten de. Hassas haberde yok. */
export function weatherFor(s: { headline?: string | null; summary?: string | null; category?: string | null; sensitive?: boolean }): Weather | null {
  if (s.sensitive) return null
  const inWeather = /hava|meteoroloji/u.test((s.category ?? '').toLocaleLowerCase('tr-TR'))
  const t = `${s.headline ?? ''}${inWeather ? ` ${s.summary ?? ''}` : ''}`.toLocaleLowerCase('tr-TR').replace(NOT_RAIN, ' ')
  if (MORE_SNOW.test(t)) return 'kar'
  const id = topicTheme({ headline: t })?.id
  return id === 'kar' || id === 'yagmur' ? id : null
}

const frac = (v: number) => v - Math.floor(v)
/** Çok hafif kar / yağmur; `h`: efektin bittiği satır (dolgu altını zaten örter). */
export function drawWeather(ctx: SKRSContext2D, kind: Weather, t: number, w: number, h: number): void {
  ctx.save()
  if (kind === 'kar') {
    ctx.fillStyle = '#fff'
    for (let i = 0; i < 70; i++) {
      const near = frac(i * 0.754877)
      const r = 1.8 + near * 4.4
      const y = frac(i * 0.569841 + (t * (46 + near * 78)) / h) * (h + 20) - 10
      const x = frac(i * 0.618034) * w + Math.sin(t * (0.5 + near * 0.5) + i * 1.7) * (14 + near * 22)
      ctx.globalAlpha = 0.28 + near * 0.34
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  } else {
    ctx.strokeStyle = '#dfeaf7'
    ctx.lineCap = 'round'
    for (let i = 0; i < 80; i++) {
      const near = frac(i * 0.754877)
      const len = 34 + near * 46
      const y = frac(i * 0.569841 + (t * (760 + near * 460)) / (h + 120)) * (h + 120) - 90
      const x = frac(i * 0.618034) * (w + 120) - y * 0.07
      ctx.globalAlpha = 0.2 + near * 0.25
      ctx.lineWidth = 1.8 + near * 1.7
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x - len * 0.07, y + len)
      ctx.stroke()
    }
  }
  ctx.restore()
}
