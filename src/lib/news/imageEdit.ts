/**
 * HABER GÖRSEL DÜZENLEYİCİ (9 Ara 2026) — saf hesaplar (tarayıcı ve test ortak).
 * Kırpma kutusu, döndürülmüş görselin 0..1 koordinatlarında tutulur.
 */

export type CropBox = { x: number; y: number; w: number; h: number }
export type ImageAdjust = { brightness: number; contrast: number; saturation: number }

export const ASPECT_PRESETS: Array<{ id: string; label: string; ratio: number | null }> = [
  { id: 'serbest', label: 'Serbest', ratio: null },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:5', label: '4:5', ratio: 4 / 5 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
]

export const NO_ADJUST: ImageAdjust = { brightness: 100, contrast: 100, saturation: 100 }

const MIN = 0.05
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Görselin ortasında, verilen piksel oranına uyan en büyük kutu. */
export function centeredCrop(imgW: number, imgH: number, ratio: number | null): CropBox {
  if (!ratio || imgW <= 0 || imgH <= 0) return { x: 0, y: 0, w: 1, h: 1 }
  const imgRatio = imgW / imgH
  if (ratio >= imgRatio) {
    const h = imgRatio / ratio
    return { x: 0, y: (1 - h) / 2, w: 1, h }
  }
  const w = ratio / imgRatio
  return { x: (1 - w) / 2, y: 0, w, h: 1 }
}

/** Kutuyu taşı (0..1 içinde kalır). */
export function moveCrop(c: CropBox, dx: number, dy: number): CropBox {
  return { ...c, x: clamp(c.x + dx, 0, 1 - c.w), y: clamp(c.y + dy, 0, 1 - c.h) }
}

/**
 * Köşeden boyutlandır. corner: 'nw' | 'ne' | 'sw' | 'se'. ratio verilirse piksel oranı korunur
 * (imgW/imgH ile normalize edilir).
 */
export function resizeCrop(
  c: CropBox,
  corner: 'nw' | 'ne' | 'sw' | 'se',
  dx: number,
  dy: number,
  ratio: number | null,
  imgW: number,
  imgH: number,
): CropBox {
  let left = c.x
  let top = c.y
  let right = c.x + c.w
  let bottom = c.y + c.h
  if (corner.includes('w')) left = clamp(left + dx, 0, right - MIN)
  else right = clamp(right + dx, left + MIN, 1)
  if (corner.includes('n')) top = clamp(top + dy, 0, bottom - MIN)
  else bottom = clamp(bottom + dy, top + MIN, 1)
  if (ratio && imgW > 0 && imgH > 0) {
    // normalize oran: w_norm / h_norm = ratio * imgH / imgW
    const k = (ratio * imgH) / imgW
    let w = right - left
    let h = w / k
    const anchorY = corner.includes('n') ? bottom : top
    const maxH = corner.includes('n') ? anchorY : 1 - anchorY
    if (h > maxH) {
      h = maxH
      w = h * k
    }
    const anchorX = corner.includes('w') ? right : left
    const maxW = corner.includes('w') ? anchorX : 1 - anchorX
    if (w > maxW) {
      w = maxW
      h = w / k
    }
    if (corner.includes('w')) left = right - w
    else right = left + w
    if (corner.includes('n')) top = bottom - h
    else bottom = top + h
  }
  return { x: left, y: top, w: right - left, h: bottom - top }
}

/** Çıkış boyutu: uzun kenar en çok maxSide. */
export function outputSize(srcW: number, srcH: number, crop: CropBox, maxSide = 2400): { w: number; h: number } {
  const w = Math.max(1, Math.round(srcW * crop.w))
  const h = Math.max(1, Math.round(srcH * crop.h))
  const s = Math.min(1, maxSide / Math.max(w, h))
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) }
}

/** Parlaklık / kontrast / doygunluk (yüzde, 100 = değişmez) — RGBA dizisi üzerinde, yerinde. */
export function applyAdjust(data: Uint8ClampedArray, a: ImageAdjust): void {
  if (a.brightness === 100 && a.contrast === 100 && a.saturation === 100) return
  const b = a.brightness / 100
  const c = a.contrast / 100
  const s = a.saturation / 100
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] * b
    let g = data[i + 1] * b
    let bl = data[i + 2] * b
    r = (r - 128) * c + 128
    g = (g - 128) * c + 128
    bl = (bl - 128) * c + 128
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * bl
    data[i] = l + (r - l) * s
    data[i + 1] = l + (g - l) * s
    data[i + 2] = l + (bl - l) * s
  }
}

/** Önizleme için eşdeğer CSS filtresi. */
export function adjustCss(a: ImageAdjust): string {
  return `brightness(${a.brightness}%) contrast(${a.contrast}%) saturate(${a.saturation}%)`
}

/** Tuval kirlenirse (CORS) aynı kökenli küçültme vekili ile yeniden yükle. */
export function proxiedImageUrl(src: string): string | null {
  if (!/^https?:\/\//i.test(src)) return null
  return `/api/img?url=${encodeURIComponent(src)}&w=1200&q=90`
}
