/**
 * DÜZENLENEN HABERİN CLOUDFLARE KOPYASI (22 Ara 2026): Cloudflare kuralı haber sayfasını 24 saat saklar (maliyet
 * kararı), sitenin 60 sn'lik süresini ezer; düzeltilen manşet okura saatler sonra ulaşıyordu. Haber kaydedilince
 * yalnız o haberin adresleri temizlenir, kurallar değişmez.
 *
 * Ortam: CLOUDFLARE_ZONE_ID + CLOUDFLARE_PURGE_TOKEN (yalnız nahaber.com için «Cache Purge» yetkisi). Biri yoksa kapalıdır.
 * Ücretsiz plan sınırı: dakikada 5 istek, istek başına 100 adres. Adresler toplanır, istekler 12 sn arayla gider.
 */
import { getHardcodedTenant } from '@/lib/tenant'

const HOSTS = ['www.nahaber.com', ...['canakkale', 'antalya'].map((s) => getHardcodedTenant(s)!.domain)]
/** Kayıt bitsin, sayfanın eski hâlini üreten istek kalmasın */
const SETTLE_MS = 3_000
const MIN_GAP_MS = 12_500
const RETRY_MS = 30_000
const MAX_TRIES = 4
const PER_REQUEST = Math.floor(100 / HOSTS.length)

/** slug → kaçıncı deneme */
const pending = new Map<string, number>()
let timer: ReturnType<typeof setTimeout> | null = null
let lastSentAt = 0

const config = () => {
  const zone = process.env.CLOUDFLARE_ZONE_ID?.trim()
  const token = process.env.CLOUDFLARE_PURGE_TOKEN?.trim()
  return zone && token ? { zone, token } : null
}

export const articlePrefixes = (slug: string): string[] => {
  let s = slug
  try {
    s = decodeURIComponent(slug)
  } catch {
    // bozuk % dizisi: olduğu gibi kodlanır
  }
  return HOSTS.map((h) => `${h}/haber/${encodeURIComponent(s)}`)
}

/** Haberi temizlik sırasına koyar; beklemez ve asla hata fırlatmaz. */
export function scheduleArticlePurge(slug: string | null | undefined): void {
  const s = slug?.trim()
  // «/» ya da boş ad bütün haberleri temizleyebilirdi
  if (!s || s.includes('/') || !config()) return
  pending.set(s, 1)
  arm(SETTLE_MS)
}

function arm(delay: number): void {
  if (timer) return
  timer = setTimeout(() => {
    timer = null
    void flush()
  }, Math.max(delay, lastSentAt + MIN_GAP_MS - Date.now()))
}

async function flush(): Promise<void> {
  const c = config()
  const batch = [...pending].slice(0, PER_REQUEST)
  if (!c || !batch.length) return
  for (const [s] of batch) pending.delete(s)
  lastSentAt = Date.now()
  let error: string | null = null
  let permanent = false
  try {
    const res = await fetch(`https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(c.zone)}/purge_cache`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${c.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: batch.flatMap(([s]) => articlePrefixes(s)) }),
      signal: AbortSignal.timeout(10_000),
      cache: 'no-store',
    })
    const body = (await res.json().catch(() => null)) as { success?: boolean } | null
    if (!res.ok || body?.success !== true) {
      error = `HTTP ${res.status}`
      // yetki ya da istek hatası yinelemekle düzelmez
      permanent = res.status >= 400 && res.status < 500 && res.status !== 429
    }
  } catch (e) {
    error = e instanceof Error ? e.name : 'ağ hatası'
  }
  if (!error) console.log(`[cf-purge] ${batch.length} haber temizlendi`)
  else {
    const again = permanent ? [] : batch.filter(([, n]) => n < MAX_TRIES)
    // bu arada yeniden kaydedilen haberin sayacı korunur
    for (const [s, n] of again) if (!pending.has(s)) pending.set(s, n + 1)
    console.warn(`[cf-purge] ${batch.length} haber temizlenemedi (${error}); ${again.length} tanesi yeniden denenecek`)
  }
  if (pending.size) arm(error ? RETRY_MS : MIN_GAP_MS)
}
