/**
 * GET /api/admin/social/health — Faz 01.7 Sistem Sağlığı ve Uyum özeti (salt okunur).
 * Merkez hesap yöneticisi. Panel açılınca / Yenile ile okunur; yoklama yok.
 * Gizli değer döndürmez: yalnız "tanımlı mı" (boolean) ve sayılar.
 */
import { json, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { buildSocialHealthReport } from '@/lib/social/health/report'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  return json(await buildSocialHealthReport(Date.now()))
}
