/**
 * GET /api/admin/social/publish-records — publish records awaiting an operator
 * decision (uncertain / expired lease). Central social-account manager only.
 * Read on demand (panel open / refresh); never polled.
 */
import { json, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { listUncertainForPanel } from '@/lib/social/accounts/uncertainRecords'
import { countOpenUncertain } from '@/lib/social/accounts/publishLedger'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  const now = Date.now()
  const [records, total] = await Promise.all([listUncertainForPanel(now), countOpenUncertain(now)])
  // K43: `total` is the single count for every counter; `records` is the first page (max 50).
  return json({ records, total: Math.max(total.count, records.length), totalCapped: total.capped })
}
