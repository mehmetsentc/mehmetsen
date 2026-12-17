/**
 * GET /api/admin/social/analytics?days=7|14|30&platform=&city=&accountId= — kurum hesaplarının raporu.
 * accountId: Social Studio hesap çalışma alanı; yalnız o hesabın paylaşımları toplanır (sunucuda).
 * Merkez hesap yöneticisi; salt okunur. Platforma istek atmaz, yalnız toplanmış sayıları okur.
 */
import { json, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { loadSocialReport } from '@/lib/social/analytics/load'
import { REPORT_DAYS } from '@/lib/social/analytics/report'
import { errorLogFields, socialLog } from '@/lib/social/safeLog'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const SLUG = /^[a-z0-9_-]{1,40}$/

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  const q = new URL(request.url).searchParams
  const days = REPORT_DAYS.find((d) => String(d) === (q.get('days') ?? '7'))
  const platform = q.get('platform') || null
  const city = q.get('city') || null
  const accountId = q.get('accountId') || null
  if (!days || (platform && !SLUG.test(platform)) || (city && !SLUG.test(city)) || (accountId && !/^[a-z]+_[A-Za-z0-9_-]{1,64}$/.test(accountId))) return json({ error: 'Geçersiz süzgeç', code: 'invalid' }, 400)
  try {
    return json(await loadSocialReport({ now: Date.now(), days, platform, city, accountId }))
  } catch (err) {
    socialLog('error', 'publish', 'social_report_error', errorLogFields(err))
    return json({ error: 'Rapor okunamadı; biraz sonra yeniden deneyin', code: 'read_failed' }, 500)
  }
}
