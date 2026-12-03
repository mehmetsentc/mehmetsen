import { describe, expect, it, vi } from 'vitest'
vi.mock('@/lib/firebase/admin', () => ({ Collections: {}, getAdminFirestore: () => ({}) }))
import { draftToPublishedNews } from './newsDraftService'

describe('onayda editör düzenlemeleri korunur', () => {
  it('ek görseller, görsel altı, SEO anahtar kelimeleri, başlık ve içerik yayına taşınır', () => {
    const draft = {
      title: 'Düzenlenmiş başlık', summary: 'özet', description: 'yeni içerik', content: 'yeni içerik', spot: 'spot',
      categoryId: 'gundem', category: 'gundem', author: 'nahaber', authorId: 'u1', tags: ['a'],
      thumbnail: 'https://x/1.jpg', coverImageUrl: 'https://x/1.jpg', imageCaption: 'Foto: AA',
      mediaItems: [{ type: 'image', url: 'https://x/1.jpg' }, { type: 'image', url: 'https://x/2.jpg' }],
      additionalImages: ['https://x/3.jpg'], seoKeywords: ['seçim', 'meclis'], isLiveBlog: true, liveUpdates: [{ t: 1, text: 'gelişme' }],
    } as unknown as Parameters<typeof draftToPublishedNews>[0]
    const out = draftToPublishedNews(draft, 'duzenlenmis-baslik', 1) as Record<string, unknown>
    expect(out.title).toBe('Düzenlenmiş başlık')
    expect(out.content).toBe('yeni içerik')
    expect(out.mediaItems).toHaveLength(2)
    expect(out.additionalImages).toEqual(['https://x/3.jpg'])
    expect(out.imageCaption).toBe('Foto: AA')
    expect(out.seoKeywords).toEqual(['seçim', 'meclis'])
    expect(out.isLiveBlog).toBe(true)
    expect(out.liveUpdates).toHaveLength(1)
  })
})
