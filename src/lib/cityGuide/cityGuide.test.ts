import { describe, expect, it } from 'vitest'
import { filterJobs, guideCity, jobText, type GuideJob } from './cityGuide'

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
  it('ilan araması başlık, işveren ve ilçeye bakar', () => {
    const jobs = [job({}), job({ id: '2', title: 'Garson', district: 'Merkez' })]
    expect(filterJobs(jobs, 'garson', '').map((j) => j.id)).toEqual(['2'])
    expect(filterJobs(jobs, '', 'Biga').map((j) => j.id)).toEqual(['1'])
  })
  it('kopyalanan metinde kaynak vardır, bağlantı ve boş satır etiketi yoktur', () => {
    const j = jobText(job({ applyUrl: 'https://ornek.invalid/1' }))
    expect(j).toBe('Aşçı\nÖrnek İşletme\nBiga, Çanakkale\nKaynak: İŞKUR')
  })
})
