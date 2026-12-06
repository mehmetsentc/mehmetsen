/**
 * AI STÜDYO — GPU sunucusundaki worker'ın tek uç noktası.
 * Kimlik: Authorization: Bearer <pod açılışında verilen anahtar> + X-Pod-Id.
 *   { action: 'heartbeat', ready?, gpuName? } → { exit: boolean }
 *   { action: 'claim' }                        → { job | null, exit }
 *   { action: 'progress', id, progress, message }
 *   { action: 'complete', id, gpuSeconds, uploaded: string[] }
 *   { action: 'fail', id, error }
 */
import { NextResponse } from 'next/server'
import { isAiJobId } from '@/lib/aiStudio/model'
import {
  claimJob,
  completeJob,
  failJob,
  gpuWatchdog,
  reportProgress,
  verifyWorker,
  workerHeartbeat,
} from '@/lib/aiStudio/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const out = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(request: Request) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? null
  const podId = request.headers.get('x-pod-id')
  const g = await verifyWorker(token, podId)
  if (!g || !podId) return out({ error: 'unauthorized', exit: true }, 401)
  let body: Record<string, unknown> = {}
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return out({ error: 'bad json' }, 400)
  }
  const action = body.action

  if (action === 'heartbeat' || action === 'claim') {
    await workerHeartbeat({ ready: body.ready === true, gpuName: typeof body.gpuName === 'string' ? body.gpuName : null })
    if (action === 'claim') {
      const job = await claimJob(podId)
      if (job) return out({ job, exit: false })
    }
    // iş yok: boşta kalma / süre sınırı kontrolü (gerekirse pod burada kapatılır)
    const wd = await gpuWatchdog().catch(() => ({ stopped: null }))
    return out({ job: null, exit: Boolean(wd.stopped) })
  }
  if (!isAiJobId(body.id)) return out({ error: 'bad id' }, 400)
  if (action === 'progress') {
    const p = Number(body.progress)
    await reportProgress(body.id, podId, Number.isFinite(p) ? p : 0, typeof body.message === 'string' ? body.message : null)
    await workerHeartbeat({})
    return out({ ok: true })
  }
  if (action === 'complete') {
    const uploaded = Array.isArray(body.uploaded) ? body.uploaded.filter((x): x is string => typeof x === 'string') : []
    await completeJob(body.id, podId, Number(body.gpuSeconds) || 0, uploaded)
    return out({ ok: true })
  }
  if (action === 'fail') {
    await failJob(body.id, podId, typeof body.error === 'string' ? body.error : 'Bilinmeyen hata')
    return out({ ok: true })
  }
  return out({ error: 'unknown action' }, 400)
}
