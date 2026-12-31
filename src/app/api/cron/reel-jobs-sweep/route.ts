import { NextResponse } from 'next/server'
import { sweepQueuedReelJobs } from '@/lib/reels/reelJobs'
import { cardWatchdog } from '@/lib/aiStudio/card'
import { runDueApiJobs } from '@/lib/aiStudio/apiEngine'
import { runRadarIfDue } from '@/lib/apiCenter/radar'
import { runRetentionIfDue } from '@/lib/retention/contentRetention'
import { sweepDeadAiWriteJobs } from '@/services/crawler/editorial/aiWriteJob'

/**
 * GET/POST /api/cron/reel-jobs-sweep  (every 5 minutes, vercel.json)
 *
 * FinOps (25 Nov 2026): safety net for the Railway reel worker. Runs, here on Vercel,
 * queued reel/video jobs that nobody polls (social automation) and that the worker did
 * not pick up within 2 minutes. With the owner flag on 'vercel' nothing is ever queued,
 * so this reads at most a few documents and exits.
 *
 * Auth: Vercel Cron (Bearer CRON_SECRET).
 */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 800

function isVercelCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim()
  return !!secret && request.headers.get('authorization') === `Bearer ${secret}`
}

async function handle(request: Request) {
  if (!isVercelCron(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  // Kiralık kart bekçisi önce çalışır: öbür işler uzasa ya da hata verse de açık kart denetlenir.
  await cardWatchdog().catch((e) => console.error('[cron/reel-jobs-sweep] kart', e instanceof Error ? e.message : e))
  try {
    const resumed = await sweepDeadAiWriteJobs()
    if (resumed.length) console.log(`[cron/reel-jobs-sweep] resumed=${resumed.join(',')}`)
    const ran = await sweepQueuedReelJobs({ max: 2 })
    if (ran.length) console.log(`[cron/reel-jobs-sweep] ran=${ran.join(',')}`)
    // Ücretsiz görsel/video işleri ve günlük Kampanya Radarı; motor kapalıysa ikisi de hemen döner.
    const media = await runDueApiJobs().catch((e) => (console.error('[cron/reel-jobs-sweep] media', e instanceof Error ? e.message : e), []))
    await runRadarIfDue().catch((e) => console.error('[cron/reel-jobs-sweep] radar', e instanceof Error ? e.message : e))
    // 7 günlük temizlik: CONTENT_RETENTION=on değilse hemen döner.
    await runRetentionIfDue().catch((e) => console.error('[cron/reel-jobs-sweep] retention', e instanceof Error ? e.message : e))
    return NextResponse.json({ ok: true, ran, resumed, media })
  } catch (err) {
    console.error('[cron/reel-jobs-sweep] failed:', err instanceof Error ? err.message : err)
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}

export async function GET(request: Request) {
  return handle(request)
}

export async function POST(request: Request) {
  return handle(request)
}
