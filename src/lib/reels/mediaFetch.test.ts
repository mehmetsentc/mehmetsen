/**
 * GÖRSEL İNDİRME (28 Ara 2026): kaynak sitenin ana görseli tarayıcı kimliği olmadan 403 veriyordu (i.yenihaberden.com);
 * ilk görsel düşünce bütün medya düşüyor, video «marka paneli» ile görselsiz çıkıyordu (Ceyhan cinayeti, 27 Ara).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: () => ({}), getAdminStorage: () => ({}) }))
import { resolveReelMedia } from './reelService'

const src = (o: Record<string, unknown>) => ({ mediaAllowed: true, videoUrl: null, videoTrim: null, imageUrls: [], ...o }) as never

afterEach(() => vi.unstubAllGlobals())

describe('resolveReelMedia — kaynak görseli', () => {
  it('görsel tarayıcı kimliğiyle (User-Agent) istenir', async () => {
    const calls: Array<{ url: string; headers: Record<string, string> }> = []
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> })
      return new Response(Buffer.from('jpg'), { status: 200, headers: { 'content-type': 'image/jpeg' } })
    })
    const r = await resolveReelMedia(src({ imageUrl: 'https://i.example.com/a.jpg' }), 't')
    expect(r.media.kind).toBe('image')
    expect(calls[0]!.headers['User-Agent']).toMatch(/Mozilla/)
  })
  it('ana görsel 403 verirse sıradaki görsel kullanılır (bütün medya düşmez)', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      url.includes('/a.png') ? new Response('nope', { status: 403 }) : new Response(Buffer.from('ok'), { status: 200 }))
    const r = await resolveReelMedia(src({ imageUrl: 'https://i.example.com/a.png', imageUrls: ['https://img.example.com/b.jpg'] }), 't')
    expect(r.media.kind).toBe('image')
    expect(r.media.kind === 'image' && r.media.data.toString()).toBe('ok')
  })
})
