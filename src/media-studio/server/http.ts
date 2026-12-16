import { parseDownloadUrl, UnsafeDownloadUrlError } from '@/video/security/ssrf'
import { PublicFetchError, publicFetch } from '@/video/security/publicFetch'

const MAX_REDIRECTS = 4
export const MAX_DOWNLOAD_BYTES = 40 * 1024 * 1024

export class StudioHttpError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'StudioHttpError'
  }
}

/** Tek adım. Hedef, ortak politikayla bağlantı anında denetlenir (yönlendirmede yeniden çağrılır). */
async function openPublic(
  rawUrl: string,
  init: { headers: Record<string, string>; signal: AbortSignal }
): Promise<{ url: URL; response: Response }> {
  try {
    const url = parseDownloadUrl(rawUrl)
    return { url, response: await publicFetch(url, init) }
  } catch (error) {
    if (error instanceof UnsafeDownloadUrlError) throw new StudioHttpError('Bu adres indirilemez.')
    if (error instanceof PublicFetchError) throw new StudioHttpError(`Kaynak yanıtı ${error.status ?? error.code}.`)
    throw error
  }
}

async function nextHop(response: Response, from: URL): Promise<string> {
  await response.body?.cancel().catch(() => undefined)
  const location = response.headers.get('location')
  if (!location) throw new StudioHttpError('Yönlendirme adresi yok.')
  try {
    return new URL(location, from).href
  } catch {
    throw new StudioHttpError('Yönlendirme adresi geçersiz.')
  }
}

export async function safeFetch(
  rawUrl: string,
  options?: { maxBytes?: number; timeoutMs?: number; truncate?: boolean }
): Promise<{ finalUrl: string; status: number; contentType: string; body: Buffer }> {
  const maxBytes = options?.maxBytes ?? 500_000
  const timeoutMs = options?.timeoutMs ?? 15_000
  const truncate = options?.truncate === true
  const signal = AbortSignal.timeout(timeoutMs)
  let current = rawUrl
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const { url, response } = await openPublic(current, {
      headers: {
        'User-Agent': 'NaHaberMediaStudio/1.0',
        Accept: 'text/html,application/xhtml+xml,image/*,video/*,*/*;q=0.8',
      },
      signal,
    })
    if (response.status >= 300 && response.status < 400) {
      current = await nextHop(response, url)
      continue
    }
    if (!response.ok) throw new StudioHttpError(`Kaynak yanıtı ${response.status}.`)
    const contentType = response.headers.get('content-type') ?? 'application/octet-stream'
    const lengthHeader = Number(response.headers.get('content-length') ?? '')
    if (!truncate && Number.isFinite(lengthHeader) && lengthHeader > maxBytes) {
      throw new StudioHttpError('Dosya indirme sınırını aşıyor.')
    }
    const reader = response.body?.getReader()
    if (!reader) throw new StudioHttpError('Kaynak gövdesi boş.')
    const chunks: Uint8Array[] = []
    let loaded = 0
    while (true) {
      const step = await reader.read()
      if (step.done) break
      loaded += step.value.byteLength
      if (loaded > maxBytes) {
        await reader.cancel()
        if (truncate) break
        throw new StudioHttpError('Dosya indirme sınırını aşıyor.')
      }
      chunks.push(step.value)
    }
    return { finalUrl: url.href, status: response.status, contentType, body: Buffer.concat(chunks) }
  }
  throw new StudioHttpError('Çok fazla yönlendirme.')
}

export async function safeDownload(
  rawUrl: string,
  onProgress: (loaded: number, total: number | null) => void
): Promise<{ finalUrl: string; contentType: string; body: Buffer; total: number | null }> {
  const signal = AbortSignal.timeout(50_000)
  let current = rawUrl
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const { url, response } = await openPublic(current, {
      headers: { 'User-Agent': 'NaHaberMediaStudio/1.0', Accept: '*/*' },
      signal,
    })
    if (response.status >= 300 && response.status < 400) {
      current = await nextHop(response, url)
      continue
    }
    if (!response.ok) throw new StudioHttpError(`İndirme yanıtı ${response.status}.`)
    const contentType = response.headers.get('content-type') ?? 'application/octet-stream'
    const lengthHeader = Number(response.headers.get('content-length') ?? '')
    const total = Number.isFinite(lengthHeader) && lengthHeader > 0 ? lengthHeader : null
    if (total != null && total > MAX_DOWNLOAD_BYTES) throw new StudioHttpError('Dosya 40 MB sınırını aşıyor.')
    const reader = response.body?.getReader()
    if (!reader) throw new StudioHttpError('İndirilecek gövde yok.')
    const chunks: Uint8Array[] = []
    let loaded = 0
    while (true) {
      const step = await reader.read()
      if (step.done) break
      loaded += step.value.byteLength
      if (loaded > MAX_DOWNLOAD_BYTES) {
        await reader.cancel()
        throw new StudioHttpError('Dosya 40 MB sınırını aşıyor.')
      }
      chunks.push(step.value)
      onProgress(loaded, total)
    }
    return { finalUrl: url.href, contentType, body: Buffer.concat(chunks), total }
  }
  throw new StudioHttpError('Çok fazla yönlendirme.')
}
