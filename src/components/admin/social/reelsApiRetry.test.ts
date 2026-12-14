import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/firebase/auth', () => ({ auth: { currentUser: { getIdToken: async () => 't' } } }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('iş başlatma: sunucu yeniden başlarken (14 Ara 2026)', () => {
  it('502 sonrası yeniden dener ve işi başlatır; 400 yeniden denenmez', async () => {
    vi.useFakeTimers()
    const { runReelJob, isTransientStatus } = await import('./reelsApi')
    expect(isTransientStatus(502)).toBe(true)
    expect(isTransientStatus(400)).toBe(false)
    const replies = [
      new Response('bad gateway', { status: 502 }),
      new Response(JSON.stringify({ job: { jobId: '', status: 'done', result: { url: 'x' }, error: null, httpStatus: 200 } }), { status: 200 }),
    ]
    const fetchMock = vi.fn(async () => replies.shift()!)
    vi.stubGlobal('fetch', fetchMock)
    const p = runReelJob('/api/x', { a: 1 })
    await vi.runAllTimersAsync()
    const r = await p
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(r.ok).toBe(true)

    const bad = vi.fn(async () => new Response(JSON.stringify({ error: 'geçersiz' }), { status: 400 }))
    vi.stubGlobal('fetch', bad)
    const r2 = await runReelJob('/api/x', {})
    expect(bad).toHaveBeenCalledTimes(1)
    expect(r2.ok).toBe(false)
  })
})
