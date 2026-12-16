/** Gerçek veri katmanının ürettiği SQL: kimlikle alma yalnız o işi kilitler. Veritabanına bağlanmaz. */
import { drizzle } from 'drizzle-orm/pg-proxy'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const q = vi.hoisted(() => ({ log: [] as Array<{ sql: string; params: unknown[] }> }))
vi.mock('@/db', () => ({
  hasDatabaseUrl: () => true,
  getDb: () =>
    drizzle(async (sql, params) => {
      q.log.push({ sql, params })
      return { rows: [] }
    }),
}))
import { createDrizzleImportStore } from './store'

const input = { workerId: 'w', now: new Date(0), leaseMs: 1_000 }
describe('claimDownloadJobById SQL', () => {
  beforeEach(() => void (q.log = []))
  it('iş kimliğini koşula ekler', async () => {
    await createDrizzleImportStore().claimDownloadJobById({ ...input, jobId: 'vlj_benim' })
    expect(q.log).toHaveLength(1)
    expect(q.log[0]!.sql).toMatch(/"video_library_jobs"\."kind" = \$1 and "video_library_jobs"\."id" = \$2/)
    expect(q.log[0]!.params.slice(0, 2)).toEqual(['DOWNLOAD', 'vlj_benim'])
  })
  it('arka plan işçisinin sorgusu değişmedi (kimlik koşulu yok)', async () => {
    await createDrizzleImportStore().claimNextDownloadJob(input)
    expect(q.log[0]!.sql).not.toMatch(/"id" = \$/)
  })
})
