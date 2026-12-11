import { describe, expect, it } from 'vitest'
import { legacySharesFromNewsDoc, mergeShares, shareLines } from './shareStatus'

describe('shareStatus', () => {
  it('eski ana hesap kimliklerini gönderi / hikâye olarak okur', () => {
    const l = legacySharesFromNewsDoc({ instagramMediaId: '1', facebookStoryId: '2' })
    expect(l).toEqual([
      { platform: 'instagram', format: 'post', account: null, at: null },
      { platform: 'facebook', format: 'story', account: null, at: null },
    ])
  })

  it('kimlik yoksa bayraktan platformsuz kayıt üretir', () => {
    expect(legacySharesFromNewsDoc({ socialPublished: true })).toEqual([{ platform: '', format: 'post', account: null, at: null }])
    expect(legacySharesFromNewsDoc({})).toEqual([])
  })

  it('defterdeki aynı platform+biçim varsa eski kaydı tekrar eklemez', () => {
    const merged = mergeShares(
      [{ platform: 'instagram', format: 'post', account: 'NaHaber (@nahaber)', at: 1 }],
      [
        { platform: 'instagram', format: 'post', account: null, at: null },
        { platform: 'facebook', format: 'story', account: null, at: null },
      ],
    )
    expect(merged).toHaveLength(2)
    expect(merged[0]!.account).toBe('NaHaber (@nahaber)')
  })

  it('üzerine gelince gösterilecek satırları yazar', () => {
    expect(
      shareLines({ shared: [{ platform: 'instagram', format: 'reel', account: 'NaHaber Ankara', at: 1 }, { platform: '', format: 'story', account: null, at: null }], videos: 2 }),
    ).toEqual(['Instagram · Reels — NaHaber Ankara', 'Sosyal medya · Hikâye — Ana hesap', 'Bu haber için 2 video üretildi'])
  })
})
