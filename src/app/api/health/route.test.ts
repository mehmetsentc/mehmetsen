import { afterEach, describe, expect, it, vi } from 'vitest'
import { GET } from './route'

const version = async () => ((await GET().json()) as { version: string }).version

describe('/api/health version', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('SOURCE_COMMIT elle girilmiş eski GIT_SHA değerinden önce gelir', async () => {
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', '')
    vi.stubEnv('GIT_SHA', 'aaaaaaa1111111111111111111111111111111111')
    vi.stubEnv('SOURCE_COMMIT', 'bbbbbbb222222222222222222222222222222222')
    expect(await version()).toBe('bbbbbbb')
  })

  it('SOURCE_COMMIT commit değilse (unknown, HEAD) yok sayılır', async () => {
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', '')
    vi.stubEnv('GIT_SHA', 'ccccccc3333333333333333333333333333333333')
    for (const bad of ['unknown', 'HEAD', '']) {
      vi.stubEnv('SOURCE_COMMIT', bad)
      expect(await version()).toBe('ccccccc')
    }
  })

  it('hiçbiri yoksa dev', async () => {
    for (const k of ['VERCEL_GIT_COMMIT_SHA', 'GIT_SHA', 'SOURCE_COMMIT']) vi.stubEnv(k, '')
    expect(await version()).toBe('dev')
  })
})
