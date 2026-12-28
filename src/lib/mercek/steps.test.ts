import { describe, expect, it } from 'vitest'
import { nextStep } from './steps'

const r = (o = {}) => ({ id: 'r1', own: true, state: 'DRAFT' as const, sources: 1, ...o })
const c = (o = {}) => ({ id: 'c1', group: 'VIDEO', state: 'DRAFT', projectId: null, ...o })

describe('MERCEK dosyasında sıradaki iş', () => {
  it('malzemesiz dosyada malzeme, malzemeli dosyada yazım istenir', () => {
    expect(nextStep(r({ sources: 0 }), [])).toMatchObject({ done: 0, label: 'Malzeme ekle' })
    expect(nextStep(r(), [])).toEqual({ done: 1, label: 'Senaryo yazdır', href: '/admin/mercek/arastirma/r1?bolum=yaz' })
  })
  it('MERCEK araştırmasında kaynak sayısı değil araştırmanın bitmesi aranır', () => {
    expect(nextStep(r({ own: false, sources: 9 }), []).label).toBe('Planı gör')
    expect(nextStep(r({ own: false, state: 'PAUSED', sources: 9 }), []).label).toBe('Araştırmayı sürdür')
    expect(nextStep(r({ own: false, state: 'RESEARCH_COMPLETE' }), []).done).toBe(1)
    expect(nextStep(r({ own: false, state: 'RESEARCHING' }), [c({ projectId: 'p1' })]).label).toBe('Araştırmayı izle')
  })
  it('video projesi varsa stüdyo açılır; yazıdan önce video gelir', () => {
    const yazi = c({ id: 'y1', group: 'YAZI' })
    expect(nextStep(r(), [yazi, c({ projectId: 'p1' })])).toEqual({ done: 2, label: 'Stüdyoda aç', href: '/admin/video?e=p1' })
    expect(nextStep(r(), [yazi, c()]).href).toBe('/admin/mercek/arastirma/r1?icerik=c1')
    expect(nextStep(r(), [yazi]).label).toBe('Yazıyı aç')
  })
  it('reddedilen ya da arşivlenen senaryo yolu belirlemez', () => {
    expect(nextStep(r(), [c({ state: 'REJECTED', projectId: 'p1' }), c({ state: 'ARCHIVED' })]).label).toBe('Senaryo yazdır')
  })
})
