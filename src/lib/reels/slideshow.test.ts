import { describe, expect, it } from 'vitest'
import { slideAt, slideshowPlan } from './renderCategory'

describe('çok görselli slayt gösterisi', () => {
  it('bütün görseller kullanılır; çok kısa videoda en az 1,6 sn/görsel', () => {
    expect(slideshowPlan(5, 30)).toEqual({ n: 5, len: 6 })
    expect(slideshowPlan(12, 10).n).toBe(6)
    expect(slideshowPlan(0, 10).n).toBe(1)
  })
  it('geçiş: görsel sonunda sıradakine efektle geçer, efektler sırayla değişir, son görsel kalır', () => {
    const plan = slideshowPlan(3, 9)
    expect(slideAt(plan, 1)).toMatchObject({ index: 0, next: 1, mix: 0, kind: 'push' })
    const mid = slideAt(plan, 2.85)
    expect(mid.index).toBe(0)
    expect(mid.mix).toBeGreaterThan(0)
    expect(slideAt(plan, 4).kind).toBe('zoom')
    expect(slideAt(plan, 8.9)).toMatchObject({ index: 2, next: null, mix: 0 })
    expect(slideAt(plan, 50).index).toBe(2)
  })
})
