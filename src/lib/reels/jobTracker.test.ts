import { describe, expect, it } from 'vitest'
import { jobLabel, outputUrlOf, trackedFrom } from './jobTracker'

describe('ÜRETİM TAKİBİ', () => {
  it('iş türünden ad ve bağlantı', () => {
    expect(jobLabel('lwhole_abc_k1')?.label).toBe('Etkinlik videosu')
    expect(jobLabel('srender_st1_k')?.href).toBe('/admin/video')
    expect(jobLabel('sdesc_x')).toBeNull()
    expect(jobLabel('job_ab12')?.label).toBe('Haber videosu')
  })
  it('sonuçtan video adresi', () => {
    expect(outputUrlOf('{"outputUrl":"https://storage.googleapis.com/b/x/k.mp4","seconds":3}')).toBe('https://storage.googleapis.com/b/x/k.mp4')
    expect(outputUrlOf('{"outputUrl":null}')).toBeNull()
    expect(outputUrlOf(null)).toBeNull()
  })
  it('süre sınırını aşan «running» iş başarısız sayılır', () => {
    const now = 1_000_000_000
    expect(trackedFrom('lwhole_a', { status: 'running', startedAt: now - 20 * 60_000 }, now, 14 * 60_000)?.status).toBe('failed')
    expect(trackedFrom('lwhole_a', { status: 'running', startedAt: now - 60_000 }, now, 14 * 60_000)?.status).toBe('running')
    expect(trackedFrom('lwhole_a', { status: 'done', startedAt: now, httpStatus: 502, error: 'x' }, now, 1)?.status).toBe('failed')
  })
})

describe('newsIdForTitle (Üretimler panelinde haber başlığı)', () => {
  it('Firestore haber kimliğini kabul eder, önekli liste / proje kimliklerini almaz', async () => {
    const { newsIdForTitle } = await import('./jobTracker')
    expect(newsIdForTitle('AhzCHnnvLbApRfMXwC6X')).toBe('AhzCHnnvLbApRfMXwC6X')
    expect(newsIdForTitle('list_abc123')).toBeNull()
    expect(newsIdForTitle('')).toBeNull()
    expect(newsIdForTitle(undefined)).toBeNull()
  })
})
