/**
 * Meta compliance callbacks — pure model (no I/O).
 *
 * Providers and their app secrets are SEPARATE (never one secret for all):
 *   facebook  → SOCIAL_FB_APP_SECRET      (Facebook Login for Business)
 *   instagram → SOCIAL_IG_APP_SECRET      (Instagram API with Instagram Login)
 *   threads   → SOCIAL_THREADS_APP_SECRET (Threads API)
 *
 * Account matching is EXACT and narrow: same platform, same OAuth connection
 * method, and the callback's app-scoped user id equal to a stored id field.
 * Legacy (Onyeditivi) accounts are never matched. No match → nothing changes;
 * the request is still recorded for review.
 */
import type { SocialAccountPlatform, SocialConnectionMethod } from '../accounts/types'

export const COMPLIANCE_PROVIDERS = ['facebook', 'instagram', 'threads'] as const
export type ComplianceProvider = (typeof COMPLIANCE_PROVIDERS)[number]

export const COMPLIANCE_EVENTS = ['deauthorize', 'data-deletion'] as const
export type ComplianceEvent = (typeof COMPLIANCE_EVENTS)[number]

export function isComplianceProvider(v: unknown): v is ComplianceProvider {
  return typeof v === 'string' && (COMPLIANCE_PROVIDERS as readonly string[]).includes(v)
}
export function isComplianceEvent(v: unknown): v is ComplianceEvent {
  return typeof v === 'string' && (COMPLIANCE_EVENTS as readonly string[]).includes(v)
}

export interface ProviderSpec {
  secretEnv: 'SOCIAL_FB_APP_SECRET' | 'SOCIAL_IG_APP_SECRET' | 'SOCIAL_THREADS_APP_SECRET'
  /** Account kinds this provider's user can have authorized. */
  targets: ReadonlyArray<{
    platform: SocialAccountPlatform
    connectionMethod: Exclude<SocialConnectionMethod, 'legacy'>
    /** Stored account fields that hold the SAME app-scoped id the callback sends. */
    idFields: ReadonlyArray<'externalId' | 'authorizedPlatformUserId'>
  }>
}

/**
 * - Facebook: the callback's user_id is the app-scoped id of the PERSON who
 *   authorized; accounts are Pages (externalId = page id), so only the
 *   recorded authorizer id can match. Pages and Page-linked IG accounts
 *   connected before this field existed are not matched automatically.
 * - Instagram Login: the callback's user_id is the app-scoped Instagram user id
 *   returned at token exchange; recorded as authorizedPlatformUserId at
 *   connect. externalId (/me user_id) is matched too, in case Meta sends it.
 * - Threads: the callback's user_id is the Threads user id = externalId.
 */
export const PROVIDER_SPECS: Record<ComplianceProvider, ProviderSpec> = {
  facebook: {
    secretEnv: 'SOCIAL_FB_APP_SECRET',
    targets: [
      { platform: 'facebook', connectionMethod: 'facebook_login', idFields: ['authorizedPlatformUserId'] },
      { platform: 'instagram', connectionMethod: 'facebook_login', idFields: ['authorizedPlatformUserId'] },
    ],
  },
  instagram: {
    secretEnv: 'SOCIAL_IG_APP_SECRET',
    targets: [{ platform: 'instagram', connectionMethod: 'instagram_login', idFields: ['authorizedPlatformUserId', 'externalId'] }],
  },
  threads: {
    secretEnv: 'SOCIAL_THREADS_APP_SECRET',
    targets: [{ platform: 'threads', connectionMethod: 'threads_oauth', idFields: ['externalId', 'authorizedPlatformUserId'] }],
  },
}

/**
 * Request lifecycle. `received` → `connection_revoked` (matched accounts cut,
 * tokens deleted) → `completed` only after a person / job really erased the
 * remaining data. `no_matching_account` = signature valid, nothing stored
 * under that id. A status is never shown as completed before it is.
 */
export const COMPLIANCE_STATUSES = ['received', 'connection_revoked', 'no_matching_account', 'pending_review', 'completed'] as const
export type ComplianceStatus = (typeof COMPLIANCE_STATUSES)[number]

export const COMPLIANCE_STATUS_TEXT: Record<ComplianceStatus, string> = {
  received: 'Talep alındı; işleniyor.',
  connection_revoked:
    'Hesap bağlantısı kapatıldı ve şifreli erişim anahtarı silindi. Kalan kayıtların silinmesi/anonimleştirilmesi inceleme sırasında.',
  no_matching_account: 'Talep alındı. Bu platform kimliğiyle NaHaber’de saklanan bir hesap bağlantısı bulunamadı.',
  pending_review: 'Talep alındı; kayıtlar elle inceleniyor. İşlem tamamlanmadı.',
  completed: 'Silme işlemi tamamlandı.',
}

/** Firestore doc id for idempotency: one record per provider+event+user (no raw ids in the key). */
/**
 * Idempotency key of ONE platform request: provider + event + user + issued_at.
 * The same signed_request delivered again (retry / replay) maps to the same
 * record; a later, separate request of the same user (e.g. after reconnecting)
 * has a new issued_at and is processed as a new request.
 */
export function complianceKey(
  sha256Hex: (s: string) => string,
  provider: ComplianceProvider,
  event: ComplianceEvent,
  userId: string,
  issuedAt: number | null = null,
): string {
  return sha256Hex(`${provider}|${event}|${userId}|${issuedAt ?? ''}`)
}

/** Confirmation codes: 20 chars of Crockford-like base32 from 100 random bits; never derived from ids. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'
export function confirmationCodeFrom(random: Uint8Array): string {
  let out = ''
  for (let i = 0; i < 20; i++) out += ALPHABET[random[i] % ALPHABET.length]
  return out
}
export const CONFIRMATION_CODE_RE = /^[A-HJ-KMNP-TV-Z2-9]{20}$/

export function statusUrl(baseUrl: string, code: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/sosyal-hesap-veri-silme?code=${encodeURIComponent(code)}`
}

/**
 * Callbacks whose protocol is confirmed by official documentation and may
 * change data automatically ("provider:event"). Others are recorded + matched
 * only (status `pending_review`) until confirmed — see META_CALLBACK_INVENTORY.md.
 * Only the Facebook Data Deletion Request Callback is documented (14 Dec 2026).
 * Override: SOCIAL_COMPLIANCE_ENFORCE="facebook:data-deletion,instagram" (a bare
 * provider name enables both of its events).
 */
export const DEFAULT_ENFORCED: readonly string[] = ['facebook:data-deletion']

export function enforcedCallbacks(env: Record<string, string | undefined> = process.env): Set<string> {
  const raw = env.SOCIAL_COMPLIANCE_ENFORCE
  if (raw == null || raw.trim() === '') return new Set(DEFAULT_ENFORCED)
  const out = new Set<string>()
  for (const item of raw.split(',').map((x) => x.trim().toLowerCase())) {
    const [p, e] = item.split(':')
    if (!(COMPLIANCE_PROVIDERS as readonly string[]).includes(p)) continue
    if (e == null) for (const ev of COMPLIANCE_EVENTS) out.add(`${p}:${ev}`)
    else if ((COMPLIANCE_EVENTS as readonly string[]).includes(e)) out.add(`${p}:${e}`)
  }
  return out
}

export function isEnforced(provider: ComplianceProvider, event: ComplianceEvent, env: Record<string, string | undefined> = process.env): boolean {
  return enforcedCallbacks(env).has(`${provider}:${event}`)
}
