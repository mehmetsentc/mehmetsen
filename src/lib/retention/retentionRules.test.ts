import { describe, expect, it } from 'vitest'
import { fileIsDue, retentionOn, sharedNewsToDelete } from './retentionRules'

describe('7 günlük temizlik', () => {
  it('açıkça açılmadıkça kapalıdır', () => {
    expect(retentionOn({})).toBe(false)
    expect(retentionOn({ CONTENT_RETENTION: '1' })).toBe(false)
    expect(retentionOn({ CONTENT_RETENTION: 'on' })).toBe(true)
  })
  it('yalnız başarıyla paylaşılmış, yakında hareketi ve planı olmayan haber silinir', () => {
    const due = [
      { newsId: 'a', status: 'succeeded' }, { newsId: 'a', status: 'failed' }, { newsId: 'b', status: 'uncertain' },
      { newsId: 'c', status: 'succeeded' }, { newsId: 'd', status: 'succeeded' }, { newsId: 'e', status: 'succeeded', workspaceId: 'w' },
    ]
    expect(sharedNewsToDelete(due, new Set(['c']), new Set(['d']))).toEqual(['a'])
  })
  it('yalnız üretim klasörlerindeki eski dosya silinir', () => {
    const none = new Set<string>()
    expect(fileIsDue('videos/reels/x.mp4', 1, 10, none)).toBe(true)
    expect(fileIsDue('videos/reels/x.mp4', 10, 10, none)).toBe(false)
    expect(fileIsDue('videos/reels/x.mp4', NaN, 10, none)).toBe(false)
    expect(fileIsDue('videos/reels/x.mp4', 1, 10, new Set(['x']))).toBe(false)
    for (const p of ['music-library/a.mp3', 'events/a.jpg', 'mercek/a.mp4', 'posts/u/a.jpg', 'edit/a.mp4', 'news-images/a.jpg']) expect(fileIsDue(p, 1, 10, none)).toBe(false)
  })
})
