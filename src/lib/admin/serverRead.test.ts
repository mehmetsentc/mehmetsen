import { describe, expect, it } from 'vitest'
import { requireServerRead } from './serverRead'

describe('requireServerRead', () => {
  it('önbellekten gelen boş sonuç okunamadı sayılır', () => {
    expect(() => requireServerRead({ empty: true, metadata: { fromCache: true } })).toThrow()
  })
  it('sunucudan gelen boş sonuç gerçekten boştur', () => {
    const snap = { empty: true, metadata: { fromCache: false } }
    expect(requireServerRead(snap)).toBe(snap)
  })
  it('önbellekte kayıt varsa gösterilir', () => {
    const snap = { empty: false, metadata: { fromCache: true } }
    expect(requireServerRead(snap)).toBe(snap)
  })
})
