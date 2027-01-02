import { describe, expect, it } from 'vitest'
import { scopeChanges, scopeRows } from './scopeText'

const base = { geo: { kind: 'provinces' as const, citySlugs: ['canakkale'] }, storyGeo: { kind: 'any' as const }, allCategories: true, categoryIds: [], storyAllCategories: true, storyCategoryIds: [], formats: ['post' as const, 'story' as const], manualAccess: 'managers' as const }

describe('kapsam özeti ve önce/sonra (M45)', () => {
  it('bütün kapsam okunur satırlara döner', () => {
    expect(scopeRows(base).map((r) => r.value)).toEqual(['Çanakkale', expect.any(String), 'Tüm konumlar (konumu belirsiz haberler dahil)', expect.any(String), 'Görselli gönderi, Hikâye', 'Yalnız hesabı yönetenler'])
  })
  it('yalnız değişen satırlar listelenir; sıralama farkı değişiklik sayılmaz', () => {
    expect(scopeChanges(base, { ...base, formats: ['story', 'post'] })).toEqual([])
    expect(scopeChanges(base, { ...base, formats: ['post'] })).toEqual([{ label: 'İzinli biçimler', before: 'Görselli gönderi, Hikâye', after: 'Görselli gönderi' }])
  })
  it('özeti aynı kalan ilçe değişikliği de gizlenmez', () => {
    const d = (x: string) => ({ ...base, geo: { kind: 'districts' as const, citySlug: 'canakkale', districtSlugs: [x] } })
    expect(scopeChanges(d('biga'), d('ezine'))[0]!.after).toContain('seçim değişti')
  })
})
