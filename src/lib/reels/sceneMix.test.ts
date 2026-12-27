import { describe, expect, it } from 'vitest'
import { mixScenes } from './sceneMix'

const V = (n: number) => ({ kind: 'video' as const, n })
const I = (n: number) => ({ kind: 'image' as const, n })
const show = (list: Array<{ kind: 'video' | 'image' }>) => list.map((x) => (x.kind === 'video' ? 'V' : 'I')).join('')

describe('ÇOKLU VİDEO: fotoğraflar video sahnelerinin arasına serpiştirilir', () => {
  it('ilk öğe her zaman video; fotoğraflar boşluklara ve sona tur tur dağılır', () => {
    expect(show(mixScenes([V(1), V(2), V(3)], [I(1), I(2), I(3)]))).toBe('VIVIVI')
    expect(show(mixScenes([V(1), V(2), V(3)], [I(1), I(2), I(3), I(4), I(5)]))).toBe('VIIVIIVI')
    expect(show(mixScenes([V(1), V(2)], [I(1)]))).toBe('VIV')
  })
  it('sıra korunur: videolar kendi sırasında, fotoğraflar kendi sırasında', () => {
    const out = mixScenes([V(1), V(2)], [I(1), I(2), I(3)])
    expect(out.filter((x) => x.kind === 'video').map((x) => x.n)).toEqual([1, 2])
    expect(out.filter((x) => x.kind === 'image').map((x) => x.n)).toEqual([1, 2, 3])
  })
  it('en çok maxImages fotoğraf (varsayılan 6)', () => {
    const out = mixScenes([V(1), V(2)], Array.from({ length: 10 }, (_, i) => I(i)))
    expect(out.filter((x) => x.kind === 'image')).toHaveLength(6)
    expect(mixScenes([V(1)], [I(1), I(2), I(3)], 2)).toHaveLength(3)
  })
  it('video yoksa fotoğraflar; fotoğraf yoksa videolar', () => {
    expect(show(mixScenes([], [I(1), I(2)]))).toBe('II')
    expect(show(mixScenes([V(1), V(2)], []))).toBe('VV')
  })
})
