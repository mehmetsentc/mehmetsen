import { createCanvas, type SKRSContext2D } from '@napi-rs/canvas'
import { describe, expect, it } from 'vitest'
import { CATEGORY_DESIGNS } from './categoryDesigns'
import { FILL_BOTTOM, drawFill, fillView } from './photoFill'
import { drawTransition, transitionFor, transitionLen, transitionMood, type PhotoTransition } from './photoTransitions'

const SIZES = [[1080, 1920], [900, 1200], [1000, 1000], [1200, 900], [1920, 1080], [600, 1600]] as const
const focus = { x: 0.7, y: 0.4 }

describe('görsel alanı doldurur', () => {
  it('görünen bölüm hep görselin içinde ve alanın oranında (boşluk, esneme yok)', () => {
    for (const [w, h] of SIZES) for (const seed of [0, 1, 2]) for (let t = 0; t <= 20; t += 0.1) {
      const r = fillView(w, h, focus, 1080, FILL_BOTTOM, { seed, dur: 10 }, t)
      expect(r.sx).toBeGreaterThanOrEqual(-1e-6)
      expect(r.sy).toBeGreaterThanOrEqual(-1e-6)
      expect(r.sx + r.sw).toBeLessThanOrEqual(w + 1e-6)
      expect(r.sy + r.sh).toBeLessThanOrEqual(h + 1e-6)
      expect(Math.abs(r.sw / r.sh - 1080 / FILL_BOTTOM)).toBeLessThan(0.001)
    }
  })
  it('gösterim süresince görsel bir uçtan öbür uca gösterilir', () => {
    for (const [w, h] of SIZES) for (const seed of [0, 1, 2]) for (const dur of [7, 12, 37]) {
      const rs = Array.from({ length: dur * 25 }, (_, i) => fillView(w, h, focus, 1080, FILL_BOTTOM, { seed, dur }, i / 25))
      const wide = w / h > 1080 / FILL_BOTTOM
      const lo = Math.min(...rs.map((r) => (wide ? r.sx : r.sy))), hi = Math.max(...rs.map((r) => (wide ? r.sx + r.sw : r.sy + r.sh)))
      expect(lo).toBeLessThan((wide ? w : h) * 0.02)
      expect(hi).toBeGreaterThan((wide ? w : h) * 0.98)
    }
  })
  it('hareket akıcı: kareler arası sıçrama yok', () => {
    for (const [w, h] of SIZES) for (const dur of [3, 6, 37]) {
      let p = fillView(w, h, focus, 1080, FILL_BOTTOM, { seed: 0, dur }, 1.2)
      for (let t = 1.24; t < dur; t += 0.04) {
        const r = fillView(w, h, focus, 1080, FILL_BOTTOM, { seed: 0, dur }, t)
        expect(Math.hypot(r.sx - p.sx, r.sy - p.sy) * (1080 / r.sw)).toBeLessThan(32)
        p = r
      }
    }
  })
  it('çizilen alanda boş piksel kalmaz', () => {
    const img = createCanvas(1600, 900); const i = img.getContext('2d'); i.fillStyle = '#0f0'; i.fillRect(0, 0, 1600, 900)
    const c = createCanvas(108, 136), x = c.getContext('2d')
    for (const [seed, t] of [[0, 1], [0, 3], [0, 9], [1, 0], [1, 0.5]] as const) {
      x.clearRect(0, 0, 108, 136)
      drawFill(x, img, focus, 108, 136, { seed, dur: 10 }, t)
      const d = x.getImageData(0, 0, 108, 136).data
      for (let p = 0; p < d.length; p += 4) if (d[p + 3]! < 250 || d[p + 1]! < 250) throw new Error(`boş piksel t=${t}`)
    }
  })
})

describe('görseller arası geçiş', () => {
  const KINDS: PhotoTransition[] = ['kay', 'yukari', 'yakin', 'capraz', 'kapi', 'serit', 'izgara', 'iris', 'ortu', 'erime']
  it('her geçiş eski görselle başlar, yenisiyle biter, arada boşluk bırakmaz', () => {
    const c = createCanvas(108, 136), x = c.getContext('2d')
    const solid = (col: string) => (q: SKRSContext2D) => { q.fillStyle = col; q.fillRect(0, 0, 108, 136) }
    for (const kind of KINDS) for (const k of [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1]) {
      x.clearRect(0, 0, 108, 136)
      drawTransition(x, kind, k, 108, 136, solid('#f00'), solid('#00f'))
      const d = x.getImageData(0, 0, 108, 136).data
      let red = 0, blue = 0
      for (let p = 0; p < d.length; p += 4) { if (d[p + 3]! < 245) throw new Error(`${kind} k=${k} boşluk`); red += d[p]!; blue += d[p + 2]! }
      if (k === 0) expect(blue).toBe(0)
      if (k === 1) expect(red).toBe(0)
      if (k === 0.5) { expect(red).toBeGreaterThan(0); expect(blue).toBeGreaterThan(0) }
    }
  })
  it('art arda aynı geçiş gelmez; ağır haberde yalnız yumuşak geçiş', () => {
    for (const d of CATEGORY_DESIGNS) for (let i = 0; i < 8; i++) {
      expect(transitionFor(d.id, i)).not.toBe(transitionFor(d.id, i + 1))
      expect(['erime', 'ortu']).toContain(transitionFor(d.id, i, true))
    }
    for (const id of ['kaza', 'yangin', 'sel', 'deprem', 'vefat']) expect(transitionMood(id)).toBe('agir')
    expect(transitionMood('futbol')).toBe('enerjik')
    expect(transitionLen('kay', 2)).toBe(0.5)
  })
})
