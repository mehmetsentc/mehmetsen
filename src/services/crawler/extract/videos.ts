/**
 * HABER VİDEOSU (3 Ara 2026) — kaynak sayfadaki haber videosunun bağlantısı.
 * Sıra: og:video (dosya) → JSON-LD VideoObject contentUrl → makale içindeki <video>/<source> mp4/m3u8
 * → YouTube / embed oynatıcı (og:video:url, iframe). Video indirilmez; yalnız bağlantı alınır.
 * Reklam / öneri oynatıcıları (ads, outstream, vast, ima) alınmaz. Saf modül.
 */
import * as cheerio from 'cheerio'

const AD_RE = /(doubleclick|googlesyndication|\bads?\b|outstream|vast|\bima\b|teads|dailymotion\.com\/player\/x[a-z0-9]+\?.*ads|playbuzz|taboola|outbrain|spotx|smartadserver)/i
const FILE_RE = /\.(mp4|m4v|webm|mov|m3u8)(\?|#|$)/i

function abs(u: string | undefined | null, base: string): string | null {
  const raw = (u ?? '').trim()
  if (!raw || raw.startsWith('data:') || raw.startsWith('blob:')) return null
  try {
    const url = new URL(raw, base)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    url.protocol = 'https:'
    return url.toString()
  } catch {
    return null
  }
}

function youtubeId(u: string): string | null {
  const m = /(?:youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?v=|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(u)
  return m ? m[1]! : null
}

/** Sayfadaki haber videoları; ilk sıradaki en uygun olandır. En fazla 3. */
export function extractVideoUrls(html: string, pageUrl: string): string[] {
  const $ = cheerio.load(html)
  const out: string[] = []
  const push = (u: string | null) => {
    if (!u || AD_RE.test(u) || out.includes(u)) return
    out.push(u)
  }
  // 1) Open Graph
  for (const sel of ['meta[property="og:video:secure_url"]', 'meta[property="og:video"]', 'meta[property="og:video:url"]', 'meta[name="twitter:player:stream"]']) {
    $(sel).each((_, el) => {
      const u = abs($(el).attr('content'), pageUrl)
      if (u && FILE_RE.test(u)) push(u)
    })
  }
  // 2) JSON-LD VideoObject
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const walk = (n: unknown): void => {
        if (!n || typeof n !== 'object') return
        if (Array.isArray(n)) return n.forEach(walk)
        const o = n as Record<string, unknown>
        const t = o['@type']
        if (t === 'VideoObject' || (Array.isArray(t) && t.includes('VideoObject'))) {
          const c = abs(typeof o.contentUrl === 'string' ? o.contentUrl : null, pageUrl)
          if (c && FILE_RE.test(c)) push(c)
        }
        for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v)
      }
      walk(JSON.parse($(el).contents().text()))
    } catch {
      /* bozuk JSON-LD */
    }
  })
  // 3) makaledeki <video> / <source>
  const scope = $('article').length ? $('article') : $('main').length ? $('main') : $('body')
  scope.find('video, video source').each((_, el) => {
    const u = abs($(el).attr('src') || $(el).attr('data-src'), pageUrl)
    if (u && FILE_RE.test(u)) push(u)
  })
  // 4) YouTube / oynatıcı bağlantısı (dosya yoksa)
  const embeds: string[] = []
  $('meta[property="og:video:url"], meta[property="og:video"]').each((_, el) => {
    const u = abs($(el).attr('content'), pageUrl)
    if (u && youtubeId(u)) embeds.push(`https://www.youtube.com/watch?v=${youtubeId(u)}`)
  })
  scope.find('iframe').each((_, el) => {
    const u = abs($(el).attr('src') || $(el).attr('data-src'), pageUrl)
    if (u && youtubeId(u)) embeds.push(`https://www.youtube.com/watch?v=${youtubeId(u)}`)
  })
  for (const e of embeds) push(e)
  return out.slice(0, 3)
}
