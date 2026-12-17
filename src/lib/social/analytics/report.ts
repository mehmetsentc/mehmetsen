/**
 * Sosyal medya raporu — saf hesap (tarayıcıda da güvenli).
 *
 * Kaynak: yayın defteri (ne, ne zaman, hangi hesapta yayınlandı) + platformdan okunan sayılar.
 * Okunmamış ya da platformun vermediği sayı 0 değildir: `null` kalır ve ekranda «—» görünür.
 * Ortalamalar yalnız o sayının okunabildiği gönderilere bölünür.
 */
import { ENGAGEMENT_METRIC_KEYS, isEngagementFormat, type EngagementMetricKey, type EngagementMetrics } from '../engagement/model'
import type { SocialAccountPlatform } from '../accounts/types'

export const REPORT_DAYS = [7, 14, 30] as const
export type ReportDays = (typeof REPORT_DAYS)[number]
export const TOP_POSTS = 10
export const NO_CITY = '__none'

/** Bir yayın kaydı; sayılar henüz okunmadıysa `fetchedAt` null. */
export interface ReportPost {
  id: string
  newsId: string
  accountId: string
  platform: SocialAccountPlatform
  format: string
  publishedAt: number
  metrics: EngagementMetrics
  fetchedAt: number | null
  permalink: string | null
}

export interface ReportAccount {
  id: string
  name: string
  platform: SocialAccountPlatform
  citySlug: string | null
  cityName: string | null
  /** Hesapta verilmemiş istatistik izni var (ör. Instagram görüntülenme). */
  insightsMissing: boolean
  /** Hesap şu anda bağlı ve etkin. */
  active?: boolean
}

export type MetricSums = Record<EngagementMetricKey, number | null>
export interface ReportLine {
  /** Yayınlanan bütün paylaşımlar (hikâyeler dahil). */
  published: number
  /** Sayısı okunabilen türdeki paylaşımlar (gönderi ve Reels). */
  trackable: number
  /** En az bir sayısı okunmuş paylaşımlar. */
  measured: number
  sums: MetricSums
  /** Gönderi başına beğeni; yalnız beğenisi okunanlara bölünür. */
  avgLikes: number | null
}
export interface AccountLine extends ReportLine {
  account: ReportAccount
}
export interface DayLine extends ReportLine {
  /** YYYY-AA-GG, İstanbul günü. */
  day: string
}
export interface TopPost {
  id: string
  newsId: string
  title: string | null
  accountName: string
  platform: SocialAccountPlatform
  format: string
  publishedAt: number
  permalink: string | null
  metrics: EngagementMetrics
}
export interface SocialReport {
  generatedAt: number
  days: ReportDays
  since: number
  /** Dönemde okunabilenden fazla kayıt var; rapor en yeni kayıtları kapsar. */
  capped: boolean
  total: ReportLine
  accounts: AccountLine[]
  /** Bağlı olup dönemde paylaşım yapılmayan hesaplar. */
  idle: ReportAccount[]
  daily: DayLine[]
  top: TopPost[]
  /** Sayıların platformdan en son okunduğu an. */
  lastReadAt: number | null
  cities: Array<{ slug: string; name: string }>
  platforms: SocialAccountPlatform[]
}

const DAY_MS = 24 * 3_600_000
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' })
export const istanbulDay = (ms: number): string => dayFmt.format(new Date(ms))

/** Dönem başı: bugün dahil `days` İstanbul günü (Türkiye'de yaz saati yok, UTC+3). */
export function periodStart(now: number, days: number): number {
  return Date.parse(`${istanbulDay(now)}T00:00:00+03:00`) - (days - 1) * DAY_MS
}

export function summarize(posts: readonly ReportPost[]): ReportLine {
  const sums: MetricSums = { views: null, likes: null, comments: null, shares: null, saves: null }
  let trackable = 0
  let measured = 0
  let liked = 0
  for (const p of posts) {
    if (!isEngagementFormat(p.format)) continue
    trackable++
    let any = false
    for (const k of ENGAGEMENT_METRIC_KEYS) {
      const v = p.metrics[k]
      if (typeof v !== 'number') continue
      any = true
      sums[k] = (sums[k] ?? 0) + v
      if (k === 'likes') liked++
    }
    if (any) measured++
  }
  return { published: posts.length, trackable, measured, sums, avgLikes: liked ? (sums.likes ?? 0) / liked : null }
}

const score = (p: ReportPost) => (p.metrics.likes ?? 0) + (p.metrics.comments ?? 0)

export function buildReport(input: {
  now: number
  days: ReportDays
  capped: boolean
  posts: readonly ReportPost[]
  accounts: ReadonlyMap<string, ReportAccount>
  platform?: string | null
  city?: string | null
  /** Social Studio account workspace: only this account (server-side, before summing). */
  accountId?: string | null
}): Omit<SocialReport, 'top'> & { top: Array<Omit<TopPost, 'title'>> } {
  const { accounts, now, days } = input
  const since = periodStart(now, days)
  const of = (p: ReportPost): ReportAccount =>
    accounts.get(p.accountId) ?? { id: p.accountId, name: 'Bağlantısı kaldırılmış hesap', platform: p.platform, citySlug: null, cityName: null, insightsMissing: false }
  const all = input.posts.filter((p) => p.publishedAt >= since)
  const inScope = (platform: string, citySlug: string | null, accountId?: string) =>
    (!input.platform || platform === input.platform) &&
    (!input.city || (input.city === NO_CITY ? !citySlug : citySlug === input.city)) &&
    (!input.accountId || accountId === input.accountId)
  const posts = all.filter((p) => inScope(p.platform, of(p).citySlug, p.accountId))

  const byAccount = new Map<string, ReportPost[]>()
  const byDay = new Map<string, ReportPost[]>()
  for (let i = 0; i < days; i++) byDay.set(istanbulDay(since + i * DAY_MS), [])
  const add = (m: Map<string, ReportPost[]>, k: string, p: ReportPost) => {
    const l = m.get(k)
    if (l) l.push(p)
    else m.set(k, [p])
  }
  let lastReadAt: number | null = null
  for (const p of posts) {
    add(byAccount, p.accountId, p)
    add(byDay, istanbulDay(p.publishedAt), p)
    if (p.fetchedAt !== null && (lastReadAt === null || p.fetchedAt > lastReadAt)) lastReadAt = p.fetchedAt
  }

  const cities = new Map<string, string>()
  const platforms = new Set<SocialAccountPlatform>()
  for (const p of all) {
    const a = of(p)
    if (a.citySlug) cities.set(a.citySlug, a.cityName ?? a.citySlug)
    platforms.add(p.platform)
  }

  return {
    generatedAt: now,
    days,
    since,
    capped: input.capped,
    total: summarize(posts),
    accounts: [...byAccount.values()]
      .map((l) => ({ account: of(l[0]!), ...summarize(l) }))
      .sort((a, b) => (b.sums.likes ?? -1) - (a.sums.likes ?? -1) || b.published - a.published),
    idle: [...accounts.values()]
      .filter((a) => a.active && !byAccount.has(a.id) && inScope(a.platform, a.citySlug, a.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'tr')),
    daily: [...byDay.entries()].map(([day, l]) => ({ day, ...summarize(l) })).reverse(),
    top: posts
      .filter((p) => score(p) > 0)
      .sort((a, b) => score(b) - score(a))
      .slice(0, TOP_POSTS)
      .map((p) => ({ id: p.id, newsId: p.newsId, accountName: of(p).name, platform: p.platform, format: p.format, publishedAt: p.publishedAt, permalink: p.permalink, metrics: p.metrics })),
    lastReadAt,
    cities: [...cities].map(([slug, name]) => ({ slug, name })).sort((a, b) => a.name.localeCompare(b.name, 'tr')),
    platforms: [...platforms].sort(),
  }
}

/** Excel'de formül olarak çalışabilecek hücre düz metne çevrilir. */
const cell = (v: string | number | null): string => {
  if (v === null) return ''
  if (typeof v === 'number') return String(v).replace('.', ',')
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Türkçe Excel için noktalı virgüllü CSV (hesap başına bir satır). Okunmamış sayı boş bırakılır. */
export function accountsCsv(rows: readonly AccountLine[]): string {
  const head = ['Hesap', 'Platform', 'Şehir', 'Paylaşım', 'Sayısı okunabilen', 'Sayısı okunan', 'Beğeni', 'Yorum', 'Görüntülenme', 'Paylaşılma', 'Kaydetme', 'Gönderi başına beğeni']
  const body = rows.map((r) => [
    r.account.name.replace(/^@/, ''), r.account.platform, r.account.cityName, r.published, r.trackable, r.measured,
    r.sums.likes, r.sums.comments, r.sums.views, r.sums.shares, r.sums.saves, r.avgLikes === null ? null : Math.round(r.avgLikes * 10) / 10,
  ])
  return `﻿${[head, ...body].map((l) => l.map(cell).join(';')).join('\r\n')}\r\n`
}
