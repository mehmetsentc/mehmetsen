import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isPrivateOrReservedIp, parseDownloadUrl, type DnsLookup } from './ssrf'
import { createPublicFetch, fetchPublicFollow, publicFetchMessage, readBodyLimited, supportedMedia } from './publicFetch'
import { startTestNet, type TestNet } from './testNet'

const PUBLIC = '93.184.215.14'
const toPublic: DnsLookup = async () => [{ address: PUBLIC, family: 4 }]
const follow = (url: string, lookup: DnsLookup = toPublic, opts: { timeoutMs?: number; maxRedirects?: number } = {}) =>
  fetchPublicFollow(url, { timeoutMs: opts.timeoutMs ?? 3_000, maxRedirects: opts.maxRedirects, fetchImpl: createPublicFetch(lookup) })
const codeOf = (p: Promise<unknown>) => p.then(() => 'OK', (e) => e.code ?? e.name)
const parseCode = (u: string) => {
  try {
    parseDownloadUrl(u)
    return 'OK'
  } catch (e) {
    return (e as { code: string }).code
  }
}

describe('adres kuralı', () => {
  it.each([
    '0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '127.9.9.9', '169.254.169.254', '172.16.0.1', '172.31.255.255',
    '192.0.0.192', '192.0.2.1', '192.168.1.1', '198.18.0.1', '198.51.100.7', '203.0.113.9', '224.0.0.1', '255.255.255.255', '168.63.129.16',
    '::', '::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:8.8.8.8', '::7f00:1', '64:ff9b::a00:1', 'fe80::1', 'fe80::1%en0', 'fec0::1',
    'fc00::1', 'fd00:ec2::254', 'ff02::1', '100::1', '2001::1', '2001:db8::1', '2002:7f00:1::', '3fff::1', 'abc', '',
  ])('kapalı: %s', (ip) => expect(isPrivateOrReservedIp(ip)).toBe(true))

  it.each(['8.8.8.8', '1.1.1.1', '172.15.0.1', '172.32.0.1', '100.128.0.1', '2606:4700::1111', '2a01:4f8::1', '2001:4860:4860::8888'])(
    'açık: %s', (ip) => expect(isPrivateOrReservedIp(ip)).toBe(false))

  it.each([
    ['https://cdn.example.com/a.mp4', 'OK'],
    ['http://cdn.example.com:80/a.mp4', 'OK'],
    ['https://[2606:4700::1111]/a.mp4', 'OK'],
    ['file:///etc/passwd', 'INVALID_PROTOCOL'],
    ['ftp://example.com/a.mp4', 'INVALID_PROTOCOL'],
    ['gopher://example.com/', 'INVALID_PROTOCOL'],
    ['data:image/png;base64,AA', 'INVALID_PROTOCOL'],
    ['', 'INVALID_URL'],
    ['not a url', 'INVALID_URL'],
    ['http://', 'INVALID_URL'],
    ['http://user:pw@example.com/a.mp4', 'URL_CREDENTIALS'],
    ['http://example.com:6379/', 'BLOCKED_PORT'],
    ['http://localhost/', 'BLOCKED_HOST'],
    ['http://LOCALHOST./', 'BLOCKED_HOST'],
    ['http://a.localhost/', 'BLOCKED_HOST'],
    ['http://metadata.google.internal/', 'BLOCKED_HOST'],
    ['http://postgres/', 'BLOCKED_HOST'],
    ['http://nas.lan/', 'BLOCKED_HOST'],
    ['http://127.0.0.1/', 'PRIVATE_IP'],
    ['http://2130706433/', 'PRIVATE_IP'],
    ['http://0x7f.1/', 'PRIVATE_IP'],
    ['http://0177.0.0.1/', 'PRIVATE_IP'],
    ['http://[::1]/', 'PRIVATE_IP'],
    ['http://[::ffff:169.254.169.254]/', 'PRIVATE_IP'],
  ])('%s → %s', (url, code) => expect(parseCode(url)).toBe(code))
})

describe('bağlantı anında denetim', () => {
  it('gerçek soket yolu: iç adrese çözülen ad için yerel sunucuya hiç istek ulaşmaz', async () => {
    // Bu testte net.connect değiştirilmez; Node'un kendi bağlantı yolu kullanılır.
    let hits = 0
    const server = http.createServer((_q, s) => (hits++, s.end('gizli')))
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    try {
      void (server.address() as AddressInfo).port
      for (const list of [
        [{ address: '127.0.0.1', family: 4 }],
        [{ address: '::1', family: 6 }],
        [{ address: PUBLIC, family: 4 }, { address: '10.0.0.5', family: 4 }],
        [{ address: '2606:4700::1111', family: 6 }, { address: '::ffff:7f00:1', family: 6 }],
      ]) expect(await codeOf(createPublicFetch(async () => list)('http://evil.example/x.mp4'))).toBe('PRIVATE_IP')
      expect(await codeOf(createPublicFetch(async () => [])('http://bos.example/x.mp4'))).toBe('DNS_FAILED')
      expect(hits).toBe(0)
    } finally {
      await new Promise((r) => server.close(r))
    }
  })
})

describe('yerel deneme ağı', () => {
  let tn: TestNet
  beforeEach(async () => {
    tn = await startTestNet((req, res) => {
      const u = new URL(req.url ?? '/', 'http://x')
      const to = u.searchParams.get('to')
      if (to !== null) return void res.writeHead(302, { location: to }).end()
      if (u.pathname === '/noloc') return void res.writeHead(302).end()
      if (u.pathname === '/loop') return void res.writeHead(302, { location: '/loop' }).end()
      if (u.pathname === '/slow') return
      if (u.pathname === '/drip') {
        res.writeHead(200, { 'content-type': 'video/mp4' })
        return void res.write('x')
      }
      if (u.pathname === '/big') {
        res.writeHead(200, { 'content-type': 'video/mp4' })
        for (let i = 0; i < 40; i++) res.write(Buffer.alloc(1024))
        return void res.end()
      }
      if (u.pathname === '/gzip') {
        return void res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' }).end(gzipSync(Buffer.alloc(100_000, 97)))
      }
      res.writeHead(200, { 'content-type': 'video/mp4', 'set-cookie': 'a=b' }).end('video')
    })
  })
  afterEach(() => tn.close())

  it('izin verilen medya adresi iner; yalnız denetlenen adrese bağlanılır', async () => {
    const { response, finalUrl } = await follow('http://cdn.example.com/a.mp4')
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('video/mp4')
    expect(response.headers.get('set-cookie')).toBeNull()
    expect((await readBodyLimited(response, 100)).toString()).toBe('video')
    expect(finalUrl).toBe('http://cdn.example.com/a.mp4')
    expect(tn.dialled).toEqual([PUBLIC])
    expect(tn.hits[0]!.headers.host).toBe('cdn.example.com')
  })

  it('DNS rebinding: ön denetimde dış, bağlantıda iç adres dönerse bağlanılmaz', async () => {
    let n = 0
    const flip: DnsLookup = async () => [{ address: n++ === 0 ? PUBLIC : '169.254.169.254', family: 4 }]
    expect(isPrivateOrReservedIp([await flip('x')].flat()[0]!.address)).toBe(false) // ön denetim geçer
    expect(await codeOf(createPublicFetch(flip)('http://rebind.example/a.mp4'))).toBe('PRIVATE_IP')
    expect(tn.dialled).toEqual([])
  })

  it('ad her bağlantıda bir kez çözülür ve o adres kullanılır', async () => {
    let n = 0
    await createPublicFetch(async () => (n++, [{ address: PUBLIC, family: 4 }]))('http://cdn.example.com/a.mp4')
    expect(n).toBe(1)
  })

  it.each([
    ['http://127.0.0.1/', 'PRIVATE_IP'],
    ['http://[::1]/', 'PRIVATE_IP'],
    ['http://169.254.169.254/latest/', 'PRIVATE_IP'],
    ['http://localhost/', 'BLOCKED_HOST'],
    ['file:///etc/passwd', 'INVALID_PROTOCOL'],
    ['http://cdn.example.com:8080/', 'BLOCKED_PORT'],
  ])('yönlendirme hedefi yeniden denetlenir: %s', async (to, code) => {
    expect(await codeOf(follow(`http://cdn.example.com/?to=${encodeURIComponent(to)}`))).toBe(code)
    expect(tn.hits).toHaveLength(1)
  })

  it('iç adrese çözülen alan adına yönlendirme reddedilir', async () => {
    const lookup: DnsLookup = async (h) => [{ address: h === 'ic.example' ? '10.0.0.8' : PUBLIC, family: 4 }]
    expect(await codeOf(follow('http://cdn.example.com/?to=http://ic.example/', lookup))).toBe('PRIVATE_IP')
    expect(tn.hits).toHaveLength(1)
  })

  it('geçerli yönlendirme izlenir, sayı sınırı uygulanır', async () => {
    const ok = await follow(`http://cdn.example.com/?to=${encodeURIComponent('http://cdn2.example.com/a.mp4')}`)
    expect(ok.finalUrl).toBe('http://cdn2.example.com/a.mp4')
    expect(await codeOf(follow('http://cdn.example.com/loop', toPublic, { maxRedirects: 2 }))).toBe('TOO_MANY_REDIRECTS')
    expect(await codeOf(follow('http://cdn.example.com/noloc'))).toBe('REDIRECT_MISSING')
  })

  it('boyut sınırı: bildirilmeyen büyük gövde kesilir, sıkıştırılmış gövde açılmış boyutuyla sayılır', async () => {
    const big = await follow('http://cdn.example.com/big')
    expect(await codeOf(readBodyLimited(big.response, 10 * 1024))).toBe('FILE_TOO_LARGE')
    const gz = await follow('http://cdn.example.com/gzip')
    expect(await codeOf(readBodyLimited(gz.response, 10_000))).toBe('FILE_TOO_LARGE')
    const gz2 = await follow('http://cdn.example.com/gzip')
    expect((await readBodyLimited(gz2.response, 200_000)).length).toBe(100_000)
  })

  it('süre sınırı hem başlıkta hem gövdede çalışır', async () => {
    expect(await codeOf(follow('http://cdn.example.com/slow', toPublic, { timeoutMs: 80 }))).toBe(23)
    const drip = await follow('http://cdn.example.com/drip', toPublic, { timeoutMs: 150 })
    await expect(readBodyLimited(drip.response, 100)).rejects.toThrow()
  })

  it('gizli başlıklar dış hedefe gitmez', async () => {
    await createPublicFetch(toPublic)('http://cdn.example.com/a.mp4', {
      headers: { Authorization: 'Bearer DENEME', Cookie: 's=1', 'X-Api-Key': 'k', 'User-Agent': 'NaHaber-Bot/1.0' },
    })
    const h = tn.hits[0]!.headers
    expect([h.authorization, h.cookie, h['x-api-key']]).toEqual([undefined, undefined, undefined])
    expect(h['user-agent']).toBe('NaHaber-Bot/1.0')
  })
})

describe('medya türü ve iletiler', () => {
  it.each([
    ['image/jpeg; charset=x', 'https://a.co/x', 'image', 'jpg'],
    ['video/mp4', 'https://a.co/x', 'video', 'mp4'],
    ['application/octet-stream', 'https://a.co/x.webm', 'video', 'webm'],
    [null, 'https://a.co/x.png?v=1', 'image', 'png'],
  ])('kabul: %s %s', (ct, url, type, ext) => expect(supportedMedia(ct, url)).toMatchObject({ type, ext }))
  it.each([
    ['image/svg+xml', 'https://a.co/x.svg'],
    ['text/html', 'https://a.co/x.mp4'],
    ['application/json', 'https://a.co/x.jpg'],
    [null, 'https://a.co/x'],
  ])('ret: %s %s', (ct, url) => expect(supportedMedia(ct, url)).toBeNull())

  it('iç adres, çözülemeyen ad ve kapalı kapı aynı iletiyi verir', async () => {
    const messages = await Promise.all(
      ['http://10.0.0.1/', 'http://localhost/', 'http://cdn.example.com:6379/'].map((u) => follow(u).catch(publicFetchMessage)))
    messages.push(await follow('http://yok.example/', async () => { throw new Error('ENOTFOUND') }).catch(publicFetchMessage))
    messages.push(publicFetchMessage(Object.assign(new Error('connect ECONNREFUSED 1.2.3.4'), { code: 'ECONNREFUSED' })))
    expect(new Set(messages).size).toBe(1)
  })
})
