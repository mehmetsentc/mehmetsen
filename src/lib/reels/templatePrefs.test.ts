import { describe, expect, it } from 'vitest'
import { decayedWeight, isRecordableTemplate, prefCategoryKey, prefPlaceKey, suggestTemplates, type TemplatePrefs } from './templatePrefs'

const NOW = Date.UTC(2026, 11, 9)
const DAY = 24 * 3600 * 1000

describe('şablon öneri motoru', () => {
  it('Konum (81 İl) kuraldan önerilmez; yerel haber alt türüne / Standart gider', () => {
    const s = suggestTemplates({ videos: 0, photos: 4, categoryId: 'yerel-asayis', city: 'İlkadım' }, null, NOW)
    expect(s.map((x) => x.id)).not.toContain('konum')
    expect(s[0]!.id).toBe('dosya')
    expect(suggestTemplates({ videos: 0, photos: 2, categoryId: 'yerel-haber' }, null, NOW)[0]!.id).toBe('standart')
  })
  it('kategoride sık seçilen şablon kuralın önüne geçer ve nedeni yazılır', () => {
    const prefs: TemplatePrefs = { cat: { spor: { vurgu: { n: 6, at: NOW - DAY } } } }
    const s = suggestTemplates({ videos: 0, photos: 2, categoryId: 'spor-futbol' }, prefs, NOW)
    expect(s[0]!.id).toBe('vurgu')
    expect(s[0]!.reasons.join(' ')).toContain('Bu kategoride 6 kez')
    expect(s.map((x) => x.id)).toContain('skor') // kural şablonu da listede
  })
  it('ilde seçilen şablon öneriye girer; Konum yalnız en az iki seçimle', () => {
    const one: TemplatePrefs = { place: { samsun: { konum: { n: 1, at: NOW } } } }
    expect(suggestTemplates({ videos: 0, photos: 2, categoryId: 'yerel-haber', city: 'Samsun' }, one, NOW).map((x) => x.id)).not.toContain('konum')
    const two: TemplatePrefs = { place: { samsun: { konum: { n: 2, at: NOW } } } }
    const s = suggestTemplates({ videos: 0, photos: 2, categoryId: 'yerel-haber', city: 'Samsun' }, two, NOW)
    expect(s.map((x) => x.id)).toContain('konum')
    expect(s.find((x) => x.id === 'konum')!.reasons.join(' ')).toContain('Bu ilde 2 kez')
  })
  it('video isteyen şablon videosuz habere önerilmez', () => {
    const prefs: TemplatePrefs = { cat: { gundem: { orijinal: { n: 9, at: NOW } } } }
    expect(suggestTemplates({ videos: 0, photos: 1, categoryId: 'gundem' }, prefs, NOW).map((x) => x.id)).not.toContain('orijinal')
    expect(suggestTemplates({ videos: 1, photos: 1, categoryId: 'gundem' }, prefs, NOW)[0]!.id).toBe('orijinal')
  })
  it('hassas haberde yalnız Kategori Kartı; son dakika kuralı korunur', () => {
    const prefs: TemplatePrefs = { cat: { asayis: { vurgu: { n: 9, at: NOW } } } }
    expect(suggestTemplates({ videos: 1, photos: 2, categoryId: 'asayis', sensitive: true }, prefs, NOW).map((x) => x.id)).toEqual(['kart'])
    expect(suggestTemplates({ videos: 0, photos: 1, categoryId: 'spor', breaking: true }, null, NOW)[0]!.id).toBe('spor_flas')
  })
  it('eski seçimler 30 günde yarıya iner; anahtarlar sade', () => {
    expect(decayedWeight({ n: 4, at: NOW - 30 * DAY }, NOW)).toBeCloseTo(2)
    expect(prefCategoryKey('yerel-asayis')).toBe('asayis')
    expect(prefPlaceKey('İlkadım')).toBe('ilkadim')
    expect(prefPlaceKey('  ')).toBeNull()
    expect(isRecordableTemplate('auto')).toBe(false)
    expect(isRecordableTemplate('skor')).toBe(true)
    expect(isRecordableTemplate('yok')).toBe(false)
  })
})
