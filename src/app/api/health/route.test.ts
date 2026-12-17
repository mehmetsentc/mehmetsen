import { afterEach, describe, expect, it, vi } from 'vitest'
import { GET, HEAD } from './route'
import { beginWork, drain } from '@/lib/jobs/drain'

const ask = (host: string) => new Request('http://x/api/health', { headers: { host } })
const version = async () => ((await GET(ask('localhost:3000')).json()) as { version: string }).version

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

describe('/api/health kapanırken', () => {
  it('yalnız kapsayıcının kendi yoklaması 503 alır; dış izleme 200 görür', async () => {
    expect((await GET(ask('localhost:3000'))).status).toBe(200)
    const end = beginWork('deneme')
    let exited = false
    const p = drain({ exit: () => void (exited = true), pollMs: 5, settleMs: 0, log: () => undefined })
    expect((await GET(ask('localhost:3000'))).status).toBe(503)
    expect(HEAD(ask('127.0.0.1:3000')).status).toBe(503)
    expect((await GET(ask('www.nahaber.com'))).status).toBe(200)
    expect((await GET(ask('localhost.evil.com'))).status).toBe(200)
    expect(exited).toBe(false)
    end()
    await p
    expect(exited).toBe(true)
  })
})
