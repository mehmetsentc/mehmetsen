import { describe, expect, it } from 'vitest'
import { NO_FILTER, countStates, coversToday, filterRecords, groupShares, newsIdOf, recordState, todayOnly, type LedgerRecord } from './shareCenter'

const now = Date.UTC(2027, 0, 1, 12)
const r = (p: Partial<LedgerRecord>): LedgerRecord => ({ newsId: 'haber1', accountId: 'instagram_1', platform: 'instagram', format: 'post', status: 'succeeded', updatedAt: now - 1000, ...p })

describe('paylaşım merkezi', () => {
  it('sonuçsuz kalan gönderim «sürüyor» değil «belirsiz» sayılır', () => {
    expect(recordState({ status: 'publishing', updatedAt: now - 60_000 }, now)).toBe('suruyor')
    expect(recordState({ status: 'publishing', updatedAt: now - 3_600_000 }, now)).toBe('belirsiz')
    expect(recordState({ status: 'bilinmeyen', updatedAt: now }, now)).toBe('belirsiz')
  })
  it('kısmi hata yayımlandı diye gösterilmez', () => {
    const g = groupShares([r({}), r({ accountId: 'facebook_2', platform: 'facebook', status: 'failed' }), r({ format: 'reel' })], now)
    expect(g).toHaveLength(2)
    expect(g.find((x) => x.format === 'post')).toMatchObject({ state: 'basarisiz', ok: 1 })
  })
  it('gün sınırı Türkiye saatine göredir', () => {
    const rows = [r({ updatedAt: Date.UTC(2026, 11, 31, 21, 30) }), r({ updatedAt: Date.UTC(2026, 11, 31, 20, 30) })]
    expect(todayOnly(rows, now)).toHaveLength(1)
  })
  it('bugünü kapsamayan okuma eksik sayılır', () => {
    expect(coversToday(0, now)).toBe(true)
    expect(coversToday(now - 86_400_000, now)).toBe(true)
    expect(coversToday(now - 60_000, now)).toBe(false)
    expect(coversToday(null, now)).toBe(false)
  })
  it('süzgeç ve sayaç aynı durumu kullanır', () => {
    const rows = [r({}), r({ status: 'failed' }), r({ status: 'uncertain', platform: 'facebook' })]
    expect(countStates(rows, now)).toEqual({ yayimlandi: 1, suruyor: 0, basarisiz: 1, belirsiz: 1 })
    expect(filterRecords(rows, { ...NO_FILTER, state: 'belirsiz' }, now)).toHaveLength(1)
    expect(filterRecords(rows, { ...NO_FILTER, platform: 'instagram' }, now)).toHaveLength(2)
  })
  it('kart kaydından haberin kimliği okunur', () => {
    expect(newsIdOf('card_abc_9_a1b2c3d4e5f6')).toBe('abc_9')
    expect(newsIdOf('list_x')).toBeNull()
    expect(newsIdOf('AbC123')).toBe('AbC123')
  })
})
