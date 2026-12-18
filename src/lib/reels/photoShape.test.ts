import { describe, expect, it } from 'vitest'
import { photoRect, photoShape } from './photoShape'

describe('fotoğraf oranına göre yerleşim', () => {
  it('oran sınıfları', () => {
    expect(photoShape(1080, 1920)).toBe('dikey')
    expect(photoShape(900, 1200)).toBe('portre')
    expect(photoShape(1000, 1000)).toBe('kare')
    expect(photoShape(1200, 900)).toBe('yatay')
    expect(photoShape(1920, 1080)).toBe('genis')
  })
  it('görsel kırpılmaz, ekrandan taşmaz', () => {
    for (const [w, h] of [[1080, 1920], [900, 1200], [1000, 1000], [1200, 900], [1920, 1080], [3000, 1000], [600, 1600]] as const) {
      const r = photoRect(w, h)
      expect(Math.abs(r.w / r.h - w / h)).toBeLessThan(0.01)
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.y).toBeGreaterThanOrEqual(0)
      expect(r.x + r.w).toBeLessThanOrEqual(1080)
      expect(r.y + r.h).toBeLessThanOrEqual(r.shape === 'dikey' ? 1920 : 1180)
    }
  })
  it('her oranın kendi yerleşimi', () => {
    expect(photoRect(1080, 1920)).toMatchObject({ x: 0, y: 0, w: 1080, h: 1920 })
    expect(photoRect(900, 1200)).toMatchObject({ y: 0, h: 1180, w: 885, x: 98 })
    expect(photoRect(1000, 1000)).toMatchObject({ w: 1080, h: 1080, y: 100 })
    expect(photoRect(1200, 900)).toMatchObject({ w: 1080, h: 810, y: 370 })
    expect(photoRect(1920, 1080)).toMatchObject({ w: 1080, h: 608, y: 572 })
  })
})

describe('hareketli kutu: görsel her an tam görünür', () => {
  it('kutu alanın dışına çıkmaz, oran korunur, zaman içinde değişir', async () => {
    const { photoMove } = await import('./photoMotion')
    const { movingPhotoRect } = await import('./photoShape')
    for (const [w, h] of [[1080, 1920], [900, 1200], [1000, 1000], [1920, 1080]] as const) {
      const pr = photoRect(w, h)
      const seen = new Set<string>()
      for (let t = 0; t <= 30; t += 0.25) {
        for (const seed of [0, 1, 2, 3, 4, 5]) {
          const r = movingPhotoRect(pr, photoMove(seed, t))
          expect(r.x).toBeGreaterThanOrEqual(pr.x - 0.01)
          expect(r.y).toBeGreaterThanOrEqual(pr.y - 0.01)
          expect(r.x + r.w).toBeLessThanOrEqual(pr.x + pr.w + 0.01)
          expect(r.y + r.h).toBeLessThanOrEqual(pr.y + pr.h + 0.01)
          expect(Math.abs(r.w / r.h - pr.w / pr.h)).toBeLessThan(0.002)
          if (seed === 0) seen.add(`${Math.round(r.x)}:${Math.round(r.y)}:${Math.round(r.w)}`)
        }
      }
      expect(seen.size).toBeGreaterThan(20)
    }
  })
})
