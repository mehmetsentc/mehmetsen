/**
 * AI STÜDYO — GPU sunucusundaki worker'ın tek uç noktası.
 * Kimlik: Authorization: Bearer <pod açılışında verilen anahtar> + X-Pod-Id.
 *   { action: 'heartbeat', ready?, gpuName? } → { exit: boolean }
 *   { action: 'claim' }                        → { job | null, exit }
 *   { action: 'progress', id, progress, message }
 *   { action: 'complete', id, gpuSeconds, uploaded: string[] }
 *   { action: 'fail', id, error }
 *   { action: 'translate', id, lines: string[] }  → { lines } (çeviri işi; metin modeli sitede)
 *   { action: 'code' }                              → { files: { ad: base64 }, version } (pod açılışında güncel işçi kodu;
 *                                                     model diskine SSH gerekmeden her açılışta en son sürüm yazılır)
 */
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { NextResponse } from 'next/server'
import { isAiJobId } from '@/lib/aiStudio/model'
import { translateLines } from '@/lib/aiStudio/filmPlan'
import {
  claimJob,
  completeJob,
  failJob,
  gpuWatchdog,
  jobRunningOn,
  reportProgress,
  saveGpuLog,
  verifyWorkerForLog,
  verifyWorker,
  workerHeartbeat,
} from '@/lib/aiStudio/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** Pod açılışında model diskine (/workspace/ai) yazılan işçi dosyaları */
const WORKER_FILES = ['worker.py', 'start.sh', 'ensure.sh', 'setup.sh', 'avatar_engine.py', 'music_engine.py', 'patch_multitalk.py']

const out = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(request: Request) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? null
  const podId = request.headers.get('x-pod-id')
  let body: Record<string, unknown> = {}
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return out({ error: 'bad json' }, 400)
  }
  const action = body.action
  // günlük: pod site tarafından kapatılmış olsa da (kimlik sıfırlanmış) son satırlarını gönderebilir
  if (action === 'log') {
    if (!podId || !(await verifyWorkerForLog(token, podId))) return out({ error: 'unauthorized' }, 401)
    await saveGpuLog(podId, typeof body.text === 'string' ? body.text : '')
    return out({ ok: true })
  }
  const g = await verifyWorker(token, podId)
  if (!g || !podId) return out({ error: 'unauthorized', exit: true }, 401)

  if (action === 'code') {
    const files: Record<string, string> = {}
    const h = createHash('sha256')
    for (const name of WORKER_FILES) {
      const buf = await readFile(path.join(process.cwd(), 'ai-server', name)).catch(() => null)
      if (!buf) continue
      files[name] = buf.toString('base64')
      h.update(name).update(buf)
    }
    if (!files['worker.py'] || !files['start.sh']) return out({ error: 'kod paketi yok' }, 500)
    return out({ files, version: h.digest('hex').slice(0, 12) })
  }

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
  if (action === 'translate') {
    const job = await jobRunningOn(body.id, podId)
    if (!job || job.type !== 'ceviri' || !job.input.lang) return out({ error: 'iş yok' }, 404)
    const lines = Array.isArray(body.lines) ? body.lines.filter((x): x is string => typeof x === 'string').slice(0, 2000).map((x) => x.slice(0, 500)) : []
    try {
      return out({ lines: await translateLines(lines, job.input.lang) })
    } catch (e) {
      return out({ error: (e as Error).message }, 500)
    }
  }
  if (action === 'fail') {
    await failJob(body.id, podId, typeof body.error === 'string' ? body.error : 'Bilinmeyen hata')
    return out({ ok: true })
  }
  return out({ error: 'unknown action' }, 400)
}
