import { beforeEach, describe, expect, it, vi } from 'vitest'

type Doc = Record<string, unknown>
const db: Record<string, Record<string, Doc>> = {}
const deleted: string[] = []
const NOW = 1_800_000_000_000
const DAY = 86_400_000
const num = (v: unknown) => (v instanceof Date ? v.getTime() : v)

function query(col: string, filters: Array<[string, string, unknown]> = [], max = 1e9): Record<string, unknown> {
  const docs = () => Object.entries(db[col] ?? {}).filter(([, d]) => filters.every(([f, op, v]) => {
    const x = num(d[f]) as number
    const y = num(v) as number
    return op === '<' ? x < y : op === '>=' ? x >= y : op === 'in' ? (v as unknown[]).includes(d[f]) : d[f] === v
  })).slice(0, max).map(([id, d]) => ({ id, data: () => d }))
  return {
    where: (f: string, op: string, v: unknown) => query(col, [...filters, [f, op, v]], max),
    orderBy: () => query(col, filters, max),
    limit: (n: number) => query(col, filters, n),
    get: async () => ({ docs: docs() }),
    doc: (id: string) => ({
      get: async () => ({ exists: !!db[col]?.[id], data: () => db[col]?.[id] }),
      set: async (v: Doc) => { (db[col] ??= {})[id] = { ...db[col]?.[id], ...v } },
      delete: async () => { deleted.push(`${col}/${id}`); delete db[col]?.[id] },
    }),
  }
}
const files = [{ name: 'videos/reels/eski.mp4', metadata: { updated: new Date(NOW - 8 * DAY).toISOString() } }, { name: 'videos/reels/yeni.mp4', metadata: { updated: new Date(NOW - DAY).toISOString() } }]
vi.mock('@/lib/firebase/admin', () => ({
  getAdminFirestore: () => ({ collection: (c: string) => query(c) }),
  getAdminStorage: () => ({ bucket: () => ({ file: (n: string) => ({ delete: async () => { deleted.push(n) } }), deleteFiles: async (o: { prefix: string }) => { deleted.push(o.prefix) }, getFiles: async () => [files, null] }) }),
}))
vi.mock('@/lib/social/scheduledShares', () => ({ listScheduledShares: async () => [{ newsId: 'planli', status: 'queued' }] }))
vi.mock('@/lib/reels/reelService', () => ({ reelStoragePath: (i: string) => `r/${i}.mp4`, reelCoverStoragePath: (i: string) => `r/${i}.jpg` }))
vi.mock('@/lib/reels/reelLibrary', () => ({ REEL_VIDEOS: 'reelVideos', forgetReel: async (i: string) => { delete db.reelVideos?.[i] } }))
vi.mock('@/lib/reels/digestService', () => ({ DIGEST_COLLECTION: 'reelDigests', deleteDigest: async () => true }))
vi.mock('@/lib/social/automation/events', () => ({ onNewsWritten: async () => [] }))
vi.mock('@/services/newsMirror/newsReadMirror', () => ({ deleteNewsMirror: async () => undefined }))

import { runRetention, runRetentionIfDue } from './contentRetention'

beforeEach(() => {
  deleted.length = 0
  for (const k of Object.keys(db)) delete db[k]
  const rec = (newsId: string, days: number, status = 'succeeded') => ({ newsId, status, updatedAt: NOW - days * DAY })
  db.socialPublishRecords = { 1: rec('eski', 9), 2: rec('yinePaylasilan', 9), 3: rec('yinePaylasilan', 1), 4: rec('planli', 9), 5: rec('belirsiz', 9, 'uncertain') }
  db.news = { eski: {}, yinePaylasilan: {}, planli: {}, belirsiz: {}, paylasilmamis: {} }
  db.reelVideos = { eskiVideo: { updatedAt: new Date(NOW - 8 * DAY) }, yeniVideo: { updatedAt: new Date(NOW - DAY) } }
})

describe('runRetention', () => {
  it('yalnız süresi dolan paylaşılmış haberi, eski videoyu ve eski dosyayı siler; yayın kaydına dokunmaz', async () => {
    expect(await runRetention(NOW)).toEqual({ news: 1, videos: 1, files: 1 })
    expect(Object.keys(db.news!)).toEqual(['yinePaylasilan', 'planli', 'belirsiz', 'paylasilmamis'])
    expect(Object.keys(db.reelVideos!)).toEqual(['yeniVideo'])
    expect(Object.keys(db.socialPublishRecords!)).toHaveLength(5)
    expect(deleted).not.toContain('videos/reels/yeni.mp4')
  })
  it('aynı saat içinde ikinci tur çalışmaz', async () => {
    await runRetention(NOW)
    expect(await runRetention(NOW + 60_000)).toEqual({ news: 0, videos: 0, files: 0 })
  })
  it('ayar kapalıyken hiçbir şey silinmez', async () => {
    vi.stubEnv('CONTENT_RETENTION', '')
    await runRetentionIfDue()
    expect(deleted).toEqual([])
    vi.unstubAllEnvs()
  })
})
