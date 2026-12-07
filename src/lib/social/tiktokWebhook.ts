/**
 * TikTok webhook event handling (server only). Signature + parsing live in
 * tiktokWebhookAuth.ts; this module applies a VERIFIED event:
 *
 *   authorization.removed           → account `needs_reauth`, stored refresh token deleted
 *                                     (TikTok has already revoked it), audit entry
 *   post.publish.complete /
 *   post.publish.inbox_delivered /
 *   post.publish.publicly_available /
 *   post.publish.no_longer_publicly_available
 *                                   → TikTok status written on the publish record
 *                                     (`tiktokStatus`), never changes a success into anything else
 *   post.publish.failed             → a `succeeded` record (publish_id accepted by TikTok)
 *                                     turns `failed` with TikTok's reason; engagement row removed
 *   anything else (video.* Share Kit, portability …) → acknowledged, recorded, no effect
 *
 * A publish record is only touched when its publish_id AND its account
 * (tiktok_<user_openid>) both match the event — an event can never move a
 * record of another account. Deliveries are «at least once»: a processed body
 * (sha-256 key) is skipped, and every effect is itself idempotent.
 *
 * Nothing from the payload except short ids / codes is stored or logged.
 */
import 'server-only'
import { createHash } from 'node:crypto'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { accountIdFor, isValidExternalId } from './accounts/types'
import { writeSocialAudit } from './accounts/audit'
import { ENGAGEMENT_QUEUE } from './engagement/collections'
import { contentId, contentReason, TIKTOK_DEAUTH_REASON_TEXT, type TikTokWebhookEvent } from './tiktokWebhookAuth'
import { socialLog } from './safeLog'

const EVENT_TTL_MS = 4 * 24 * 3600 * 1000
const HISTORY_LIMIT = 10
const WEBHOOK_ACTOR = 'system:tiktok_webhook'

export const TIKTOK_POST_EVENTS = [
  'post.publish.complete',
  'post.publish.inbox_delivered',
  'post.publish.publicly_available',
  'post.publish.no_longer_publicly_available',
  'post.publish.failed',
] as const

export type TikTokWebhookOutcome =
  | 'duplicate'
  | 'account_needs_reauth'
  | 'account_unknown'
  | 'post_updated'
  | 'post_failed'
  | 'post_unknown'
  | 'ignored'

export function webhookEventKey(rawBody: string): string {
  return `tiktok_${createHash('sha256').update(rawBody, 'utf8').digest('hex').slice(0, 48)}`
}

function tiktokAccountId(openId: string | null): string | null {
  if (!openId || !isValidExternalId(openId)) return null
  return accountIdFor('tiktok', openId)
}

async function onAuthorizationRemoved(ev: TikTokWebhookEvent, now: number): Promise<TikTokWebhookOutcome> {
  const accountId = tiktokAccountId(ev.openId)
  if (!accountId) return 'account_unknown'
  const db = getAdminFirestore()
  const accRef = db.collection(Collections.SOCIAL_ACCOUNTS).doc(accountId)
  const secRef = db.collection(Collections.SOCIAL_ACCOUNT_SECRETS).doc(accountId)
  const reason = contentReason(ev.content)
  const reasonText = (reason && TIKTOK_DEAUTH_REASON_TEXT[reason]) || TIKTOK_DEAUTH_REASON_TEXT['0']
  const before = await db.runTransaction(async (tx) => {
    const snap = await tx.get(accRef)
    if (!snap.exists) return null
    const d = snap.data() as { status?: string; platform?: string }
    if (d.platform !== 'tiktok') return null
    tx.delete(secRef)
    // A connection the editor already removed stays `disabled`.
    if (d.status !== 'disabled') {
      tx.update(accRef, {
        status: 'needs_reauth',
        statusReason: `${reasonText} — yeniden bağlamak için TikTok girişini kullanın`,
        tokenWarning: null,
        updatedAt: now,
        updatedBy: WEBHOOK_ACTOR,
      })
    }
    return d.status ?? null
  })
  if (before === null) return 'account_unknown'
  await writeSocialAudit({
    actorId: WEBHOOK_ACTOR,
    actorType: 'SYSTEM',
    action: 'social.webhook.tiktok',
    entityType: 'socialAccount',
    entityId: accountId,
    before: { status: before },
    after: { status: before === 'disabled' ? 'disabled' : 'needs_reauth' },
    meta: { event: ev.event, reason },
  })
  return 'account_needs_reauth'
}

async function onPostEvent(ev: TikTokWebhookEvent, now: number): Promise<TikTokWebhookOutcome> {
  const publishId = contentId(ev.content, 'publish_id')
  const accountId = tiktokAccountId(ev.openId)
  if (!publishId || !accountId) return 'post_unknown'
  const db = getAdminFirestore()
  const col = db.collection(Collections.SOCIAL_PUBLISH_RECORDS)
  const snap = await col.where('externalPostId', '==', publishId).limit(5).get()
  const doc = snap.docs.find((d) => {
    const r = d.data() as { platform?: string; accountId?: string }
    return r.platform === 'tiktok' && r.accountId === accountId
  })
  if (!doc) return 'post_unknown'
  const reason = contentReason(ev.content)
  const postId = contentId(ev.content, 'post_id')
  const failed = ev.event === 'post.publish.failed'
  const changed = await db.runTransaction(async (tx) => {
    const cur = await tx.get(doc.ref)
    if (!cur.exists) return null
    const d = cur.data() as { status?: string; externalPostId?: string; attemptId?: string; history?: unknown[]; tiktokStatus?: { at?: number } }
    if (d.externalPostId !== publishId) return null
    // Out-of-order delivery: an older event never overwrites a newer status.
    const at = ev.createTime ? ev.createTime * 1000 : now
    if (d.tiktokStatus?.at && d.tiktokStatus.at > at) return 'stale' as const
    const update: Record<string, unknown> = {
      tiktokStatus: { event: ev.event, reason, postId, at, receivedAt: now },
      ...(postId ? { tiktokPostId: postId } : {}),
    }
    let turnedFailed = false
    if (failed && d.status === 'succeeded') {
      turnedFailed = true
      update.status = 'failed'
      update.errorCode = reason ? `tiktok_${reason}`.slice(0, 80) : 'tiktok_publish_failed'
      update.updatedAt = now
      update.updatedBy = WEBHOOK_ACTOR
      update.history = [
        ...(Array.isArray(d.history) ? d.history : []),
        { attemptId: d.attemptId ?? null, status: 'failed', at: now, by: WEBHOOK_ACTOR, externalPostId: publishId, errorCode: update.errorCode },
      ].slice(-HISTORY_LIMIT)
      tx.delete(db.collection(ENGAGEMENT_QUEUE).doc(doc.id))
    }
    tx.update(doc.ref, update)
    return turnedFailed ? ('failed' as const) : ('updated' as const)
  })
  if (changed === 'failed') {
    await writeSocialAudit({
      actorId: WEBHOOK_ACTOR,
      actorType: 'SYSTEM',
      action: 'social.webhook.tiktok',
      entityType: 'socialAccount',
      entityId: accountId,
      before: { status: 'succeeded' },
      after: { status: 'failed' },
      meta: { event: ev.event, reason, record: doc.id },
    })
    return 'post_failed'
  }
  return changed ? 'post_updated' : 'post_unknown'
}

/**
 * Apply one verified event. Throws only on storage errors (→ the route answers
 * 500 and TikTok retries; the work is idempotent).
 */
export async function handleTikTokWebhookEvent(ev: TikTokWebhookEvent, rawBody: string, now = Date.now()): Promise<TikTokWebhookOutcome> {
  const db = getAdminFirestore()
  const markRef = db.collection(Collections.SOCIAL_WEBHOOK_EVENTS).doc(webhookEventKey(rawBody))
  if ((await markRef.get()).exists) return 'duplicate'

  let outcome: TikTokWebhookOutcome
  if (ev.event === 'authorization.removed') outcome = await onAuthorizationRemoved(ev, now)
  else if ((TIKTOK_POST_EVENTS as readonly string[]).includes(ev.event)) outcome = await onPostEvent(ev, now)
  else outcome = 'ignored'

  await markRef.set({ platform: 'tiktok', event: ev.event, outcome, receivedAt: now, expiresAt: new Date(now + EVENT_TTL_MS) })
  socialLog('log', 'tiktok', 'webhook', { event: ev.event, outcome })
  return outcome
}
