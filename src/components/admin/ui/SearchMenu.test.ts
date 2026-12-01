import { describe, expect, it } from 'vitest'
import { foldSearch } from './SearchMenu'

describe('arama menüsü karşılaştırması', () => {
  it('Türkçe karakter ve büyük harf farkı yok sayılır', () => {
    expect(foldSearch('Asayiş')).toBe(foldSearch('asayis'))
    expect(foldSearch('İZMİR')).toBe('izmir')
    expect(foldSearch('IĞDIR')).toBe('igdir')
    expect(foldSearch('Kıbrıs · Gündem')).toContain('kibris')
  })
})
