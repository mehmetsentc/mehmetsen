/**
 * Meta compliance callbacks — persistence and effects (server only).
 *
 * Every verified callback is recorded in `socialComplianceRequests/{key}`
 * (key = sha256(provider|event|userId|issued_at): a repeated or replayed
 * delivery of the same request finds the same record and changes nothing
 * twice; a new request of the same user later is a new record).
 * Providers whose protocol is not confirmed (model.enforcedProviders) are
 * recorded and matched only — no automatic change. The platform user id is
 * stored only as a sha256 hash; the confirmation code only as a hash.
 *
 * Effects on matched accounts (exact match, OAuth connections only — see
 * model.ts): the same as «Bağlantıyı kaldır» — encrypted token deleted, profile
 * fields cleared, status `disabled`, automation rules switched off, queued jobs
 * cancelled. The publish ledger and audit log are kept (DATA_RETENTION_POLICY_DRAFT).
 * Erasing the remaining records is NOT automatic in this phase: the record
 * stays `connection_revoked` until a person completes it — the status page
 * never claims a deletion that did not happen.
 */
import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import type { DocumentReference } from 'firebase-admin/firestore'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { writeSocialAudit } from '../accounts/audit'
import {
  COMPLIANCE_STATUS_TEXT,
  PROVIDER_SPECS,
  complianceKey,
  confirmationCodeFrom,
  enforcedCallbacks,
  isEnforced,
  type ComplianceEvent,
  type ComplianceProvider,
  type ComplianceStatus,
} from './model'

export const COMPLIANCE_ACTOR = 'system:meta-compliance'

export const sha256Hex = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex')

function col() {
  return getAdminFirestore().collection(Collections.SOCIAL_COMPLIANCE_REQUESTS)
}

export interface ComplianceRecord {
  provider: ComplianceProvider
  event: ComplianceEvent
  userIdHash: string
  confirmationCodeHash: string
  status: ComplianceStatus
  /** null until matching ran; then the accounts this request covers. */
  matchedAccountIds: string[] | null
  revokedAccountIds?: string[]
  /** true when every effect allowed for this provider ran; false → retried. */
  processed?: boolean
  /** false when the provider's protocol is unconfirmed: record + match only. */
  enforced?: boolean
  /** data-deletion only: erasure of remaining records (never automatic yet). */
  erasureState?: 'pending' | 'completed' | null
  attempts?: number
  lastError?: string | null
  deliveries: number
  receivedAt: number
  updatedAt: number
  issuedAt: number | null
  /** Which secret verified it (IG/Threads protocol undocumented — evidence for K35). */
  signedWith?: 'product' | 'meta_app'
}

/** Account ids that an app-scoped user id of this provider really authorized. */
export async function findMatchingAccounts(provider: ComplianceProvider, userId: string): Promise<string[]> {
  const db = getAdminFirestore()
  const ids = new Set<string>()
  for (const t of PROVIDER_SPECS[provider].targets) {
    for (const field of t.idFields) {
      const snap = await db
        .collection(Collections.SOCIAL_ACCOUNTS)
        .where(field, '==', userId)
        .limit(50)
        .get()
      for (const d of snap.docs) {
        const a = d.data() as { platform?: unknown; connectionMethod?: unknown }
        // Filter in code (no composite index needed); legacy never matches.
        if (a.platform === t.platform && a.connectionMethod === t.connectionMethod) ids.add(d.id)
      }
    }
  }
  return [...ids].sort()
}

/** Platform-initiated revoke of one account (mirrors disconnectAccountForActor). */
export async function revokeAccountForPlatform(accountId: string, provider: ComplianceProvider, now: number): Promise<{ rulesDisabled: number; jobsCancelled: number } | null> {
  const db = getAdminFirestore()
  const accRef = db.collection(Collections.SOCIAL_ACCOUNTS).doc(accountId)
  const secRef = db.collection(Collections.SOCIAL_ACCOUNT_SECRETS).doc(accountId)
  const done = await db.runTransaction(async (tx) => {
    const snap = await tx.get(accRef)
    if (!snap.exists) return false
    const a = snap.data() as { connectionMethod?: string }
    if (!a.connectionMethod || a.connectionMethod === 'legacy') return false
    tx.delete(secRef)
    tx.update(accRef, {
      status: 'disabled',
      statusReason: 'Hesap sahibi NaHaber erişimini platformda kaldırdı — yeniden kullanmak için platform girişiyle bağlayın',
      displayName: 'Bağlantısı kaldırılmış hesap',
      username: null,
      grantedPermissions: null,
      permissionsVerifiedAt: null,
      tokenExpiresAt: null,
      tokenExpiryVerified: false,
      tokenWarning: null,
      disconnectedAt: now,
      platformRevokedAt: now,
      updatedAt: now,
      updatedBy: COMPLIANCE_ACTOR,
    })
    return true
  })
  if (!done) return null
  const [{ listRules, setRuleEnabled }, { cancelQueuedForAccount }] = await Promise.all([
    import('../automation/ruleStore'),
    import('../automation/jobs'),
  ])
  const rules = (await listRules()).filter((r) => r.accountId === accountId && r.enabled)
  for (const r of rules) await setRuleEnabled(r.id, false, COMPLIANCE_ACTOR, now).catch(() => undefined)
  const jobsCancelled = await cancelQueuedForAccount(accountId, 'platform_deauthorized', now).catch(() => 0)
  await writeSocialAudit({
    actorId: COMPLIANCE_ACTOR,
    actorType: 'SYSTEM',
    action: 'social.account.platform_revoke',
    entityType: 'socialAccount',
    entityId: accountId,
    meta: { provider, rulesDisabled: rules.length, jobsCancelled },
  })
  return { rulesDisabled: rules.length, jobsCancelled }
}

export interface HandleResult {
  status: ComplianceStatus
  /** Plain code — returned to Meta once per request; only the hash is stored. */
  confirmationCode: string
  duplicate: boolean
  matched: number
}

function finalStatus(matched: string[], revoked: string[], enforced: boolean, failed: boolean): ComplianceStatus {
  if (matched.length === 0) return 'no_matching_account'
  if (!enforced || failed) return 'pending_review'
  return revoked.length > 0 ? 'connection_revoked' : 'pending_review'
}

/**
 * Apply (or resume) the effects of one recorded request. Safe to run again:
 * accounts already revoked are skipped, a failed revoke leaves processed=false
 * so a repeated delivery or retryPendingComplianceRequests() continues it.
 */
async function processRecord(
  ref: DocumentReference,
  key: string,
  rec: ComplianceRecord,
  userId: string | null,
  enforced: boolean,
  now: number,
): Promise<ComplianceRecord> {
  let matched = rec.matchedAccountIds
  if (matched == null) {
    if (userId == null) return rec // cannot re-match without the raw id: stays for manual review
    matched = await findMatchingAccounts(rec.provider, userId)
    await ref.update({ matchedAccountIds: matched, updatedAt: Date.now() })
  }
  const revoked = new Set(rec.revokedAccountIds ?? [])
  let failed = false
  let lastError: string | null = null
  // Faz 02: scope each matched account to its workspace. An account whose
  // workspace can't be verified is still revoked (exact id match) but flagged for review.
  const { accountWorkspaceById, partitionForCompliance } = await import('../workspace/complianceScope')
  const workspaceOf = new Map<string, Awaited<ReturnType<typeof accountWorkspaceById>>>()
  for (const id of matched) workspaceOf.set(id, await accountWorkspaceById(id).catch(() => null))
  const scope = partitionForCompliance(matched, workspaceOf)
  const reviewIds = scope.review.filter((id) => !revoked.has(id))
  if (enforced) {
    for (const id of matched) {
      if (revoked.has(id)) continue
      if (!scope.act.includes(id)) continue
      try {
        await revokeAccountForPlatform(id, rec.provider, now)
        revoked.add(id) // null result (legacy / gone) also counts as handled: nothing to revoke
      } catch (e) {
        failed = true
        lastError = e instanceof Error ? e.message.slice(0, 200) : 'revoke_failed'
      }
    }
  }
  const revokedIds = [...revoked].sort()
  const status = finalStatus(matched, revokedIds, enforced, failed)
  const patch: Partial<ComplianceRecord> = {
    status,
    matchedAccountIds: matched,
    revokedAccountIds: revokedIds,
    processed: !failed,
    enforced,
    attempts: (rec.attempts ?? 0) + 1,
    lastError,
    updatedAt: Date.now(),
  }
  ;(patch as Record<string, unknown>).matchedWorkspaceIds = scope.workspaces
  ;(patch as Record<string, unknown>).reviewAccountIds = reviewIds
  await ref.update(patch)
  await writeSocialAudit({
    actorId: COMPLIANCE_ACTOR,
    actorType: 'SYSTEM',
    action: 'social.compliance.callback',
    entityType: 'socialAccount',
    entityId: key,
    meta: { provider: rec.provider, event: rec.event, status, matched: matched.length, revoked: revokedIds.length, enforced, failed },
  })
  return { ...rec, ...patch } as ComplianceRecord
}

/**
 * Record a verified callback and apply its effects once per platform request
 * (key includes issued_at — see complianceKey). A repeated delivery of the same
 * request does not repeat finished effects; it resumes unfinished ones. A
 * duplicate gets a fresh confirmation code that is added to the record (codes
 * are stored hashed, so the first one cannot be returned again).
 */
export async function handleVerifiedCallback(
  provider: ComplianceProvider,
  event: ComplianceEvent,
  userId: string,
  issuedAt: number | null,
  now = Date.now(),
  signedWith: 'product' | 'meta_app' = 'product',
): Promise<HandleResult> {
  const key = complianceKey(sha256Hex, provider, event, userId, issuedAt)
  const ref = col().doc(key)
  const code = confirmationCodeFrom(randomBytes(20))
  const codeHash = sha256Hex(code)
  const enforced = isEnforced(provider, event)

  const existing = await getAdminFirestore().runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (snap.exists) {
      const cur = snap.data() as ComplianceRecord & { extraCodeHashes?: string[] }
      tx.update(ref, {
        deliveries: (cur.deliveries ?? 1) + 1,
        updatedAt: now,
        extraCodeHashes: [...(cur.extraCodeHashes ?? []), codeHash].slice(-20),
      })
      return cur
    }
    const rec: ComplianceRecord = {
      provider,
      event,
      userIdHash: sha256Hex(`${provider}|${userId}`),
      confirmationCodeHash: codeHash,
      status: 'received',
      matchedAccountIds: null,
      revokedAccountIds: [],
      processed: false,
      enforced,
      erasureState: event === 'data-deletion' ? 'pending' : null,
      attempts: 0,
      lastError: null,
      deliveries: 1,
      receivedAt: now,
      updatedAt: now,
      issuedAt,
      signedWith,
    }
    tx.create(ref, rec)
    return null
  })

  if (existing) {
    if (existing.processed === true) {
      return { status: existing.status, confirmationCode: code, duplicate: true, matched: existing.matchedAccountIds?.length ?? 0 }
    }
    const done = await processRecord(ref, key, existing, userId, enforced, now)
    return { status: done.status, confirmationCode: code, duplicate: true, matched: done.matchedAccountIds?.length ?? 0 }
  }

  const fresh = (await ref.get()).data() as ComplianceRecord
  const done = await processRecord(ref, key, fresh, userId, enforced, now)
  return { status: done.status, confirmationCode: code, duplicate: false, matched: done.matchedAccountIds?.length ?? 0 }
}

/**
 * Resume requests whose effects did not finish (e.g. a Firestore error during a
 * revoke). Uses the stored matchedAccountIds — the raw user id is never stored.
 */
export async function retryPendingComplianceRequests(limit = 20, now = Date.now()): Promise<{ scanned: number; resumed: number }> {
  const snap = await col().where('processed', '==', false).limit(limit).get()
  const enforcedSet = enforcedCallbacks()
  let resumed = 0
  for (const d of snap.docs) {
    const rec = d.data() as ComplianceRecord
    if (rec.matchedAccountIds == null) continue
    if (!enforcedSet.has(`${rec.provider}:${rec.event}`)) continue
    await processRecord(col().doc(d.id), d.id, rec, null, true, now).catch(() => undefined)
    resumed++
  }
  return { scanned: snap.docs.length, resumed }
}

/** Status lookup for the public page: by confirmation code only, no account or user data. */
export async function lookupByConfirmationCode(code: string): Promise<{ status: ComplianceStatus; text: string; receivedAt: number; updatedAt: number; erasurePending: boolean } | null> {
  const h = sha256Hex(code)
  let snap = await col().where('confirmationCodeHash', '==', h).limit(1).get()
  if (snap.empty) snap = await col().where('extraCodeHashes', 'array-contains', h).limit(1).get()
  if (snap.empty) return null
  const r = snap.docs[0].data() as ComplianceRecord
  return {
    status: r.status,
    text: COMPLIANCE_STATUS_TEXT[r.status] ?? COMPLIANCE_STATUS_TEXT.received,
    receivedAt: r.receivedAt,
    updatedAt: r.updatedAt,
    erasurePending: r.erasureState === 'pending',
  }
}
