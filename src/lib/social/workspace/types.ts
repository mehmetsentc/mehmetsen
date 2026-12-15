/**
 * Social Studio — multi-tenant workspace model (Faz 02).
 *
 * A WORKSPACE is the tenant boundary: every social account, publish record,
 * message, media object and automation belongs to exactly one workspace.
 * A BRAND lives inside a workspace (an agency workspace manages many client
 * brands; NaHaber's corporate workspace has the national brand and the 81 il
 * desks). Workspace ≠ brand.
 *
 * Workspace sources (no second auth system — Firebase Auth stays the identity):
 *   corporate   `ws_nahaber`          NaHaber; rights from the existing CMS roles
 *   publisher   `ws_pub_<publisherId>` existing publisher org; rights from the
 *                                      PostgreSQL publisher membership
 *   personal    `ws_usr_<uid>`         a user's own accounts
 *   explicit    `ws_<random>`          new customer workspaces (business, agency,
 *                                      creator, enterprise, reviewer) stored in
 *                                      Firestore `socialWorkspaces` with
 *                                      `socialWorkspaceMembers`
 *
 * User ids and platform ids are ALWAYS strings.
 */

export const NAHABER_WORKSPACE_ID = 'ws_nahaber' as const

export const WORKSPACE_KINDS = [
  'corporate',
  'publisher',
  'personal',
  'business',
  'agency',
  'creator',
  'enterprise',
  'reviewer',
] as const
export type WorkspaceKind = (typeof WORKSPACE_KINDS)[number]

/** Kinds that are created as explicit Firestore workspaces. */
export const EXPLICIT_WORKSPACE_KINDS = ['business', 'agency', 'creator', 'enterprise', 'publisher', 'reviewer'] as const
export type ExplicitWorkspaceKind = (typeof EXPLICIT_WORKSPACE_KINDS)[number]

export type WorkspaceStatus = 'active' | 'suspended' | 'archived'

/** Workspace-level roles (separate from platform roles and from CMS roles). */
export const WORKSPACE_ROLES = [
  'WORKSPACE_OWNER',
  'WORKSPACE_ADMIN',
  'SOCIAL_MEDIA_MANAGER',
  'CONTENT_EDITOR',
  'APPROVER',
  'COMMUNITY_MANAGER',
  'ANALYST',
  'VIEWER',
] as const
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number]

/** Platform roles — NaHaber operators. Never a workspace role. */
export type PlatformRole = 'PLATFORM_SUPER_ADMIN'

export type MembershipStatus = 'active' | 'suspended' | 'removed'

export interface WorkspaceSecuritySettings {
  /** Customer communication may be sent to external AI providers. Default false. */
  aiMessageProcessing: boolean
  /** Providers the workspace allowed (subset of the platform allow-list). */
  aiAllowedProviders: string[]
  /** Who may approve AI processing changes: owner only. */
  aiPolicyUpdatedBy: string | null
  aiPolicyUpdatedAt: number | null
  /** The workspace accepted the data-processing terms for AI (legal text is K40, pending). */
  aiDpaAccepted: boolean
  /** Platform support may request time-boxed sensitive access. Default false. */
  allowSupportAccess: boolean
  /** Invitations must match this e-mail domain (optional). */
  inviteDomain: string | null
  /** Membership changes / sensitive actions require an approver. */
  requirePublishApproval: boolean
  /** Yayın saatlerinin yazıldığı ve gösterildiği saat dilimi (IANA). */
  timezone: string
}

export interface Workspace {
  id: string
  name: string
  slug: string
  kind: WorkspaceKind
  status: WorkspaceStatus
  ownerUid: string | null
  logoUrl: string | null
  createdAt: number
  updatedAt: number
  createdBy: string | null
  /** Synthetic / test workspace (reviewer, QA). Never contains production accounts. */
  isTest: boolean
  /** Reviewer workspaces: access ends at this time (ms). */
  expiresAt: number | null
  settings: WorkspaceSecuritySettings
}

export interface WorkspaceMembership {
  /** Deterministic doc id: `${workspaceId}__${uid}`. */
  id: string
  workspaceId: string
  uid: string
  role: WorkspaceRole
  status: MembershipStatus
  invitedBy: string | null
  acceptedAt: number | null
  createdAt: number
  updatedAt: number
  /** Reviewer / temporary members. */
  expiresAt: number | null
}

export type InvitationStatus = 'pending' | 'accepted' | 'revoked' | 'expired'

export interface WorkspaceInvitation {
  /** Doc id = sha256(token) — the raw token is never stored. */
  id: string
  workspaceId: string
  email: string
  role: WorkspaceRole
  status: InvitationStatus
  invitedBy: string
  createdAt: number
  expiresAt: number
  acceptedBy: string | null
  acceptedAt: number | null
  revokedBy: string | null
}

export interface WorkspaceBrand {
  id: string
  workspaceId: string
  name: string
  logoUrl: string | null
  colors: { primary: string | null; secondary: string | null }
  /** Social account ids — each must belong to the same workspace. */
  accountIds: string[]
  templateIds: string[]
  language: string
  voice: { provider: string | null; voiceId: string | null }
  defaultHashtags: string[]
  automation: { autoShare: boolean; approvalRequired: boolean }
  /** Corporate brands that mirror the il / bölge network are read-only here. */
  managedBy: 'workspace' | 'nahaber_network'
  createdAt: number
  updatedAt: number
}

export const DEFAULT_SECURITY_SETTINGS: WorkspaceSecuritySettings = {
  aiMessageProcessing: false,
  aiAllowedProviders: [],
  aiPolicyUpdatedBy: null,
  aiPolicyUpdatedAt: null,
  aiDpaAccepted: false,
  allowSupportAccess: false,
  inviteDomain: null,
  requirePublishApproval: false,
  timezone: 'Europe/Istanbul',
}

export function isWorkspaceRole(v: unknown): v is WorkspaceRole {
  return typeof v === 'string' && (WORKSPACE_ROLES as readonly string[]).includes(v)
}

export function isExplicitWorkspaceKind(v: unknown): v is ExplicitWorkspaceKind {
  return typeof v === 'string' && (EXPLICIT_WORKSPACE_KINDS as readonly string[]).includes(v)
}

const ID_RE = /^ws_[A-Za-z0-9_-]{3,80}$/

/** Shape check only — never proof of access. */
export function isWorkspaceIdShape(v: unknown): v is string {
  return typeof v === 'string' && ID_RE.test(v)
}

export function publisherWorkspaceId(publisherId: string): string {
  return `ws_pub_${publisherId}`
}

export function personalWorkspaceId(uid: string): string {
  return `ws_usr_${uid}`
}

export function membershipDocId(workspaceId: string, uid: string): string {
  return `${workspaceId}__${uid}`
}

export function slugify(name: string): string {
  return name
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}
