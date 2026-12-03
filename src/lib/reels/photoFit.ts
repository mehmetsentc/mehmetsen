/**
 * GÖRSEL YERLEŞİMİ (4 Ara 2026) — haber görselinin oranına göre video düzeni. Saf modül (I/O yok).
 *
 *  - Dikey (≤ 0,68, 9:16 civarı): tam ekran; yazı altta, koyu geçişin üstünde.
 *  - Kare / 4:5 / yatay / panorama: görsel KIRPILMADAN gösterilir (çevresi aynı görselin flu hali);
 *    görsel + yazı bloğu dikeyde ortalanır, alt boşluk kalmaz. Görselin oranı alana yakınsa
 *    (± %15) alanı doldurur, kırpma ilginç bölgeye (yüz / konu) göre yapılır.
 *  - Yazılı haber kartı (kaynak ayarı): her zaman kırpılmadan, yazımız görselin üstüne binmez.
 *  - Küçük görsel en çok 1,5 kat büyütülür (bulanıklaşmasın).
 *  - Ortasında dikey ayırıcı olan yan yana iki fotoğraf (kolaj) iki ayrı slayta bölünür.
 */

export type Rect = { x: number; y: number; w: number; h: number; r: number }
export type PhotoMode = 'full' | 'cover' | 'contain'
export type PhotoPlan = { mode: PhotoMode; rect: Rect; chipY: number }

export const FULL_MAX_RATIO = 0.68
export const COVER_TOLERANCE = 1.15
export const MAX_UPSCALE = 1.5

/**
 * Ana görsele göre düzen. `base` kategori görünümünün görsel alanı (photoRect), `defaultChipY`
 * eski düzendeki yazı başlangıcı. Ekran 1080×1920; `topMin` logo satırının altı, `bottom` yazının alt sınırı.
 */
export function planPhotoLayout(input: {
  w: number
  h: number
  base: Rect
  blockH: number
  defaultChipY: number
  textCard?: boolean
  screen: { w: number; h: number }
  topMin: number
  bottom: number
  gap?: number
}): PhotoPlan {
  const { w, h, base, blockH, screen, topMin, bottom } = input
  const gap = input.gap ?? 48
  if (!(w > 0 && h > 0)) return { mode: 'cover', rect: base, chipY: input.defaultChipY }
  const r = w / h
  if (!input.textCard && r <= FULL_MAX_RATIO) {
    return { mode: 'full', rect: { x: 0, y: 0, w: screen.w, h: screen.h, r: 0 }, chipY: bottom - blockH }
  }
  const baseR = base.w / base.h
  if (!input.textCard && Math.max(r / baseR, baseR / r) <= COVER_TOLERANCE && w >= base.w / MAX_UPSCALE) {
    return { mode: 'cover', rect: base, chipY: input.defaultChipY }
  }
  // kırpmadan: genişlik alanın genişliği (en çok 1,5 kat büyütme), yükseklik orana göre
  const maxW = base.w
  let dw = Math.min(maxW, w * MAX_UPSCALE)
  let dh = dw / r
  const avail = bottom - topMin - gap - blockH
  const maxH = Math.max(200, Math.min(base.h, avail))
  if (dh > maxH) {
    dh = maxH
    dw = dh * r
  }
  const total = dh + gap + blockH
  const y = topMin + Math.max(0, (bottom - topMin - total) / 2)
  const x = base.x + (base.w - dw) / 2
  return {
    mode: 'contain',
    rect: { x: Math.round(x), y: Math.round(y), w: Math.round(dw), h: Math.round(dh), r: base.r ? Math.min(base.r, 28) : 18 },
    chipY: Math.round(y + dh + gap),
  }
}

/** Görsel bu alana kırpılarak mı (oran yakın) yoksa sığdırılarak mı çizilmeli. */
export function fitsByCover(w: number, h: number, rect: { w: number; h: number }): boolean {
  if (!(w > 0 && h > 0)) return true
  const r = w / h
  const rr = rect.w / rect.h
  return Math.max(r / rr, rr / r) <= COVER_TOLERANCE
}

/** Alan içinde kırpmadan (en çok 1,5 kat büyütme) yerleşim. */
export function containIn(w: number, h: number, rect: { x: number; y: number; w: number; h: number }): { x: number; y: number; w: number; h: number } {
  const s = Math.min(rect.w / w, rect.h / h, MAX_UPSCALE)
  const dw = w * s
  const dh = h * s
  return { x: rect.x + (rect.w - dw) / 2, y: rect.y + (rect.h - dh) / 2, w: dw, h: dh }
}

/**
 * İlgi noktası: küçültülmüş gri görüntüde kenar enerjisinin ağırlık merkezi (yüz / konu genelde
 * en çok ayrıntının olduğu yerdir). 0–1 aralığında; kenarlara yapışmasın diye 0,2–0,8.
 */
export function focusPoint(gray: ArrayLike<number>, W: number, H: number): { x: number; y: number } {
  let sx = 0
  let sy = 0
  let sum = 0
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x
      const g = Math.abs(gray[i + 1]! - gray[i - 1]!) + Math.abs(gray[i + W]! - gray[i - W]!)
      const wgt = g * g
      sx += wgt * x
      sy += wgt * y
      sum += wgt
    }
  }
  if (!sum) return { x: 0.5, y: 0.45 }
  const clamp = (v: number) => Math.min(0.8, Math.max(0.2, v))
  return { x: clamp(sx / sum / (W - 1)), y: clamp(sy / sum / (H - 1)) }
}

/** drawCover pan değeri: kırpılan pencerenin ortası `f` noktasına gelsin. */
export function coverPan(f: number, imgSize: number, windowSize: number): number {
  const spare = imgSize - windowSize
  if (spare <= 0) return 0.5
  return Math.min(1, Math.max(0, (f * imgSize - windowSize / 2) / spare))
}

/**
 * Kolaj ayırıcısı: yatay görselin ortasına yakın (%35–65), yukarıdan aşağı neredeyse kesintisiz,
 * çevresinden belirgin açık (ya da koyu) dar bir sütun. Bulunursa sütunun yeri (0–1), yoksa null.
 */
export function findSplitColumn(gray: ArrayLike<number>, W: number, H: number): number | null {
  if (W < 40 || H < 20) return null
  let best: { x: number; score: number } | null = null
  for (let x = Math.floor(W * 0.35); x <= Math.ceil(W * 0.65); x++) {
    let hits = 0
    for (let y = 0; y < H; y++) {
      const c = gray[y * W + x]!
      const l = gray[y * W + Math.max(0, x - 3)]!
      const r = gray[y * W + Math.min(W - 1, x + 3)]!
      const bright = c >= 225 && c - Math.min(l, r) >= 25
      const dark = c <= 30 && Math.max(l, r) - c >= 25
      if (bright || dark) hits++
    }
    const score = hits / H
    if (score >= 0.85 && (!best || score > best.score)) best = { x, score }
  }
  return best ? best.x / (W - 1) : null
}
