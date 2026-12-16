/** Stüdyo inceleme / indirme ve bağlantıdan medya alma ortak politikayı kullanır. Dış ağ yok. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startTestNet, type TestNet } from '@/video/security/testNet'

const dns = vi.hoisted(() => ({ map: {} as Record<string, string[]> }))
vi.mock('node:dns/promises', () => ({
  lookup: async (host: string) => (dns.map[host] ?? []).map((address) => ({ address, family: 4 })),
}))
vi.mock('@/lib/firebase/admin', () => ({ getAdminStorage: () => ({}) }))

import { MAX_DOWNLOAD_BYTES, safeDownload, safeFetch } from './server/http'
import { inspectUrl } from './server/inspect'
import { assertPublicHttps, importLinkMedia } from '@/lib/listStudio/linkMedia'
import { downloadVideoFile, cleanupTempFile } from '@/video/importer/download'

let tn: TestNet
beforeEach(async () => {
  dns.map = { 'cdn.example.com': ['93.184.215.14'], 'ic.example.com': ['192.168.1.4'] }
  tn = await startTestNet((q, s) => {
    const u = new URL(q.url ?? '/', 'http://x')
    if (u.searchParams.get('to')) return void s.writeHead(302, { location: u.searchParams.get('to')! }).end()
    if (u.pathname === '/buyuk') return void s.writeHead(200, { 'content-type': 'video/mp4', 'content-length': String(MAX_DOWNLOAD_BYTES + 1) }).end()
    if (u.pathname === '/sayfa') return void s.writeHead(200, { 'content-type': 'text/html' }).end('<title>Başlık</title><meta property="og:image" content="/k.jpg">')
    s.writeHead(200, { 'content-type': 'video/mp4' }).end('MP4')
  })
})
afterEach(() => tn.close())
const ic = `http://cdn.example.com/?to=${encodeURIComponent('http://ic.example.com/a.mp4')}`

describe('stüdyo indirmeleri', () => {
  it('geçerli kaynak incelenir ve iner', async () => {
    expect((await safeDownload('http://cdn.example.com/a.mp4', () => undefined)).body.toString()).toBe('MP4')
    expect((await safeFetch('http://cdn.example.com/a.mp4')).contentType).toBe('video/mp4')
    expect((await inspectUrl('http://cdn.example.com/sayfa')).plan.title).toBe('Başlık')
  })
  it('iç adres, iç adrese yönlendirme ve sınır aşımı reddedilir', async () => {
    await expect(safeFetch('http://ic.example.com/')).rejects.toThrow('Bu adres indirilemez.')
    await expect(safeFetch(ic)).rejects.toThrow('Bu adres indirilemez.')
    await expect(safeDownload(ic, () => undefined)).rejects.toThrow('Bu adres indirilemez.')
    await expect(safeDownload('http://cdn.example.com/buyuk', () => undefined)).rejects.toThrow('40 MB')
  })
  it('video kütüphanesi indiricisi aynı kuralı uygular', async () => {
    const ok = await downloadVideoFile({ url: 'http://cdn.example.com/a.mp4', suggestedExt: 'mp4' })
    expect(ok.fileSizeBytes).toBe(3)
    await cleanupTempFile(ok.tempPath)
    await expect(downloadVideoFile({ url: ic, suggestedExt: 'mp4' })).rejects.toMatchObject({ code: 'PRIVATE_IP' })
    let n = 0
    const flip = async () => ({ address: n++ === 0 ? '93.184.215.14' : '127.0.0.1', family: 4 })
    await expect(downloadVideoFile({ url: 'http://cdn.example.com/a.mp4', suggestedExt: 'mp4', lookup: flip })).rejects.toMatchObject({ code: 'PRIVATE_IP' })
    expect(tn.dialled.every((a) => a === '93.184.215.14')).toBe(true)
  })
  it('Etkinlik / Liste bağlantısı: yalnız https ve alan adı', async () => {
    expect((await assertPublicHttps('https://cdn.example.com/a.mp4')).host).toBe('cdn.example.com')
    await expect(assertPublicHttps('http://cdn.example.com/a.mp4')).rejects.toThrow('Yalnız https')
    await expect(assertPublicHttps('https://8.8.8.8/a.mp4')).rejects.toThrow('Bu adres kullanılamaz')
    await expect(assertPublicHttps('https://u:p@cdn.example.com/a.mp4')).rejects.toThrow('kullanıcı bilgisi')
    await expect(importLinkMedia('https://ic.example.com/a.mp4', 'u', 'l')).rejects.toThrow('Bu adres kullanılamaz')
    await expect(importLinkMedia('https://www.youtube.com/watch?v=x', 'u', 'l')).rejects.toThrow()
  })
})
