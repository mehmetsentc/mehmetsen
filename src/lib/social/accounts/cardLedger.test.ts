import { describe, expect, it, vi } from 'vitest'
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: vi.fn() }))
import { isCardRecordOf, isUnresolvedFor, type CardLedgerRow } from './cardLedger'

const row = (p: Partial<CardLedgerRow>): CardLedgerRow => ({ newsId: 'card_h1_aaa', accountId: 'instagram_1', platform: 'instagram', format: 'post', status: 'uncertain', updatedAt: 1, ...p })
describe('kart defteri', () => {
  it('benzer kimlikli başka haberin kaydını almaz', () => {
    expect(isCardRecordOf('h1', 'card_h1_a1b2c3d4e5f6')).toBe(true)
    expect(isCardRecordOf('h1', 'card_h1_9_a1b2c3d4e5f6')).toBe(false)
  })
  it('başka oranla belirsiz kalan gönderim yenisini durdurur', () => {
    expect(isUnresolvedFor([row({})], 'instagram_1', 'card_h1_bbb')).toBe(true)
    expect(isUnresolvedFor([row({ status: 'publishing' })], 'instagram_1', 'card_h1_bbb')).toBe(true)
  })
  it('başka hesap, kesin sonuç ve aynı kart (kendi kilidi var) durdurmaz', () => {
    expect(isUnresolvedFor([row({ accountId: 'x' }), row({ status: 'failed' }), row({ status: 'succeeded' }), row({ newsId: 'card_h1_bbb' })], 'instagram_1', 'card_h1_bbb')).toBe(false)
  })
})
