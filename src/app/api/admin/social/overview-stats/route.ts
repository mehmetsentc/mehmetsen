/**
 * GET /api/admin/social/overview-stats — Genel Bakış için tüm hesapların yayın özeti
 * (son 24 saat ve 7 gün, durum ve platform kırılımı). Merkez hesap yöneticisi; salt okunur.
 */
import { json, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { publishOverviewStats } from '@/lib/social/health/publishStats'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  return json(await publishOverviewStats(Date.now()))
}
