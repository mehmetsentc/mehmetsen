import 'server-only'

/**
 * GÖREV MERKEZİ — işlere haber başlığı + kategorisi ve paylaşım hesabının adı.
 *
 * Sayfa süren iş varken 3 sn'de bir sorar; her seferinde 40 haberi ve hesapları yeniden okumamak
 * için süreç içi önbellek (başlık / kategori / hesap adı nadiren değişir):
 *  - haber: 10 dk · hesap: 30 dk. Eksikler tek `getAll` ile toplu okunur.
 */
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'

export type NewsMeta = { title: string | null; category: string | null }
type Cached<T> = { v: T; at: number }

const NEWS_TTL = 10 * 60_000
const ACCOUNT_TTL = 30 * 60_000
const MAX_ENTRIES = 500
const newsCache = new Map<string, Cached<NewsMeta | null>>()
const accountCache = new Map<string, Cached<string | null>>()

function put<T>(m: Map<string, Cached<T>>, k: string, v: T, now: number) {
  if (m.size >= MAX_ENTRIES) m.delete(m.keys().next().value as string)
  m.set(k, { v, at: now })
}

async function cachedBatch<T>(
  ids: string[],
  cache: Map<string, Cached<T>>,
  ttl: number,
  read: (missing: string[]) => Promise<Map<string, T>>,
  missingValue: T,
  now: number,
): Promise<Map<string, T>> {
  const out = new Map<string, T>()
  const missing: string[] = []
  for (const id of new Set(ids)) {
    const c = cache.get(id)
    if (c && now - c.at < ttl) out.set(id, c.v)
    else missing.push(id)
  }
  if (missing.length) {
    const got = await read(missing).catch(() => null)
    // okuma başarısızsa önbelleğe yazma (bir sonraki turda yeniden dener)
    for (const id of missing) {
      const v = got ? (got.get(id) ?? missingValue) : missingValue
      out.set(id, v)
      if (got) put(cache, id, v, now)
    }
  }
  return out
}

/** Haber başlığı + kategorisi (en çok 40 belge, tek toplu okuma). */
export async function newsMetaFor(ids: string[], now = Date.now()): Promise<Map<string, NewsMeta | null>> {
  const db = getAdminFirestore()
  return cachedBatch<NewsMeta | null>(
    ids.slice(0, 40),
    newsCache,
    NEWS_TTL,
    async (missing) => {
      const docs = await db.getAll(...missing.map((id) => db.collection(Collections.NEWS).doc(id)))
      const m = new Map<string, NewsMeta | null>()
      for (const d of docs) {
        if (!d.exists) continue
        const x = d.data() as { title?: unknown; category?: unknown }
        const title = String(x.title ?? '').slice(0, 140) || null
        const category = typeof x.category === 'string' && x.category.trim() ? x.category.trim().slice(0, 60) : null
        m.set(d.id, { title, category })
      }
      return m
    },
    null,
    now,
  )
}

/** Sosyal hesabın görünen adı (yalnız `displayName` / `username`; sır okunmaz). */
export async function accountNamesFor(ids: string[], now = Date.now()): Promise<Map<string, string | null>> {
  const db = getAdminFirestore()
  return cachedBatch<string | null>(
    ids.slice(0, 30),
    accountCache,
    ACCOUNT_TTL,
    async (missing) => {
      const docs = await db.getAll(...missing.map((id) => db.collection(Collections.SOCIAL_ACCOUNTS).doc(id)))
      const m = new Map<string, string | null>()
      for (const d of docs) {
        if (!d.exists) continue
        const x = d.data() as { displayName?: unknown; username?: unknown }
        const name = typeof x.displayName === 'string' && x.displayName.trim() ? x.displayName.trim() : typeof x.username === 'string' && x.username.trim() ? `@${x.username.trim()}` : null
        m.set(d.id, name ? name.slice(0, 60) : null)
      }
      return m
    },
    null,
    now,
  )
}

/** Testler için. */
export function __resetGorevMetaCache() {
  newsCache.clear()
  accountCache.clear()
}
