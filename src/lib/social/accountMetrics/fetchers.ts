/**
 * Hesap düzeyi ölçüm okuyucuları (yalnız sunucu, salt okunur). Hesabın kendi jetonu kullanılır.
 *   Facebook : takipçi — pages_read_engagement; görüntülenme/beğeni read_insights ister (uygulamada yok)
 *   Instagram: takipçi — instagram(_business)_basic; görüntülenme/beğeni — …manage_insights
 *   Threads  : hepsi — threads_manage_insights
 *   YouTube  : abone + toplam görüntülenme — youtube.readonly; günlük beğeni YouTube Analytics ister
 *   TikTok   : user.info.stats istenmiyor
 */
import 'server-only'
import { metaRequest, query, type MetaErrorInfo } from '../accounts/connect/metaHttp'
import type { PublishTarget } from '../accounts/targetTypes'
import type { SocialAccount } from '../accounts/types'
import { count, engagementScopesFor, scopeState } from '../engagement/model'
import { DAY_MS, dayStart, trDay, type DayRow, type Days, type MetricKey, type MetricState } from './model'

export interface AccountReading {
  followers: number | null
  totalViews: number | null
  /** sorulan günler; `x` işareti platformun cevap verdiğini gösterir */
  days: Days
  states: Record<MetricKey, MetricState>
  /** geçici hata: aynı gün yeniden denenir */
  retry: boolean
}
const reading = (p: Partial<AccountReading>, states: Record<MetricKey, MetricState>): AccountReading => ({ followers: null, totalViews: null, days: {}, retry: Object.values(states).includes('error'), ...p, states })

const stateOf = (e: MetaErrorInfo): MetricState =>
  e.code === 10 || e.code === 3 || (e.code !== null && e.code >= 200 && e.code <= 299) ? 'permission' : e.code === 100 ? 'unsupported' : 'error'

type Row = { name?: string; values?: Array<{ value?: unknown; end_time?: string }>; total_value?: { value?: unknown } }
const total = (rows: Row[] | undefined, name: string): number | undefined => {
  const r = rows?.find((x) => x.name === name)
  return count(r?.total_value?.value ?? (r?.values?.length === 1 ? r.values[0]?.value : undefined))
}
/** since ve until ikisi de dahildir → bitiş, günün son saniyesi */
const range = (day: string) => ({ since: String(dayStart(day) / 1000), until: String((dayStart(day) + DAY_MS) / 1000 - 1) })

async function facebook(t: Extract<PublishTarget, { platform: 'facebook' }>): Promise<AccountReading> {
  const r = await metaRequest<{ followers_count?: unknown }>('metrics.fb_page', query(`${t.apiBase}/${t.pageId}`, { fields: 'followers_count', access_token: t.accessToken }))
  const n = r.ok ? count(r.data.followers_count) : undefined
  return reading({ followers: n ?? null }, { followers: r.ok ? (n === undefined ? 'unsupported' : 'ok') : stateOf(r.error), views: 'permission', likes: 'permission' })
}

async function instagram(t: Extract<PublishTarget, { platform: 'instagram' }>, a: SocialAccount, want: string[]): Promise<AccountReading> {
  const base = `${t.apiBase}/${t.igUserId}`
  const p = await metaRequest<{ followers_count?: unknown }>('metrics.ig_profile', query(base, { fields: 'followers_count', access_token: t.accessToken }))
  const n = p.ok ? count(p.data.followers_count) : undefined
  const followers: MetricState = p.ok ? (n === undefined ? 'unsupported' : 'ok') : stateOf(p.error)
  if (scopeState(a.grantedPermissions, engagementScopesFor('instagram', a.connectionMethod).insights) === 'missing') {
    return reading({ followers: n ?? null }, { followers, views: 'permission', likes: 'permission' })
  }
  const days: Days = {}
  let state: MetricState = 'ok'
  for (const d of want) {
    const r = await metaRequest<{ data?: Row[] }>('metrics.ig_day', query(`${base}/insights`, { metric: 'views,likes', period: 'day', metric_type: 'total_value', ...range(d), access_token: t.accessToken }))
    if (!r.ok) {
      state = stateOf(r.error)
      break
    }
    days[d] = row(total(r.data.data, 'views'), total(r.data.data, 'likes'))
  }
  return reading({ followers: n ?? null, days }, { followers, views: state, likes: state })
}

const row = (v?: number, l?: number): DayRow => ({ x: 1, ...(v !== undefined ? { v } : {}), ...(l !== undefined ? { l } : {}) })

async function threads(t: Extract<PublishTarget, { platform: 'threads' }>, a: SocialAccount, want: string[]): Promise<AccountReading> {
  if (scopeState(a.grantedPermissions, engagementScopesFor('threads', a.connectionMethod).insights) === 'missing') {
    return reading({}, { followers: 'permission', views: 'permission', likes: 'permission' })
  }
  const url = `${t.apiBase}/${t.threadsUserId}/threads_insights`
  const f = await metaRequest<{ data?: Row[] }>('metrics.th_followers', query(url, { metric: 'followers_count', access_token: t.accessToken }))
  const n = f.ok ? total(f.data.data, 'followers_count') : undefined
  const followers: MetricState = f.ok ? (n === undefined ? 'unsupported' : 'ok') : stateOf(f.error)

  // Görüntülenme zaman serisi olarak gelir: aralık tek çağrıda istenir, her değer bittiği güne yazılır.
  const sorted = [...want].sort()
  const v = await metaRequest<{ data?: Row[] }>('metrics.th_views', query(url, { metric: 'views', since: range(sorted[0]!).since, until: range(sorted[sorted.length - 1]!).until, access_token: t.accessToken }))
  const views = new Map<string, number>()
  if (v.ok) {
    for (const x of v.data.data?.find((y) => y.name === 'views')?.values ?? []) {
      const at = Date.parse(x.end_time ?? '')
      const c = count(x.value)
      // end_time günün bitişidir (Meta günü ABD Pasifik saatiyle kapanır) → 12 saat geri alınca ait olduğu gün
      if (Number.isFinite(at) && c !== undefined) views.set(trDay(at - DAY_MS / 2), c)
    }
  }
  const days: Days = {}
  let likes: MetricState = 'ok'
  // Belgede görüntülenme hem zaman serisi hem toplam olarak geçer: seri gelmezse gün gün toplam istenir.
  const metric = v.ok && views.size === 0 ? 'views,likes' : 'likes'
  for (const d of want) {
    const r = await metaRequest<{ data?: Row[] }>('metrics.th_likes', query(url, { metric, ...range(d), access_token: t.accessToken }))
    if (!r.ok) {
      likes = stateOf(r.error)
      break
    }
    if (v.ok) days[d] = row(views.get(d) ?? total(r.data.data, 'views'), total(r.data.data, 'likes'))
  }
  return reading({ followers: n ?? null, days }, { followers, views: v.ok ? 'ok' : stateOf(v.error), likes })
}

async function youtube(t: Extract<PublishTarget, { platform: 'youtube' }>): Promise<AccountReading> {
  const fail = (s: MetricState) => reading({}, { followers: s, views: s, likes: 'unsupported' })
  try {
    const res = await fetch(`${t.apiBase}/channels?part=statistics&id=${encodeURIComponent(t.channelId)}`, { headers: { Authorization: `Bearer ${t.accessToken}` }, signal: AbortSignal.timeout(15_000), cache: 'no-store' })
    if (!res.ok) return fail(res.status === 403 ? 'permission' : 'error')
    const s = ((await res.json()) as { items?: Array<{ statistics?: Record<string, unknown> }> }).items?.[0]?.statistics
    if (!s) return fail('error')
    const subs = s.hiddenSubscriberCount === true ? undefined : count(s.subscriberCount)
    const views = count(s.viewCount)
    return reading({ followers: subs ?? null, totalViews: views ?? null }, { followers: subs === undefined ? 'unsupported' : 'ok', views: views === undefined ? 'unsupported' : 'ok', likes: 'unsupported' })
  } catch {
    return fail('error')
  }
}

export async function readAccount(target: PublishTarget, account: SocialAccount, want: string[]): Promise<AccountReading> {
  switch (target.platform) {
    case 'facebook':
      return facebook(target)
    case 'instagram':
      return instagram(target, account, want)
    case 'threads':
      return threads(target, account, want)
    case 'youtube':
      return youtube(target)
    case 'tiktok':
      return reading({}, { followers: 'permission', views: 'permission', likes: 'permission' })
  }
}
