import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

const st = vi.hoisted(() => ({ calls: 0, rows: [] as unknown[], fail: false }))

vi.mock('@/db', () => ({
  hasDatabaseUrl: () => true,
  getDb: () => ({
    execute: async () => {
      st.calls += 1
      if (st.fail) throw new Error('neon down')
      return { rows: st.rows }
    },
  }),
}))

import { __resetMirrorStateCacheForTests, mirrorReadEnabled, mirrorStateKey } from './newsMirrorReads'

describe('FinOps 13 Dec: mirror surfaces switchable in Neon', () => {
  beforeEach(() => {
    st.calls = 0
    st.rows = []
    st.fail = false
    delete process.env.NEWS_PG_READ_TAG_AUTHOR
    delete process.env.NEWS_PG_READ_SITEMAP
    __resetMirrorStateCacheForTests()
  })

  it('uses one state key per surface', () => {
    expect(mirrorStateKey('tagAuthor')).toBe('mirror_read_tagAuthor')
    expect(mirrorStateKey('sitemap')).toBe('mirror_read_sitemap')
  })

  it('is off when neither env nor Neon turns it on', async () => {
    expect(await mirrorReadEnabled('tagAuthor', 1)).toBe(false)
  })

  it('turns on from the Neon state row without any env var', async () => {
    st.rows = [{ key: 'mirror_read_tagAuthor', value: 'on' }]
    expect(await mirrorReadEnabled('tagAuthor', 1)).toBe(true)
    expect(await mirrorReadEnabled('sitemap', 1)).toBe(false)
  })

  it('env on wins without a Neon read', async () => {
    process.env.NEWS_PG_READ_TAG_AUTHOR = ' 1 '
    expect(await mirrorReadEnabled('tagAuthor', 1)).toBe(true)
    expect(st.calls).toBe(0)
  })

  it('an explicit env off is a kill switch over Neon', async () => {
    process.env.NEWS_PG_READ_TAG_AUTHOR = '0'
    st.rows = [{ key: 'mirror_read_tagAuthor', value: 'on' }]
    expect(await mirrorReadEnabled('tagAuthor', 1)).toBe(false)
  })

  it('caches the Neon state for 30 s per instance', async () => {
    st.rows = [{ key: 'mirror_read_tagAuthor', value: 'on' }]
    await mirrorReadEnabled('tagAuthor', 1_000)
    await mirrorReadEnabled('sitemap', 20_000)
    expect(st.calls).toBe(1)
    await mirrorReadEnabled('tagAuthor', 31_001)
    expect(st.calls).toBe(2)
  })

  it('a Neon read error means off (Firestore keeps serving)', async () => {
    st.fail = true
    expect(await mirrorReadEnabled('tagAuthor', 1)).toBe(false)
  })
})

describe('FinOps 13 Dec: city list from the mirror', () => {
  it('reads status=published, the city index and newest first, with a clamped limit', async () => {
    const { PgDialect } = await import('drizzle-orm/pg-core')
    const { loadMirrorCityDocs } = await import('./newsMirrorReads')
    const seen: unknown[] = []
    const db = await import('@/db')
    const spy = vi.spyOn(db, 'getDb').mockReturnValue({
      execute: async (q: unknown) => {
        seen.push(q)
        return { rows: [{ id: 'n1', data: { title: 'T' } }] }
      },
    } as never)
    const rows = await loadMirrorCityDocs(' antalya ', 500, ['title', 'slug'])
    expect(rows).toEqual([{ id: 'n1', data: { title: 'T' } }])
    const q = new PgDialect().sqlToQuery(seen[0] as never)
    expect(q.sql).toContain('city_slug = $')
    expect(q.sql).toContain("status = 'published'")
    expect(q.sql).toContain('published_at is not null')
    expect(q.sql).toContain('order by published_at desc, id desc')
    expect(q.params).toContain('antalya')
    expect(q.params).toContain(200)
    expect(await loadMirrorCityDocs('  ', 10, ['title'])).toEqual([])
    spy.mockRestore()
  })
})
