import { expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ doc: {} as Record<string, unknown> }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/firebase/admin', () => ({
  getAdminFirestore: () => ({ collection: () => ({ doc: () => ({ get: async () => ({ exists: true, data: () => h.doc }) }) }) }),
  getAdminStorage: () => ({}),
}))

import { loadNewsForCards, newsOwnImages } from './newsCardStore'

it('yayındaki haberin kapağı (coverImageUrl) karta girer', async () => {
  h.doc = { title: 'Başlık', status: 'published', coverImageUrl: 'https://x/kapak.webp', images: ['https://x/iki.jpg'] }
  expect((await loadNewsForCards('n1'))?.input.imageUrl).toBe('https://x/kapak.webp')
  expect(newsOwnImages(h.doc)).toEqual(['https://x/kapak.webp', 'https://x/iki.jpg'])
})
it('imageUrl varsa önce o kullanılır; görselsiz haberde null kalır', async () => {
  h.doc = { title: 'Başlık', imageUrl: 'https://x/a.jpg', coverImageUrl: 'https://x/b.jpg' }
  expect((await loadNewsForCards('n1'))?.input.imageUrl).toBe('https://x/a.jpg')
  h.doc = { title: 'Başlık', coverImageUrl: '' }
  expect((await loadNewsForCards('n1'))?.input.imageUrl).toBeNull()
})
