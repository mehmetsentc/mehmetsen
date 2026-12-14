/**
 * Meta compliance callbacks — persistence and effects (server only).
 *
 * Every verified callback is recorded in `socialComplianceRequests/{key}`
 * (key = sha256(provider|event|userId), so a repeated or replayed delivery
 * finds the same record and changes nothing twice). The platform user id is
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
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { writeSocialAudit } from '../accounts/audit'
import {
  COMPLIANCE_STATUS_TEXT,
  PROVIDER_SPECS,
  complianceKey,
  confirmationCodeFrom,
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
  matchedAccountIds: string[]
  deliveries: number
  receivedAt: number
  updatedAt: number
  issuedAt: number | null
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

/**
 * Record a verified callback and apply its effects once. A repeat for the same
 * provider+event+user returns the existing state (a NEW confirmation code is
 * issued only when the stored one cannot be returned — codes are kept hashed,
 * so a duplicate gets a fresh code that is added to the record).
 */
export async function handleVerifiedCallback(
  provider: ComplianceProvider,
  event: ComplianceEvent,
  userId: string,
  issuedAt: number | null,
  now = Date.now(),
): Promise<HandleResult> {
  const key = complianceKey(sha256Hex, provider, event, userId)
  const ref = col().doc(key)
  const code = confirmationCodeFrom(randomBytes(20))
  const codeHash = sha256Hex(code)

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
      matchedAccountIds: [],
      deliveries: 1,
      receivedAt: now,
      updatedAt: now,
      issuedAt,
    }
    tx.create(ref, rec)
    return null
  })
  if (existing) {
    // Second delivery: effects already applied (or still being applied by the first).
    return { status: existing.status, confirmationCode: code, duplicate: true, matched: existing.matchedAccountIds?.length ?? 0 }
  }

  const accountIds = await findMatchingAccounts(provider, userId)
  let revoked = 0
  for (const id of accountIds) {
    const r = await revokeAccountForPlatform(id, provider, now).catch(() => null)
    if (r) revoked++
  }
  const status: ComplianceStatus = accountIds.length === 0 ? 'no_matching_account' : revoked > 0 ? 'connection_revoked' : 'pending_review'
  await ref.update({ status, matchedAccountIds: accountIds, updatedAt: Date.now() })
  await writeSocialAudit({
    actorId: COMPLIANCE_ACTOR,
    actorType: 'SYSTEM',
    action: 'social.compliance.callback',
    entityType: 'socialAccount',
    entityId: key,
    meta: { provider, event, status, matched: accountIds.length, revoked },
  })
  return { status, confirmationCode: code, duplicate: false, matched: accountIds.length }
}

/** Status lookup for the public page: by confirmation code only, no account or user data. */
export async function lookupByConfirmationCode(code: string): Promise<{ status: ComplianceStatus; text: string; receivedAt: number; updatedAt: number } | null> {
  const h = sha256Hex(code)
  let snap = await col().where('confirmationCodeHash', '==', h).limit(1).get()
  if (snap.empty) snap = await col().where('extraCodeHashes', 'array-contains', h).limit(1).get()
  if (snap.empty) return null
  const r = snap.docs[0].data() as ComplianceRecord
  return { status: r.status, text: COMPLIANCE_STATUS_TEXT[r.status] ?? COMPLIANCE_STATUS_TEXT.received, receivedAt: r.receivedAt, updatedAt: r.updatedAt }
}
