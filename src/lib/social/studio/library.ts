/**
 * Social Studio — central (NaHaber) account data for the new admin screens. Server only.
 *
 * Every function here is called only after the route verified a central social manager
 * (requireAccountManager). Queries that serve one account are limited to that account
 * IN THE QUERY (equality on accountId — no composite index), never filtered in the browser.
 * Customer-workspace rows are dropped (Faz 02 boundary), so the Meta reviewer workspace and
 * customer data never appear here.
 */
import 'server-only'
import { publicShareLink } from '@/lib/siteMode'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { extractImageUrl } from '@/lib/social/publishOneSocial'
import { buildPublicArticleUrl } from '../articleUrl'
import { dropCustomerWorkspaceRows, isCustomerWorkspaceOwnership } from '../workspace/platformBoundary'
import { listScheduledShares } from '../scheduledShares'
import type { EngagementDoc, EngagementMetrics } from '../engagement/model'
import type { LedgerRecord } from '../accounts/publishLedger'

const db = () => getAdminFirestore()
export const ACCOUNT_ID_RE = /^[a-z]+_[A-Za-z0-9_-]{1,64}$/

/** Ensure the id names an existing NaHaber (non-customer) account. */
export async function centralAccountExists(accountId: string): Promise<boolean> {
  if (!ACCOUNT_ID_RE.test(accountId)) return false
  const s = await db().collection(Collections.SOCIAL_ACCOUNTS).doc(accountId).get()
  if (!s.exists) return false
  return !isCustomerWorkspaceOwnership((s.data() as { ownership?: Record<string, unknown> }).ownership)
}

// ── News context (title, image, public URL) ──────────────────────────────────

export interface NewsRef {
  newsId: string
  title: string | null
  imageUrl: string | null
  url: string | null
}

/** Kart paylaşımı kaydı `card_<haberId>_<ek>` kimliğiyle tutulur (newsCardShare); başlık asıl haberden okunur. */
export function baseNewsId(id: string): string {
  const m = /^card_(.+)_[A-Za-z0-9]{1,12}$/.exec(id)
  return m ? m[1]! : id
}

export async function newsRefs(ids: string[]): Promise<Map<string, NewsRef>> {
  const out = new Map<string, NewsRef>()
  const valid = [...new Set(ids.filter((x) => /^[A-Za-z0-9_-]{1,128}$/.test(x)))].slice(0, 400)
  const uniq = [...new Set(valid.map(baseNewsId))]
  const found = new Map<string, NewsRef>()
  for (let i = 0; i < uniq.length; i += 100) {
    const snaps = await db().getAll(...uniq.slice(i, i + 100).map((id) => db().collection(Collections.NEWS).doc(id)))
    for (const s of snaps) {
      if (!s.exists) continue
      const d = s.data() as Record<string, unknown>
      found.set(s.id, {
        newsId: s.id,
        title: typeof d.title === 'string' ? d.title.slice(0, 300) : null,
        imageUrl: extractImageUrl(d) ?? null,
        url: publicShareLink(buildPublicArticleUrl(s.id, d)) ?? null,
      })
    }
  }
  for (const id of valid) {
    const ref = found.get(baseNewsId(id))
    if (ref) out.set(id, ref)
  }
  return out
}

// ── Workload counts per account (cards, menus) ───────────────────────────────

export interface AccountWorkload {
  /** Sum of unread inbound messages in open conversations. */
  unreadMessages: number
  /** Open conversations whose last message came from the person (no answer yet). */
  awaitingMessages: number
  /** Comments (last 14 days) not hidden / removed and not answered through NaHaber. */
  awaitingComments: number
  /** Scheduled shares still waiting to run. */
  scheduled: number
}

/**
 * YALNIZ BAŞLIK — paylaşım geçmişi satırları için en ucuz yol (23 Ara 2026).
 *  - `newsRefs` belgenin tamamını okur (görsel + adres için); geçmiş listesine yalnız başlık gerekir.
 *  - Alan maskesi yanıtı küçültür; okuma sayısını azaltan şey ÖNBELLEKTİR: site tek uzun ömürlü süreçtir,
 *    başlık 10 dk süreç belleğinde tutulur (en çok 2000 kayıt). Aynı sayfa yeniden açılınca okuma 0 olur.
 *  - Okunamayan / silinmiş haber `null` döner; ekran «başlık okunamadı» der.
 */
const TITLE_TTL = 10 * 60_000
const TITLE_MAX = 2000
const titleMemo = new Map<string, { at: number; title: string | null }>()

export async function newsTitles(ids: string[], now = Date.now()): Promise<{ titles: Map<string, string | null>; reads: number }> {
  const titles = new Map<string, string | null>()
  const valid = [...new Set(ids.filter((x) => /^[A-Za-z0-9_-]{1,128}$/.test(x)))].slice(0, 400)
  const need = new Set<string>()
  for (const id of valid) {
    const hit = titleMemo.get(baseNewsId(id))
    if (hit && now - hit.at < TITLE_TTL) titles.set(id, hit.title)
    else need.add(baseNewsId(id))
  }
  const missing = [...need]
  for (let i = 0; i < missing.length; i += 100) {
    const snaps = await db().getAll(...missing.slice(i, i + 100).map((id) => db().collection(Collections.NEWS).doc(id)), { fieldMask: ['title'] })
    for (const snap of snaps) {
      const t = snap.exists ? (snap.data() as Record<string, unknown>).title : null
      titleMemo.set(snap.id, { at: now, title: typeof t === 'string' && t.trim() ? t.slice(0, 300) : null })
    }
  }
  if (titleMemo.size > TITLE_MAX) for (const k of [...titleMemo.keys()].slice(0, titleMemo.size - TITLE_MAX)) titleMemo.delete(k)
  for (const id of valid) if (!titles.has(id)) titles.set(id, titleMemo.get(baseNewsId(id))?.title ?? null)
  return { titles, reads: missing.length }
}

const WORKLOAD_TTL = 90_000
const COMMENT_WINDOW = 14 * 24 * 3600_000
let workloadMemo: { at: number; value: { at: number; byAccount: Record<string, AccountWorkload> } } | null = null

/**
 * Three bounded queries for ALL accounts together (never one per account), cached 90 s per
 * server process. Answered-on-platform comments cannot be known without reading every post,
 * so «awaiting» means «not answered from NaHaber» and the UI says so.
 */
export async function workloadByAccount(now: number): Promise<{ at: number; byAccount: Record<string, AccountWorkload> }> {
  if (workloadMemo && now - workloadMemo.at < WORKLOAD_TTL) return workloadMemo.value
  const by: Record<string, AccountWorkload> = {}
  const row = (id: string) => (by[id] ??= { unreadMessages: 0, awaitingMessages: 0, awaitingComments: 0, scheduled: 0 })
  const [convs, comments, plans] = await Promise.all([
    db().collection(Collections.SOCIAL_CONVERSATIONS).where('status', '==', 'open').limit(1500).get(),
    db().collection(Collections.SOCIAL_COMMENTS).where('fetchedAt', '>=', now - COMMENT_WINDOW).limit(3000).get(),
    listScheduledShares(400).catch(() => []),
  ])
  for (const d of convs.docs) {
    const c = d.data() as { accountId?: string; unread?: number; lastInboundAt?: number | null; lastMessageAt?: number }
    if (!c.accountId) continue
    const r = row(c.accountId)
    r.unreadMessages += typeof c.unread === 'number' ? c.unread : 0
    if ((c.lastInboundAt ?? 0) > 0 && (c.lastInboundAt ?? 0) >= (c.lastMessageAt ?? 0)) r.awaitingMessages++
  }
  for (const d of comments.docs) {
    const c = d.data() as { accountId?: string; status?: string; hidden?: boolean; reply?: { status?: string } | null }
    if (!c.accountId || c.status === 'removed' || c.hidden) continue
    const st = c.reply?.status
    if (st === 'sent' || st === 'pending_publish' || st === 'sending') continue
    row(c.accountId).awaitingComments++
  }
  for (const j of plans) if (j.status === 'queued' && j.accountId) row(j.accountId).scheduled++
  const value = { at: now, byAccount: by }
  workloadMemo = { at: now, value }
  return value
}

export function resetWorkloadCache() {
  workloadMemo = null
}

// ── Comments (NaHaber-published posts, collected by the engagement worker) ───

export type CommentFilter = 'all' | 'awaiting' | 'answered' | 'hidden'

export interface StudioComment {
  id: string
  accountId: string
  platform: string
  author: string | null
  text: string
  at: number | null
  /** NaHaber site moderation state (separate action from the platform reply). */
  siteStatus: string
  hidden: boolean
  reply: { status: string; text: string; at: number; errorCode: string | null } | null
  draft: { text: string; source: string } | null
  category: string | null
  post: { ledgerId: string; newsId: string; title: string | null; imageUrl: string | null; newsUrl: string | null; permalink: string | null }
}

function commentMatches(c: StudioComment, f: CommentFilter): boolean {
  const answered = c.reply?.status === 'sent' || c.reply?.status === 'pending_publish'
  if (f === 'awaiting') return !answered && !c.hidden && c.siteStatus !== 'removed'
  if (f === 'answered') return answered
  if (f === 'hidden') return c.hidden || c.siteStatus === 'removed'
  return true
}

export async function listStudioComments(opts: { accountId: string | null; filter: CommentFilter; limit: number; now: number }): Promise<{ items: StudioComment[]; truncated: boolean }> {
  const col = db().collection(Collections.SOCIAL_COMMENTS)
  const q = opts.accountId ? col.where('accountId', '==', opts.accountId).limit(600) : col.where('fetchedAt', '>=', opts.now - 30 * 24 * 3600_000).limit(1500)
  const snap = await q.get()
  type Raw = { commentId?: string; accountId: string; platform?: string; author?: string | null; text?: string; createdAt?: number | null; fetchedAt?: number; status?: string; hidden?: boolean; reply?: { status: string; text: string; at: number; errorCode: string | null } | null; draft?: { text: string; source: string } | null; category?: string | null; ledgerId?: string; newsId?: string; permalink?: string | null }
  const raw = (await dropCustomerWorkspaceRows(db(), snap.docs.map((d) => ({ ...(d.data() as Raw), _id: d.id })))).filter((r) => typeof r.accountId === 'string')
  const rows: StudioComment[] = raw.map((r) => {
    return {
      id: r._id,
      accountId: r.accountId,
      platform: r.platform ?? '',
      author: r.author ?? null,
      text: r.text ?? '',
      at: r.createdAt ?? r.fetchedAt ?? null,
      siteStatus: r.status ?? 'pending',
      hidden: r.hidden === true,
      reply: r.reply ? { status: r.reply.status, text: r.reply.text, at: r.reply.at, errorCode: r.reply.errorCode ?? null } : null,
      draft: r.draft ? { text: r.draft.text, source: r.draft.source } : null,
      category: r.category ?? null,
      post: { ledgerId: r.ledgerId ?? '', newsId: r.newsId ?? '', title: null, imageUrl: null, newsUrl: null, permalink: r.permalink ?? null },
    }
  })
  const shown = rows.filter((c) => commentMatches(c, opts.filter)).sort((a, b) => (b.at ?? 0) - (a.at ?? 0))
  // Başlık yalnız gösterilecek sayfa için okunur (sınırın dışında kalan haber «okunamadı» görünmesin).
  const page = shown.slice(0, opts.limit)
  const news = await newsRefs(page.map((c) => c.post.newsId))
  for (const c of page) {
    const n = news.get(c.post.newsId)
    if (n) c.post = { ...c.post, title: n.title, imageUrl: n.imageUrl, newsUrl: n.url }
  }
  return { items: page, truncated: shown.length > opts.limit || snap.size >= (opts.accountId ? 600 : 1500) }
}

// ── NaHaber publish ledger for one account (posts library) ───────────────────

export interface StudioPost {
  id: string
  newsId: string
  format: string
  status: string
  title: string | null
  imageUrl: string | null
  newsUrl: string | null
  externalPostId: string | null
  permalink: string | null
  trigger: string | null
  updatedAt: number
  publishedAt: number | null
  errorCode: string | null
  metrics: EngagementMetrics | null
  metricsState: string | null
  metricsAt: number | null
  missing: string[]
}

export async function listAccountLedger(accountId: string, limit: number): Promise<StudioPost[]> {
  const snap = await db().collection(Collections.SOCIAL_PUBLISH_RECORDS).where('accountId', '==', accountId).limit(400).get()
  const recs = snap.docs
    .map((d) => ({ id: d.id, r: d.data() as LedgerRecord }))
    .filter((x) => !x.r.workspaceId) // customer content never appears in the central library
    .sort((a, b) => (b.r.updatedAt ?? 0) - (a.r.updatedAt ?? 0))
    .slice(0, limit)
  const newsIds = [...new Set(recs.map((x) => x.r.newsId))]
  const [news, engSnaps] = await Promise.all([
    newsRefs(newsIds),
    newsIds.length ? db().getAll(...newsIds.slice(0, 200).map((id) => db().collection(Collections.SOCIAL_ENGAGEMENT).doc(id))) : Promise.resolve([]),
  ])
  const eng = new Map(engSnaps.filter((s) => s.exists).map((s) => [s.id, s.data() as EngagementDoc]))
  return recs.map(({ id, r }) => {
    const n = news.get(r.newsId)
    const tg = eng.get(r.newsId)?.targets?.[id] ?? null
    return {
      id,
      newsId: r.newsId,
      format: r.format,
      status: r.status,
      title: n?.title ?? null,
      imageUrl: n?.imageUrl ?? null,
      newsUrl: n?.url ?? null,
      externalPostId: r.externalPostId ?? null,
      permalink: r.permalink ?? tg?.permalink ?? null,
      trigger: r.lastTrigger ?? null,
      updatedAt: r.updatedAt ?? 0,
      publishedAt: r.publishedAt ?? (r.status === 'succeeded' ? r.updatedAt : null),
      errorCode: r.errorCode ?? null,
      metrics: tg ? tg.metrics : null,
      metricsState: tg ? tg.state : null,
      metricsAt: tg ? tg.fetchedAt : null,
      missing: tg ? tg.missing : [],
    }
  })
}
