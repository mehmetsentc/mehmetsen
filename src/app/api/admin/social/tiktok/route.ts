/**
 * TIKTOK-1 — TikTok post dialog API (manual, editor-approved posts only).
 *
 * GET  ?newsId=                          → TikTok accounts the user may post this story to (+ hasVideo)
 * GET  ?newsId=&accountId=&info=1        → LIVE creator info + default caption (fetched on every dialog open)
 * GET  ?accountId=&publishId=            → TikTok processing status of a post
 * GET  ?job=                             → poll a «Video oluştur» build job (only its starter)
 * GET  ?queue=1                         → «TikTok onayı bekliyor» list (automation jobs the user may post)
 * POST { dismissJobId }                  → skip one approval job
 * POST { newsId, prepare: true }         → «Video oluştur»: build (or reuse) the story reel in the background
 * POST { newsId, accountId, settings, force? } → ONE post through the shared ledger, run as a
 *      background «Paylaşım» job (202 { job }); the dialog closes and «Üretimler» shows the outcome
 *
 * Settings are the editor's explicit choices (privacy without default, interaction
 * toggles, commercial disclosure, consent) and are re-validated server-side against
 * fresh creator info. No token, upload URL or TikTok message is ever returned.
 */
import { requireActor } from '@/lib/social/accounts/connect/actorRoute'
import { json, readJsonBody } from '@/lib/social/accounts/connect/routeHelpers'
import { tidyVoiceText, voiceTextCeiling, voiceTextProblem } from '@/lib/reels/voiceTextRules'
import { isReelJobId, readReelJob, reelJobId, startReelJob } from '@/lib/reels/reelJobs'
import {
  parseTikTokSettings,
  publishTikTokForNews,
  tiktokAccountsFor,
  tiktokCreatorInfoFor,
  tiktokDefaultTitle,
  tiktokPostStatusFor,
  tiktokPrepareVideo,
  tiktokApprovalQueue,
  dismissTikTokApproval,
} from '@/lib/social/tiktokService'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
// download + upload + a short (~20 s) status poll; the dialog polls the rest
// (Cloudflare closes plain requests at 100 s).
// «Video oluştur» renders in the background (after()) like the reels route.
export const maxDuration = 800

const NEWS_RE = /^[A-Za-z0-9_-]{4,128}$/

export async function GET(request: Request) {
  const auth = await requireActor(request, { mutation: false })
  if ('response' in auth) return auth.response
  const url = new URL(request.url)
  const newsId = url.searchParams.get('newsId') ?? ''
  const accountId = url.searchParams.get('accountId') ?? ''
  const publishId = url.searchParams.get('publishId')
  const job = url.searchParams.get('job')

  if (url.searchParams.get('queue') === '1') {
    return json({ items: await tiktokApprovalQueue(auth.actor) })
  }
  if (job !== null) {
    if (!isReelJobId(job)) return json({ error: 'job geçersiz' }, 400)
    const j = await readReelJob(job)
    if (!j || j.by !== auth.actor.uid) return json({ error: 'İş bulunamadı' }, 404)
    return json({ job: { jobId: j.jobId, status: j.status, result: j.result, error: j.error, httpStatus: j.httpStatus } })
  }

  if (publishId !== null) {
    const r = await tiktokPostStatusFor(auth.actor, accountId, publishId)
    return r.ok ? json(r) : json({ error: r.error, code: r.code }, r.status)
  }
  if (!NEWS_RE.test(newsId)) return json({ error: 'newsId gerekli' }, 400)
  if (url.searchParams.get('info') === '1') {
    const [info, title] = await Promise.all([tiktokCreatorInfoFor(auth.actor, accountId), tiktokDefaultTitle(newsId, accountId)])
    return info.ok ? json({ info: info.info, defaultTitle: title }) : json({ error: info.error, code: info.code }, info.status)
  }
  const r = await tiktokAccountsFor(auth.actor, newsId)
  return r.ok ? json({ accounts: r.accounts, hasVideo: r.hasVideo, video: r.video }) : json({ error: r.code, code: r.code }, r.status)
}

export async function POST(request: Request) {
  const auth = await requireActor(request, { mutation: true })
  if ('response' in auth) return auth.response
  const body = await readJsonBody(request)
  if (typeof body.dismissJobId === 'string') {
    const d = await dismissTikTokApproval(auth.actor, body.dismissJobId.slice(0, 300))
    return d.ok ? json({ ok: true }) : json({ error: d.error }, d.status)
  }
  const newsId = typeof body.newsId === 'string' ? body.newsId.trim() : ''
  const accountId = typeof body.accountId === 'string' ? body.accountId.trim() : ''
  if (!NEWS_RE.test(newsId)) return json({ error: 'newsId gerekli' }, 400)
  if (body.prepare === true) {
    const voiceText = typeof body.voiceText === 'string' && body.voiceText.trim() ? tidyVoiceText(body.voiceText, 'spoken') : null
    const bad = voiceText ? voiceTextProblem(voiceText, 'spoken', voiceTextCeiling('spoken')) : null
    if (bad) return json({ error: bad, code: 'voice_text' }, 400)
    const p = await tiktokPrepareVideo(auth.actor, newsId, voiceText)
    return p.ok ? json({ job: p.job }, 202) : json({ error: p.error, code: p.code }, p.status)
  }
  const settings = parseTikTokSettings(body.settings)
  if (!settings) return json({ error: 'TikTok paylaşım ayarları eksik', code: 'invalid_settings' }, 400)
  // Arka plan işi (9 Ara): editör ayarları onaylayınca beklemez; iş «Üretimler»de izlenir.
  // Kimlik share_{haber}_{hesap}_tiktok → Görev Merkezi «Paylaşım» + hesap filtresi tanır.
  // Aynı hesap için süren iş varsa ona katılır (çift gönderim yok; ledger da ayrıca korur).
  const actor = auth.actor
  const force = body.force === true
  const job = await startReelJob({
    jobId: reelJobId(['share', newsId, accountId, 'tiktok']),
    kind: 'share',
    newsId,
    by: actor.uid,
    run: async () => {
      const result = await publishTikTokForNews(actor, { newsId, accountId, settings, force })
      // 422, not 502 (Cloudflare page); the job keeps the same status codes as before.
      return { result: { ...result, ...(result.success ? {} : { reason: result.error }) }, httpStatus: result.success ? 200 : result.ledgerStatus === 'not_claimed' ? 409 : 422 }
    },
  })
  return json({ job }, 202)
}
