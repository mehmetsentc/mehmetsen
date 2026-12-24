import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

vi.mock('firebase/firestore', async (original) => ({
  ...(await original<typeof import('firebase/firestore')>()),
  collection: (_db: unknown, name: string) => ({ collection: name }),
  where: (field: string, op: string, value: unknown) => ({ field, op, value }),
  orderBy: (field: string, dir: string) => ({ orderBy: field, dir }),
  limit: (n: number) => ({ limit: n }),
  query: (...a: unknown[]) => a,
}))
vi.mock('@/lib/firebase/firestore', async (original) => ({ ...(await original<object>()), db: {} }))
vi.mock('@/lib/firebase/auth', () => ({ auth: { currentUser: null } }))

import { breakingNewsQuery, withoutBreaking } from './adminNewsService'

type IndexField = { fieldPath: string; order?: string }

describe('Yönetim canlı akışı: son dakika', () => {
  it('sorgunun alanları ve sırası tanımlı bir dizinle birebir karşılanır', () => {
    const [from, ...parts] = breakingNewsQuery(4) as unknown as Array<Record<string, unknown>>
    expect(from).toEqual({ collection: 'news' })
    expect(parts).toContainEqual({ limit: 4 })
    const equals = parts.filter((p) => p.op === '==').map((p) => p.field)
    const order = parts.find((p) => p.orderBy)!
    const { indexes } = JSON.parse(readFileSync('firestore.indexes.json', 'utf8')) as {
      indexes: Array<{ collectionGroup: string; fields: IndexField[] }>
    }
    const match = indexes.some((i) => {
      const last = i.fields[i.fields.length - 1]
      return (
        i.collectionGroup === 'news' &&
        i.fields.length === equals.length + 1 &&
        equals.every((f) => i.fields.slice(0, -1).some((x) => x.fieldPath === f)) &&
        last.fieldPath === order.orderBy &&
        last.order === (order.dir === 'desc' ? 'DESCENDING' : 'ASCENDING')
      )
    })
    expect(match).toBe(true)
  })

  it('aynı haber akışta iki kez görünmez', () => {
    const row = (id: string) => ({ href: `/admin/news/${id}/edit` })
    expect(withoutBreaking([row('a'), row('b')], [row('b'), row('c')])).toEqual([row('a')])
  })
})
