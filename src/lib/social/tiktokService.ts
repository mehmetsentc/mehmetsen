/**
 * TIKTOK-1 — server side of the TikTok post dialog (manual, editor-approved).
 *
 *   tiktokAccountsFor(actor, newsId)    → TikTok accounts the editor may post this story to
 *   tiktokCreatorInfoFor(actor, id)     → live creator info (nickname, privacy options, limits)
 *   publishTikTokForNews(actor, input)  → ONE post through the shared publish ledger
 *   tiktokPostStatusFor(actor, id, pid) → TikTok processing status of an earlier post
 *   tiktokPrepareVideo(actor, newsId)   → build (or reuse) the story's NaHaber reel as a background job
 *
 * Rules:
 *   - the actor must be allowed to publish to the account (canPublishToAccount)
 *     and the account must be active
 *   - a province account takes only stories of its own province
 *   - the video is the saved NaHaber reel of the story (reelVideos/{newsId});
 *     rendered only on the editor's explicit «Video oluştur» (tiktokPrepareVideo)
 *   - the ledger (claimPublish / finishPublish, format `reel`) makes the post
 *     unique per story + account and turns a lost answer into «uncertain»
 *   - nothing is sent without the editor's explicit settings + consent
 *     (validated again against fresh creator info in publishTikTokVideo)
 */
import 'server-only'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { canPublishToAccount, type SocialActor } from './accounts/access'
import { writeSocialAudit } from './accounts/audit'
import { isWellFormedAccountId, loadSocialAccount } from './accounts/accountStore'
import { listAccountsForActor } from './accounts/connect/flows'
import { CLAIM_TEXT, UNCERTAIN_TEXT, classifyOutcome, claimPublish, finishPublish } from './accounts/publishLedger'
import { resolvePublishTarget } from './accounts/resolvePublishTarget'
import { markTokenRejected } from './accounts/connectionCheck'
import { ownershipKind, type SocialAccount } from './accounts/types'
import type { TikTokPublishTarget } from './accounts/targetTypes'
import { queryTikTokCreatorInfo, isTikTokPrivacyLevel, type TikTokCreatorInfo } from './accounts/connect/tiktokOAuth'
import { fetchTikTokPostStatus, publishTikTokVideo, tiktokText, TIKTOK_FAIL_REASON_TEXT, type TikTokPostSettings } from './tiktokPublish'
import { REEL_VIDEOS, recordReel } from '@/lib/reels/reelLibrary'
import { reelJobId, startReelJob, voiceTextTag, type ReelJobView } from '@/lib/reels/reelJobs'
import { jobIdFor, listAwaitingApproval, resolveApprovalJob } from './automation/jobs'
import { provinceOf } from './automation/types'
import { buildReelCaption } from './reelPublish'
import { buildPublicArticleUrl } from './articleUrl'
import { withSocialUtm } from './utm'
import { testModeAccountProblem, TEST_ENV_TEXT } from './testEnvironment'

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

export interface TikTokAccountOption {
  accountId: string
  displayName: string
  selectable: boolean
  reason: string | null
}

async function loadNews(newsId: string): Promise<Record<string, unknown> | null> {
  const snap = await getAdminFirestore().collection(Collections.NEWS).doc(newsId).get()
  return snap.exists ? (snap.data() as Record<string, unknown>) : null
}

async function loadSavedReel(newsId: string): Promise<{ url: string; seconds: number | null } | null> {
  const snap = await getAdminFirestore().collection(REEL_VIDEOS).doc(newsId).get()
  if (!snap.exists) return null
  const d = snap.data() as Record<string, unknown>
  const url = str(d.url)
  if (!url) return null
  return { url, seconds: typeof d.seconds === 'number' && d.seconds > 0 ? d.seconds : null }
}

/** Why this account can't take this story (null = it can). */
function accountProblem(actor: SocialActor, a: SocialAccount, news: Record<string, unknown>): string | null {
  if (a.platform !== 'tiktok') return 'TikTok hesabı değil'
  if (!canPublishToAccount(actor, a.ownership)) return 'Bu hesaba paylaşım yetkiniz yok'
  if (a.status !== 'active') return a.status === 'needs_reauth' ? 'Hesap yeniden bağlanmalı' : a.status === 'paused' ? 'Hesap duraklatılmış' : 'Hesap kullanılamıyor'
  if (ownershipKind(a.ownership) === 'province') {
    const city = provinceOf(str(news.citySlug))
    if (!city) return 'Haberin ili belli değil; il hesabına paylaşılamaz'
    if (city !== a.ownership.citySlug) return 'Haber bu hesabın ilinde değil'
  }
  return null
}

export async function tiktokAccountsFor(actor: SocialActor, newsId: string): Promise<{ ok: true; accounts: TikTokAccountOption[]; hasVideo: boolean; video: { url: string; seconds: number | null } | null } | { ok: false; status: number; code: string }> {
  const news = await loadNews(newsId)
  if (!news) return { ok: false, status: 404, code: 'news_not_found' }
  if (str(news.status) !== 'published') return { ok: false, status: 409, code: 'news_not_published' }
  const [accounts, reel] = await Promise.all([listAccountsForActor(actor), loadSavedReel(newsId)])
  return {
    ok: true,
    hasVideo: !!reel,
    video: reel,
    accounts: accounts
      .filter((a) => a.platform === 'tiktok')
      .map((a) => {
        const reason = accountProblem(actor, a, news)
        return { accountId: a.id, displayName: a.displayName, selectable: !reason, reason }
      }),
  }
}

async function tiktokTarget(actor: SocialActor, accountId: string): Promise<{ ok: true; account: SocialAccount; target: TikTokPublishTarget } | { ok: false; status: number; code: string; error: string }> {
  if (!isWellFormedAccountId(accountId)) return { ok: false, status: 400, code: 'invalid_account_id', error: 'Hesap geçersiz' }
  const loaded = await loadSocialAccount(accountId)
  if (loaded.state !== 'ok' || loaded.account.platform !== 'tiktok') return { ok: false, status: 404, code: 'not_found', error: 'TikTok hesabı bulunamadı' }
  if (!canPublishToAccount(actor, loaded.account.ownership)) return { ok: false, status: 403, code: 'forbidden', error: 'Bu hesaba paylaşım yetkiniz yok' }
  const r = await resolvePublishTarget(accountId, { expectedPlatform: 'tiktok' })
  if (!r.ok) return { ok: false, status: 409, code: r.code, error: r.message }
  return { ok: true, account: loaded.account, target: r.target as TikTokPublishTarget }
}

/** Build (or reuse) the story's NaHaber reel and make sure the reel library lists it. */
export async function buildAndRecordReel(newsId: string, uid: string, voiceText: string | null = null): Promise<{ result: unknown }> {
  const { buildReelForNews } = await import('@/lib/reels/reelService')
  const b = await buildReelForNews(newsId, { by: uid, ...(voiceText ? { voiceText } : {}) })
  // A reused render may not be in the library yet (the dialog reads the library).
  if (!(await loadSavedReel(newsId))) {
    const d = (await loadNews(newsId)) ?? {}
    const seconds = typeof (b as { seconds?: unknown }).seconds === 'number' ? ((b as { seconds?: number }).seconds ?? null) : null
    await recordReel({ newsId, slug: str(d.slug) || null, headline: str(d.title), url: b.url, coverUrl: b.coverUrl ?? null, seconds, persona: null, style: null, media: str((b as { media?: unknown }).media) || null, by: uid })
  }
  return { result: { prepared: true, url: b.url, coverUrl: b.coverUrl ?? null, reused: b.reused } }
}

/**
 * «Video oluştur» in the TikTok dialog: build (or reuse) the story's NaHaber reel in the
 * background (same build job id as the Meta reels flow, so both share one render) and make
 * sure it is in the reel library the dialog reads. Only for an editor who has at least one
 * TikTok account that may take this story — nothing is posted here.
 */
export async function tiktokPrepareVideo(actor: SocialActor, newsId: string, voiceText: string | null = null): Promise<{ ok: true; job: ReelJobView } | { ok: false; status: number; code: string; error: string }> {
  const r = await tiktokAccountsFor(actor, newsId)
  if (!r.ok) return { ok: false, status: r.status, code: r.code, error: r.code === 'news_not_published' ? 'Haber yayında değil' : 'Haber bulunamadı' }
  if (!r.accounts.some((a) => a.selectable)) return { ok: false, status: 404, code: 'not_found', error: 'Bu haber için kullanılabilir TikTok hesabı yok' }
  const uid = actor.uid
  const job = await startReelJob({
    jobId: reelJobId(['build', newsId, ...voiceTextTag(voiceText)]),
    kind: 'build',
    newsId,
    by: uid,
    run: () => buildAndRecordReel(newsId, uid, voiceText),
    remote: { handler: 'reels.buildAndRecord', args: { newsId, uid, ...(voiceText ? { voiceText } : {}) } },
  })
  return { ok: true, job }
}

/** Live creator info for the dialog. Shown fresh every time the dialog opens (TikTok guideline). */
export async function tiktokCreatorInfoFor(actor: SocialActor, accountId: string): Promise<{ ok: true; info: TikTokCreatorInfo } | { ok: false; status: number; code: string; error: string }> {
  const t = await tiktokTarget(actor, accountId)
  if (!t.ok) return t
  const ci = await queryTikTokCreatorInfo(t.target.accessToken)
  if (!ci.ok) {
    if (ci.code === 'access_token_invalid') {
      await markTokenRejected(accountId, { by: actor.uid, now: Date.now(), source: 'creator_info:tiktok', code: 401, subcode: null }).catch(() => undefined)
    }
    return { ok: false, status: 409, code: ci.code, error: tiktokText(ci.code, 'TikTok hesap bilgisi alınamadı') }
  }
  return { ok: true, info: ci.info }
}

/** Default caption for the dialog (editable there): the reel caption, TikTok length. */
export async function tiktokDefaultTitle(newsId: string, accountId: string): Promise<string> {
  const d = await loadNews(newsId)
  if (!d) return ''
  const articleUrl = withSocialUtm(buildPublicArticleUrl(newsId, d), { platform: 'tiktok', format: 'reel', accountId }) ?? null
  return buildReelCaption(d, articleUrl)
}

/** Parse the dialog's settings. Nothing is defaulted: missing / wrong types → null. */
export function parseTikTokSettings(raw: unknown): TikTokPostSettings | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const bool = (v: unknown) => v === true
  const mode = r.mode === 'inbox' ? 'inbox' : r.mode === 'direct' ? 'direct' : null
  if (!mode) return null
  const privacyLevel = isTikTokPrivacyLevel(r.privacyLevel) ? r.privacyLevel : null
  if (typeof r.title !== 'string') return null
  return {
    mode,
    privacyLevel,
    allowComment: bool(r.allowComment),
    allowDuet: bool(r.allowDuet),
    allowStitch: bool(r.allowStitch),
    commercial: bool(r.commercial),
    yourBrand: bool(r.yourBrand),
    brandedContent: bool(r.brandedContent),
    aiGenerated: bool(r.aiGenerated),
    title: r.title,
    consent: bool(r.consent),
  }
}

export interface TikTokPublishResponse {
  success: boolean
  code: string
  ledgerStatus: string
  error?: string
  publishId?: string
  tiktokStatus?: string | null
}

export async function publishTikTokForNews(
  actor: SocialActor,
  input: { newsId: string; accountId: string; settings: TikTokPostSettings; force?: boolean },
): Promise<TikTokPublishResponse> {
  const news = await loadNews(input.newsId)
  if (!news || str(news.status) !== 'published') return { success: false, code: 'news_not_published', ledgerStatus: 'not_claimed', error: 'Haber yayında değil' }
  const loaded = await loadSocialAccount(input.accountId)
  if (loaded.state !== 'ok') return { success: false, code: 'not_found', ledgerStatus: 'not_claimed', error: 'TikTok hesabı bulunamadı' }
  const problem = accountProblem(actor, loaded.account, news)
  if (problem) return { success: false, code: 'not_allowed', ledgerStatus: 'not_claimed', error: problem }
  // Test (sandbox / preview) ortamı: yalnız SOCIAL_TEST_ALLOWED_ACCOUNT_IDS içindeki hesaba yayın (Meta yolu ile aynı kapı).
  const testProblem = testModeAccountProblem(input.accountId)
  if (testProblem) {
    return {
      success: false,
      code: testProblem,
      ledgerStatus: 'not_claimed',
      error: testProblem === 'test_env_target_not_allowed' ? TEST_ENV_TEXT.targetNotAllowed : TEST_ENV_TEXT.misconfigured,
    }
  }
  const reel = await loadSavedReel(input.newsId)
  if (!reel) return { success: false, code: 'no_video', ledgerStatus: 'not_claimed', error: 'Bu haberin kayıtlı videosu yok; önce Reels stüdyosunda video oluşturun' }
  if (!input.settings.consent) return { success: false, code: 'no_consent', ledgerStatus: 'not_claimed', error: 'TikTok müzik kullanım onayı işaretlenmedi' }

  const now = Date.now()
  const claim = await claimPublish({
    newsId: input.newsId,
    accountId: input.accountId,
    platform: 'tiktok',
    format: 'reel',
    force: input.force === true,
    actorUid: actor.uid,
    trigger: 'tiktok_dialog',
    now,
  })
  if (!claim.ok) {
    if (claim.code === 'already_published') {
      await resolveApprovalJob(jobIdFor(input.newsId, input.accountId, 'reel'), { status: 'published', externalPostId: claim.externalPostId ?? null, code: 'already_published' }, Date.now()).catch(() => false)
    }
    return { success: false, code: claim.code, ledgerStatus: 'not_claimed', error: CLAIM_TEXT[claim.code], ...(claim.externalPostId ? { publishId: claim.externalPostId } : {}) }
  }

  const resolved = await resolvePublishTarget(input.accountId, { expectedPlatform: 'tiktok', now: Date.now() })
  if (!resolved.ok) {
    await finishPublish({ recordId: claim.recordId, attemptId: claim.attemptId, status: 'failed', externalPostId: null, errorCode: resolved.code, actorUid: actor.uid, now: Date.now() })
    return { success: false, code: resolved.code, ledgerStatus: 'failed', error: resolved.message }
  }

  let result: Awaited<ReturnType<typeof publishTikTokVideo>> | null = null
  let threw = false
  try {
    // Short poll only (Cloudflare 100 s limit); the dialog keeps polling ?publishId=.
    result = await publishTikTokVideo({ newsId: input.newsId, videoUrl: reel.url, seconds: reel.seconds, settings: input.settings }, resolved.target as TikTokPublishTarget, { pollTimes: 4, pollMs: 5000 })
  } catch {
    threw = true
  }
  const outcome = classifyOutcome(result, threw)
  const publishId = outcome.status === 'succeeded' ? (result?.platformId ?? null) : null
  await finishPublish({
    recordId: claim.recordId,
    attemptId: claim.attemptId,
    status: outcome.status,
    externalPostId: publishId,
    errorCode: outcome.status === 'succeeded' ? null : outcome.code,
    actorUid: actor.uid,
    now: Date.now(),
  }).catch(() => false)
  await writeSocialAudit({
    actorId: actor.uid,
    action: 'social.publish.share',
    entityType: 'news',
    entityId: input.newsId,
    meta: {
      platform: 'tiktok',
      accountId: input.accountId,
      mode: input.settings.mode,
      privacy: input.settings.privacyLevel,
      commercial: input.settings.commercial,
      result: outcome.status,
      tiktokStatus: result?.tiktokStatus ?? null,
    },
  })
  if (outcome.status === 'succeeded') {
    // TIKTOK-AUTO-1: an automation job waiting for this approval is now done.
    await resolveApprovalJob(jobIdFor(input.newsId, input.accountId, 'reel'), { status: 'published', externalPostId: publishId, code: 'approved' }, Date.now()).catch(() => false)
  }
  return {
    success: outcome.status === 'succeeded',
    code: outcome.code,
    ledgerStatus: outcome.status,
    ...(publishId ? { publishId, tiktokStatus: result?.tiktokStatus ?? null } : {}),
    ...(outcome.status === 'succeeded' ? {} : { error: outcome.status === 'uncertain' ? UNCERTAIN_TEXT : (result?.error ?? 'TikTok paylaşımı başarısız') }),
  }
}

export async function tiktokPostStatusFor(
  actor: SocialActor,
  accountId: string,
  publishId: string,
): Promise<{ ok: true; status: string | null; text: string; postIds: string[] } | { ok: false; status: number; code: string; error: string }> {
  if (!/^[0-9A-Za-z_.~-]{4,64}$/.test(publishId)) return { ok: false, status: 400, code: 'invalid_publish_id', error: 'Geçersiz paylaşım kimliği' }
  const t = await tiktokTarget(actor, accountId)
  if (!t.ok) return t
  const st = await fetchTikTokPostStatus(t.target.accessToken, publishId)
  if ('error' in st) return { ok: false, status: 502, code: st.error, error: tiktokText(st.error, 'TikTok durumu alınamadı') }
  const text =
    st.status === 'PUBLISH_COMPLETE'
      ? 'TikTok’ta yayımlandı'
      : st.status === 'SEND_TO_USER_INBOX'
        ? 'TikTok gelen kutusuna taslak olarak gönderildi; hesap sahibi TikTok uygulamasından tamamlamalı'
        : st.status === 'FAILED'
          ? (st.failReason && TIKTOK_FAIL_REASON_TEXT[st.failReason]) || 'TikTok videoyu işleyemedi'
          : 'TikTok videoyu işliyor; profilde görünmesi birkaç dakika sürebilir'
  return { ok: true, status: st.status, text, postIds: st.postIds }
}

// ── TIKTOK-AUTO-1: «TikTok onayı bekliyor» ─────────────────────────────────────

export interface TikTokApprovalItem {
  jobId: string
  newsId: string
  newsTitle: string
  accountId: string
  accountName: string
  createdAt: number
  hasVideo: boolean
}

/** Approval jobs the editor may post (publish permission on the account, story still live). */
export async function tiktokApprovalQueue(actor: SocialActor): Promise<TikTokApprovalItem[]> {
  const jobs = await listAwaitingApproval('tiktok')
  if (jobs.length === 0) return []
  const accounts = new Map((await listAccountsForActor(actor)).filter((a) => a.platform === 'tiktok' && canPublishToAccount(actor, a.ownership)).map((a) => [a.id, a]))
  const out: TikTokApprovalItem[] = []
  for (const j of jobs.slice(0, 30)) {
    const a = accounts.get(j.accountId)
    if (!a) continue
    const [news, reel] = await Promise.all([loadNews(j.newsId), loadSavedReel(j.newsId)])
    if (!news || str(news.status) !== 'published') {
      await resolveApprovalJob(j.id, { status: 'cancelled', code: 'news_unpublished', message: 'Haber artık yayında değil' }, Date.now()).catch(() => false)
      continue
    }
    out.push({ jobId: j.id, newsId: j.newsId, newsTitle: str(news.title) || j.newsTitle, accountId: a.id, accountName: a.username ? `${a.displayName} (@${a.username})` : a.displayName, createdAt: j.createdAt, hasVideo: !!reel })
  }
  return out
}

/** «Atla»: the editor decided not to post this story to TikTok. */
export async function dismissTikTokApproval(actor: SocialActor, jobId: string): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const item = (await listAwaitingApproval('tiktok')).find((j) => j.id === jobId)
  if (!item) return { ok: false, status: 404, error: 'Onay bekleyen iş bulunamadı' }
  const loaded = await loadSocialAccount(item.accountId)
  if (loaded.state !== 'ok' || !canPublishToAccount(actor, loaded.account.ownership)) return { ok: false, status: 403, error: 'Bu hesap için yetkiniz yok' }
  await resolveApprovalJob(jobId, { status: 'cancelled', code: 'dismissed', message: 'Editör TikTok paylaşımını atladı' }, Date.now())
  await writeSocialAudit({ actorId: actor.uid, action: 'social.automation.approval_dismissed', entityType: 'socialAutomationJob', entityId: jobId, meta: { newsId: item.newsId, accountId: item.accountId } }).catch(() => undefined)
  return { ok: true }
}
