import { describe, expect, it } from 'vitest'
import { delogoFilter, findStaticOverlays } from './watermark'

const PW = 192
const PH = 108

/** Hareketli sahne (her karede farklı gürültü) + isteğe bağlı sabit logo. */
function frames(opts: { moving: boolean; logo?: { x: number; y: number; w: number; h: number; rgb: [number, number, number] } }) {
  const out: Uint8Array[] = []
  let seed = 7
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
  for (let k = 0; k < 24; k++) {
    const f = new Uint8Array(PW * PH * 3)
    for (let i = 0; i < PW * PH; i++) {
      const v = opts.moving ? Math.round(40 + rnd() * 160) : 90
      f[i * 3] = v; f[i * 3 + 1] = v; f[i * 3 + 2] = v
    }
    const L = opts.logo
    if (L) {
      for (let y = L.y; y < L.y + L.h; y++) for (let x = L.x; x < L.x + L.w; x++) {
        const on = (x + y) % 3 !== 0 // yazı gibi: dolu + boşluklu, kenarlı
        const c: [number, number, number] = on ? L.rgb : [255, 255, 255]
        f[(y * PW + x) * 3] = c[0]; f[(y * PW + x) * 3 + 1] = c[1]; f[(y * PW + x) * 3 + 2] = c[2]
      }
    }
    out.push(f)
  }
  return out
}

describe('BAŞKA KANAL LOGOSU', () => {
  it('hareketli videoda sağ üst köşedeki sabit logo bulunur', () => {
    const boxes = findStaticOverlays(frames({ moving: true, logo: { x: 150, y: 4, w: 36, h: 12, rgb: [255, 100, 30] } }))
    expect(boxes).toHaveLength(1)
    const b = boxes[0]
    expect(b.x).toBeLessThanOrEqual(150 / PW)
    expect(b.x + b.w).toBeGreaterThanOrEqual(186 / PW)
    expect(b.y).toBeLessThanOrEqual(4 / PH)
    // tek satırlık üst logo ajans satırını da kapsayacak kadar uzatılır
    expect(b.h).toBeGreaterThanOrEqual(0.19)
  })
  it('sabit kamerada yalnız kırmızı / turuncu logo bulunur; gri sahne boş kalır', () => {
    expect(findStaticOverlays(frames({ moving: false }))).toEqual([])
    expect(findStaticOverlays(frames({ moving: false, logo: { x: 150, y: 4, w: 36, h: 12, rgb: [255, 100, 30] } }))).toHaveLength(1)
  })
  it('logosuz hareketli video: kutu yok', () => {
    expect(findStaticOverlays(frames({ moving: true }))).toEqual([])
  })
  it('delogo kutusu çerçevenin içinde kalır', () => {
    const f = delogoFilter([{ x: 0.75, y: 0, w: 0.26, h: 0.2 }], 512, 288)
    const m = f.match(/x=(\d+):y=(\d+):w=(\d+):h=(\d+)/)!.slice(1).map(Number)
    expect(m[0]).toBeGreaterThanOrEqual(1)
    expect(m[1]).toBeGreaterThanOrEqual(1)
    expect(m[0] + m[2]).toBeLessThan(512)
    expect(m[1] + m[3]).toBeLessThan(288)
  })
})
