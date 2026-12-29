/** YENİDEN GÖNDER (28 Ara 2026): hatalı video düzeltildikten sonra aynı hesaplara ikinci kez gönderilebilmeli. */
import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: vi.fn(), getAdminStorage: vi.fn() }))
import { ledgerBlocker } from './manualTargets'

describe('ledgerBlocker', () => {
  it('yayımlanmış hesap normalde seçilemez; «yeniden gönder» açıkken seçilebilir ve işaretlenir', () => {
    const ledger = [{ format: 'reel' as const, status: 'succeeded', externalPostId: 'x' }]
    expect(ledgerBlocker(ledger, false)?.code).toBe('already_published')
    expect(ledgerBlocker(ledger, true)).toBeNull()
  })
  it('sonucu belirsiz deneme «yeniden gönder» açıkken de engeller', () => {
    const ledger = [{ format: 'reel' as const, status: 'uncertain', externalPostId: null }]
    expect(ledgerBlocker(ledger, true)?.code).toBe('uncertain_previous_attempt')
  })
})
