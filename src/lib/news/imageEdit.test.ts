import { describe, expect, it } from 'vitest'
import { applyAdjust, centeredCrop, moveCrop, outputSize, resizeCrop } from './imageEdit'

describe('GÖRSEL DÜZENLEYİCİ hesapları', () => {
  it('oranlı ortalanmış kırpma', () => {
    const c = centeredCrop(1600, 900, 1) // 16:9 görselde kare
    expect(c.h).toBe(1)
    expect(c.w).toBeCloseTo(900 / 1600)
    expect(c.x).toBeCloseTo((1 - 900 / 1600) / 2)
    expect(centeredCrop(1000, 1000, null)).toEqual({ x: 0, y: 0, w: 1, h: 1 })
  })
  it('taşıma sınırda kalır; oranlı boyutlandırma oranı korur', () => {
    expect(moveCrop({ x: 0.5, y: 0.5, w: 0.5, h: 0.5 }, 0.4, -0.9)).toEqual({ x: 0.5, y: 0, w: 0.5, h: 0.5 })
    const r = resizeCrop({ x: 0.1, y: 0.1, w: 0.4, h: 0.4 }, 'se', 0.2, 0.05, 1, 1000, 500)
    expect((r.w * 1000) / (r.h * 500)).toBeCloseTo(1)
    expect(r.x + r.w).toBeLessThanOrEqual(1)
    expect(r.y + r.h).toBeLessThanOrEqual(1)
  })
  it('çıkış boyutu ve renk ayarı', () => {
    expect(outputSize(4000, 3000, { x: 0, y: 0, w: 1, h: 1 })).toEqual({ w: 2400, h: 1800 })
    const d = new Uint8ClampedArray([100, 150, 200, 255])
    applyAdjust(d, { brightness: 100, contrast: 100, saturation: 0 })
    expect(d[0]).toBe(d[1])
    expect(d[1]).toBe(d[2])
  })
})
