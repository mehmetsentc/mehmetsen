/**
 * GÖRSEL ALANI DOLDURUR (20 Ara 2026, kullanıcı: «üstten boşluk istemiyorum, alttaki dolguya kadar resim üstten
 * doldursun, tüm resim görünsün, kayma + büyüme + belirme ile»). 18 Ara'daki kırpmadan sığdırma düzeninin yerine geçti.
 * Görsel üst kenardan dolguya kadar alanı her an tam kaplar. Oranı alana uymayan görselin sığmayan yönü boyunca
 * kamera bir uçtan öbür uca süzülür; böylece ekranda kaldığı sürede görselin tamamı gösterilir.
 * Saf modül; rastgelelik yok.
 */
import type { SKRSContext2D } from '@napi-rs/canvas'

/** Tasarım dolgusunun görseli tamamen örttüğü satır civarı: görsel buraya kadar iner, altı dolgunun rengidir. */
export const FILL_BOTTOM = 1360
/** kameranın en yüksek ortalama hızı (ekran pikseli / sn); daha hızlısı göz yorar */
const MAX_SPEED = 300
/** bir uçtan öbür uca en uzun süre (sn) */
const MAX_LEG_S = 7.5
const ZOOM = 0.12
const ZOOM_PERIOD_S = 9
/** belirme: görsel bu sürede büyükten yerine oturur (sn) */
export const REVEAL_S = 1.1

export type FillShot = { /** kaçıncı görsel: yönü ve hızı farklılaştırır */ seed: number; /** görselin ekranda kalacağı süre (sn) */ dur: number }
export type SrcRect = { sx: number; sy: number; sw: number; sh: number }

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const ease = (k: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(k))

/** Kameranın uçtan uca yolu: 0 = sol / üst uç, 1 = sağ / alt uç. */
export function sweepAt(start: number, seed: number, t: number, dur: number, sparePx: number): number {
  const s = clamp01(start)
  const edge = (px: number) => Math.max(0.6, px / MAX_SPEED)
  const near = s <= 0.5 ? 0 : 1
  const toNear = Math.abs(s - near)
  // uzun gösterimde ilk görsel konudan (yüzden) başlar; kısa gösterimde doğrudan bir uçtan girer ki tamamı görünsün
  const fromFocus = seed === 0 && dur * MAX_SPEED >= (1 + toNear) * sparePx
  const first = fromFocus ? s : seed % 2 ? 1 : 0
  const dist = fromFocus ? 1 + toNear : 1
  const unit = Math.max(edge(sparePx), Math.min(MAX_LEG_S, Math.max(0.6, dur - 0.2) / dist))
  let pos = first
  let target = fromFocus ? near : 1 - first
  let left = Math.max(0, t)
  for (;;) {
    const leg = Math.max(0.001, Math.abs(target - pos) * unit)
    if (left < leg) return pos + (target - pos) * ease(left / leg)
    left -= leg
    pos = target
    target = 1 - target
  }
}

/** Görselin o anda ekranda görünen bölümü (görsel pikseli). Alan her zaman tam dolar; kenar görünmez. */
export function fillView(w: number, h: number, focus: { x: number; y: number }, dw: number, dh: number, shot: FillShot, t: number): SrcRect {
  const base = Math.max(dw / w, dh / h)
  const breathe = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / ZOOM_PERIOD_S + shot.seed * 1.3)
  const reveal = (1 - clamp01(t / REVEAL_S)) ** 3
  const s = base * (1 + ZOOM * breathe) * (1 + 0.14 * reveal)
  const sw = Math.min(w, dw / s), sh = Math.min(h, dh / s)
  const spareX = w * base - dw, spareY = h * base - dh
  const at = (f: number, len: number, view: number) => (len - view > 0.5 ? clamp01((f * len - view / 2) / (len - view)) : 0.5)
  const drift = 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / 11 + shot.seed * 2.1)
  const alongX = spareX >= spareY
  const u = alongX && spareX > 1 ? sweepAt(at(focus.x, w, dw / base), shot.seed, t, shot.dur, spareX) : drift
  // dikey görselde yüzler üstte: konu noktası üst üçte birden aşağı sayılmaz
  const v = !alongX && spareY > 1 ? sweepAt(at(Math.min(focus.y, 0.32), h, dh / base), shot.seed, t, shot.dur, spareY) : drift
  return { sx: (w - sw) * u, sy: (h - sh) * v, sw, sh }
}

/** Görseli (0, 0, dw, dh) alanına çizer: alanı doldurur, süzülür, büyür. */
export function drawFill(
  ctx: SKRSContext2D, img: { width: number; height: number }, focus: { x: number; y: number },
  dw: number, dh: number, shot: FillShot, t: number,
): void {
  const r = fillView(img.width, img.height, focus, dw, dh, shot, t)
  ctx.save()
  // belirme: ilk görsel koyudan açılır (tam karanlıktan değil, küçük resim boş kalmasın); sonrakiler geçişle gelir
  if (shot.seed === 0) ctx.globalAlpha *= 0.5 + 0.5 * ease(t / 0.8)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img as never, r.sx, r.sy, r.sw, r.sh, 0, 0, dw, dh)
  ctx.restore()
}
