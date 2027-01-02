/**
 * GET  /api/admin/social/reels/digest → recent «Günün Öne Çıkanları» videos.
 *      GET ?job=… → poll a background digest job.
 * POST /api/admin/social/reels/digest { newsIds[2–7], title?, intro?, transition?, outro?, music?, cover?, personaMode?, personaId?, async? }
 *      → builds the multi-story reel (a spoken summary per story by the AI editor).
 *      development: true → GELİŞME HABERİ: 2–12 stories of one event, told by the clock (segments = approved text).
 *      action: 'write' → 202 { job }; only writes the development text (result: { plan }), no voice or video.
 *      async: true → 202 { job }; the studio polls ?job= (Cloudflare closes plain requests at 100 s).
 */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { readSegments } from '@/lib/reels/developmentStory'
import { buildDigest, writeDevelopments, DIGEST_TITLES, listDigests, parseVideoSignature, type DigestOptions } from '@/lib/reels/digestService'
import { isReelJobId, readReelJob, reelJobId, startReelJob } from '@/lib/reels/reelJobs'
import { runReelJobHandler } from '@/lib/reels/reelJobHandlers'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
// REELS-11: a reel from the story's own video (download + decode + encode) needs more than
// 300 s on one vCPU; Vercel Pro + Fluid allows 800 s. Photo reels still finish in ~1–2 min.
export const maxDuration = 800

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  // poll a background digest job (?job=…)
  const job = new URL(request.url).searchParams.get('job')
  if (job !== null) {
    if (!isReelJobId(job)) return json({ error: 'job geçersiz' }, 400)
    const j = await readReelJob(job)
    if (!j) return json({ error: 'İş bulunamadı' }, 404)
    return json({ job: { jobId: j.jobId, status: j.status, result: j.result, error: j.error, httpStatus: j.httpStatus } })
  }
  return json({ digests: await listDigests(10).catch(() => []), titles: DIGEST_TITLES })
}

export async function POST(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const b = await readJsonBody(request)
  const s = (v: unknown) => (typeof v === 'string' ? v : null)
  const opts: DigestOptions = {
    newsIds: Array.isArray(b.newsIds) ? b.newsIds.filter((x): x is string => typeof x === 'string') : [],
    title: s(b.title),
    intro: s(b.intro),
    transition: s(b.transition),
    outro: s(b.outro),
    music: s(b.music),
    cover: s(b.cover),
    personaMode: b.personaMode === 'perStyle' ? 'perStyle' : 'single',
    personaId: s(b.personaId),
    signature: parseVideoSignature(b.signature),
    development: b.development === true,
    actorUid: auth.ctx.uid,
  }
  if (b.action === 'write') {
    const job = await startReelJob({
      jobId: reelJobId(null).replace(/^job_/, 'gwrite_'),
      kind: 'render',
      newsId: opts.newsIds[0] ?? '',
      by: auth.ctx.uid,
      run: async () => ({ result: { plan: await writeDevelopments(opts.newsIds) } }),
    })
    return json({ job }, 202)
  }
  if (opts.development && b.segments != null) {
    const r = readSegments(b.segments, opts.newsIds)
    if ('error' in r) return json({ error: r.error }, 400)
    opts.segments = r.segments
  }
  // ARKA PLAN: yapay zekâ planı, seslendirme, medya ve render tek istekte 100 s'yi aşıyor (524)
  if (b.async === true) {
    const job = await startReelJob({
      jobId: reelJobId(null),
      kind: 'render',
      newsId: `digest_${opts.newsIds[0] ?? ''}`,
      by: auth.ctx.uid,
      run: () => runReelJobHandler('reels.digest', { opts }),
    })
    return json({ job }, 202)
  }
  try {
    const digest = await buildDigest(opts)
    return json({ digest })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[reels] digest failed', message)
    const quota = err instanceof Error && err.name === 'TtsQuotaError'
    return json({ error: message, ...(quota ? { code: 'tts_free_tier_reached' } : {}) }, quota ? 429 : message.includes('haber') || (err instanceof Error && err.name === 'MusicChoiceError') ? 400 : 500)
  }
}
