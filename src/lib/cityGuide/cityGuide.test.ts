import { describe, expect, it } from 'vitest'
import { filterJobs, filterPharmacies, guideCity, isStale, jobText, pharmacyText, type GuideJob } from './cityGuide'

const ph = (name: string, address: string) => ({ name, address, phone: '0000 000 00 00', phoneHref: '', dutyLabel: '', dutyStart: null, dutyEnd: null, mapsUrl: null, lat: null, lng: null })
const groups = [
  { district: 'Merkez', districtSlug: 'merkez', pharmacies: [ph('Işık Eczanesi', 'Deneme Caddesi 1'), ph('Örnek Eczanesi', 'Liman Sokak 2')] },
  { district: 'Biga', districtSlug: 'biga', pharmacies: [ph('Biga Eczanesi', 'Çarşı 3')] },
]
const job = (p: Partial<GuideJob>): GuideJob => ({
  id: '1', citySlug: 'canakkale', cityName: 'Çanakkale', title: 'Aşçı', employer: 'Örnek İşletme', employerType: null, district: 'Biga', locationLabel: null, workType: null,
  openPositions: null, deadlineAt: null, publishedAt: null, applyUrl: null, source: 'iskur', sourceId: 's', listingKind: 'normal', isActive: true, fetchedAt: '', syncedAt: '', ...p,
})

describe('şehir rehberi', () => {
  it('yalnız veri toplanan iller kabul edilir', () => {
    expect(guideCity('antalya')?.name).toBe('Antalya')
    expect(guideCity('izmir')).toBeNull()
    expect(guideCity(null)).toBeNull()
  })
  it('eczane araması Türkçe harfleri tanır, boş ilçe düşer', () => {
    expect(filterPharmacies(groups, 'IŞIK', '').map((g) => g.pharmacies.map((p) => p.name))).toEqual([['Işık Eczanesi']])
    expect(filterPharmacies(groups, '', 'biga')).toHaveLength(1)
    expect(filterPharmacies(groups, 'yok', '')).toEqual([])
  })
  it('ilan araması başlık, işveren ve ilçeye bakar', () => {
    const jobs = [job({}), job({ id: '2', title: 'Garson', district: 'Merkez' })]
    expect(filterJobs(jobs, 'garson', '').map((j) => j.id)).toEqual(['2'])
    expect(filterJobs(jobs, '', 'Biga').map((j) => j.id)).toEqual(['1'])
  })
  it('kopyalanan metinde kaynak vardır, bağlantı ve boş satır etiketi yoktur', () => {
    const t = pharmacyText('Çanakkale', { dutyDate: '2026-12-31', sourceLabel: 'Eczacı Odası' }, groups)
    expect(t).toContain('31 Aralık 2026')
    expect(t).toContain('Kaynak: Eczacı Odası')
    const j = jobText(job({ applyUrl: 'https://ornek.invalid/1' }))
    expect(j).toBe('Aşçı\nÖrnek İşletme\nBiga, Çanakkale\nKaynak: İŞKUR')
  })
  it('30 saatten eski ya da tarihi okunmayan liste eski sayılır', () => {
    const now = Date.parse('2026-12-31T12:00:00Z')
    expect(isStale('2026-12-31T04:00:00Z', now)).toBe(false)
    expect(isStale('2026-12-29T04:00:00Z', now)).toBe(true)
    expect(isStale(null, now)).toBe(true)
  })
})
