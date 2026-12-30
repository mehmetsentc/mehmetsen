/**
 * Sağlayıcıya çıkış. Genel amaçlı proxy DEĞİLDİR: yalnız sağlayıcı kaydındaki tam alan adlarına,
 * yalnız https/443, yönlendirme izlemeden gider. DNS sonucu bağlantı anında denetlenir ve o IP'ye
 * bağlanılır; böylece DNS rebinding ile iç ağa geçilemez.
 */
import 'server-only'
import { lookup as dnsLookup } from 'node:dns'
import https from 'node:https'
import { BlockList, isIP, type LookupFunction } from 'node:net'

export type UpstreamRequest = {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  url: string
  headers?: Record<string, string>
  body?: string | Buffer
}
export type UpstreamResponse = { status: number; headers: Record<string, string>; body: Buffer }

/** sent=false: istek sağlayıcıya hiç ulaşmadı. sent=true: ulaşmış olabilir, kota iade edilmez. */
export class UpstreamFailure extends Error {
  constructor(public readonly code: 'TIMEOUT' | 'BLOCKED_HOST' | 'NETWORK' | 'TOO_LARGE', public readonly sent: boolean) {
    super(code)
    this.name = 'UpstreamFailure'
  }
}

export type Transport = (req: UpstreamRequest, opts: { timeoutMs: number; maxBytes: number }) => Promise<UpstreamResponse>

const blocked = new BlockList()
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(net, bits, 'ipv4')

// IPv6: yalnız küresel tekil adresler (2000::/3); içindeki çeviri / tünel / belge blokları hariç.
const global6 = new BlockList()
global6.addSubnet('2000::', 3, 'ipv6')
const special6 = new BlockList()
for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) special6.addSubnet(net, bits, 'ipv6')

export function isPublicAddress(ip: string): boolean {
  const family = isIP(ip)
  if (family === 4) return !blocked.check(ip, 'ipv4')
  return family === 6 && global6.check(ip, 'ipv6') && !special6.check(ip, 'ipv6')
}

export function assertAllowedUrl(url: string, allowedHosts: readonly string[]): URL {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    throw new UpstreamFailure('BLOCKED_HOST', false)
  }
  const ok =
    u.protocol === 'https:' && (u.port === '' || u.port === '443') && !u.username && !u.password &&
    isIP(u.hostname.replace(/^\[|\]$/g, '')) === 0 && allowedHosts.includes(u.hostname)
  if (!ok) throw new UpstreamFailure('BLOCKED_HOST', false)
  return u
}

/** Bağlantının kullanacağı adresi seçer; listede tek bir iç adres bile varsa bağlanmaz. */
export const guardedLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, '', 4)
    const list = Array.isArray(addresses) ? addresses : []
    if (!list.length || list.some((a) => !isPublicAddress(a.address))) {
      return callback(Object.assign(new Error('blocked'), { code: 'EBLOCKED' }), '', 4)
    }
    if (options.all) return (callback as unknown as (e: null, a: typeof list) => void)(null, list)
    callback(null, list[0].address, list[0].family)
  })
}

const httpsTransport: Transport = (req, { timeoutMs, maxBytes }) =>
  new Promise((resolve, reject) => {
    let sent = false
    let done = false
    const finish = (fn: () => void) => {
      if (done) return
      done = true
      clearTimeout(timer)
      fn()
    }
    const r = https.request(
      req.url,
      {
        method: req.method,
        headers: { ...req.headers, ...(req.body !== undefined ? { 'content-length': String(Buffer.byteLength(req.body)) } : {}) },
        lookup: guardedLookup,
        agent: false,
      },
      (res) => {
        const chunks: Buffer[] = []
        let size = 0
        res.on('data', (c: Buffer) => {
          size += c.length
          if (size > maxBytes) {
            finish(() => reject(new UpstreamFailure('TOO_LARGE', true)))
            r.destroy()
            return
          }
          chunks.push(c)
        })
        res.on('end', () =>
          finish(() =>
            resolve({
              status: res.statusCode ?? 0,
              headers: Object.fromEntries(Object.entries(res.headers).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : String(v ?? '')])),
              body: Buffer.concat(chunks),
            }),
          ),
        )
        res.on('error', () => finish(() => reject(new UpstreamFailure('NETWORK', true))))
        res.on('aborted', () => finish(() => reject(new UpstreamFailure('NETWORK', true))))
      },
    )
    const timer = setTimeout(() => {
      finish(() => reject(new UpstreamFailure('TIMEOUT', sent)))
      r.destroy()
    }, timeoutMs)
    r.on('socket', (s) => s.once('secureConnect', () => (sent = true)))
    r.on('error', (e: NodeJS.ErrnoException) =>
      finish(() => reject(new UpstreamFailure(e.code === 'EBLOCKED' ? 'BLOCKED_HOST' : 'NETWORK', sent))),
    )
    r.end(req.body)
  })

let transport: Transport = httpsTransport
/** Yalnız testler için; üretimde çağrılırsa hata verir. */
export function setTransportForTests(t: Transport | null): void {
  if (process.env.NODE_ENV !== 'test') throw new Error('yalnız test')
  transport = t ?? httpsTransport
}

export async function callUpstream(
  req: UpstreamRequest,
  opts: { allowedHosts: readonly string[]; timeoutMs: number; maxBytes?: number },
): Promise<UpstreamResponse> {
  assertAllowedUrl(req.url, opts.allowedHosts)
  return transport(req, { timeoutMs: Math.min(Math.max(opts.timeoutMs, 1000), 120_000), maxBytes: opts.maxBytes ?? 25 * 1024 * 1024 })
}

/**
 * Sağlayıcının verdiği sonuç dosyasını indirir. Adres yanıttan geldiği için alan adı listesi yoktur;
 * anahtar ya da başlık GÖNDERİLMEZ ve iç ağ denetimi (guardedLookup) aynen geçerlidir.
 */
export async function downloadPublic(url: string, opts: { timeoutMs: number; maxBytes: number }): Promise<UpstreamResponse> {
  const https = url.replace(/^http:\/\//i, 'https://')
  let host = ''
  try {
    host = new URL(https).hostname
  } catch {
    throw new UpstreamFailure('BLOCKED_HOST', false)
  }
  return callUpstream({ method: 'GET', url: https }, { allowedHosts: [host], ...opts })
}
