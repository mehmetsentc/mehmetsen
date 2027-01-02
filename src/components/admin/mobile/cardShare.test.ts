import { describe, expect, it, vi } from 'vitest'
vi.mock('@/components/admin/social/reelsApi', () => ({ reelsCall: vi.fn() }))
import { isSafelyRetryable } from '@/lib/social/shareResultText'
import { cardJobRow, shareCardTo } from './cardShare'

const t = { accountId: 'instagram_1', platform: 'instagram', name: 'Örnek' }
const wait = async () => {}
describe('hazır kartın gönderimi', () => {
  it('iş başlaması yayın sayılmaz; iş bitince platform sonucu yazılır', async () => {
    expect(cardJobRow(t, { jobId: 'j', status: 'running' })).toBeNull()
    const call = vi.fn()
      .mockResolvedValueOnce({ ok: true, data: { job: { jobId: 'j', status: 'running' } } })
      .mockResolvedValueOnce({ ok: true, data: { job: { jobId: 'j', status: 'running' } } })
      .mockResolvedValueOnce({ ok: true, data: { job: { jobId: 'j', status: 'done', result: { result: { success: true, platformId: '9' } } } } })
    const r = await shareCardTo('n1', 'k', 'manset', t, () => {}, { call: call as never, wait })
    expect(r).toMatchObject({ success: true, externalPostId: '9' })
    expect(call).toHaveBeenCalledTimes(3)
  })
  it('biten iş başarı bildirmiyorsa yayımlandı denmez', () => {
    expect(cardJobRow(t, { jobId: 'j', status: 'done', result: { result: { success: false, error: 'İzin yok' } } })).toMatchObject({ success: false, error: 'İzin yok', ledgerStatus: null })
  })
  it('platform yanıtı olmadan biten iş belirsizdir', () => {
    for (const status of ['done', 'failed', 'error']) expect(cardJobRow(t, { jobId: 'j', status, result: null, error: 'Yarıda kaldı' })).toMatchObject({ success: false, ledgerStatus: 'uncertain' })
  })
  it('yanıt okunamazsa belirsizdir ve yeniden gönderime açılmaz', async () => {
    for (const res of [{ ok: false, error: 'ağ' }, { ok: false, error: 'x', status: 524 }]) {
      const call = vi.fn().mockResolvedValue(res)
      const r = await shareCardTo('n1', 'k', 'manset', t, () => {}, { call: call as never, wait })
      expect(r.ledgerStatus).toBe('uncertain')
      expect(isSafelyRetryable(r)).toBe(false)
      expect(call).toHaveBeenCalledTimes(1)
    }
  })
  it('sunucunun açık reddi kesin hatadır', async () => {
    const call = vi.fn().mockResolvedValue({ ok: false, error: 'Hesap seçilemez', status: 409 })
    const r = await shareCardTo('n1', 'k', 'manset', t, () => {}, { call: call as never, wait })
    expect(r).toMatchObject({ success: false, error: 'Hesap seçilemez', ledgerStatus: null })
  })
})
