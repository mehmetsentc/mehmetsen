/**
 * GET  /api/admin/social/account-metrics?period=gun|hafta|ay        → hesap listesi + dönem özeti
 * GET  /api/admin/social/account-metrics?period=…&account={id}      → tek hesabın dönem dönem dökümü
 * POST /api/admin/social/account-metrics  { accountId }             → hesabı şimdi ölç (salt okuma)
 *
 * Yalnız personel; hesap görünürlüğü mevcut hesap yetkisidir (canViewAccount).
 */
import { isSameOriginRequest, json, readJsonBody } from '@/lib/social/accounts/connect/routeHelpers'
import { resolveSocialActor } from '@/lib/social/accounts/actor'
import { isWellFormedAccountId } from '@/lib/social/accounts/accountStore'
import { accountDetail, accountReport, measureNow } from '@/lib/social/accountMetrics/store'
import { PERIODS, type Period } from '@/lib/social/accountMetrics/model'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const denied = () => json({ error: 'Yetkiniz yok', code: 'unauthorized' }, 401)

export async function GET(request: Request) {
  const actor = await resolveSocialActor(request)
  if (!actor?.isStaff) return denied()
  const q = new URL(request.url).searchParams
  const raw = q.get('period') ?? 'hafta'
  const period: Period = (PERIODS as readonly string[]).includes(raw) ? (raw as Period) : 'hafta'
  const id = q.get('account')
  if (!id) return json(await accountReport(actor, period, Date.now()))
  const buckets = isWellFormedAccountId(id) ? await accountDetail(actor, id, period, Date.now()) : null
  return buckets ? json({ buckets }) : json({ error: 'Hesap bulunamadı', code: 'not_found' }, 404)
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return json({ error: 'Geçersiz istek kaynağı', code: 'bad_origin' }, 403)
  const actor = await resolveSocialActor(request)
  if (!actor?.isStaff) return denied()
  const { accountId } = await readJsonBody(request)
  if (typeof accountId !== 'string' || !isWellFormedAccountId(accountId)) return json({ error: 'Hesap bulunamadı', code: 'not_found' }, 404)
  const r = await measureNow(actor, accountId, Date.now())
  return r.ok ? json({ ok: true }) : json({ error: r.error, code: r.code }, r.status)
}
