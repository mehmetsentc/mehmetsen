/**
 * Multi-account social model — metadata types (no secrets).
 *
 * Firestore:
 *   socialAccounts/{accountId}        → SocialAccount (metadata, this file)
 *   socialAccountSecrets/{accountId}  → server-only secret record (secretTypes.ts)
 *   socialOAuthStates/{stateHash}     → server-only OAuth state (oauthState.ts)
 *
 * All three collections are closed to clients in firestore.rules; only the
 * Admin SDK reads/writes them. The `socialAccounts` collection name is the one
 * already reserved in `Collections.SOCIAL_ACCOUNTS` (Newsroom OS shell).
 */

export const SOCIAL_ACCOUNT_PLATFORMS = ['facebook', 'instagram', 'threads', 'youtube', 'tiktok'] as const
export type SocialAccountPlatform = (typeof SOCIAL_ACCOUNT_PLATFORMS)[number]

export const SOCIAL_CONNECTION_METHODS = [
  'legacy',
  'facebook_login',
  'instagram_login',
  'threads_oauth',
  'google_oauth',
  'tiktok_oauth',
] as const
export type SocialConnectionMethod = (typeof SOCIAL_CONNECTION_METHODS)[number]

/** Which connection methods are valid per platform. */
export const ALLOWED_CONNECTION_METHODS: Record<SocialAccountPlatform, readonly SocialConnectionMethod[]> = {
  facebook: ['legacy', 'facebook_login'],
  // Instagram API with Facebook Login (page-linked) OR Instagram API with Instagram Login.
  instagram: ['legacy', 'facebook_login', 'instagram_login'],
  threads: ['legacy', 'threads_oauth'],
  // YouTube: Google OAuth only (no legacy Onyeditivi credential exists).
  youtube: ['google_oauth'],
  // TikTok: Login Kit (OAuth v2) only.
  tiktok: ['tiktok_oauth'],
}

export const SOCIAL_ACCOUNT_STATUSES = ['active', 'paused', 'needs_reauth', 'disabled'] as const
export type SocialAccountStatus = (typeof SOCIAL_ACCOUNT_STATUSES)[number]

/**
 * Who owns the account. Exactly one owner kind (see ownershipKind):
 *   - user       → `ownerUid` (a NaHaber user's personal account)
 *   - publisher  → `publisherId`
 *   - central    → `central: true` (NaHaber corporate, national)
 *   - province   → `citySlug` only (il masası)
 * Ownership is set by the server from the connecting actor and never changes
 * on reconnect.
 */
export interface SocialAccountOwnership {
  /** Canonical province slug (e.g. `antalya`). */
  citySlug: string | null
  /** Publisher platform id, when a publisher (not a province desk) owns it. */
  publisherId: string | null
  /** Personal owner (Firebase uid). */
  ownerUid?: string | null
  /** NaHaber central / national corporate account. */
  central?: boolean
  /**
   * Faz 02: explicit customer workspace (`ws_…`). Workspace-owned accounts
   * carry no other owner field; rights come only from workspace membership.
   */
  workspaceId?: string | null
}

export type OwnershipKind = 'user' | 'publisher' | 'central' | 'province' | 'workspace'

export function ownershipKind(o: SocialAccountOwnership | null | undefined): OwnershipKind | null {
  if (!o) return null
  if (o.workspaceId) {
    // A workspace owner never co-exists with a legacy owner field (ambiguous → none).
    return o.ownerUid || o.publisherId || o.central === true || o.citySlug ? null : 'workspace'
  }
  if (o.ownerUid) return 'user'
  if (o.publisherId) return 'publisher'
  if (o.central === true) return 'central'
  if (o.citySlug) return 'province'
  return null
}

/** Normalised copy (only the fields of the owner kind). */
export function normalizeOwnership(o: SocialAccountOwnership): SocialAccountOwnership {
  const kind = ownershipKind(o)
  if (kind === 'workspace') return { citySlug: null, publisherId: null, workspaceId: o.workspaceId ?? null }
  if (kind === 'user') return { citySlug: null, publisherId: null, ownerUid: o.ownerUid ?? null }
  if (kind === 'publisher') return { citySlug: null, publisherId: o.publisherId }
  if (kind === 'central') return { citySlug: null, publisherId: null, central: true }
  return { citySlug: o.citySlug, publisherId: null }
}

interface SocialAccountCommon {
  /** Deterministic: `${platform}_${externalId}` (see accountIdFor). */
  id: string
  /** Page id / IG user id / Threads user id — the platform-side identity. */
  externalId: string
  displayName: string
  username: string | null
  ownership: SocialAccountOwnership
  status: SocialAccountStatus
  /** Human-readable reason for paused / needs_reauth / disabled. */
  statusReason: string | null
  connectedBy: string | null
  connectedAt: number | null
  createdAt: number
  updatedAt: number
  updatedBy: string | null
  /** Access token expiry (ms). null = non-expiring or unknown (see tokenExpiryVerified). */
  tokenExpiresAt: number | null
  /** true when tokenExpiresAt came from a platform response (expires_in / debug_token). */
  tokenExpiryVerified: boolean
  /** Permissions the platform reported as granted, as last verified. null = not verified. */
  grantedPermissions: string[] | null
  permissionsVerifiedAt: number | null
  /** Platform-reported account type when available (e.g. IG `Business` / `Media_Creator`). */
  platformAccountType: string | null
  /** Set when an automatic token refresh failed (reconnect before expiry). */
  tokenWarning?: string | null
  /** Last successful automatic token refresh (ms). */
  tokenRefreshedAt?: number | null
  /** Last read-only «Bağlantıyı kontrol et» success. */
  connectionCheckedAt?: number | null
  /** NaHaber publish scope as stored (validated by publishScope.ts when read). */
  publishScope?: unknown
}

export interface FacebookPageAccount extends SocialAccountCommon {
  platform: 'facebook'
  connectionMethod: 'legacy' | 'facebook_login'
  facebook: { pageId: string }
}

/** Instagram via Facebook Login: IG professional account linked to a Facebook Page. */
export interface InstagramFacebookLoginAccount extends SocialAccountCommon {
  platform: 'instagram'
  connectionMethod: 'legacy' | 'facebook_login'
  instagram: { igUserId: string; linkedFacebookPageId: string | null }
}

/** Instagram via Instagram Login: graph.instagram.com, no Facebook Page involved. */
export interface InstagramLoginAccount extends SocialAccountCommon {
  platform: 'instagram'
  connectionMethod: 'instagram_login'
  instagram: { igUserId: string; linkedFacebookPageId: null }
}

export interface ThreadsAccount extends SocialAccountCommon {
  platform: 'threads'
  connectionMethod: 'legacy' | 'threads_oauth'
  threads: { threadsUserId: string }
}

/** YouTube channel via Google OAuth (YouTube Data API v3). externalId = channel id (UC…). */
export interface YouTubeAccount extends SocialAccountCommon {
  platform: 'youtube'
  connectionMethod: 'google_oauth'
  youtube: { channelId: string }
}

/** TikTok account via Login Kit (Content Posting API). externalId = open_id (per-app user id). */
export interface TikTokAccount extends SocialAccountCommon {
  platform: 'tiktok'
  connectionMethod: 'tiktok_oauth'
  tiktok: { openId: string }
}

export type SocialAccount =
  | TikTokAccount
  | FacebookPageAccount
  | InstagramFacebookLoginAccount
  | InstagramLoginAccount
  | ThreadsAccount
  | YouTubeAccount

/**
 * Shape safe to return to the browser. Built by whitelisting fields — never by
 * spreading a stored document — so a stray secret field can't leak.
 */
export interface SocialAccountPublic {
  id: string
  platform: SocialAccountPlatform
  externalId: string
  displayName: string
  username: string | null
  ownership: SocialAccountOwnership
  ownerKind: OwnershipKind
  connectionMethod: SocialConnectionMethod
  status: SocialAccountStatus
  statusReason: string | null
  connectedBy: string | null
  connectedAt: number | null
  updatedAt: number
  tokenExpiresAt: number | null
  tokenExpiryVerified: boolean
  grantedPermissions: string[] | null
  permissionsVerifiedAt: number | null
  platformAccountType: string | null
  tokenWarning: string | null
  tokenRefreshedAt: number | null
  connectionCheckedAt: number | null
  /** Derived: publish permission state for the panel. */
  publishPermission: PublishPermissionState
  /** Permissions this connection needs to publish. */
  requiredPermissions: readonly string[]
}

export type PublishPermissionState = 'verified' | 'missing' | 'unverified' | 'legacy'

/** Google OAuth scopes for YouTube (upload + read own channel identity). Nothing broader. */
export const YOUTUBE_UPLOAD_SCOPE = 'https://www.googleapis.com/auth/youtube.upload'
export const YOUTUBE_READONLY_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly'

/**
 * Permissions each connection method needs before an account may publish.
 * Source: Meta docs (Pages API / Instagram API with Instagram Login / Threads API).
 */
export const REQUIRED_PUBLISH_PERMISSIONS: Record<SocialConnectionMethod, readonly string[]> = {
  legacy: [],
  facebook_login: ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'],
  instagram_login: ['instagram_business_basic', 'instagram_business_content_publish'],
  threads_oauth: ['threads_basic', 'threads_content_publish'],
  // Google returns the granted scopes (space separated) in the token response.
  google_oauth: [YOUTUBE_UPLOAD_SCOPE, YOUTUBE_READONLY_SCOPE],
  // TikTok returns granted scopes (comma separated) in the token response.
  tiktok_oauth: ['user.info.basic', 'video.publish'],
}

/** Required permissions for an account (Instagram via Facebook Login uses the IG FB-Login set). */
export function requiredPermissionsFor(
  platform: SocialAccountPlatform,
  method: SocialConnectionMethod,
): readonly string[] {
  if (platform === 'instagram' && method === 'facebook_login') {
    return ['instagram_basic', 'instagram_content_publish', 'pages_read_engagement']
  }
  return REQUIRED_PUBLISH_PERMISSIONS[method]
}

/** Never infers "granted" from what was requested — only from a verified platform response. */
export function publishPermissionState(a: Pick<SocialAccount, 'platform' | 'connectionMethod' | 'grantedPermissions' | 'permissionsVerifiedAt'>): PublishPermissionState {
  if (a.connectionMethod === 'legacy') return 'legacy'
  if (!a.grantedPermissions || !a.permissionsVerifiedAt) return 'unverified'
  const granted = new Set(a.grantedPermissions)
  return requiredPermissionsFor(a.platform, a.connectionMethod).every((p) => granted.has(p)) ? 'verified' : 'missing'
}

const EXTERNAL_ID_RE = /^[0-9A-Za-z_-]{1,64}$/

export function isValidExternalId(v: unknown): v is string {
  return typeof v === 'string' && EXTERNAL_ID_RE.test(v)
}

/** Deterministic account id → re-running a migration/connection never duplicates. */
export function accountIdFor(platform: SocialAccountPlatform, externalId: string): string {
  if (!isValidExternalId(externalId)) throw new Error('invalid external id')
  return `${platform}_${externalId}`
}

export function isSocialAccountPlatform(v: unknown): v is SocialAccountPlatform {
  return typeof v === 'string' && (SOCIAL_ACCOUNT_PLATFORMS as readonly string[]).includes(v)
}

export function isSocialConnectionMethod(v: unknown): v is SocialConnectionMethod {
  return typeof v === 'string' && (SOCIAL_CONNECTION_METHODS as readonly string[]).includes(v)
}

export function isSocialAccountStatus(v: unknown): v is SocialAccountStatus {
  return typeof v === 'string' && (SOCIAL_ACCOUNT_STATUSES as readonly string[]).includes(v)
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const strList = (v: unknown): string[] | null =>
  Array.isArray(v) && v.every((x) => typeof x === 'string') ? [...(v as string[])] : null

/**
 * Parse a stored document into a SocialAccount. Returns null for anything
 * malformed (unknown platform, method not allowed for platform, missing or
 * inconsistent platform id, no owner). Callers treat null as "do not publish".
 */
export function parseSocialAccount(id: string, raw: unknown): SocialAccount | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const platform = r.platform
  const method = r.connectionMethod
  if (!isSocialAccountPlatform(platform) || !isSocialConnectionMethod(method)) return null
  if (!ALLOWED_CONNECTION_METHODS[platform].includes(method)) return null
  const externalId = str(r.externalId)
  if (!externalId || !isValidExternalId(externalId)) return null
  if (id !== accountIdFor(platform, externalId)) return null
  if (!isSocialAccountStatus(r.status)) return null

  const own = (r.ownership && typeof r.ownership === 'object' ? r.ownership : {}) as Record<string, unknown>
  const ownership: SocialAccountOwnership = {
    citySlug: str(own.citySlug),
    publisherId: str(own.publisherId),
    ...(str(own.ownerUid) ? { ownerUid: str(own.ownerUid) } : {}),
    ...(own.central === true ? { central: true } : {}),
    ...(str(own.workspaceId) ? { workspaceId: str(own.workspaceId) } : {}),
  }
  if (!ownershipKind(ownership)) return null

  const common: SocialAccountCommon = {
    id,
    externalId,
    displayName: str(r.displayName) ?? externalId,
    username: str(r.username),
    ownership,
    status: r.status,
    statusReason: str(r.statusReason),
    connectedBy: str(r.connectedBy),
    connectedAt: num(r.connectedAt),
    createdAt: num(r.createdAt) ?? 0,
    updatedAt: num(r.updatedAt) ?? 0,
    updatedBy: str(r.updatedBy),
    tokenExpiresAt: num(r.tokenExpiresAt),
    tokenExpiryVerified: r.tokenExpiryVerified === true,
    grantedPermissions: strList(r.grantedPermissions),
    permissionsVerifiedAt: num(r.permissionsVerifiedAt),
    platformAccountType: str(r.platformAccountType),
    tokenWarning: str(r.tokenWarning),
    tokenRefreshedAt: num(r.tokenRefreshedAt),
    connectionCheckedAt: num(r.connectionCheckedAt),
    ...(r.publishScope && typeof r.publishScope === 'object' ? { publishScope: r.publishScope } : {}),
  }

  if (platform === 'facebook') {
    const fb = (r.facebook ?? {}) as Record<string, unknown>
    if (str(fb.pageId) !== externalId) return null
    return { ...common, platform, connectionMethod: method as FacebookPageAccount['connectionMethod'], facebook: { pageId: externalId } }
  }
  if (platform === 'instagram') {
    const ig = (r.instagram ?? {}) as Record<string, unknown>
    if (str(ig.igUserId) !== externalId) return null
    if (method === 'instagram_login') {
      return { ...common, platform, connectionMethod: 'instagram_login', instagram: { igUserId: externalId, linkedFacebookPageId: null } }
    }
    return {
      ...common,
      platform,
      connectionMethod: method as InstagramFacebookLoginAccount['connectionMethod'],
      instagram: { igUserId: externalId, linkedFacebookPageId: str(ig.linkedFacebookPageId) },
    }
  }
  if (platform === 'tiktok') {
    const tt = (r.tiktok ?? {}) as Record<string, unknown>
    if (str(tt.openId) !== externalId) return null
    return { ...common, platform, connectionMethod: 'tiktok_oauth', tiktok: { openId: externalId } }
  }
  if (platform === 'youtube') {
    const yt = (r.youtube ?? {}) as Record<string, unknown>
    if (str(yt.channelId) !== externalId) return null
    return { ...common, platform, connectionMethod: 'google_oauth', youtube: { channelId: externalId } }
  }
  const th = (r.threads ?? {}) as Record<string, unknown>
  if (str(th.threadsUserId) !== externalId) return null
  return { ...common, platform, connectionMethod: method as ThreadsAccount['connectionMethod'], threads: { threadsUserId: externalId } }
}

export function toPublicSocialAccount(a: SocialAccount): SocialAccountPublic {
  return {
    id: a.id,
    platform: a.platform,
    externalId: a.externalId,
    displayName: a.displayName,
    username: a.username,
    ownership: normalizeOwnership(a.ownership),
    ownerKind: ownershipKind(a.ownership) ?? 'province',
    connectionMethod: a.connectionMethod,
    status: a.status,
    statusReason: a.statusReason,
    connectedBy: a.connectedBy,
    connectedAt: a.connectedAt,
    updatedAt: a.updatedAt,
    tokenExpiresAt: a.tokenExpiresAt,
    tokenExpiryVerified: a.tokenExpiryVerified,
    grantedPermissions: a.grantedPermissions ? [...a.grantedPermissions] : null,
    permissionsVerifiedAt: a.permissionsVerifiedAt,
    platformAccountType: a.platformAccountType,
    tokenWarning: a.tokenWarning ?? null,
    tokenRefreshedAt: a.tokenRefreshedAt ?? null,
    connectionCheckedAt: a.connectionCheckedAt ?? null,
    publishPermission: publishPermissionState(a),
    requiredPermissions: [...requiredPermissionsFor(a.platform, a.connectionMethod)],
  }
}
