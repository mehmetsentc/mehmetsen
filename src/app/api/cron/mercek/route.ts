import { timingSafeEqual } from 'node:crypto'
import { errorResponse, respond } from '@/lib/apiCenter/http'
import { isMercekAutoWatchEnabled } from '@/lib/mercek/flags'
import { runDue } from '@/lib/mercek/watch'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** Takip edilen sayfaların saatlik denetimi. Henüz hiçbir zamanlayıcıya bağlı değil (docs/mercek/README.md). */
export async function GET(request: Request) {
  if (!isMercekAutoWatchEnabled()) return respond({ error: 'Not found' }, 404)
  const secret = process.env.CRON_SECRET?.trim()
  const given = Buffer.from(request.headers.get('authorization') ?? '')
  const want = Buffer.from(`Bearer ${secret ?? ''}`)
  if (!secret || given.length !== want.length || !timingSafeEqual(given, want)) return respond({ error: 'Unauthorized' }, 401)
  try {
    return respond(await runDue())
  } catch (e) {
    return errorResponse(e, 'mercek cron')
  }
}
