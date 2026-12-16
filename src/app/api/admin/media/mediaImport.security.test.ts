/** İçe aktarma uçları: yetki, iç adres, yönlendirme, tür ve boyut. Dış ağ yok; kayıt taklit Storage'a yapılır. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startTestNet, type TestNet } from '@/video/security/testNet'

const h = vi.hoisted(() => ({
  auth: null as unknown,
  rights: ['media'] as string[],
  dns: {} as Record<string, string[]>,
  saved: [] as Array<{ path: string; bytes: number; contentType: string }>,
}))
vi.mock('node:dns/promises', () => ({
  lookup: async (host: string) => {
    const list = h.dns[host]
    if (!list) throw new Error('ENOTFOUND')
    return list.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }))
  },
}))
vi.mock('@/lib/cmsAuthServer', () => ({ verifyCmsToken: async () => h.auth }))
vi.mock('@/lib/cms/rbacScope', () => ({ allStaffRights: () => h.rights }))
vi.mock('@/lib/firebase/admin', () => ({
  getAdminStorage: () => ({
    bucket: () => ({
      name: 'deneme',
      file: (path: string) => ({ save: async (b: Buffer, o: { contentType: string }) => void h.saved.push({ path, bytes: b.length, contentType: o.contentType }) }),
    }),
  }),
}))

import { POST as importPOST } from './import/route'
import { POST as scrapePOST } from './scrape-video/route'

const req = (body: unknown) => new Request('http://localhost/api', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) })
const run = async (url: unknown) => {
  const res = await importPOST(req({ url }))
  return { status: res.status, body: (await res.json()) as Record<string, string> }
}
const PAGE = (v: string) => `<html><head><title>Sayfa</title><meta property="og:video" content="${v}"></head><body>${'<p>metin</p>'.repeat(40)}</body></html>`

let tn: TestNet
beforeEach(async () => {
  h.auth = { uid: 'u1', scope: {} }
  h.rights = ['media']
  h.saved = []
  h.dns = { 'cdn.example.com': ['93.184.215.14'], 'ic.example.com': ['10.0.0.5'], 'karisik.example.com': ['93.184.215.14', '169.254.169.254'] }
  tn = await startTestNet((q, s) => {
    const u = new URL(q.url ?? '/', 'http://x')
    const send = (type: string, body: string | Buffer) => void s.writeHead(200, { 'content-type': type }).end(q.method === 'HEAD' ? undefined : body)
    if (u.searchParams.get('to')) return void s.writeHead(302, { location: u.searchParams.get('to')! }).end()
    if (u.pathname === '/a.jpg') return send('image/jpeg', 'JPG')
    if (u.pathname === '/a.mp4') return send('video/mp4', 'MP4')
    if (u.pathname === '/uzantisiz') return send('image/webp', 'WEBP')
    if (u.pathname === '/x.svg') return send('image/svg+xml', '<svg/>')
    if (u.pathname === '/x.json') return send('application/json', '{}')
    if (u.pathname === '/sayfa') return send('text/html', PAGE('http://cdn.example.com/a.mp4'))
    if (u.pathname === '/kotu-sayfa') return send('text/html', PAGE('http://127.0.0.1/a.mp4'))
    if (u.pathname === '/dev.mp4') {
      s.writeHead(200, { 'content-type': 'video/mp4' })
      const chunk = Buffer.alloc(8 * 1024 * 1024)
      for (let i = 0; i < 7; i++) s.write(chunk)
      return void s.end()
    }
    s.writeHead(404).end()
  })
})
afterEach(() => tn.close())

describe('media/import', () => {
  it('oturumsuz ve yetkisiz kullanıcı için adrese hiç gidilmez', async () => {
    h.auth = null
    expect((await run('http://cdn.example.com/a.jpg')).status).toBe(401)
    h.auth = { uid: 'u1', scope: {} }
    h.rights = []
    expect((await run('http://cdn.example.com/a.jpg')).status).toBe(403)
    expect(tn.hits).toHaveLength(0)
  })

  it('izin verilen görsel ve video içe alınır; uzantısız adres de çalışır', async () => {
    expect((await run('http://cdn.example.com/a.jpg')).body).toMatchObject({ type: 'image' })
    expect((await run('http://cdn.example.com/a.mp4')).body).toMatchObject({ type: 'video' })
    expect((await run('http://cdn.example.com/uzantisiz')).status).toBe(200)
    expect(h.saved.map((x) => [x.path.replace(/\d+/, 'N'), x.contentType])).toEqual([
      ['news-images/admin/N_imported.jpg', 'image/jpeg'],
      ['news-videos/admin/N_imported.mp4', 'video/mp4'],
      ['news-images/admin/N_imported.webp', 'image/webp'],
    ])
  })

  it.each([
    'http://127.0.0.1/a.jpg', 'http://[::1]/a.jpg', 'http://169.254.169.254/latest/a.jpg', 'http://localhost/a.jpg',
    'http://ic.example.com/a.jpg', 'http://karisik.example.com/a.jpg', 'http://yok.example.com/a.jpg', 'http://cdn.example.com:5432/a.jpg',
    'file:///etc/passwd', 'http://u:p@cdn.example.com/a.jpg',
    `http://cdn.example.com/?to=${encodeURIComponent('http://127.0.0.1/a.jpg')}`,
    `http://cdn.example.com/?to=${encodeURIComponent('http://ic.example.com/a.jpg')}`,
  ])('reddeder ve kaydetmez: %s', async (url) => {
    const r = await run(url)
    expect(r.status).toBe(422)
    expect(r.body.error).not.toMatch(/10\.0|127\.0|169\.254|ENOTFOUND|PRIVATE/)
    expect(tn.dialled.every((a) => a === '93.184.215.14')).toBe(true)
    expect(h.saved).toEqual([])
  })

  it('bozuk istek ve bozuk adres 400', async () => {
    expect((await importPOST(req('{'))).status).toBe(400)
    for (const u of ['', 'adres değil', 42]) expect((await run(u)).status).toBe(400)
  })

  it('SVG ve JSON kabul edilmez', async () => {
    expect((await run('http://cdn.example.com/x.svg')).status).toBe(415)
    expect((await run('http://cdn.example.com/x.json')).status).toBe(415)
    expect(h.saved).toEqual([])
  })

  it('50 MB üstü, uzunluk bildirilmese de 413', async () => {
    expect((await run('http://cdn.example.com/dev.mp4')).status).toBe(413)
    expect(h.saved).toEqual([])
  })

  it('haber sayfasındaki video bulunur; sayfadaki iç adres video sayılmaz', async () => {
    expect((await run('http://cdn.example.com/sayfa')).body).toMatchObject({ scraped: true, url: 'http://cdn.example.com/a.mp4' })
    expect((await run('http://cdn.example.com/kotu-sayfa')).status).toBe(422)
  })
})

describe('media/scrape-video', () => {
  const scrape = async (url: string) => {
    const res = await scrapePOST(req({ url, download: true }))
    return { status: res.status, body: (await res.json()) as Record<string, string> }
  }
  it('yetkisiz 401', async () => {
    h.auth = null
    expect((await scrape('http://cdn.example.com/a.mp4')).status).toBe(401)
  })
  it('video kendi depomuza alınır', async () => {
    expect((await scrape('http://cdn.example.com/a.mp4')).body.playUrl).toMatch(/^https:\/\/storage\.googleapis\.com\/deneme\/news-videos\/admin\/\d+_scraped\.mp4$/)
  })
  it('iç adres ve iç adrese yönlenen sayfa reddedilir', async () => {
    expect((await scrape('http://ic.example.com/a.mp4')).status).toBe(422)
    expect((await scrape('http://127.0.0.1/a.mp4')).status).toBe(422)
    expect((await scrape(`http://cdn.example.com/?to=${encodeURIComponent('http://127.0.0.1/')}`)).status).toBe(422)
    expect(tn.dialled.every((a) => a === '93.184.215.14')).toBe(true)
  })
})
