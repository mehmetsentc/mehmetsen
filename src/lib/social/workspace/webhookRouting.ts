/**
 * Webhook tenant routing (Faz 02 §13).
 *
 *   1. The route verifies the platform signature FIRST (X-Hub-Signature-256 /
 *      TikTok signature). Nothing below runs for an unsigned body.
 *   2. The payload id (Page id, IG user id, TikTok open_id) is matched to the
 *      deterministic account id `${platform}_${externalId}` in the server-side
 *      connection inventory. The payload never names a workspace.
 *   3. The workspace comes from that account record (ownership). No account,
 *      or an account whose workspace can't be verified → nothing is written to
 *      any workspace; an id-only review entry is stored instead (no message
 *      text, no participant ids).
 *   4. Duplicate protection is unchanged (message id / body hash).
 *
 * App-scoped vs page-scoped ids: Meta sends Page id (`object: page`) and IG
 * professional account id (`object: instagram`) in `entry.id` — these are the
 * ids we store as `externalId`. App-scoped user ids (ASID) appear only in the
 * compliance callbacks and are matched there by hashed id, never here.
 */
import { Collections } from '@/lib/firebase/collections'
import { createHash } from 'node:crypto'
import type { Db } from './store'

export interface RouteInput {
  platform: string
  externalId: string
  /** Account loaded by deterministic id (null = not in inventory). */
  account: { id: string; ownership: Record<string, unknown> } | null
  resolveWorkspace: (account: { id: string; ownership: Record<string, unknown> }) => string | null
}

export type RouteResult = { ok: true; accountId: string; workspaceId: string } | { ok: false; reason: 'unknown_account' | 'workspace_unresolved' | 'invalid_id' }

export function routeWebhookEntry(input: RouteInput): RouteResult {
  if (!/^[A-Za-z0-9_.-]{1,80}$/.test(input.externalId)) return { ok: false, reason: 'invalid_id' }
  if (!input.account || input.account.id !== `${input.platform}_${input.externalId}`) return { ok: false, reason: 'unknown_account' }
  const ws = input.resolveWorkspace(input.account)
  if (!ws) return { ok: false, reason: 'workspace_unresolved' }
  return { ok: true, accountId: input.account.id, workspaceId: ws }
}

/** Id-only review record (no payload content). Doc id is hashed per account+day → bounded writes. */
export async function recordWebhookReview(
  db: Db,
  e: { provider: string; platform: string; accountId: string; reason: string; events: number },
  now = Date.now(),
): Promise<void> {
  const day = new Date(now).toISOString().slice(0, 10)
  const id = createHash('sha256').update(`${e.provider}|${e.accountId}|${e.reason}|${day}`).digest('hex').slice(0, 32)
  await db.collection(Collections.SOCIAL_WEBHOOK_REVIEW).doc(id).set(
    { provider: e.provider, platform: e.platform, accountId: e.accountId, reason: e.reason, day, lastSeenAt: now, events: e.events, state: 'pending_review' },
    { merge: true },
  )
}
