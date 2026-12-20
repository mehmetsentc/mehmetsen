import { describe, expect, it } from 'vitest'
import { contentCropFilter, findContentBox } from './sourceFrame'

const PW = 192
const PH = 108

type Bars = 'siyah' | 'bulanik' | null
/** Ayrıntılı hareketli görüntü; istenirse iki yanı (ya da altı/üstü) siyah / bulanık, sol şeritte logo. */
function frames(bars: Bars, axis: 'x' | 'y', from: number, to: number, opts: { logo?: boolean } = {}) {
  let seed = 3
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
  return Array.from({ length: 24 }, (_, k) => {
    const f = new Uint8Array(PW * PH * 3)
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
      const p = axis === 'x' ? x : y
      const inside = !bars || (p >= from && p < to)
      let v = inside ? 60 + rnd() * 130 : bars === 'siyah' ? 0 : 150 + 25 * Math.sin((x + k) / 30) + 25 * Math.cos(y / 35)
      if (opts.logo && x > 6 && x < 30 && y > 5 && y < 14) v = (x + y) % 2 ? 255 : 0
      f.fill(Math.round(v), (y * PW + x) * 3, (y * PW + x) * 3 + 3)
    }
    return f
  })
}

describe('KAYNAK VİDEONUN KENARLARI', () => {
  for (const bars of ['siyah', 'bulanik'] as const) {
    it(`yatay dosyanın ortasındaki dikey görüntü bulunur (${bars} kenar, şeritte logo)`, () => {
      const b = findContentBox(frames(bars, 'x', 66, 126, { logo: true }), PW, PH)!
      expect(b).toMatchObject({ y: 0, h: 1 })
      expect(Math.abs(b.x * PW - 66)).toBeLessThanOrEqual(3)
      expect(Math.abs((b.x + b.w) * PW - 126)).toBeLessThanOrEqual(3)
    })
    it(`dikey dosyanın ortasındaki yatay görüntü bulunur (${bars} alt ve üst)`, () => {
      const b = findContentBox(frames(bars, 'y', 36, 72), PW, PH)!
      expect(b).toMatchObject({ x: 0, w: 1 })
      expect(Math.abs(b.y * PH - 36)).toBeLessThanOrEqual(2)
      expect(Math.abs((b.y + b.h) * PH - 72)).toBeLessThanOrEqual(2)
    })
  }
  it('kenarsız video ve yalnız bir yanı boş video olduğu gibi kalır', () => {
    expect(findContentBox(frames(null, 'x', 0, 0), PW, PH)).toBeNull()
    expect(findContentBox(frames('siyah', 'x', 40, PW), PW, PH)).toBeNull()
  })
  it('crop süzgeci çift sayılarla, çerçeve içinde', () => {
    expect(contentCropFilter({ x: 1 / 3, y: 0, w: 1 / 3, h: 1 }, 1280, 720)).toBe('crop=426:720:426:0')
    expect(contentCropFilter(null, 1280, 720)).toBe('')
  })
})
