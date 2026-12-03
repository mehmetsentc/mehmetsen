import { describe, expect, it } from 'vitest'
import { coverPan, findSplitColumn, focusPoint, planPhotoLayout } from './photoFit'

const base = { x: 0, y: 0, w: 1080, h: 1280, r: 0 }
const common = { base, blockH: 420, defaultChipY: 1080, screen: { w: 1080, h: 1920 }, topMin: 310, bottom: 1500 }

describe('görsel yerleşimi', () => {
  it('dikey 9:16 görsel tam ekran, yazı altta', () => {
    const p = planPhotoLayout({ ...common, w: 1080, h: 1920 })
    expect(p.mode).toBe('full')
    expect(p.chipY).toBe(1500 - 420)
  })
  it('4:5 görsel alanı doldurur (oran yakın)', () => {
    expect(planPhotoLayout({ ...common, w: 1080, h: 1350 }).mode).toBe('cover')
  })
  it('yatay görsel kırpılmaz, tam genişlik; görsel + yazı ortalanır, alt boşluk kalmaz', () => {
    const p = planPhotoLayout({ ...common, w: 1920, h: 1080 })
    expect(p.mode).toBe('contain')
    expect(p.rect.w).toBe(1080)
    expect(p.rect.h).toBe(608)
    expect(p.rect.y).toBeGreaterThanOrEqual(310)
    expect(p.chipY + 420).toBeLessThanOrEqual(1500)
  })
  it('küçük görsel en çok 1,5 kat büyür', () => {
    const p = planPhotoLayout({ ...common, w: 480, h: 270 })
    expect(p.rect.w).toBe(720)
  })
  it('yazılı kart her zaman kırpılmadan, dikey olsa bile', () => {
    expect(planPhotoLayout({ ...common, w: 1080, h: 1920, textCard: true }).mode).toBe('contain')
    expect(planPhotoLayout({ ...common, w: 1080, h: 1350, textCard: true }).mode).toBe('contain')
  })
  it('kolaj ayırıcısı bulunur, düz görselde bulunmaz', () => {
    const W = 100, H = 40
    const g = new Uint8Array(W * H).fill(90)
    for (let y = 0; y < H; y++) for (let x = 48; x <= 50; x++) g[y * W + x] = 250
    expect(findSplitColumn(g, W, H)).toBeCloseTo(0.49, 1)
    expect(findSplitColumn(new Uint8Array(W * H).fill(90), W, H)).toBeNull()
  })
  it('ilgi noktası ayrıntının olduğu yere kayar; pan hesabı', () => {
    const W = 40, H = 20
    const g = new Uint8Array(W * H).fill(100)
    for (let y = 5; y < 15; y++) for (let x = 28; x < 36; x++) g[y * W + x] = (x + y) % 2 ? 255 : 0
    expect(focusPoint(g, W, H).x).toBeGreaterThan(0.6)
    expect(coverPan(0.5, 2000, 1000)).toBe(0.5)
    expect(coverPan(0.8, 2000, 1000)).toBeCloseTo(1, 5)
  })
})
