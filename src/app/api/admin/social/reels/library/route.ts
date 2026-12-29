/**
 * GET /api/admin/social/reels/library?limit= → saved reel videos (newest first):
 * news id, headline, video + cover URL, length, presenter, style, renders (REELS-5),
 * plus (LIBRARY-2) the news item's category and location, and the platform
 * engagement read back from the social posts (all formats, and video posts only).
 *
 * Cost: one batched read of the news docs and one of the engagement docs for the
 * listed videos, only when the tab is opened / refreshed. No scanning.
 * Auth: central social-account manager (same as the studio).
 */
import { json, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { forgetReel, listReels } from '@/lib/reels/reelLibrary'
import { getAdminFirestore, getAdminStorage } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { categoryLabel } from '@/lib/social/automation/match'
import { provinceOf } from '@/lib/social/automation/types'
import { ENGAGEMENT } from '@/lib/social/engagement/collections'
import { sumMetrics, VIDEO_FORMATS, type EngagementDoc, type EngagementMetrics } from '@/lib/social/engagement/model'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** TOPLU HABER (29 Ara 2026): bülten videosunun kimliği; yayın kaydı da aynı anahtarla tutulur. */
const DIGEST_PREFIX = 'digest_'

async function digestItems(limit: number) {
  const { listDigests } = await import('@/lib/reels/digestService')
  return (await listDigests(limit)).map((d) => ({
    newsId: `${DIGEST_PREFIX}${d.id}`, slug: null, headline: d.title, url: d.url, coverUrl: d.coverUrl ?? null, seconds: d.seconds,
    persona: null, style: null, media: null, by: d.by, createdAt: new Date(d.createdAt).toISOString(), updatedAt: new Date(d.createdAt).toISOString(), renders: 1,
    digest: { id: d.id, caption: d.caption, count: d.newsIds?.length ?? 0 },
  }))
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)

export interface LibraryEngagement {
  totals: EngagementMetrics
  video: EngagementMetrics
  platforms: Array<{ platform: string; accountName: string | null; format: string; permalink: string | null; metrics: EngagementMetrics; state: string; missing: string[] }>
  updatedAt: number | null
}

/** Yayın kaydından (socialPublishRecords) okunan paylaşım: etkileşim eşitlemesini beklemeden «paylaşıldı» gösterir. */
export interface LibraryShare {
  accountName: string | null
  platform: string
  format: string
  /** Hesap ve biçim başına SON sonuç: kayıt defterinde her hesap + biçim için tek kayıt durur. */
  status: 'succeeded' | 'uncertain' | 'failed'
  at: number | null
  permalink: string | null
}

const chunks = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n))

/** HATALI VİDEO (28 Ara 2026): kaydedilen video silinir (dosya + kapak + kütüphane kaydı); haber «Paylaş» ile yeniden üretir. */
export async function DELETE(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const newsId = new URL(request.url).searchParams.get('newsId') ?? ''
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(newsId)) return json({ error: 'newsId gerekli' }, 400)
  try {
    if (newsId.startsWith(DIGEST_PREFIX)) {
      const { deleteDigest } = await import('@/lib/reels/digestService')
      return (await deleteDigest(newsId.slice(DIGEST_PREFIX.length))) ? json({ ok: true, newsId }) : json({ error: 'Toplu video bulunamadı' }, 404)
    }
    const { reelStoragePath, reelCoverStoragePath, REEL_BUCKET } = await import('@/lib/reels/reelService')
    const bucket = getAdminStorage().bucket(REEL_BUCKET)
    for (const p of [reelStoragePath(newsId), reelCoverStoragePath(newsId)]) {
      await bucket.file(p).delete({ ignoreNotFound: true }).catch(() => undefined)
    }
    await forgetReel(newsId)
    return json({ ok: true, newsId })
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Silinemedi' }, 500)
  }
}

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  const limit = Math.min(120, Math.max(1, Number(new URL(request.url).searchParams.get('limit')) || 60))
  try {
    // toplu=1: bülten videoları da listelenir (paylaşımı ayrı uçtan yapılır; bunu bilmeyen ekranlar istemez)
    const [reels, digests] = await Promise.all([listReels(limit), new URL(request.url).searchParams.get('toplu') === '1' ? digestItems(limit) : []])
    const items = digests.length
      ? [...reels.map((r) => ({ ...r, digest: null })), ...digests].sort((a, b) => Date.parse(b.updatedAt ?? '') - Date.parse(a.updatedAt ?? '') || 0).slice(0, limit)
      : reels.map((r) => ({ ...r, digest: null }))
    const db = getAdminFirestore()
    const ids = items.map((i) => i.newsId)
    const [news, eng] = ids.length
      ? await Promise.all([
          db.getAll(...ids.map((id) => db.collection(Collections.NEWS).doc(id))),
          db.getAll(...ids.map((id) => db.collection(ENGAGEMENT).doc(id))),
        ])
      : [[], []]
    // Yayın kaydı: haber başına hesapların son yayın sonucu (başarılı, belirsiz, başarısız) (tek alanlı «in» sorgusu, ek dizin gerekmez).
    const recSnaps = ids.length
      ? await Promise.all(chunks(ids, 30).map((c) => db.collection(Collections.SOCIAL_PUBLISH_RECORDS).where('newsId', 'in', c).get()))
      : []
    type Rec = { newsId?: string; accountId?: string; platform?: string; format?: string; status?: string; updatedAt?: number; workspaceId?: string }
    const recs = recSnaps.flatMap((q) => q.docs.map((d) => d.data() as Rec))
      .filter((r) => !r.workspaceId && r.newsId && r.accountId && (r.status === 'succeeded' || r.status === 'uncertain' || r.status === 'failed'))
    const accIds = [...new Set(recs.map((r) => r.accountId!))]
    const accSnaps = accIds.length ? await db.getAll(...accIds.map((id) => db.collection(Collections.SOCIAL_ACCOUNTS).doc(id))) : []
    const accName = new Map(accSnaps.map((a) => {
      const d = (a.exists ? a.data() : {}) as { username?: string | null; displayName?: string | null }
      return [a.id, d.username ? `@${d.username}` : str(d.displayName)] as const
    }))
    const sharesByNews = new Map<string, Array<Omit<LibraryShare, 'permalink'> & { accountId: string }>>()
    for (const r of recs) {
      const list = sharesByNews.get(r.newsId!) ?? []
      list.push({ accountId: r.accountId!, accountName: accName.get(r.accountId!) ?? null, platform: r.platform ?? '', format: r.format ?? '', status: r.status as LibraryShare['status'], at: typeof r.updatedAt === 'number' ? r.updatedAt : null })
      sharesByNews.set(r.newsId!, list)
    }
    const newsById = new Map(news.map((s) => [s.id, s.exists ? (s.data() as Record<string, unknown>) : null]))
    const engById = new Map(eng.map((s) => [s.id, s.exists ? (s.data() as EngagementDoc) : null]))
    return json({
      items: items.map((it) => {
        const n = newsById.get(it.newsId)
        const e = engById.get(it.newsId)
        const categoryId = it.digest ? 'toplu-haber' : str(n?.categoryId)
        const citySlug = provinceOf(str(n?.citySlug) ?? '') || null
        const targets = Object.values(e?.targets ?? {})
        const engagement: LibraryEngagement | null = e
          ? {
              totals: e.totals ?? {},
              video: sumMetrics(targets.filter((t) => VIDEO_FORMATS.has(t.format))),
              platforms: targets.map((t) => ({ platform: t.platform, accountName: t.accountName, format: t.format, permalink: t.permalink, metrics: t.metrics ?? {}, state: t.state, missing: t.missing ?? [] })),
              updatedAt: e.updatedAt ?? null,
            }
          : null
        return {
          ...it,
          categoryId,
          categoryName: it.digest ? 'Toplu haber' : categoryId ? categoryLabel(categoryId) : null,
          citySlug,
          cityName: str(n?.cityName) ?? (citySlug ? citySlug : null),
          districtName: str(n?.districtName),
          newsStatus: str(n?.status),
          engagement,
          shares: (sharesByNews.get(it.newsId) ?? [])
            .sort((a, b) => (b.at ?? 0) - (a.at ?? 0))
            .map(({ accountId, ...sh }): LibraryShare => ({ ...sh, permalink: targets.find((t) => t.accountId === accountId && t.format === sh.format)?.permalink ?? null })),
        }
      }),
    })
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err), items: [] }, 500)
  }
}
