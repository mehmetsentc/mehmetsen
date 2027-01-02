/**
 * GET  /api/admin/social/reels/digest/share?format=reel|video_story&digestId= → central reel-capable IG/FB (and, for
 *      reel, Threads / YouTube) accounts; with digestId each row says whether the account's own publish scope
 *      (location + category) fits the stories in the video. The scope only filters the list, it does not block.
 * GET  ?job= → poll a background share.
 * POST /api/admin/social/reels/digest/share { digestId, accountId, format, async? } → publish the digest video to
 *      ONE account through the shared ledger (record key digest_<id>; central social-account managers only).
 *      async: true → 202 { job } (Instagram processing / the YouTube upload can pass the 100 s edge limit).
 */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { actorFromCms } from '@/lib/social/accounts/actor'
import { supportsReel, supportsVideoStory, type VideoFormat } from '@/lib/social/accounts/capabilities'
import { listManualTargetAccounts } from '@/lib/social/accounts/manualTargets'
import { publishToTarget } from '@/lib/social/accounts/targetedPublish'
import type { FacebookPublishTarget, InstagramPublishTarget, ThreadsPublishTarget, YouTubePublishTarget } from '@/lib/social/accounts/targetTypes'
import { scopeFormats } from '@/lib/social/accounts/capabilities'
import { readPublishScope } from '@/lib/social/accounts/publishScope'
import { newsFactsFrom, type NewsFacts } from '@/lib/social/automation/match'
import { publishYouTubeShort, youtubePrivacy } from '@/lib/social/youtubeShorts'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { digestShareProblem, digestYouTubeMeta } from '@/lib/reels/digestShare'
import { digestCategories, digestTargetMatch } from '@/lib/reels/digestTargets'
import { isReelJobId, readReelJob, reelJobId, startReelJob } from '@/lib/reels/reelJobs'
import { getDigest } from '@/lib/reels/digestService'
import { publishFacebookReel, publishFacebookVideoStory, publishInstagramReel, publishInstagramVideoStory, publishThreadsVideo } from '@/lib/social/reelAdapters'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

const fmtOf = (v: unknown): VideoFormat => (v === 'video_story' ? 'video_story' : 'reel')

/** Videodaki haberlerin konum / kategori bilgisi (silinen haber atlanır). */
async function storiesOf(newsIds: string[]): Promise<NewsFacts[]> {
  const ids = newsIds.filter((x) => /^[A-Za-z0-9_-]{4,128}$/.test(x))
  if (!ids.length) return []
  const db = getAdminFirestore()
  const snaps = await db.getAll(...ids.map((id) => db.collection(Collections.NEWS).doc(id)))
  return snaps.flatMap((d) => (d.exists ? [newsFactsFrom(d.id, d.data() as Record<string, unknown>)] : []))
}

async function accounts(ctx: Parameters<typeof actorFromCms>[1] & { uid: string }, format: VideoFormat, stories: NewsFacts[] = []) {
  const list = await listManualTargetAccounts(actorFromCms(ctx.uid, ctx))
  return list
    .filter((a) => (a.platform === 'instagram' || a.platform === 'facebook' || ((a.platform === 'threads' || a.platform === 'youtube') && format === 'reel')) && (format === 'reel' ? supportsReel(a) : supportsVideoStory(a)) && a.status === 'active')
    .map((a) => ({ accountId: a.id, platform: a.platform as 'instagram' | 'facebook' | 'threads' | 'youtube', displayName: a.displayName, username: a.username ?? null, ...digestTargetMatch(readPublishScope(a, scopeFormats(a)), stories, format) }))
}

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  const sp = new URL(request.url).searchParams
  const job = sp.get('job')
  if (job !== null) {
    if (!isReelJobId(job)) return json({ error: 'job geçersiz' }, 400)
    const j = await readReelJob(job)
    if (!j || j.by !== auth.ctx.uid) return json({ error: 'İş bulunamadı' }, 404)
    return json({ job: { jobId: j.jobId, status: j.status, result: j.result, error: j.error, httpStatus: j.httpStatus } })
  }
  const digest = await getDigest(sp.get('digestId') ?? '')
  const stories = digest ? await storiesOf(digest.newsIds) : []
  return json({ accounts: await accounts(auth.ctx, fmtOf(sp.get('format')), stories), storyCategories: digestCategories(stories), youtubePrivacy: youtubePrivacy() })
}

export async function POST(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const b = await readJsonBody(request)
  const format = fmtOf(b.format)
  const digest = await getDigest(typeof b.digestId === 'string' ? b.digestId : '')
  if (!digest) return json({ error: 'Toplu video bulunamadı' }, 404)
  const acc = (await accounts(auth.ctx, format)).find((a) => a.accountId === b.accountId)
  if (!acc) return json({ error: 'Bu hesap bu biçim için kullanılamaz' }, 409)
  const long = digestShareProblem(acc.platform, format, digest.seconds)
  if (long) return json({ error: long }, 409)
  const input = { newsId: `digest_${digest.id}`, videoUrl: digest.url, caption: digest.caption, coverUrl: digest.coverUrl ?? null }
  const uid = auth.ctx.uid
  const run = async () => {
    const res = await publishToTarget({
      newsId: input.newsId,
      platform: acc.platform,
      format,
      mode: format,
      accountId: acc.accountId,
      force: false,
      actorUid: uid,
      trigger: 'studio_digest',
      publish: (t) => {
        if (acc.platform === 'youtube') return publishYouTubeShort({ newsId: input.newsId, videoUrl: input.videoUrl, ...digestYouTubeMeta(digest) }, t as YouTubePublishTarget)
        if (acc.platform === 'threads') return publishThreadsVideo(input, t as ThreadsPublishTarget)
        if (format === 'video_story') return acc.platform === 'instagram' ? publishInstagramVideoStory(input, t as InstagramPublishTarget) : publishFacebookVideoStory(input, t as FacebookPublishTarget)
        return acc.platform === 'instagram' ? publishInstagramReel(input, t as InstagramPublishTarget) : publishFacebookReel(input, t as FacebookPublishTarget)
      },
    })
    return { result: { result: res, platform: acc.platform, accountId: acc.accountId, format }, httpStatus: res.success ? 200 : 502 }
  }
  if (b.async === true) {
    const job = await startReelJob({ jobId: reelJobId(['share', input.newsId, acc.accountId, format]), kind: 'share', newsId: input.newsId, by: uid, run })
    return json({ job }, 202)
  }
  const o = await run()
  return json(o.result, o.httpStatus)
}
