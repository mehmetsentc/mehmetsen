/**
 * Çalışma alanı hesap listesi — gerçek sayfalama (Faz 03 §13). 500 kayıtlık
 * sabit sınırın yerini alır: her istek en çok `limit + 1` (arama ve marka
 * süzgecinde en çok MAX_SCAN) belge okur.
 *
 * Sıralama:
 *   platform  belge kimliği (`platform_kimlik`). Eşitlik süzgeçleri + belge
 *             kimliği sırası tek alan dizinleriyle çalışır: bileşik dizin GEREKMEZ.
 *   recent    connectedAt azalan. Bileşik dizin ister (firestore.indexes.json);
 *             dizin canlıda yoksa `index_required` döner, sessizce tam tarama yapılmaz.
 * Arama (ad / kullanıcı adı, içinde geçen) Firestore'da dizinle yapılamaz:
 * sınırlı tarama yapılır ve kaldığı yerden devam eden imleç döner.
 */
import { Collections } from '@/lib/firebase/collections'
import { isSocialAccountPlatform, isSocialAccountStatus, parseSocialAccount, type SocialAccount, type SocialAccountPlatform, type SocialAccountStatus } from '../accounts/types'
import type { Db } from '../workspace/store'

export const DEFAULT_PAGE = 24
export const MAX_PAGE = 100
export const MAX_SCAN = 300

export type AccountSort = 'platform' | 'recent'
export interface AccountPageQuery {
  platform: SocialAccountPlatform | null
  status: SocialAccountStatus | null
  q: string | null
  /** Marka süzgeci: çağıran, markanın bu alana ait olduğunu doğrulayıp kimlikleri verir. */
  brandAccountIds: readonly string[] | null
  sort: AccountSort
  limit: number
  cursor: string | null
}
export type AccountPage = { ok: true; accounts: SocialAccount[]; nextCursor: string | null; scanned: number } | { ok: false; code: 'invalid_cursor' | 'index_required' }

export function parseAccountPageQuery(sp: URLSearchParams): Omit<AccountPageQuery, 'brandAccountIds'> {
  const platform = sp.get('platform')
  const status = sp.get('status')
  const q = (sp.get('q') ?? '').trim().slice(0, 60)
  const limit = Math.floor(Number(sp.get('limit') ?? DEFAULT_PAGE))
  return {
    platform: isSocialAccountPlatform(platform) ? platform : null,
    status: isSocialAccountStatus(status) ? status : null,
    q: q || null,
    sort: sp.get('sort') === 'recent' ? 'recent' : 'platform',
    limit: Number.isFinite(limit) ? Math.min(MAX_PAGE, Math.max(1, limit)) : DEFAULT_PAGE,
    cursor: sp.get('cursor') || null,
  }
}

/** İmleç yalnız konum taşır; yetki taşımaz (alan süzgeci her istekte sunucuda yeniden uygulanır). */
type Cursor = { s: AccountSort; id: string; at?: number }
export function encodeCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify(c), 'utf8').toString('base64url')
}
export function decodeCursor(raw: string, sort: AccountSort): Cursor | null {
  try {
    if (raw.length > 400) return null
    const c = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as Cursor
    if (!c || c.s !== sort || typeof c.id !== 'string' || !/^[a-z]+_[0-9A-Za-z_-]{1,64}$/.test(c.id)) return null
    if (sort === 'recent' && typeof c.at !== 'number') return null
    return c
  } catch {
    return null
  }
}

const fold = (s: string) => s.toLocaleLowerCase('tr-TR')
function matches(a: SocialAccount, q: AccountPageQuery): boolean {
  if (q.platform && a.platform !== q.platform) return false
  if (q.status && a.status !== q.status) return false
  if (!q.q) return true
  const needle = fold(q.q).replace(/^@/, '')
  return fold(a.displayName).includes(needle) || fold(a.username ?? '').includes(needle)
}

const cursorOf = (a: SocialAccount, sort: AccountSort) => encodeCursor(sort === 'recent' ? { s: sort, id: a.id, at: a.connectedAt ?? 0 } : { s: sort, id: a.id })

export async function listWorkspaceAccountPage(db: Db, workspaceId: string, q: AccountPageQuery): Promise<AccountPage> {
  const after = q.cursor ? decodeCursor(q.cursor, q.sort) : null
  if (q.cursor && !after) return { ok: false, code: 'invalid_cursor' }
  const col = db.collection(Collections.SOCIAL_ACCOUNTS)
  const own = (id: string, raw: unknown) => {
    const a = parseSocialAccount(id, raw)
    return a && a.ownership.workspaceId === workspaceId ? a : null
  }

  if (q.brandAccountIds) {
    // Marka en çok 100 hesap taşır: kimlikle okunur, sıra ve süzgeç bellekte uygulanır.
    const ids = [...new Set(q.brandAccountIds)].slice(0, 100)
    const snaps = ids.length ? await db.getAll(...ids.map((id) => col.doc(id))) : []
    const rows = (snaps as Array<{ id: string; exists: boolean; data: () => unknown }>)
      .map((s) => (s.exists ? own(s.id, s.data()) : null))
      .filter((a): a is SocialAccount => !!a && matches(a, q))
      .sort((a, b) => (q.sort === 'recent' ? (b.connectedAt ?? 0) - (a.connectedAt ?? 0) || (a.id < b.id ? 1 : -1) : a.id < b.id ? -1 : 1))
    const start = after ? rows.findIndex((a) => (q.sort === 'recent' ? (a.connectedAt ?? 0) < after.at! || ((a.connectedAt ?? 0) === after.at && a.id < after.id) : a.id > after.id)) : 0
    const page = start < 0 ? [] : rows.slice(start, start + q.limit)
    const more = start >= 0 && start + q.limit < rows.length
    return { ok: true, accounts: page, nextCursor: more ? cursorOf(page[page.length - 1]!, q.sort) : null, scanned: ids.length }
  }

  let base = col.where('ownership.workspaceId', '==', workspaceId)
  if (q.platform) base = base.where('platform', '==', q.platform)
  if (q.status) base = base.where('status', '==', q.status)
  base = q.sort === 'recent' ? base.orderBy('connectedAt', 'desc').orderBy('__name__', 'desc') : base.orderBy('__name__', 'asc')

  const out: SocialAccount[] = []
  let scanned = 0
  let pos: unknown[] | null = after ? (q.sort === 'recent' ? [after.at, after.id] : [after.id]) : null
  let last: Cursor | null = null
  try {
    for (;;) {
      const size = q.q ? Math.min(100, MAX_SCAN - scanned) : q.limit + 1
      const snap = await (pos ? base.startAfter(...pos) : base).limit(size).get()
      for (const d of snap.docs as Array<{ id: string; data: () => Record<string, unknown> }>) {
        scanned++
        const a = own(d.id, d.data())
        if (a && matches(a, q)) {
          // Bir fazlası bulundu: sonraki sayfa var, imleç son gösterilen kayıttır.
          if (out.length === q.limit) return { ok: true, accounts: out, nextCursor: cursorOf(out[out.length - 1]!, q.sort), scanned }
          out.push(a)
        }
        const at = Number(d.data().connectedAt ?? 0)
        last = q.sort === 'recent' ? { s: q.sort, id: d.id, at } : { s: q.sort, id: d.id }
      }
      if (snap.docs.length < size) return { ok: true, accounts: out, nextCursor: null, scanned }
      if (scanned >= MAX_SCAN || !last) return { ok: true, accounts: out, nextCursor: last ? encodeCursor(last) : null, scanned }
      pos = q.sort === 'recent' ? [last.at, last.id] : [last.id]
    }
  } catch (err) {
    if ((err as { code?: unknown }).code === 9) return { ok: false, code: 'index_required' }
    throw err
  }
}

// ── Sayaçlar ────────────────────────────────────────────────────────────────

export interface AccountCounts {
  total: number
  active: number
  needsReauth: number
  byPlatform: Partial<Record<SocialAccountPlatform, number>>
}

const COUNT_TTL_MS = 60_000
const counts = new Map<string, { at: number; value: AccountCounts }>()

/** Hesap bağlandığında / kaldırıldığında çağrılır (yalnız bu süreç). */
export function invalidateAccountCounts(workspaceId: string): void {
  counts.delete(workspaceId)
}

/**
 * Toplama sorgusu (count): belge okumaz; Firestore 1.000 dizin girdisi başına 1
 * okuma yazar (sorgu başına en az 1). Anahtar çalışma alanıdır; 60 sn geçerlidir.
 */
export async function workspaceAccountCounts(db: Db, workspaceId: string, platforms: readonly SocialAccountPlatform[], now = Date.now()): Promise<AccountCounts> {
  const hit = counts.get(workspaceId)
  if (hit && now - hit.at < COUNT_TTL_MS) return hit.value
  const base = db.collection(Collections.SOCIAL_ACCOUNTS).where('ownership.workspaceId', '==', workspaceId)
  const n = async (q: Db) => Number((await q.count().get()).data().count)
  const total = await n(base)
  const value: AccountCounts = { total, active: 0, needsReauth: 0, byPlatform: {} }
  if (total > 0) {
    const [active, needsReauth, ...per] = await Promise.all([n(base.where('status', '==', 'active')), n(base.where('status', '==', 'needs_reauth')), ...platforms.map((p) => n(base.where('platform', '==', p)))])
    value.active = active!
    value.needsReauth = needsReauth!
    platforms.forEach((p, i) => (value.byPlatform[p] = per[i]))
  }
  if (counts.size > 500) counts.clear()
  counts.set(workspaceId, { at: now, value })
  return value
}
