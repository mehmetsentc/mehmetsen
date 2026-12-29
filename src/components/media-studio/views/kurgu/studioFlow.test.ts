import { describe, expect, it, vi } from 'vitest'
import type { Detail } from '@/components/admin/mercek/client'
import { nextRange } from './ClipView'
import { startStage } from './mercekFlow'

vi.mock('../../ui', () => ({}))
const file = (r: Partial<Detail['research']>, contents: Array<Partial<Detail['contents'][number]>> = [], sources = 1) =>
  ({ research: { own: true, busy: false, state: 'DRAFT', plan: null, job: null, ...r }, contents, sources: Array(sources).fill({}) }) as unknown as Parameters<typeof startStage>[0]
const video = { id: 'c1', type: 'YOUTUBE', state: 'DRAFT', title: 'Köprü' } as const

describe('MERCEK sekmesinin sıradaki adımı', () => {
  it('kendi malzemesi olan dosya doğrudan yazıma geçer', () => {
    expect(startStage(file({}), null, false)).toEqual({ step: 'write' })
    expect(startStage(file({}, [], 0), null, false)).toEqual({ step: 'empty' })
  })
  it('araştırma: plan, onay, yazım sırasını izler', () => {
    expect(startStage(file({ own: false }), null, false).step).toBe('plan')
    expect(startStage(file({ own: false, plan: {} as never }), null, false).step).toBe('approve')
    expect(startStage(file({ own: false, plan: {} as never, state: 'RESEARCH_COMPLETE' }), null, false).step).toBe('write')
  })
  it('yalnız bu sekmeden yazdırılan yeni senaryo kendiliğinden yerleşir', () => {
    expect(startStage(file({}, [video]), null, false)).toMatchObject({ step: 'ready', contentId: 'c1' })
    expect(startStage(file({}, [video]), ['c1'], false).step).toBe('write')
    expect(startStage(file({}, [{ ...video, id: 'c2' }, video]), ['c1'], false)).toEqual({ step: 'place', contentId: 'c2' })
    expect(startStage(file({ busy: true, job: { kind: 'CONTENT' } as never }, [video]), ['c1'], false)).toMatchObject({ step: 'wait', title: 'Senaryo yazılıyor' })
  })
  it('reddedilen ya da yazı türündeki içerik senaryo sayılmaz', () => {
    expect(startStage(file({}, [{ ...video, state: 'REJECTED' }, { ...video, type: 'ARASTIRMA_HABERI' }]), null, false).step).toBe('write')
  })
})

describe('klip penceresinde aralık', () => {
  const r = { a: 1000, b: 4000 }
  it('kenar kaynağın dışına çıkmaz ve klip kaybolmaz', () => {
    expect(nextRange(r, 'in', -5000, 8000, false)).toEqual({ a: 0, b: 4000 })
    expect(nextRange(r, 'out', 9000, 8000, false)).toEqual({ a: 1000, b: 8000 })
    expect(nextRange(r, 'in', 9000, 8000, false).a).toBeLessThan(4000)
  })
  it('sese göre sabit yerde uzunluk değişmez, yalnız bölüm kayar', () => {
    for (const g of ['in', 'out', 'body'] as const) expect(nextRange(r, g, 9000, 8000, true)).toEqual({ a: 5000, b: 8000 })
  })
})
