import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

const st = vi.hoisted(() => ({ queries: [] as unknown[], rows: [] as unknown[] }))

vi.mock('@/db', () => ({
  hasDatabaseUrl: () => true,
  getDb: () => ({
    execute: async (q: unknown) => {
      st.queries.push(q)
      return { rows: st.rows }
    },
  }),
}))

import { PgDialect } from 'drizzle-orm/pg-core'
import { loadMirrorFeedDocs, mirrorRowsAsDocs } from './newsMirrorReads'

const dialect = new PgDialect()
const last = () => dialect.sqlToQuery(st.queries[st.queries.length - 1] as never)

describe('FinOps 13 Dec: mirror feed reads', () => {
  beforeEach(() => {
    st.queries = []
    st.rows = [{ id: 'a1', data: { title: 'T', publishedAt: 1 } }]
  })

  it('home pool: published, newest first, card fields', async () => {
    const rows = await loadMirrorFeedDocs({ limit: 200, fields: ['title', 'slug'] })
    const q = last()
    expect(q.sql).toContain("status = 'published'")
    expect(q.sql).toContain('published_at is not null')
    expect(q.sql).toContain('order by published_at desc, id desc')
    expect(q.sql).toContain("jsonb_build_object('title', doc->'title', 'slug', doc->'slug')")
    expect(q.params).toContain(200)
    expect(rows).toEqual([{ id: 'a1', data: { title: 'T', publishedAt: 1 } }])
  })

  it('category family, flag and time window', async () => {
    await loadMirrorFeedDocs({
      categoryIds: ['spor', 'futbol'],
      flag: 'isBreaking',
      sinceMs: 0,
      beforeMs: 1000,
      limit: 5000,
    })
    const q = last()
    expect(q.sql).toMatch(/category_id in \(\$\d+, \$\d+\)/)
    expect(q.sql).toContain(`doc->'isBreaking' = 'true'::jsonb`)
    expect(q.sql).toContain('published_at >=')
    expect(q.sql).toContain('published_at <')
    expect(q.sql).toMatch(/select id, doc as data/)
    expect(q.params).toEqual(expect.arrayContaining(['spor', 'futbol', 1000]))
  })

  it('featuredAt and views ordering', async () => {
    await loadMirrorFeedDocs({ flag: 'featured', order: 'featuredAt', limit: 60 })
    expect(last().sql).toContain("jsonb_typeof(doc->'featuredAt')")
    await loadMirrorFeedDocs({ order: 'views', limit: 10 })
    expect(last().sql).toContain('order by views desc')
    expect(last().sql).not.toContain('published_at is not null')
  })

  it('empty category list or blank city returns nothing without querying', async () => {
    expect(await loadMirrorFeedDocs({ categoryIds: [' '], limit: 5 })).toEqual([])
    expect(await loadMirrorFeedDocs({ citySlug: ' ', limit: 5 })).toEqual([])
    expect(st.queries).toHaveLength(0)
  })

  it('rows behave like Firestore snapshots', () => {
    const [doc] = mirrorRowsAsDocs<{ id: string; data: () => unknown; get: (f: string) => unknown }>([
      { id: 'x', data: { title: 'A' } },
    ])
    expect(doc.id).toBe('x')
    expect(doc.data()).toEqual({ title: 'A' })
    expect(doc.get('title')).toBe('A')
  })
})

describe('FinOps 13 Dec: field projection stays under the 100-argument limit', () => {
  it('splits long field lists into several jsonb_build_object calls', async () => {
    const fields = Array.from({ length: 95 }, (_, i) => `f${i}`)
    await loadMirrorFeedDocs({ limit: 5, fields })
    const q = last()
    const calls = q.sql.match(/jsonb_build_object\(/g) ?? []
    expect(calls.length).toBe(3)
    expect(q.sql).toContain(' || ')
    for (const part of q.sql.split('jsonb_build_object(').slice(1)) {
      const args = part.split(')')[0].split(',').length
      expect(args).toBeLessThanOrEqual(100)
    }
  })
})
