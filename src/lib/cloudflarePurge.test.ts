import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

const ok = () => new Response(JSON.stringify({ success: true }), { status: 200 })
const bodies = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string) as { prefixes: string[] })
let http: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  vi.stubEnv('CLOUDFLARE_ZONE_ID', 'bolge')
  vi.stubEnv('CLOUDFLARE_PURGE_TOKEN', 'deneme-anahtar')
  http = vi.fn(async () => ok())
  vi.stubGlobal('fetch', http)
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('düzenlenen haberin Cloudflare kopyası', () => {
  it('haber kaydedilince üç alan adındaki adresi temizlenir, başka bir şey temizlenmez', async () => {
    const { revalidatePublishedNews } = await import('./revalidateHome')
    revalidatePublishedNews('konya-bina')
    expect(http).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(3_000)
    expect(http.mock.calls[0]![0]).toBe('https://api.cloudflare.com/client/v4/zones/bolge/purge_cache')
    expect(bodies(http)).toEqual([{ prefixes: ['www.nahaber.com/haber/konya-bina', 'canakkale.nahaber.com/haber/konya-bina', 'antalya.nahaber.com/haber/konya-bina'] }])
  })
  it('site önbelleği hata verse de temizlik sıraya girer', async () => {
    const { revalidateTag } = await import('next/cache')
    vi.mocked(revalidateTag).mockImplementation(() => { throw new Error('istek dışı') })
    const { revalidatePublishedNews } = await import('./revalidateHome')
    revalidatePublishedNews('a')
    await vi.advanceTimersByTimeAsync(3_000)
    expect(http).toHaveBeenCalledTimes(1)
    vi.mocked(revalidateTag).mockReset()
  })
  it('anahtar yoksa ya da ad geçersizse istek atılmaz', async () => {
    const { scheduleArticlePurge } = await import('./cloudflarePurge')
    for (const s of ['', '  ', null, undefined, 'a/b']) scheduleArticlePurge(s)
    vi.stubEnv('CLOUDFLARE_PURGE_TOKEN', '')
    scheduleArticlePurge('a')
    await vi.advanceTimersByTimeAsync(60_000)
    expect(http).not.toHaveBeenCalled()
  })
  it('toplu yayında adresler birleşir, sınırlar aşılmaz', async () => {
    const { scheduleArticlePurge } = await import('./cloudflarePurge')
    for (let i = 0; i < 80; i++) { scheduleArticlePurge(`h${i}`); scheduleArticlePurge(`h${i}`) }
    await vi.advanceTimersByTimeAsync(3_000)
    expect(http).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(57_000)
    const all = bodies(http)
    expect(all).toHaveLength(3)
    expect(Math.max(...all.map((b) => b.prefixes.length))).toBeLessThanOrEqual(100)
    expect(new Set(all.flatMap((b) => b.prefixes)).size).toBe(240)
  })
  it('geçici hatada yeniden dener ama sonsuza dek değil; yetki hatasında denemez', async () => {
    http.mockImplementation(async () => new Response('{}', { status: 429 }))
    const { scheduleArticlePurge } = await import('./cloudflarePurge')
    scheduleArticlePurge('a')
    await vi.advanceTimersByTimeAsync(600_000)
    expect(http).toHaveBeenCalledTimes(4)
    http.mockClear()
    http.mockImplementation(async () => new Response('{}', { status: 403 }))
    scheduleArticlePurge('b')
    await vi.advanceTimersByTimeAsync(600_000)
    expect(http).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain('deneme-anahtar')
  })
})
