import { describe, expect, it } from 'vitest'
import { LIST_MEMORY_TTL_MS, packListMemory, recallPage, restoreListMemory } from './listMemory'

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

describe('sayfa hafızası', () => {
  const m = { key: 'all|||', page: 2, cursors: [null, 'a', 'b'], at: 1000 }
  it('aynı süzgeç ve süresi dolmamışsa kalınan sayfa döner', () => expect(recallPage(m, 'all|||', 2000)).toBe(m))
  it('süzgeç değiştiyse, süre geçtiyse, ilk sayfadaysa ya da imleç yoksa dönmez', () => {
    expect(recallPage(m, 'draft|||', 2000)).toBeNull()
    expect(recallPage(m, 'all|||', 1000 + LIST_MEMORY_TTL_MS + 1)).toBeNull()
    expect(recallPage({ ...m, page: 0 }, 'all|||', 2000)).toBeNull()
    expect(recallPage({ ...m, cursors: [null, 'a'] }, 'all|||', 2000)).toBeNull()
    expect(recallPage(null, 'all|||', 2000)).toBeNull()
  })
})
