/**
 * Persist a completed OAuth connection: account metadata + encrypted secret
 * in ONE Firestore transaction.
 *
 * - Token encryption happens BEFORE the transaction; a missing key or any
 *   failure leaves the existing account and its secret untouched.
 * - Deterministic id `${platform}_${externalId}` → no duplicates.
 * - Reconnect must match the existing account's external id; ownership of an
 *   existing account is always kept (never reassigned from the request/state).
 * - A legacy (Onyeditivi) record is never overwritten by an OAuth connection.
 */
import 'server-only'
import { testModeConnectProblem } from '../../testEnvironment'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { buildEncryptedSecretRecord, SecretEncryptionUnavailableError, type SocialTokenType } from '../secretStore'
import {
  accountIdFor,
  normalizeOwnership,
  ownershipKind,
  parseSocialAccount,
  publishPermissionState,
  type SocialAccount,
  type SocialAccountOwnership,
  type SocialAccountPlatform,
  type SocialAccountStatus,
} from '../types'
import type { OAuthConnectionMethod } from '../oauthState'
import { invalidateAccountCounts } from '../../studio/accountPages'
import { roleAllows } from '../../workspace/permissions'
import { parseReviewerGate, reviewerAccountAllowed, reviewerGateOpen, reviewerGateRef } from '../../workspace/reviewerGate'
import { isMembershipActive, isWorkspaceUsable, parseMembership, parseWorkspace, writeWorkspaceAudit } from '../../workspace/store'
import { membershipDocId } from '../../workspace/types'

export interface ConnectedAccountInput {
  platform: SocialAccountPlatform
  connectionMethod: OAuthConnectionMethod
  externalId: string
  displayName: string
  username: string | null
  platformAccountType: string | null
  accessToken: string
  tokenType: SocialTokenType
  tokenExpiresAt: number | null
  tokenExpiryVerified: boolean
  grantedPermissions: string[] | null
  permissionsVerifiedAt: number | null
  /** Ownership chosen when the flow started (used only for NEW accounts). */
  ownership: SocialAccountOwnership
  reconnectAccountId: string | null
  actorUid: string
  now: number
  /**
   * App-scoped id of the platform USER who authorized (Facebook person id,
   * Instagram token-exchange user_id, Threads user id). Lets Meta deauthorize /
   * data deletion callbacks find exactly this connection. Optional, digits only.
   */
  authorizedPlatformUserId?: string | null
}

export type SaveConnectionResult =
  | { ok: true; accountId: string; created: boolean; status: SocialAccountStatus; ownership: SocialAccountOwnership; migratedFromLegacy?: boolean }
  | {
      ok: false
      code:
        | 'account_mismatch'
        | 'reconnect_target_missing'
        | 'owned_elsewhere'
        | 'legacy_account_exists'
        | 'encryption_unavailable'
        | 'invalid_input'
        | 'write_failed'
        | 'test_account_not_allowed'
        | 'membership_revoked'
        | 'account_not_allowlisted'
    }

export function sameOwnership(a: SocialAccountOwnership, b: SocialAccountOwnership): boolean {
  const x = normalizeOwnership(a)
  const y = normalizeOwnership(b)
  return (
    ownershipKind(x) === ownershipKind(y) &&
    (x.citySlug ?? null) === (y.citySlug ?? null) &&
    (x.publisherId ?? null) === (y.publisherId ?? null) &&
    (x.ownerUid ?? null) === (y.ownerUid ?? null) &&
    (x.workspaceId ?? null) === (y.workspaceId ?? null)
  )
}

/** Status after (re)connection: only a verified, unexpired connection is `active`. */
export function statusAfterConnect(
  input: Pick<ConnectedAccountInput, 'platform' | 'connectionMethod' | 'grantedPermissions' | 'permissionsVerifiedAt' | 'tokenExpiresAt' | 'now'>,
): { status: SocialAccountStatus; reason: string | null } {
  if (input.tokenExpiresAt !== null && input.tokenExpiresAt <= input.now) {
    return { status: 'needs_reauth', reason: 'Erişim anahtarının süresi dolmuş' }
  }
  const perm = publishPermissionState(input)
  if (perm === 'missing') return { status: 'needs_reauth', reason: 'Yayın izni verilmedi' }
  if (perm === 'unverified') return { status: 'needs_reauth', reason: 'Yayın izni doğrulanamadı' }
  return { status: 'active', reason: null }
}

export async function saveConnectedAccount(input: ConnectedAccountInput): Promise<SaveConnectionResult> {
  let accountId: string
  try {
    accountId = accountIdFor(input.platform, input.externalId)
  } catch {
    return { ok: false, code: 'invalid_input' }
  }
  if (input.reconnectAccountId && input.reconnectAccountId !== accountId) {
    // Logged in with a different account than the one being reconnected.
    return { ok: false, code: 'account_mismatch' }
  }

  let secret
  try {
    secret = await buildEncryptedSecretRecord(input.accessToken, input.tokenType, input.now)
  } catch (err) {
    if (err instanceof SecretEncryptionUnavailableError) return { ok: false, code: 'encryption_unavailable' }
    return { ok: false, code: 'invalid_input' }
  }

  // Test (preview) ortamı: yalnızca izin listesindeki test hesapları kaydedilir.
  if (testModeConnectProblem(accountId)) return { ok: false, code: 'test_account_not_allowed' }

  const db = getAdminFirestore()
  const accountRef = db.collection(Collections.SOCIAL_ACCOUNTS).doc(accountId)
  const secretRef = db.collection(Collections.SOCIAL_ACCOUNT_SECRETS).doc(accountId)
  const { status, reason } = statusAfterConnect(input)

  try {
    const saved: SaveConnectionResult = await db.runTransaction(async (tx) => {
      const snap = await tx.get(accountRef)
      const existing = snap.exists ? parseSocialAccount(accountId, snap.data()) : null
      if (snap.exists && !existing) return { ok: false as const, code: 'write_failed' as const }
      if (input.reconnectAccountId && !existing) return { ok: false as const, code: 'reconnect_target_missing' as const }
      // Legacy kayıt: yalnızca açık "yeniden bağla" ile ve aynı dış kimlikle
      // (accountId = platform_dışKimlik) OAuth'a geçirilebilir. Yeni bağlantı
      // akışı legacy kaydı sessizce devralamaz. Kimlik eşleşmesi yukarıda
      // (reconnectAccountId === accountId) doğrulandı; kayıt kimliği değişmediği
      // için ortak yayın kilidi (ledger anahtarı) aynı kalır.
      if (existing?.connectionMethod === 'legacy' && input.reconnectAccountId !== accountId) {
        return { ok: false as const, code: 'legacy_account_exists' as const }
      }
      if (existing && !input.reconnectAccountId && !sameOwnership(existing.ownership, input.ownership)) {
        return { ok: false as const, code: 'owned_elsewhere' as const }
      }

      const ownership = existing ? existing.ownership : input.ownership
      // Workspace-owned accounts: membership, role and workspace state are read
      // again INSIDE the writing transaction. Removing a member (or lowering the
      // role) while the platform's consent screen is open — or while the token
      // exchange is running — means nothing is stored.
      if (ownership.workspaceId) {
        const [mSnap, wSnap] = [
          await tx.get(db.collection(Collections.SOCIAL_WORKSPACE_MEMBERS).doc(membershipDocId(ownership.workspaceId, input.actorUid))),
          await tx.get(db.collection(Collections.SOCIAL_WORKSPACES).doc(ownership.workspaceId)),
        ]
        const member = mSnap.exists ? parseMembership(mSnap.id, mSnap.data()) : null
        const workspace = wSnap.exists ? parseWorkspace(wSnap.id, wSnap.data()) : null
        const allowed =
          !!member &&
          member.uid === input.actorUid &&
          member.workspaceId === ownership.workspaceId &&
          isMembershipActive(member, input.now) &&
          isWorkspaceUsable(workspace, input.now) &&
          roleAllows(member.role, 'accounts:connect')
        if (!allowed) return { ok: false as const, code: 'membership_revoked' as const }
        // İnceleme alanı: kapı ve test hesabı listesi de yazma işleminin İÇİNDE okunur.
        if (workspace!.kind === 'reviewer') {
          const gSnap = await tx.get(reviewerGateRef(db, ownership.workspaceId) as FirebaseFirestore.DocumentReference)
          const gate = gSnap.exists ? parseReviewerGate(gSnap.id, gSnap.data()) : null
          if (!reviewerGateOpen(gate, workspace!, input.actorUid, input.now)) return { ok: false as const, code: 'membership_revoked' as const }
          if (!reviewerAccountAllowed(workspace!, gate, accountId)) return { ok: false as const, code: 'account_not_allowlisted' as const }
        }
      }
      const common = {
        id: accountId,
        externalId: input.externalId,
        displayName: input.displayName.slice(0, 200) || input.externalId,
        username: input.username,
        ownership: normalizeOwnership(ownership),
        status,
        statusReason: reason,
        connectedBy: input.actorUid,
        connectedAt: input.now,
        createdAt: existing?.createdAt ?? input.now,
        updatedAt: input.now,
        updatedBy: input.actorUid,
        tokenExpiresAt: input.tokenExpiresAt,
        tokenExpiryVerified: input.tokenExpiryVerified,
        grantedPermissions: input.grantedPermissions ? [...input.grantedPermissions] : null,
        permissionsVerifiedAt: input.permissionsVerifiedAt,
        platformAccountType: input.platformAccountType,
      }
      let account: SocialAccount
      if (input.platform === 'facebook' && input.connectionMethod === 'facebook_login') {
        account = { ...common, platform: 'facebook', connectionMethod: 'facebook_login', facebook: { pageId: input.externalId } }
      } else if (input.platform === 'instagram' && input.connectionMethod === 'instagram_login') {
        account = { ...common, platform: 'instagram', connectionMethod: 'instagram_login', instagram: { igUserId: input.externalId, linkedFacebookPageId: null } }
      } else if (input.platform === 'youtube' && input.connectionMethod === 'google_oauth') {
        account = { ...common, platform: 'youtube', connectionMethod: 'google_oauth', youtube: { channelId: input.externalId } }
      } else if (input.platform === 'tiktok' && input.connectionMethod === 'tiktok_oauth') {
        account = { ...common, platform: 'tiktok', connectionMethod: 'tiktok_oauth', tiktok: { openId: input.externalId } }
      } else if (input.platform === 'threads' && input.connectionMethod === 'threads_oauth') {
        account = { ...common, platform: 'threads', connectionMethod: 'threads_oauth', threads: { threadsUserId: input.externalId } }
      } else {
        return { ok: false as const, code: 'invalid_input' as const }
      }
      if (!parseSocialAccount(accountId, account)) return { ok: false as const, code: 'invalid_input' as const }

      tx.set(secretRef, { ...secret })
      // Reconnect keeps NaHaber-side settings (publish scope, legacy migration
      // stamp); rules, history and the ledger live in their own collections.
      const prev = (snap.exists ? snap.data() : null) as Record<string, unknown> | null
      const kept: Record<string, unknown> = {}
      if (prev && prev.publishScope && typeof prev.publishScope === 'object') kept.publishScope = prev.publishScope
      if (prev && typeof prev.migratedFromLegacyAt === 'number') kept.migratedFromLegacyAt = prev.migratedFromLegacyAt
      const authz = typeof input.authorizedPlatformUserId === 'string' && /^[0-9]{1,40}$/.test(input.authorizedPlatformUserId)
        ? { authorizedPlatformUserId: input.authorizedPlatformUserId }
        : {}
      tx.set(accountRef, { ...account, ...kept, ...authz, ...(existing?.connectionMethod === 'legacy' ? { migratedFromLegacyAt: input.now } : {}) })
      return {
        ok: true as const,
        accountId,
        created: !existing,
        status,
        ownership: account.ownership,
        ...(existing?.connectionMethod === 'legacy' ? { migratedFromLegacy: true } : {}),
      }
    })
    // Hesap kimliği sır değildir; süper yönetici listeye eklemeyi buradan görür.
    if (!saved.ok && saved.code === 'account_not_allowlisted') await writeWorkspaceAudit(db, { workspaceId: input.ownership.workspaceId!, actorUid: input.actorUid, action: 'reviewer.account_refused', targetType: 'account', targetId: accountId }, input.now).catch(() => undefined)
    if (saved.ok && saved.ownership.workspaceId) invalidateAccountCounts(saved.ownership.workspaceId)
    return saved
  } catch {
    return { ok: false, code: 'write_failed' }
  }
}
