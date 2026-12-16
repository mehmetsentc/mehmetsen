/**
 * Dış medya adresleri için ortak güvenli URL politikası (OWASP SSRF Prevention).
 *
 * Bu dosya yalnız kuralı taşır: hangi adres «herkese açık» sayılır. Bağlantıyı açan ve aynı
 * kuralı bağlantı anında yeniden uygulayan katman: ./publicFetch.ts
 * Kullanıcının verdiği bir adres sunucudan indirilecekse global `fetch` değil o katman kullanılır.
 */
import { BlockList, isIP } from 'node:net'
import { lookup as dnsLookup } from 'node:dns/promises'

export type ResolvedAddress = { address: string; family: number }
export type DnsLookup = (hostname: string) => Promise<ResolvedAddress | ResolvedAddress[]>

const BLOCKED_HOSTS = new Set(['localhost', 'metadata.goog', 'kubernetes.default.svc'])
/** İç ağlarda kullanılan, herkese açık DNS'te karşılığı olmaması gereken son ekler. */
const BLOCKED_SUFFIX = /\.(localhost|localdomain|local|internal|intranet|lan|home|corp|arpa)$/
const ALLOWED_PORTS = new Set(['', '80', '443'])

const blockedV4 = new BlockList()
for (const [net, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
  ['168.63.129.16', 32], // bulut sağlayıcısının iç hizmet adresi
] as const) blockedV4.addSubnet(net, prefix, 'ipv4')

/** IPv6'da izin listesi: yalnız küresel tekil yayın; içindeki tünel, belge ve özel amaçlı bloklar hariç. */
const globalV6 = new BlockList()
globalV6.addSubnet('2000::', 3, 'ipv6')
const blockedV6 = new BlockList()
for (const [net, prefix] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) {
  blockedV6.addSubnet(net, prefix, 'ipv6')
}

export class UnsafeDownloadUrlError extends Error {
  readonly code: string
  constructor(code: string, message = code) {
    super(message)
    this.name = 'UnsafeDownloadUrlError'
    this.code = code
  }
}

/** Herkese açık olmayan ya da tanınmayan her adres true döner (bilinmeyen = kapalı). */
export function isPrivateOrReservedIp(ip: string): boolean {
  const v = ip.trim().toLowerCase()
  const version = isIP(v)
  if (version === 4) return blockedV4.check(v, 'ipv4')
  // Bölge kimlikli (fe80::1%eth0) ve IPv4 eşlemeli (::ffff:…) adresler 2000::/3 dışında kalır.
  if (version === 6 && !v.includes('%')) return !globalV6.check(v, 'ipv6') || blockedV6.check(v, 'ipv6')
  return true
}

const bareHost = (hostname: string) => hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase()

export function parseDownloadUrl(raw: string): URL {
  const trimmed = raw.trim()
  if (!trimmed) throw new UnsafeDownloadUrlError('INVALID_URL')
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    throw new UnsafeDownloadUrlError('INVALID_URL')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new UnsafeDownloadUrlError('INVALID_PROTOCOL')
  }
  if (url.username || url.password) throw new UnsafeDownloadUrlError('URL_CREDENTIALS')
  if (!ALLOWED_PORTS.has(url.port)) throw new UnsafeDownloadUrlError('BLOCKED_PORT')
  const host = bareHost(url.hostname)
  if (isIP(host)) {
    if (isPrivateOrReservedIp(host)) throw new UnsafeDownloadUrlError('PRIVATE_IP')
    return url
  }
  // Noktasız adlar (konteyner / hizmet adları) yalnız iç ağda çözülür.
  if (!host.includes('.') || BLOCKED_HOSTS.has(host) || BLOCKED_SUFFIX.test(host)) {
    throw new UnsafeDownloadUrlError('BLOCKED_HOST')
  }
  return url
}

/** Adın TÜM adreslerini çözer; biri bile herkese açık değilse reddeder. */
export async function resolvePublicAddresses(
  hostname: string,
  lookup: DnsLookup = (host) => dnsLookup(host, { all: true })
): Promise<ResolvedAddress[]> {
  let found: ResolvedAddress[]
  try {
    found = [await lookup(hostname)].flat()
  } catch {
    throw new UnsafeDownloadUrlError('DNS_FAILED')
  }
  if (!found.length) throw new UnsafeDownloadUrlError('DNS_FAILED')
  if (found.some((a) => isPrivateOrReservedIp(a.address))) throw new UnsafeDownloadUrlError('PRIVATE_IP')
  return found.map((a) => ({ address: a.address, family: isIP(a.address) }))
}

/** Ön denetim. Tek başına yeterli değildir: bağlantı anındaki denetim publicFetch içindedir. */
export async function assertPublicDownloadUrl(raw: string, lookup?: DnsLookup): Promise<URL> {
  const url = parseDownloadUrl(raw)
  const host = bareHost(url.hostname)
  if (!isIP(host)) await resolvePublicAddresses(host, lookup)
  return url
}
