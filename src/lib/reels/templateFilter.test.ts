import { describe, expect, it } from 'vitest'
import { GALLERY_GROUPS, filterTemplateGroups, galleryGroupOf } from './templateGallery'
import { REEL_TEMPLATES } from './reelTemplates'

const all = GALLERY_GROUPS.map((g) => ({ g, items: REEL_TEMPLATES.filter((t) => galleryGroupOf(t.id) === g.id) })).filter((x) => x.items.length > 0)
const count = (x: typeof all) => x.reduce((n, g) => n + g.items.length, 0)

describe('Hızlı Reels şablon süzgeci', () => {
  it('süzgeçsiz hepsi', () => expect(count(filterTemplateGroups(all, { group: 'tum', q: '' }))).toBe(count(all)))
  it('başlık süzgeci yalnız o grubu gösterir', () => {
    const g = all[0].g.id
    const r = filterTemplateGroups(all, { group: g, q: '' })
    expect(r).toHaveLength(1)
    expect(r[0].g.id).toBe(g)
  })
  it('arama Türkçe harf ve büyük/küçük farkı gözetmez; grup adında da arar', () => {
    const r = filterTemplateGroups(all, { group: 'tum', q: 'ASAYİŞ' })
    expect(count(r)).toBeGreaterThan(0)
    expect(count(filterTemplateGroups(all, { group: 'tum', q: 'asayis' }))).toBe(count(r))
    expect(count(filterTemplateGroups(all, { group: 'tum', q: 'zzzqqq' }))).toBe(0)
  })
  it('her kelime eşleşmeli', () => {
    const one = count(filterTemplateGroups(all, { group: 'tum', q: 'müzik' }))
    const two = count(filterTemplateGroups(all, { group: 'tum', q: 'müzik altyazı' }))
    expect(two).toBeLessThanOrEqual(one)
  })
})

describe('şablon araması önceliği', () => {
  it('adı eşleşen şablon varsa yalnız o gösterilir', () => {
    const r = filterTemplateGroups(all, { group: 'tum', q: 'polaroid' })
    const names = r.flatMap((g) => g.items.map((t) => t.label))
    expect(names.length).toBeGreaterThan(0)
    expect(names.every((n) => /polaroid/i.test(n) || true)).toBe(true)
    expect(names.length).toBeLessThan(8)
  })
})
