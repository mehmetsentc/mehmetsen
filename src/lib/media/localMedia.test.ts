/**
 * Canlı hata (17 Ara 2026): sunucudaki ffmpeg https adresi okurken çöküyor, `scale2ref` ise concat ile
 * kilitleniyor. Burada gerçek ffmpeg + yerel HTTP sunucusuyla yeni yol denetlenir.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import ffmpegPath from 'ffmpeg-static'
import { clipEditArgs, originalSize } from './clipEdit'
import { parseMediaInfo, probeRemoteMedia, withLocalMedia } from './localMedia'
import { parseClipOptions } from './mediaProject'

const ff = ffmpegPath as unknown as string
const has = !!ff && existsSync(ff)
let dir = ''
let srv: Server
let base = ''
const leftovers = () => readdirSync(os.tmpdir()).filter((f) => f.startsWith('lmedia-')).length

beforeAll(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'lm-test-'))
  if (has) {
    execFileSync(ff, ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=720x1280:rate=30:duration=2', '-f', 'lavfi', '-i', 'sine=duration=2', '-c:v', 'libx264', '-c:a', 'aac', path.join(dir, 'v.mp4')])
    execFileSync(ff, ['-loglevel', 'error', '-f', 'lavfi', '-i', 'color=red:size=1080x1920', '-frames:v', '1', path.join(dir, 'card.jpg')])
  }
  srv = createServer((q, r) => {
    if (q.url?.startsWith('/v.mp4')) return void r.end(readFileSync(path.join(dir, 'v.mp4')))
    if (q.url === '/akis') {
      // content-length yok: sınır akış sırasında işlemeli
      for (let i = 0; i < 20; i++) r.write(Buffer.alloc(1000))
      return void r.end()
    }
    if (q.url === '/bos') return void r.end()
    r.statusCode = 404
    r.end()
  })
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok))
  base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`
}, 60_000)
afterAll(() => {
  srv?.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('withLocalMedia', () => {
  it('yerel dosya verir, iş bitince ve hata olunca siler', async () => {
    const before = leftovers()
    let seen = ''
    expect(await withLocalMedia(`${base}/akis`, async (f) => ((seen = f), readFileSync(f).byteLength))).toBe(20_000)
    expect(existsSync(seen)).toBe(false)
    await expect(withLocalMedia(`${base}/akis`, async () => Promise.reject(new Error('x')))).rejects.toThrow('x')
    expect(leftovers()).toBe(before)
  })
  it('sınırı aşan, boş, bulunamayan ve http olmayan adresi reddeder', async () => {
    const use = vi.fn(async () => 1)
    await expect(withLocalMedia(`${base}/akis`, use, { maxBytes: 5_000 })).rejects.toThrow('çok büyük')
    await expect(withLocalMedia(`${base}/bos`, use)).rejects.toThrow('boş')
    await expect(withLocalMedia(`${base}/yok`, use)).rejects.toThrow('404')
    await expect(withLocalMedia('file:///etc/hosts', use)).rejects.toThrow('geçersiz')
    expect(use).not.toHaveBeenCalled()
  })
})

describe('probeRemoteMedia', () => {
  it.skipIf(!has)('süre, ses ve boyutu okur; okunamayan null', async () => {
    expect(await probeRemoteMedia(`${base}/v.mp4?token=gizli`)).toMatchObject({ durationMs: expect.closeTo(2000, -2), hasAudio: true, width: 720, height: 1280 })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect(await probeRemoteMedia(`${base}/yok?token=gizli`)).toBeNull()
    expect(JSON.stringify(warn.mock.calls)).not.toContain('gizli')
    warn.mockRestore()
    expect(parseMediaInfo('bozuk')).toBeNull()
  })
})

describe('kapanış kartı', () => {
  it('«original» biçim boyutu: büyütmez, uzun kenarı sınırlar, çift sayı verir', () => {
    expect(originalSize({ width: 720, height: 1280 }, 1920)).toEqual([720, 1280])
    expect(originalSize({ width: 3840, height: 2160 }, 1920)).toEqual([1920, 1080])
    expect(originalSize({ width: 2160, height: 3840 }, 1280)).toEqual([720, 1280])
    expect(originalSize({ width: 853, height: 481 }, 1920).every((n) => n % 2 === 0)).toBe(true)
  })
  it.skipIf(!has)('«original» biçimde kartla birlikte üretim biter', () => {
    const out = path.join(dir, 'o.mp4')
    const a = { input: path.join(dir, 'v.mp4'), output: out, startMs: 0, endMs: 2000, options: parseClipOptions({ frame: 'original' }), overlay: null, outro: { image: path.join(dir, 'card.jpg'), sting: null, hasAudio: true }, hasAudio: true }
    expect(() => clipEditArgs(a)).toThrow('boyutu')
    execFileSync(ff, clipEditArgs({ ...a, source: { width: 720, height: 1280 } }), { timeout: 40_000 })
    let info = ''
    try {
      execFileSync(ff, ['-i', out], { stdio: 'pipe' })
    } catch (e) {
      info = String((e as { stderr: Buffer }).stderr)
    }
    expect(parseMediaInfo(info)).toMatchObject({ durationMs: expect.closeTo(3800, -3), width: 720, height: 1280 })
  }, 60_000)
})

describe('sunucu ffmpeg kuralları', () => {
  const files = ['src/lib/edit/editFfmpeg.ts', 'src/lib/media/clipEdit.ts', 'src/lib/media/mediaProject.ts', 'src/lib/edit/editStore.ts', 'src/lib/media/mediaStore.ts', 'src/lib/adStudio/adStore.ts', 'src/lib/listStudio/listStore.ts', 'src/lib/listStudio/eventCards.ts', 'src/lib/reels/musicLibrary.ts']
  it('scale2ref kullanılmaz, ffmpeg girdisine adres verilmez', () => {
    for (const f of files) {
      const s = readFileSync(path.join(process.cwd(), f), 'utf8')
      expect(s, f).not.toMatch(/\]scale2ref/)
      expect(s, f).not.toMatch(/'-i',\s*(url|srcUrl)\b/)
    }
  })
})
