import { spawnSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const h = vi.hoisted(() => ({ files: new Map<string, { data: Buffer; metadata: Record<string, string> }>(), docs: new Map<string, Record<string, unknown>>(), aiCalls: 0 }))
vi.mock('./director', async (orig) => ({ ...(await orig<typeof import('./director')>()), directReel: async () => { h.aiCalls++; throw new Error('AI çağrılmamalı') } }))
vi.mock('@/lib/firebase/admin', () => {
  const doc = (key: string) => ({
    get: async () => ({ exists: h.docs.has(key), data: () => h.docs.get(key), get: (f: string) => h.docs.get(key)?.[f] }),
    set: async (d: Record<string, unknown>) => void h.docs.set(key, { ...h.docs.get(key), ...d }),
  })
  const file = (name: string) => ({
    name,
    exists: async () => [h.files.has(name)],
    getMetadata: async () => [{ generation: '7', metadata: h.files.get(name)?.metadata ?? {} }],
    save: async (data: Buffer, o: { metadata?: { metadata?: Record<string, string> } }) => void h.files.set(name, { data, metadata: o.metadata?.metadata ?? {} }),
    makePublic: async () => undefined,
  })
  return {
    getAdminFirestore: () => ({ collection: (c: string) => ({ doc: (id: string) => doc(`${c}/${id}`) }) }),
    getAdminStorage: () => ({ bucket: () => ({ file }) }),
  }
})

import { buildReelForNews } from './reelService'
import { parseSourceInfo } from './originalOverlay'
import { resolveFfmpegPath } from './reelTheme'

const URL_MP4 = 'https://firebasestorage.googleapis.com/v0/b/x/o/haber.mp4'
let dir = ''
beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'of-test-'))
  const src = path.join(dir, 'a.mp4')
  spawnSync(await resolveFfmpegPath(), ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=25', '-f', 'lavfi', '-i', 'sine=500', '-t', '100', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', src])
  const bytes = await fs.readFile(src)
  vi.stubGlobal('fetch', async () => new Response(new Uint8Array(bytes), { status: 200 }))
  const news = { status: 'published', title: 'Feribot seferleri iptal', summary: 'Fırtına nedeniyle yarın sefer yok.', categoryId: 'gundem', reelMediaApproval: { by: 'u' } }
  h.docs.set('news/haber1', { ...news, videoUrl: URL_MP4 })
  h.docs.set('news/haber2', news)
}, 60_000)
afterAll(async () => {
  vi.unstubAllGlobals()
  await fs.rm(dir, { recursive: true, force: true })
})

describe('ORİJİNAL VİDEO + FİLİGRAN servisi', () => {
  it('videoyu kendi süresi ve sesiyle hazırlar, kaydeder; aynı istek yeniden üretmez, metin değişince üretir', async () => {
    const a = await buildReelForNews('haber1', { template: 'orijinal_filigran', by: 'u', musicChoice: 'on' })
    expect(a).toMatchObject({ reused: false, media: 'video', template: 'orijinal_filigran', voiceText: 'Feribot seferleri iptal\nFırtına nedeniyle yarın sefer yok.' })
    expect(a.seconds!).toBeGreaterThan(99.5) // 88 sn sınırı uygulanmaz
    const saved = path.join(dir, 'out.mp4')
    await fs.writeFile(saved, h.files.get('videos/reels/haber1.mp4')!.data)
    const info = parseSourceInfo(String(spawnSync(await resolveFfmpegPath(), ['-hide_banner', '-i', saved]).stderr))!
    expect(info).toMatchObject({ hasAudio: true, width: 1080, height: 1920 })
    expect(Math.abs(info.duration - 100)).toBeLessThan(0.5)
    // paylaşım adımı müzik seçimini göndermez: yine aynı video kullanılır
    expect((await buildReelForNews('haber1', { template: 'orijinal_filigran', by: 'u' })).reused).toBe(true)
    expect((await buildReelForNews('haber1', { template: 'orijinal_filigran', by: 'u', voiceText: 'Benim yazım' })).reused).toBe(false)
    expect(h.aiCalls).toBe(0)
  }, 90_000)
  it('videosuz haberde başka tarza düşmez, açık hata verir', async () => {
    await expect(buildReelForNews('haber2', { template: 'orijinal_filigran', by: 'u' })).rejects.toThrow('kullanılabilir video bulunamadı')
  })
})
