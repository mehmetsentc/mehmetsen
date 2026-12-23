import { describe, expect, it } from 'vitest'
import { LIST_MEMORY_TTL_MS, packListMemory, restoreListMemory } from './listMemory'

const raw = packListMemory('filter=pending', 840.4, ['a', 'b', 'c'], 1_000)

describe('liste hafızası', () => {
  it('aynı süzgeçte kaydırma ve seçim geri gelir', () => {
    expect(restoreListMemory(raw, 'filter=pending', ['a', 'b', 'c'], 2_000)).toEqual({ scroll: 840, selected: ['a', 'b', 'c'] })
  })
  it('listeden çıkmış haber seçili kalmaz', () => {
    expect(restoreListMemory(raw, 'filter=pending', ['b'], 2_000)?.selected).toEqual(['b'])
  })
  it('süzgeç değiştiyse, süre geçtiyse ya da kayıt bozuksa uygulanmaz', () => {
    expect(restoreListMemory(raw, 'filter=published', ['a'], 2_000)).toBeNull()
    expect(restoreListMemory(raw, 'filter=pending', ['a'], 1_001 + LIST_MEMORY_TTL_MS)).toBeNull()
    expect(restoreListMemory('{', 'filter=pending', ['a'], 2_000)).toBeNull()
    expect(restoreListMemory(null, 'filter=pending', ['a'], 2_000)).toBeNull()
  })
})
