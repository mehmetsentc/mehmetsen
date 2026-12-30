import { describe, expect, it } from 'vitest'
import { guide, nextStep, type GuideState } from './steps'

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

describe('ekran yönlendirmesi', () => {
  const s = (o: Partial<GuideState> = {}): GuideState => ({ own: true, busy: false, hasPlan: false, ready: true, checks: 0, text: null, ...o })
  const text = (o = {}) => ({ video: true, state: 'DRAFT', project: false, ...o })
  it('her durumda tek sıradaki iş vardır', () => {
    expect(guide('masa', s({ ready: false })).action?.to).toBe('kaynaklar')
    expect(guide('masa', s({ ready: false, own: false })).action?.to).toBe('plan')
    expect(guide('masa', s()).action?.to).toBe('yaz')
    expect(guide('masa', s({ text: text() })).action?.to).toBe('studyo')
    expect(guide('masa', s({ text: text({ video: false }) })).action?.to).toBe('yayin')
    expect(guide('masa', s({ busy: true })).action).toBeNull()
  })
  it('sıradaki iş açık ekrandaysa düğme değil açıklama çıkar', () => {
    expect(guide('yaz', s())).toMatchObject({ action: null, say: expect.stringContaining('uzunluğu') })
    expect(guide('editor', s({ text: text() })).action?.to).toBe('studyo')
  })
})
