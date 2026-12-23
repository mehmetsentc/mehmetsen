import { afterEach, describe, expect, it, vi } from 'vitest'
import { LIST_MEMORY_TTL_MS } from './listMemory'
import { readKept, writeKept } from './keptState'

describe('süzgeç hafızası', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('sunucuda hiçbir şey saklamaz (kullanıcılar arası sızıntı olmaz)', () => {
    vi.stubGlobal('window', undefined)
    writeKept('a:q', 'deprem', 1000)
    expect(readKept('a:q', '', 1001)).toBe('')
  })
  it('tarayıcıda anahtara göre saklar, süre dolunca varsayılana döner', () => {
    vi.stubGlobal('window', {})
    writeKept('b:q', 'deprem', 1000)
    expect(readKept('b:q', '', 2000)).toBe('deprem')
    expect(readKept('c:q', 'x', 2000)).toBe('x')
    expect(readKept('b:q', '', 1000 + LIST_MEMORY_TTL_MS + 1)).toBe('')
  })
})
