/**
 * Kullanıcının verdiği adrese sunucudan çıkan tek kapı. `fetch` ile aynı Response'u döndürür;
 * farkı, hedefin soket açılırken denetlenmesidir: ad bir kez çözülür, çözülen adresler denetlenir
 * ve bağlantı aynı adreslere açılır. Böylece denetim ile bağlantı arasında DNS yanıtı değişemez
 * (DNS rebinding). Yönlendirmeler izlenmez; fetchPublicFollow her adımı baştan denetler.
 */
import http from 'node:http'
import https from 'node:https'
import type { LookupFunction } from 'node:net'
import { Readable, type Transform } from 'node:stream'
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib'
import { parseDownloadUrl, resolvePublicAddresses, UnsafeDownloadUrlError, type DnsLookup } from './ssrf'

export class PublicFetchError extends Error {
  readonly code: string
  readonly status: number | null
  constructor(code: string, status: number | null = null) {
    super(code)
    this.name = 'PublicFetchError'
    this.code = code
    this.status = status
  }
}

export type PublicFetch = (
  url: string | URL,
  init?: { method?: string; headers?: Record<string, string>; signal?: AbortSignal | null; redirect?: string }
) => Promise<Response>

/** Dış hedefe hiçbir zaman iletilmeyen başlıklar. */
const PRIVATE_HEADERS = new Set(['authorization', 'cookie', 'proxy-authorization', 'x-forwarded-for', 'x-api-key'])

const DECODERS: Record<string, () => Transform> = {
  gzip: createGunzip,
  'x-gzip': createGunzip,
  deflate: createInflate,
  br: createBrotliDecompress,
}

function guardedLookup(lookup?: DnsLookup): LookupFunction {
  return (hostname, options, callback) => {
    resolvePublicAddresses(hostname, lookup).then(
      (list) => {
        if (options.all) callback(null, list)
        else callback(null, list[0]!.address, list[0]!.family)
      },
      (err: NodeJS.ErrnoException) => callback(err, '', 0)
    )
  }
}

export function createPublicFetch(lookup?: DnsLookup): PublicFetch {
  return async (input, init = {}) => {
    const url = parseDownloadUrl(String(input))
    const method = (init.method ?? 'GET').toUpperCase()
    if (method !== 'GET' && method !== 'HEAD') throw new PublicFetchError('METHOD_NOT_ALLOWED')
    const signal = init.signal ?? undefined
    signal?.throwIfAborted()
    const headers: Record<string, string> = {}
    for (const [k, v] of Object.entries(init.headers ?? {})) {
      if (!PRIVATE_HEADERS.has(k.toLowerCase())) headers[k.toLowerCase()] = v
    }
    headers['accept-encoding'] = 'identity'

    const res = await new Promise<http.IncomingMessage>((resolve, reject) => {
      const req = (url.protocol === 'https:' ? https : http).request(
        url,
        // agent:false → havuzdan, başka bir denetimle açılmış bağlantı kullanılmaz.
        { method, headers, signal, agent: false, lookup: guardedLookup(lookup) },
        resolve
      )
      req.on('error', (err) => reject(signal?.aborted ? signal.reason : err))
      req.end()
    })

    const status = res.statusCode ?? 0
    if (status < 200 || status > 599) {
      res.destroy()
      throw new PublicFetchError('HTTP_ERROR', status)
    }
    const out = new Headers()
    for (const [k, v] of Object.entries(res.headers)) {
      if (v !== undefined && k !== 'set-cookie') out.set(k, Array.isArray(v) ? v.join(', ') : v)
    }
    if (method === 'HEAD' || status === 204 || status === 205 || status === 304) {
      res.resume()
      return new Response(null, { status, headers: out })
    }
    let body: Readable = res
    const decoder = DECODERS[(out.get('content-encoding') ?? '').trim().toLowerCase()]
    if (decoder) {
      const stream = decoder()
      res.on('error', (err) => stream.destroy(err))
      stream.on('close', () => res.destroy())
      body = res.pipe(stream)
      out.delete('content-encoding')
      out.delete('content-length')
    }
    return new Response(Readable.toWeb(body) as ReadableStream<Uint8Array>, { status, headers: out })
  }
}

export const publicFetch: PublicFetch = createPublicFetch()

/** Yönlendirmeleri sınırlı sayıda izler; her hedef aynı kuraldan yeniden geçer. Süre tüm adımlar + gövde içindir. */
export async function fetchPublicFollow(
  rawUrl: string,
  opts: { method?: 'GET' | 'HEAD'; headers?: Record<string, string>; timeoutMs: number; maxRedirects?: number; fetchImpl?: PublicFetch }
): Promise<{ response: Response; finalUrl: string }> {
  const doFetch = opts.fetchImpl ?? publicFetch
  const signal = AbortSignal.timeout(opts.timeoutMs)
  let current = parseDownloadUrl(rawUrl).href
  for (let hop = 0; hop <= (opts.maxRedirects ?? 4); hop++) {
    const response = await doFetch(current, { method: opts.method ?? 'GET', headers: opts.headers, signal, redirect: 'manual' })
    if (response.status < 300 || response.status >= 400) return { response, finalUrl: current }
    await response.body?.cancel().catch(() => undefined)
    const location = response.headers.get('location')
    if (!location) throw new PublicFetchError('REDIRECT_MISSING', response.status)
    let next: URL
    try {
      next = new URL(location, current)
    } catch {
      throw new UnsafeDownloadUrlError('INVALID_URL')
    }
    current = parseDownloadUrl(next.href).href
  }
  throw new PublicFetchError('TOO_MANY_REDIRECTS')
}

/** Gövdeyi en çok `maxBytes` okur; aşımda akışı keser (dosya belleğe hiç tam alınmaz). */
export async function readBodyLimited(response: Response, maxBytes: number): Promise<Buffer> {
  const declared = Number(response.headers.get('content-length') ?? '')
  if (Number.isFinite(declared) && declared > maxBytes) {
    await response.body?.cancel().catch(() => undefined)
    throw new PublicFetchError('FILE_TOO_LARGE')
  }
  const reader = response.body?.getReader()
  if (!reader) throw new PublicFetchError('EMPTY_BODY')
  const chunks: Uint8Array[] = []
  let loaded = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    loaded += value.byteLength
    if (loaded > maxBytes) {
      await reader.cancel().catch(() => undefined)
      throw new PublicFetchError('FILE_TOO_LARGE')
    }
    chunks.push(value)
  }
  if (!loaded) throw new PublicFetchError('EMPTY_BODY')
  return Buffer.concat(chunks)
}

const IMAGE_EXT: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/pjpeg': 'jpg', 'image/png': 'png',
  'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif',
}
const VIDEO_EXT: Record<string, string> = {
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/x-m4v': 'm4v',
  'video/mpeg': 'mpg', 'video/ogg': 'ogv', 'video/3gpp': '3gp',
}
const EXT_TYPE: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/x-m4v',
}

/**
 * Yanıtın desteklenen bir görsel / video olup olmadığı. Tür belirtilmemişse (boş, octet-stream)
 * adresin uzantısına bakılır; açıkça başka bir tür (SVG, HTML, JSON…) bildirilmişse kabul edilmez.
 */
export function supportedMedia(contentType: string | null, url: string): { type: 'image' | 'video'; mime: string; ext: string } | null {
  const mime = (contentType ?? '').split(';')[0]!.trim().toLowerCase()
  const known = mime === '' || mime === 'application/octet-stream' || mime === 'binary/octet-stream'
    ? EXT_TYPE[new URL(url).pathname.match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toLowerCase() ?? '']
    : mime
  if (!known) return null
  if (IMAGE_EXT[known]) return { type: 'image', mime: known, ext: IMAGE_EXT[known] }
  if (VIDEO_EXT[known]) return { type: 'video', mime: known, ext: VIDEO_EXT[known] }
  return null
}

/** Kullanıcıya gösterilecek ileti. İç adres, çözülemeyen ad ve kapalı kapı ayırt edilemez (tarama aracı olmasın). */
export function publicFetchMessage(err: unknown): string {
  if (err instanceof PublicFetchError) {
    if (err.code === 'FILE_TOO_LARGE') return 'Dosya boyutu sınırı aşıyor'
    if (err.code === 'TOO_MANY_REDIRECTS') return 'Bağlantı çok fazla yönlendiriyor'
    if (err.code === 'EMPTY_BODY') return 'Dosya boş'
    if (err.code === 'HTTP_ERROR' && err.status) return `Kaynak yanıtı HTTP ${err.status}`
  }
  if (err instanceof UnsafeDownloadUrlError && (err.code === 'INVALID_PROTOCOL' || err.code === 'INVALID_URL')) {
    return 'Yalnız geçerli http / https adresleri kabul edilir'
  }
  if (err instanceof Error && err.name === 'TimeoutError') return 'Kaynak zamanında yanıt vermedi'
  return 'Bu adrese ulaşılamıyor ya da adres kullanılamaz'
}
