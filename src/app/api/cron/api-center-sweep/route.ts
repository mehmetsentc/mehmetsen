import { timingSafeEqual } from 'node:crypto'
import { isApiCenterAdminEnabled } from '@/lib/apiCenter/flags'
import { errorResponse, respond } from '@/lib/apiCenter/http'
import { runSweep } from '@/lib/apiCenter/maintenance'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

/** Henüz hiçbir zamanlayıcıya bağlı değil; etkinleştirme adımıdır (docs/api-center/OPERATING_GUIDE.md). */
export async function GET(request: Request) {
  if (!isApiCenterAdminEnabled()) return respond({ error: 'Not found' }, 404)
  const secret = process.env.CRON_SECRET?.trim()
  const given = Buffer.from(request.headers.get('authorization') ?? '')
  const want = Buffer.from(`Bearer ${secret ?? ''}`)
  if (!secret || given.length !== want.length || !timingSafeEqual(given, want)) return respond({ error: 'Unauthorized' }, 401)
  try {
    return respond(await runSweep())
  } catch (e) {
    return errorResponse(e, 'sweep')
  }
}
