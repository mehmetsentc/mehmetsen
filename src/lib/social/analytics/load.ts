/**
 * Sosyal medya raporunun verisi (yalnız sunucu, salt okunur; platforma istek atmaz).
 *
 * Maliyet: dönem başına yayın defterinden tek aralık sorgusu (tek alan dizini) ve ilgili
 * haberlerin etkileşim özetleri. Yoklama yok; sonuç 15 dk süreç içinde saklanır, aynı anda
 * gelen istekler tek okumayı paylaşır. Süzgeç değişince yeniden okunmaz.
 */
import 'server-only'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { getCityCategoryName } from '@/constants/cities'
import { ENGAGEMENT } from '../engagement/collections'
import { engagementScopesFor, isEngagementFormat, scopeState, type EngagementDoc } from '../engagement/model'
import type { SocialAccountPlatform, SocialConnectionMethod } from '../accounts/types'
import { buildReport, periodStart, type ReportAccount, type ReportDays, type ReportPost, type SocialReport } from './report'

const TTL_MS = 15 * 60_000
const MAX_RECORDS = 12_000
const CHUNK = 300

interface Base {
  at: number
  posts: ReportPost[]
  accounts: Map<string, ReportAccount>
  capped: boolean
}
const cache = new Map<ReportDays, { at: number; value: Promise<Base> }>()
const titles = new Map<string, string | null>()

export function resetReportCache(): void {
  cache.clear()
  titles.clear()
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)

async function loadBase(now: number, days: ReportDays, cap: number): Promise<Base> {
  const db = getAdminFirestore()
  const [records, accountSnap] = await Promise.all([
    db
      .collection(Collections.SOCIAL_PUBLISH_RECORDS)
      .where('updatedAt', '>=', periodStart(now, days))
      .orderBy('updatedAt', 'desc')
      .select('newsId', 'accountId', 'platform', 'format', 'status', 'updatedAt', 'workspaceId')
      .limit(cap)
      .get(),
    db.collection(Collections.SOCIAL_ACCOUNTS).limit(500).get(),
  ])

  const accounts = new Map<string, ReportAccount>()
  for (const doc of accountSnap.docs) {
    const d = doc.data() as Record<string, unknown>
    const own = (d.ownership ?? {}) as Record<string, unknown>
    if (own.workspaceId) continue // müşteri hesapları kurum raporuna girmez
    const platform = d.platform as SocialAccountPlatform
    const username = str(d.username)?.replace(/^@+/, '')
    const citySlug = str(own.citySlug)
    const granted = Array.isArray(d.grantedPermissions) ? (d.grantedPermissions as string[]) : null
    accounts.set(doc.id, {
      id: doc.id,
      name: username ? `@${username}` : str(d.displayName) ?? doc.id,
      platform,
      citySlug,
      cityName: citySlug ? getCityCategoryName(citySlug) || citySlug : null,
      insightsMissing: platform === 'facebook' || platform === 'tiktok' || scopeState(granted, engagementScopesFor(platform, d.connectionMethod as SocialConnectionMethod).insights) !== 'granted',
      active: d.status === 'active',
    })
  }

  const rows = records.docs
    .map((doc) => ({ id: doc.id, d: doc.data() as Record<string, unknown> }))
    .filter(({ d }) => d.status === 'succeeded' && !d.workspaceId && typeof d.newsId === 'string' && typeof d.accountId === 'string')

  const newsIds = [...new Set(rows.filter(({ d }) => isEngagementFormat(String(d.format))).map(({ d }) => d.newsId as string))]
  const chunks: string[][] = []
  for (let i = 0; i < newsIds.length; i += CHUNK) chunks.push(newsIds.slice(i, i + CHUNK))
  const engagement = new Map<string, EngagementDoc>()
  for (const chunk of chunks) {
    for (const s of await db.getAll(...chunk.map((id) => db.collection(ENGAGEMENT).doc(id)))) {
      if (s.exists) engagement.set(s.id, s.data() as EngagementDoc)
    }
  }

  const posts = rows.map(({ id, d }): ReportPost => {
    const t = engagement.get(d.newsId as string)?.targets?.[id]
    return {
      id,
      newsId: d.newsId as string,
      accountId: d.accountId as string,
      platform: d.platform as SocialAccountPlatform,
      format: String(d.format),
      publishedAt: d.updatedAt as number,
      metrics: t?.metrics ?? {},
      fetchedAt: t?.fetchedAt ?? null,
      permalink: t?.permalink ?? null,
    }
  })
  return { at: now, posts, accounts, capped: records.docs.length >= cap }
}

export async function loadSocialReport(input: { now: number; days: ReportDays; platform?: string | null; city?: string | null; accountId?: string | null; cap?: number }): Promise<SocialReport> {
  const { now, days } = input
  let hit = cache.get(days)
  if (!hit || now - hit.at >= TTL_MS || now < hit.at) {
    const value = loadBase(now, days, input.cap ?? MAX_RECORDS)
    const entry = { at: now, value }
    hit = entry
    cache.set(days, entry)
    // Başarısız okuma saklanmaz.
    value.catch(() => {
      if (cache.get(days) === entry) cache.delete(days)
    })
  }
  const base = await hit.value
  const r = buildReport({ now: base.at, days, capped: base.capped, posts: base.posts, accounts: base.accounts, platform: input.platform, city: input.city, accountId: input.accountId })

  const need = [...new Set(r.top.map((t) => t.newsId))].filter((id) => !titles.has(id))
  if (need.length) {
    const db = getAdminFirestore()
    if (titles.size > 2000) titles.clear()
    const snaps = await db.getAll(...need.map((id) => db.collection(Collections.NEWS).doc(id))).catch(() => [])
    for (const s of snaps) titles.set(s.id, s.exists ? str((s.data() as Record<string, unknown>).title) : null)
  }
  return { ...r, top: r.top.map((t) => ({ ...t, title: titles.get(t.newsId) ?? null })) }
}
