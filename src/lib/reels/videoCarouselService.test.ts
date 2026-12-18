/** KAYDIRMALI VİDEO GÖNDERİ — kareler gerçek ffmpeg ile çizilir: video kendi sesiyle 4:5, fotoğraf JPEG. */
import { spawnSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const h = vi.hoisted(() => ({ files: new Map<string, { data: Buffer; type: string }>(), docs: new Map<string, Record<string, unknown>>() }))
vi.mock('@/lib/firebase/admin', () => {
  const doc = (key: string) => ({
    get: async () => ({ exists: h.docs.has(key), data: () => h.docs.get(key), get: (f: string) => h.docs.get(key)?.[f] }),
    set: async (d: Record<string, unknown>) => void h.docs.set(key, d),
  })
  const file = (name: string) => ({
    name,
    exists: async () => [h.files.has(name)],
    save: async (data: Buffer, o: { metadata?: { contentType?: string } }) => void h.files.set(name, { data, type: o.metadata?.contentType ?? '' }),
    makePublic: async () => undefined,
  })
  return {
    getAdminFirestore: () => ({ collection: (c: string) => ({ doc: (id: string) => doc(`${c}/${id}`), limit: () => ({ get: async () => ({ docs: [] }) }) }) }),
    getAdminStorage: () => ({ bucket: () => ({ file }) }),
  }
})

import { buildVideoCarouselForNews } from './reelService'
import { parseSourceInfo } from './originalOverlay'
import { resolveFfmpegPath } from './reelTheme'

const ORNEK = path.resolve('scripts/reels-onizleme/ornek')
const V1 = 'https://firebasestorage.googleapis.com/v0/b/x/o/sel.mp4'
const V2 = 'https://firebasestorage.googleapis.com/v0/b/x/o/yatay.mp4'
const P1 = 'https://firebasestorage.googleapis.com/v0/b/x/o/haber1.jpg'
const P2 = 'https://firebasestorage.googleapis.com/v0/b/x/o/sokak.jpg'
let dir = ''
const ffprobe = async (data: Buffer, ext: string) => {
  const f = path.join(dir, `p-${Math.random()}.${ext}`)
  await fs.writeFile(f, data)
  return parseSourceInfo(String(spawnSync(await resolveFfmpegPath(), ['-hide_banner', '-i', f]).stderr))!
}
beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'car-test-'))
  const yatay = path.join(dir, 'yatay.mp4')
  spawnSync(await resolveFfmpegPath(), ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=25', '-f', 'lavfi', '-i', 'sine=440', '-t', '75', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', yatay])
  const bytes: Record<string, Buffer> = { [V1]: await fs.readFile(path.join(ORNEK, 'sel.mp4')), [V2]: await fs.readFile(yatay), [P1]: await fs.readFile(path.join(ORNEK, 'haber1.jpg')), [P2]: await fs.readFile(path.join(ORNEK, 'sokak.jpg')) }
  vi.stubGlobal('fetch', async (u: string) => (bytes[String(u)] ? new Response(new Uint8Array(bytes[String(u)]!), { status: 200, headers: { 'content-type': String(u).endsWith('.jpg') ? 'image/jpeg' : 'video/mp4' } }) : new Response('', { status: 404 })))
  const news = { status: 'published', title: 'Sağanak yağış caddeleri göle çevirdi', summary: 'Şehir merkezinde su baskınları yaşandı.', categoryId: 'gundem', reelMediaApproval: { by: 'u' } }
  h.docs.set('news/iki', { ...news, videoUrl: V1, mediaItems: [{ type: 'video', url: V2 }], imageUrl: P1 })
  h.docs.set('news/tek', { ...news, videoUrl: V1, imageUrl: P1, mediaItems: [{ type: 'image', url: P2 }] })
  h.docs.set('news/yok', { ...news, imageUrl: P1 })
}, 60_000)
afterAll(async () => {
  vi.unstubAllGlobals()
  await fs.rm(dir, { recursive: true, force: true })
})

describe('kaydırmalı video gönderi kareleri', () => {
  it('iki videolu haber: iki video karesi, kendi sesleriyle 1080×1350, en çok 60 sn; fotoğraf eklenmez; ikinci istek yeniden üretmez', async () => {
    const r = await buildVideoCarouselForNews('iki', { by: 'u' })
    expect(r.reused).toBe(false)
    expect(r.slides.map((s) => s.kind)).toEqual(['video', 'video'])
    const files = [...h.files.entries()].filter(([k]) => k.startsWith('reels/carousel/iki/'))
    expect(files).toHaveLength(2)
    for (const [, f] of files) {
      expect(f.type).toBe('video/mp4')
      const info = await ffprobe(f.data, 'mp4')
      expect(info).toMatchObject({ width: 1080, height: 1350, hasAudio: true })
      expect(info.duration).toBeLessThanOrEqual(60.2)
    }
    expect(r.slides[1]!.seconds).toBe(60)
    if (process.env.CAROUSEL_OUT) for (const [k, f] of files) await fs.writeFile(path.join(process.env.CAROUSEL_OUT, path.basename(k)), f.data)
    expect((await buildVideoCarouselForNews('iki', { by: 'u' })).reused).toBe(true)
  }, 180_000)

  it('tek videolu haber: video + fotoğraflar (JPEG 1080×1350)', async () => {
    const r = await buildVideoCarouselForNews('tek', { by: 'u' })
    expect(r.slides.map((s) => s.kind)).toEqual(['video', 'image', 'image'])
    const jpg = [...h.files.entries()].find(([k]) => k.startsWith('reels/carousel/tek/') && k.endsWith('.jpg'))!
    expect(jpg[1].type).toBe('image/jpeg')
    expect(await ffprobe(jpg[1].data, 'jpg')).toMatchObject({ width: 1080, height: 1350 })
    if (process.env.CAROUSEL_OUT) await fs.writeFile(path.join(process.env.CAROUSEL_OUT, 'foto.jpg'), jpg[1].data)
  }, 180_000)

  it('videosuz haberde açık hata verir, hiçbir şey yüklenmez', async () => {
    const before = h.files.size
    await expect(buildVideoCarouselForNews('yok', { by: 'u' })).rejects.toThrow('kullanılabilir video yok')
    expect(h.files.size).toBe(before)
  })
})
