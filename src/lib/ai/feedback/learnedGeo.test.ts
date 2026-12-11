import { describe, expect, it } from 'vitest'
import { applyLearnedGeo, blockedDistrictsOf, isLearnableDistrict } from './learnedGeo'
import { diffAiFields } from './aiFieldCorrections'

const geo = (citySlug: string, districtSlug: string) => ({
  city: citySlug ? 'X' : null,
  district: districtSlug ? 'Y' : null,
  citySlug,
  districtSlug,
})

describe('gölge editör — konum öğrenmesi', () => {
  it('iki ret ve kabulden fazlası kural olur', () => {
    expect(blockedDistrictsOf({ districts: { aralik: { rejected: 1 } } }).has('aralik')).toBe(false)
    expect(blockedDistrictsOf({ districts: { aralik: { rejected: 2 } } }).has('aralik')).toBe(true)
    expect(blockedDistrictsOf({ districts: { aralik: { rejected: 3, accepted: 2 } } }).has('aralik')).toBe(false)
    expect(blockedDistrictsOf({ districts: { aralik: { rejected: 5, accepted: 2 } } }).has('aralik')).toBe(true)
  })
  it('öğrenilen ilçe düşer; il yalnız metinde geçmiyorsa düşer', () => {
    const blocked = new Set(['aralik'])
    const a = applyLearnedGeo(geo('igdir', 'aralik'), blocked, 'Galatasaray borcu 9 Aralık genel kurulunda açıklandı')
    expect(a.geo.districtSlug).toBe('')
    expect(a.geo.citySlug).toBe('')
    expect(a.learned).toContain('Aralık')
    const b = applyLearnedGeo(geo('igdir', 'aralik'), blocked, "10-16 Aralık raporuna göre Iğdır'da yağmur")
    expect(b.geo.districtSlug).toBe('')
    expect(b.geo.citySlug).toBe('igdir')
  })
  it('açık «ilçesi» kanıtı öğrenilmiş kuralı geçer', () => {
    const r = applyLearnedGeo(geo('igdir', 'aralik'), new Set(['aralik']), "Iğdır'ın Aralık ilçesinde kaza")
    expect(r.geo.districtSlug).toBe('aralik')
    expect(r.learned).toBeNull()
  })
  it('engellenmeyen ilçeye dokunmaz; geçersiz slug öğrenilmez', () => {
    const r = applyLearnedGeo(geo('istanbul', 'kadikoy'), new Set(['aralik']), 'Kadıköy')
    expect(r.geo.districtSlug).toBe('kadikoy')
    expect(isLearnableDistrict('aralik')).toBe(true)
    expect(isLearnableDistrict('olmayan-ilce-x')).toBe(false)
  })
  it('AI haberinde ilçe silinmesi düzeltme olarak görülür', () => {
    const d = diffAiFields({ aiEditorId: 'e1', districtSlug: 'aralik' }, { districtSlug: '' })
    expect(d).toEqual([{ field: 'districtSlug', from: 'aralik', to: '' }])
  })
})
