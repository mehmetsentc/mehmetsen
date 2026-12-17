import { describe, expect, it } from 'vitest'
import { decayedWeight, isRecordableTemplate, prefCategoryKey, prefPlaceKey, suggestTemplates, type TemplatePrefs } from './templatePrefs'

const NOW = Date.UTC(2026, 11, 9)
const DAY = 24 * 3600 * 1000

describe('şablon öneri motoru', () => {
  it('yerel haber alt türünün tasarımına, yoksa Yerel tasarımına gider', () => {
    const s = suggestTemplates({ videos: 0, photos: 4, categoryId: 'yerel-asayis', city: 'İlkadım' }, null, NOW)
    expect(s[0]!.id).toBe('d_asayis')
    expect(suggestTemplates({ videos: 0, photos: 2, categoryId: 'yerel-haber' }, null, NOW)[0]!.id).toBe('d_yerel')
  })
  it('kategoride sık seçilen şablon kuralın önüne geçer ve nedeni yazılır', () => {
    const prefs: TemplatePrefs = { cat: { spor: { altyazili: { n: 6, at: NOW - DAY } } } }
    const s = suggestTemplates({ videos: 0, photos: 2, categoryId: 'spor-futbol' }, prefs, NOW)
    expect(s[0]!.id).toBe('altyazili')
    expect(s[0]!.reasons.join(' ')).toContain('Bu kategoride 6 kez')
    expect(s.map((x) => x.id)).toContain('d_futbol') // kural şablonu da listede
  })
  it('ilde seçilen şablon öneriye girer; kaldırılan şablonun geçmişi yerine geçene eklenir', () => {
    const p: TemplatePrefs = { place: { samsun: { kesif: { n: 1, at: NOW }, kartpostal: { n: 2, at: NOW - DAY } } } }
    const s = suggestTemplates({ videos: 0, photos: 2, categoryId: 'yerel-haber', city: 'Samsun' }, p, NOW)
    expect(s.map((x) => x.id)).not.toContain('kesif')
    expect(s.find((x) => x.id === 'd_turizm')!.reasons.join(' ')).toContain('Bu ilde 3 kez')
  })
  it('video isteyen şablon videosuz habere önerilmez', () => {
    const prefs: TemplatePrefs = { cat: { gundem: { orijinal: { n: 9, at: NOW } } } }
    expect(suggestTemplates({ videos: 0, photos: 1, categoryId: 'gundem' }, prefs, NOW).map((x) => x.id)).not.toContain('orijinal')
    expect(suggestTemplates({ videos: 1, photos: 1, categoryId: 'gundem' }, prefs, NOW)[0]!.id).toBe('orijinal')
  })
  it('hassas haberde yalnız Kategori Kartı; son dakika kuralı korunur', () => {
    const prefs: TemplatePrefs = { cat: { asayis: { vurgu: { n: 9, at: NOW } } } }
    expect(suggestTemplates({ videos: 1, photos: 2, categoryId: 'asayis', sensitive: true }, prefs, NOW).map((x) => x.id)).toEqual(['kart'])
    expect(suggestTemplates({ videos: 0, photos: 1, categoryId: 'spor', breaking: true }, null, NOW)[0]!.id).toBe('d_son_dakika')
  })
  it('eski seçimler 30 günde yarıya iner; anahtarlar sade', () => {
    expect(decayedWeight({ n: 4, at: NOW - 30 * DAY }, NOW)).toBeCloseTo(2)
    expect(prefCategoryKey('yerel-asayis')).toBe('asayis')
    expect(prefPlaceKey('İlkadım')).toBe('ilkadim')
    expect(prefPlaceKey('  ')).toBeNull()
    expect(isRecordableTemplate('auto')).toBe(false)
    expect(isRecordableTemplate('d_spor')).toBe(true)
    expect(isRecordableTemplate('yok')).toBe(false)
  })
})
