import { describe, expect, it } from 'vitest'
import { filterSelectItems, foldSearch, parseOptionLabel, type SelectSearchItem } from './selectSearch'

const items: SelectSearchItem[] = [
  { value: 'istanbul', label: 'İstanbul', group: 'İller', disabled: false, depth: 0 },
  { value: 'izmir', label: 'İzmir', group: 'İller', disabled: false, depth: 0 },
  { value: 'sanliurfa', label: 'Şanlıurfa', group: 'İller', disabled: false, depth: 0 },
  { value: 'yerel-asayis', label: 'Yerel Asayiş', group: 'Genel', disabled: false, depth: 1 },
  { value: 'futbol', label: 'Futbol', group: 'Spor', disabled: false, depth: 1 },
]

describe('yazarak bul', () => {
  it('Türkçe harf ve büyük/küçük farkı yok', () => {
    expect(foldSearch('ŞANLIURFA')).toBe('sanliurfa')
    expect(filterSelectItems(items, 'sanli').map((i) => i.value)).toEqual(['sanliurfa'])
    expect(filterSelectItems(items, 'iz').map((i) => i.value)).toEqual(['izmir'])
  })
  it('kelimeler ad ya da grup adında aranır', () => {
    expect(filterSelectItems(items, 'yerel asa').map((i) => i.value)).toEqual(['yerel-asayis'])
    expect(filterSelectItems(items, 'spor').map((i) => i.value)).toEqual(['futbol'])
  })
  it('boş arama hepsini verir', () => expect(filterSelectItems(items, '  ')).toHaveLength(items.length))
  it('girintili seçenek adı temizlenir', () => {
    expect(parseOptionLabel('   └ Yerel Asayiş')).toEqual({ label: 'Yerel Asayiş', depth: 1 })
    expect(parseOptionLabel('Gündem')).toEqual({ label: 'Gündem', depth: 0 })
  })
})
