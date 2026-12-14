import { describe, expect, it } from 'vitest'
import { groupAccounts } from './accountGrouping'

const pn = (s: string) => ({ ankara: 'Ankara', izmir: 'İzmir', adana: 'Adana' })[s] ?? s
const rows = [
  { id: 1, platform: 'instagram', ownerKind: 'province', ownership: { citySlug: 'izmir' } },
  { id: 2, platform: 'tiktok', ownerKind: 'central', ownership: {} },
  { id: 3, platform: 'facebook', ownerKind: 'province', ownership: { citySlug: 'ankara' } },
  { id: 4, platform: 'instagram', ownerKind: 'province', ownership: { citySlug: 'adana' } },
]

describe('groupAccounts', () => {
  it('none → one group with all rows', () => {
    expect(groupAccounts(rows, 'none', pn)).toEqual([{ key: '', items: rows }])
  })
  it('platform → fixed platform order', () => {
    expect(groupAccounts(rows, 'platform', pn).map((g) => g.key)).toEqual(['Instagram', 'Facebook', 'TikTok'])
  })
  it('province → Turkish alphabetical, non-province last', () => {
    expect(groupAccounts(rows, 'province', pn).map((g) => g.key)).toEqual(['Adana', 'Ankara', 'İzmir', 'İl dışı (merkez, yayıncı, kişisel)'])
  })
  it('region uses the province region map', () => {
    const g = groupAccounts(rows, 'region', pn)
    expect(g.find((x) => x.key === 'Ege')!.items.map((r) => r.id)).toEqual([1])
    expect(g.find((x) => x.key === 'Akdeniz')!.items.map((r) => r.id)).toEqual([4])
  })
})
