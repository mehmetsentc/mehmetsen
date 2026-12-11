import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: () => ({}), getAdminStorage: () => ({}) }))
vi.mock('./directorLlm', () => ({ reelsEditorLlm: () => null }))

import { QUOTA_FALLBACK_NOTE, withQuotaFallback } from './reelService'
import { TtsQuotaError } from './ttsQuota'

describe('KOTA YEDEĞİ: kota dolunca Altyazılı Haber', () => {
  it('kota hatasında aynı haber seslendirmesiz şablonla yeniden üretilir ve not düşülür', async () => {
    const calls: Array<string | null | undefined> = []
    const once = async (_id: string, o: { template?: string | null }) => {
      calls.push(o.template)
      if (o.template !== 'altyazili') throw new TtsQuotaError(100, 100, 'wavenet' as never)
      return { url: 'u', note: 'Ek not.' }
    }
    const r = await withQuotaFallback('n1', { template: 'standart' }, once)
    expect(calls).toEqual(['standart', 'altyazili'])
    expect(r.note).toBe(`${QUOTA_FALLBACK_NOTE} Ek not.`)
  })
  it('başka hatalar ve ön izleme (dryRun) olduğu gibi geçer', async () => {
    await expect(withQuotaFallback('n1', {}, async () => { throw new Error('ağ hatası') })).rejects.toThrow('ağ hatası')
    await expect(withQuotaFallback('n1', { dryRun: true }, async () => { throw new TtsQuotaError(1, 1, 'wavenet' as never) })).rejects.toThrow()
    let n = 0
    await expect(withQuotaFallback('n1', { template: 'altyazili' }, async () => { n++; throw new TtsQuotaError(1, 1, 'wavenet' as never) })).rejects.toThrow()
    expect(n).toBe(1)
  })
})
