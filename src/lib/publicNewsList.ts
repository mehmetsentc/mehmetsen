/** Query parsing for /api/public/news-list (kept out of the route file: Next allows only route exports there). */

const MAX_LIMIT = 40
const MAX_CATS = 30

export type NewsListParams = {
  cats: string[]
  city?: string
  beforeMs?: number
  limit: number
}

export function parseNewsListParams(url: URL): NewsListParams | null {
  const cats = (url.searchParams.get('cats') ?? '')
    .split(',')
    .map((c) => c.trim())
    .filter((c) => /^[a-z0-9_-]{1,64}$/.test(c))
    .slice(0, MAX_CATS)
  const cityRaw = url.searchParams.get('city')?.trim().toLowerCase()
  if (cityRaw !== undefined && cityRaw !== '' && !/^[a-z0-9_-]{1,64}$/.test(cityRaw)) return null
  const beforeRaw = url.searchParams.get('before')
  const beforeMs = beforeRaw ? Number(beforeRaw) : undefined
  if (beforeMs !== undefined && (!Number.isFinite(beforeMs) || beforeMs <= 0)) return null
  const limit = Math.max(1, Math.min(MAX_LIMIT, Math.floor(Number(url.searchParams.get('limit') ?? 15)) || 15))
  return { cats, ...(cityRaw ? { city: cityRaw } : {}), ...(beforeMs ? { beforeMs } : {}), limit }
}

/** Client helper: same-origin, CDN-cached list of published news cards. */
export function newsListUrl(p: { cats?: readonly string[]; city?: string; beforeMs?: number; limit?: number }): string {
  const q = new URLSearchParams()
  if (p.cats?.length) q.set('cats', p.cats.join(','))
  if (p.city) q.set('city', p.city)
  if (p.beforeMs) q.set('before', String(Math.floor(p.beforeMs)))
  if (p.limit) q.set('limit', String(p.limit))
  return `/api/public/news-list?${q.toString()}`
}
