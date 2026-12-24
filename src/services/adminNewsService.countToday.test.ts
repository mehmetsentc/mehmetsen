import { beforeEach, describe, expect, it, vi } from 'vitest'

const fs = vi.hoisted(() => ({ count: vi.fn(), query: vi.fn((...a: unknown[]) => a) }))
vi.mock('firebase/firestore', async (original) => ({
  ...(await original<typeof import('firebase/firestore')>()),
  collection: (_db: unknown, name: string) => ({ collection: name }),
  where: (field: string, op: string, value: unknown) => ({ field, op, value }),
  orderBy: (field: string, dir: string) => ({ orderBy: field, dir }),
  query: fs.query,
  getCountFromServer: fs.count,
}))
vi.mock('@/lib/firebase/firestore', async (original) => ({ ...(await original<object>()), db: {} }))
vi.mock('@/lib/firebase/auth', () => ({ auth: { currentUser: null } }))

import { countPublishedToday } from './adminNewsService'

describe('Bugün üretilen haber sayacı', () => {
  beforeEach(() => vi.clearAllMocks())

  it('createdAt milisaniye sayısıyla kıyaslanır ve mevcut dizinin sırası (azalan) istenir', async () => {
    fs.count.mockResolvedValue({ data: () => ({ count: 26 }) })
    const now = new Date(2026, 11, 24, 10, 7).getTime()
    await expect(countPublishedToday(now)).resolves.toBe(26)
    expect(fs.query).toHaveBeenCalledWith(
      { collection: 'news' },
      { field: 'status', op: '==', value: 'published' },
      { field: 'createdAt', op: '>=', value: new Date(2026, 11, 24).getTime() },
      { orderBy: 'createdAt', dir: 'desc' }
    )
  })

  it('okuma hatası 0 diye gizlenmez, çağırana ulaşır', async () => {
    fs.count.mockRejectedValue(new Error('failed-precondition'))
    await expect(countPublishedToday()).rejects.toThrow('failed-precondition')
  })
})
