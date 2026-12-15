/**
 * Workspace repository (Firestore, Admin SDK). Admin SDK bypasses Security
 * Rules, so EVERY function here scopes its query by workspaceId and every
 * write is preceded by the guard (guard.ts) — callers never pass a raw
 * client workspaceId without a verified membership.
 *
 * `db` is injected (tests use FakeFirestore); production passes
 * getAdminFirestore().
 */
import { isTimezone } from '../studio/time'
import { createHash, randomBytes } from 'node:crypto'
import { Collections } from '@/lib/firebase/collections'
import { canActOnMember, canGrantRole } from './permissions'
import {
  DEFAULT_SECURITY_SETTINGS,
  isWorkspaceRole,
  membershipDocId,
  slugify,
  type ExplicitWorkspaceKind,
  type MembershipStatus,
  type Workspace,
  type WorkspaceBrand,
  type WorkspaceInvitation,
  type WorkspaceMembership,
  type WorkspaceRole,
  type WorkspaceSecuritySettings,
} from './types'

// Minimal Firestore surface used here (Admin SDK and FakeFirestore both satisfy it).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = any

export const INVITE_TTL_MS = 7 * 86_400_000
export const MAX_MEMBERS_QUERY = 200

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

export type StoreErr = { ok: false; status: number; code: string; message: string }
const fail = (status: number, code: string, message: string): StoreErr => ({ ok: false, status, code, message })

export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

export function newWorkspaceId(): string {
  return `ws_${randomBytes(12).toString('base64url').replace(/[^A-Za-z0-9]/g, '').slice(0, 16).toLowerCase()}`
}

// ── parse ───────────────────────────────────────────────────────────────────

export function parseWorkspace(id: string, raw: unknown): Workspace | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const s = (r.settings && typeof r.settings === 'object' ? r.settings : {}) as Record<string, unknown>
  const settings: WorkspaceSecuritySettings = {
    aiMessageProcessing: s.aiMessageProcessing === true,
    aiAllowedProviders: Array.isArray(s.aiAllowedProviders) ? s.aiAllowedProviders.filter((p): p is string => typeof p === 'string') : [],
    aiPolicyUpdatedBy: str(s.aiPolicyUpdatedBy),
    aiPolicyUpdatedAt: num(s.aiPolicyUpdatedAt),
    aiDpaAccepted: s.aiDpaAccepted === true,
    allowSupportAccess: s.allowSupportAccess === true,
    inviteDomain: str(s.inviteDomain),
    requirePublishApproval: s.requirePublishApproval === true,
    timezone: isTimezone(s.timezone) ? s.timezone : DEFAULT_SECURITY_SETTINGS.timezone,
  }
  const status = r.status === 'active' || r.status === 'suspended' || r.status === 'archived' ? r.status : null
  if (!status || !str(r.name) || !str(r.kind)) return null
  return {
    id,
    name: str(r.name)!,
    slug: str(r.slug) ?? slugify(str(r.name)!),
    kind: r.kind as Workspace['kind'],
    status,
    ownerUid: str(r.ownerUid),
    logoUrl: str(r.logoUrl),
    createdAt: num(r.createdAt) ?? 0,
    updatedAt: num(r.updatedAt) ?? 0,
    createdBy: str(r.createdBy),
    isTest: r.isTest === true,
    expiresAt: num(r.expiresAt),
    settings,
  }
}

export function parseMembership(id: string, raw: unknown): WorkspaceMembership | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const workspaceId = str(r.workspaceId)
  const uid = str(r.uid)
  if (!workspaceId || !uid || !isWorkspaceRole(r.role)) return null
  if (id !== membershipDocId(workspaceId, uid)) return null
  const status: MembershipStatus = r.status === 'active' || r.status === 'suspended' || r.status === 'removed' ? r.status : 'removed'
  return {
    id,
    workspaceId,
    uid,
    role: r.role,
    status,
    invitedBy: str(r.invitedBy),
    acceptedAt: num(r.acceptedAt),
    createdAt: num(r.createdAt) ?? 0,
    updatedAt: num(r.updatedAt) ?? 0,
    expiresAt: num(r.expiresAt),
  }
}

/** Active = status active AND not past expiry. Suspended / removed / expired grant nothing. */
export function isMembershipActive(m: WorkspaceMembership | null, now = Date.now()): m is WorkspaceMembership {
  return !!m && m.status === 'active' && (m.expiresAt === null || m.expiresAt > now)
}

export function isWorkspaceUsable(w: Workspace | null, now = Date.now()): w is Workspace {
  return !!w && w.status === 'active' && (w.expiresAt === null || w.expiresAt > now)
}

// ── reads ───────────────────────────────────────────────────────────────────

export async function getWorkspace(db: Db, workspaceId: string): Promise<Workspace | null> {
  const snap = await db.collection(Collections.SOCIAL_WORKSPACES).doc(workspaceId).get()
  return snap.exists ? parseWorkspace(snap.id, snap.data()) : null
}

export async function getMembership(db: Db, workspaceId: string, uid: string): Promise<WorkspaceMembership | null> {
  const snap = await db.collection(Collections.SOCIAL_WORKSPACE_MEMBERS).doc(membershipDocId(workspaceId, uid)).get()
  return snap.exists ? parseMembership(snap.id, snap.data()) : null
}

/** A user's ACTIVE memberships (one indexed query: uid + status). */
export async function listActiveMembershipsForUser(db: Db, uid: string, now = Date.now()): Promise<WorkspaceMembership[]> {
  const snap = await db
    .collection(Collections.SOCIAL_WORKSPACE_MEMBERS)
    .where('uid', '==', uid)
    .where('status', '==', 'active')
    .limit(100)
    .get()
  return snap.docs.map((d: { id: string; data: () => unknown }) => parseMembership(d.id, d.data())).filter((m: WorkspaceMembership | null) => isMembershipActive(m, now))
}

export async function listMembers(db: Db, workspaceId: string): Promise<WorkspaceMembership[]> {
  const snap = await db.collection(Collections.SOCIAL_WORKSPACE_MEMBERS).where('workspaceId', '==', workspaceId).limit(MAX_MEMBERS_QUERY).get()
  return snap.docs.map((d: { id: string; data: () => unknown }) => parseMembership(d.id, d.data())).filter(Boolean)
}

export async function listInvitations(db: Db, workspaceId: string): Promise<WorkspaceInvitation[]> {
  const snap = await db.collection(Collections.SOCIAL_WORKSPACE_INVITATIONS).where('workspaceId', '==', workspaceId).limit(100).get()
  return snap.docs.map((d: { id: string; data: () => Record<string, unknown> }) => parseInvitation(d.id, d.data())).filter(Boolean)
}

export function parseInvitation(id: string, r: Record<string, unknown>): WorkspaceInvitation | null {
  if (!r || !str(r.workspaceId) || !str(r.email) || !isWorkspaceRole(r.role)) return null
  const status = (['pending', 'accepted', 'revoked', 'expired'] as const).find((s) => s === r.status) ?? 'revoked'
  return {
    id,
    workspaceId: str(r.workspaceId)!,
    email: str(r.email)!,
    role: r.role,
    status,
    invitedBy: str(r.invitedBy) ?? '',
    createdAt: num(r.createdAt) ?? 0,
    expiresAt: num(r.expiresAt) ?? 0,
    acceptedBy: str(r.acceptedBy),
    acceptedAt: num(r.acceptedAt),
    revokedBy: str(r.revokedBy),
  }
}

// ── audit ───────────────────────────────────────────────────────────────────

export interface WorkspaceAuditEntry {
  workspaceId: string
  actorUid: string
  action: string
  targetType: string
  targetId: string | null
  detail?: Record<string, string | number | boolean | null>
}

/** Workspace-scoped audit. Detail is limited to scalar, non-secret fields. */
export async function writeWorkspaceAudit(db: Db, e: WorkspaceAuditEntry, now = Date.now()): Promise<void> {
  const detail: Record<string, string | number | boolean | null> = {}
  for (const [k, v] of Object.entries(e.detail ?? {})) {
    if (/token|secret|code|password|cipher/i.test(k)) continue
    detail[k] = typeof v === 'string' ? v.slice(0, 200) : v
  }
  await db.collection(Collections.SOCIAL_WORKSPACE_AUDIT).add({
    workspaceId: e.workspaceId,
    actorUid: e.actorUid,
    action: e.action,
    targetType: e.targetType,
    targetId: e.targetId,
    detail,
    createdAt: now,
  })
}

export async function listWorkspaceAudit(db: Db, workspaceId: string, limit = 100) {
  const snap = await db.collection(Collections.SOCIAL_WORKSPACE_AUDIT).where('workspaceId', '==', workspaceId).limit(Math.min(limit, 200)).get()
  return snap.docs
    .map((d: { id: string; data: () => Record<string, unknown> }) => ({ id: d.id, ...d.data() }))
    .sort((a: { createdAt?: number }, b: { createdAt?: number }) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
}

// ── writes ──────────────────────────────────────────────────────────────────

/**
 * Create an explicit workspace with its owner membership (one transaction).
 * Caller must be a platform super admin (guard). Reviewer workspaces are
 * always `isTest` and time-boxed.
 */
export async function createWorkspace(
  db: Db,
  input: { name: string; kind: ExplicitWorkspaceKind; ownerUid: string; createdBy: string; isTest?: boolean; expiresAt?: number | null; id?: string },
  now = Date.now(),
): Promise<{ ok: true; workspace: Workspace } | StoreErr> {
  const name = input.name.trim().slice(0, 80)
  if (name.length < 2) return fail(400, 'invalid_name', 'Çalışma alanı adı en az 2 karakter olmalı')
  if (!input.ownerUid.trim()) return fail(400, 'invalid_owner', 'Sahip kullanıcı gerekli')
  const id = input.id ?? newWorkspaceId()
  const isReviewer = input.kind === 'reviewer'
  const ws = {
    name,
    slug: slugify(name),
    kind: input.kind,
    status: 'active',
    ownerUid: input.ownerUid,
    logoUrl: null,
    createdAt: now,
    updatedAt: now,
    createdBy: input.createdBy,
    isTest: isReviewer || input.isTest === true,
    expiresAt: isReviewer ? (input.expiresAt ?? now + 30 * 86_400_000) : (input.expiresAt ?? null),
    settings: { ...DEFAULT_SECURITY_SETTINGS },
  }
  const wsRef = db.collection(Collections.SOCIAL_WORKSPACES).doc(id)
  const mRef = db.collection(Collections.SOCIAL_WORKSPACE_MEMBERS).doc(membershipDocId(id, input.ownerUid))
  await db.runTransaction(async (tx: Db) => {
    tx.create(wsRef, ws)
    tx.create(mRef, {
      workspaceId: id,
      uid: input.ownerUid,
      role: 'WORKSPACE_OWNER',
      status: 'active',
      invitedBy: input.createdBy,
      acceptedAt: now,
      createdAt: now,
      updatedAt: now,
      expiresAt: ws.expiresAt,
    })
  })
  await writeWorkspaceAudit(db, { workspaceId: id, actorUid: input.createdBy, action: 'workspace.create', targetType: 'workspace', targetId: id, detail: { kind: input.kind, isTest: ws.isTest } }, now)
  return { ok: true, workspace: parseWorkspace(id, ws)! }
}

export async function updateWorkspaceProfile(
  db: Db,
  workspaceId: string,
  actorUid: string,
  patch: { name?: unknown; logoUrl?: unknown },
  now = Date.now(),
): Promise<{ ok: true } | StoreErr> {
  const update: Record<string, unknown> = { updatedAt: now }
  if (patch.name !== undefined) {
    const n = typeof patch.name === 'string' ? patch.name.trim().slice(0, 80) : ''
    if (n.length < 2) return fail(400, 'invalid_name', 'Çalışma alanı adı en az 2 karakter olmalı')
    update.name = n
    update.slug = slugify(n)
  }
  if (patch.logoUrl !== undefined) {
    if (patch.logoUrl === null || patch.logoUrl === '') update.logoUrl = null
    else if (typeof patch.logoUrl === 'string' && /^https:\/\/[^\s]{4,400}$/.test(patch.logoUrl)) update.logoUrl = patch.logoUrl
    else return fail(400, 'invalid_logo', 'Logo adresi https:// ile başlamalı')
  }
  await db.collection(Collections.SOCIAL_WORKSPACES).doc(workspaceId).update(update)
  await writeWorkspaceAudit(db, { workspaceId, actorUid, action: 'workspace.update', targetType: 'workspace', targetId: workspaceId, detail: { name: typeof update.name === 'string' ? update.name : null } }, now)
  return { ok: true }
}

/**
 * Security / data-processing settings. AI processing is owner-only
 * (`ai:policy`) and needs an allowed provider plus the DPA acknowledgement.
 */
export async function updateWorkspaceSettings(
  db: Db,
  workspaceId: string,
  actorUid: string,
  canSetAiPolicy: boolean,
  patch: Record<string, unknown>,
  platformAiProviders: readonly string[],
  now = Date.now(),
): Promise<{ ok: true; settings: WorkspaceSecuritySettings } | StoreErr> {
  const current = await getWorkspace(db, workspaceId)
  if (!current) return fail(404, 'not_found', 'Çalışma alanı bulunamadı')
  const next: WorkspaceSecuritySettings = { ...current.settings }
  const aiTouched = patch.aiMessageProcessing !== undefined || patch.aiAllowedProviders !== undefined || patch.aiDpaAccepted !== undefined
  if (aiTouched && !canSetAiPolicy) return fail(403, 'forbidden', 'AI veri işleme iznini yalnız çalışma alanı sahibi değiştirebilir')
  if (patch.aiAllowedProviders !== undefined) {
    if (!Array.isArray(patch.aiAllowedProviders)) return fail(400, 'invalid', 'Sağlayıcı listesi geçersiz')
    const wanted = patch.aiAllowedProviders.filter((p): p is string => typeof p === 'string')
    const outside = wanted.find((p) => !platformAiProviders.includes(p))
    if (outside) return fail(400, 'provider_not_allowed', `Platformda izinli olmayan sağlayıcı: ${outside}`)
    next.aiAllowedProviders = [...new Set(wanted)]
  }
  if (patch.aiDpaAccepted !== undefined) next.aiDpaAccepted = patch.aiDpaAccepted === true
  if (patch.aiMessageProcessing !== undefined) next.aiMessageProcessing = patch.aiMessageProcessing === true
  if (next.aiMessageProcessing && (!next.aiDpaAccepted || next.aiAllowedProviders.length === 0)) {
    return fail(400, 'ai_requirements', 'AI veri işleme için en az bir izinli sağlayıcı ve veri işleme koşullarının kabulü gerekli')
  }
  if (aiTouched) {
    next.aiPolicyUpdatedBy = actorUid
    next.aiPolicyUpdatedAt = now
  }
  if (patch.allowSupportAccess !== undefined) next.allowSupportAccess = patch.allowSupportAccess === true
  if (patch.requirePublishApproval !== undefined) next.requirePublishApproval = patch.requirePublishApproval === true
  if (patch.timezone !== undefined) {
    if (!isTimezone(patch.timezone)) return fail(400, 'invalid_timezone', 'Saat dilimi geçersiz')
    next.timezone = patch.timezone
  }
  if (patch.inviteDomain !== undefined) {
    if (patch.inviteDomain === null || patch.inviteDomain === '') next.inviteDomain = null
    else if (typeof patch.inviteDomain === 'string' && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(patch.inviteDomain.trim())) next.inviteDomain = patch.inviteDomain.trim().toLowerCase()
    else return fail(400, 'invalid_domain', 'Alan adı geçersiz')
  }
  await db.collection(Collections.SOCIAL_WORKSPACES).doc(workspaceId).update({ settings: next, updatedAt: now })
  await writeWorkspaceAudit(
    db,
    {
      workspaceId,
      actorUid,
      action: aiTouched ? 'workspace.ai_policy' : 'workspace.settings',
      targetType: 'workspace',
      targetId: workspaceId,
      detail: { aiMessageProcessing: next.aiMessageProcessing, aiProviders: next.aiAllowedProviders.join(','), allowSupportAccess: next.allowSupportAccess },
    },
    now,
  )
  return { ok: true, settings: next }
}

// ── invitations ─────────────────────────────────────────────────────────────

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i

/**
 * Create an invitation. Returns the raw token ONCE (the caller shows the
 * accept link to the inviter; no e-mail is sent in Faz 02).
 */
export async function createInvitation(
  db: Db,
  input: { workspaceId: string; email: unknown; role: unknown; actorUid: string; actorRole: WorkspaceRole; inviteDomain: string | null },
  now = Date.now(),
): Promise<{ ok: true; token: string; invitation: WorkspaceInvitation } | StoreErr> {
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  if (!EMAIL_RE.test(email)) return fail(400, 'invalid_email', 'E-posta adresi geçersiz')
  if (input.inviteDomain && !email.endsWith(`@${input.inviteDomain}`)) return fail(400, 'domain_mismatch', `Yalnız @${input.inviteDomain} adresleri davet edilebilir`)
  if (!isWorkspaceRole(input.role)) return fail(400, 'invalid_role', 'Rol geçersiz')
  if (!canGrantRole(input.actorRole, input.role)) return fail(403, 'role_escalation', 'Kendi yetkinizden yüksek bir rol veremezsiniz')
  const token = randomBytes(32).toString('base64url')
  const id = hashToken(token)
  const inv = {
    workspaceId: input.workspaceId,
    email,
    role: input.role,
    status: 'pending',
    invitedBy: input.actorUid,
    createdAt: now,
    expiresAt: now + INVITE_TTL_MS,
    acceptedBy: null,
    acceptedAt: null,
    revokedBy: null,
  }
  await db.collection(Collections.SOCIAL_WORKSPACE_INVITATIONS).doc(id).create(inv)
  await writeWorkspaceAudit(db, { workspaceId: input.workspaceId, actorUid: input.actorUid, action: 'invite.create', targetType: 'invitation', targetId: id.slice(0, 12), detail: { role: input.role, emailDomain: email.split('@')[1] } }, now)
  return { ok: true, token, invitation: parseInvitation(id, inv)! }
}

export async function revokeInvitation(db: Db, workspaceId: string, inviteId: string, actorUid: string, now = Date.now()): Promise<{ ok: true } | StoreErr> {
  const ref = db.collection(Collections.SOCIAL_WORKSPACE_INVITATIONS).doc(inviteId)
  const result = await db.runTransaction(async (tx: Db) => {
    const snap = await tx.get(ref)
    if (!snap.exists) return fail(404, 'not_found', 'Davet bulunamadı')
    const inv = parseInvitation(snap.id, snap.data())
    // Ownership of the record: an invitation of another workspace is "not found".
    if (!inv || inv.workspaceId !== workspaceId) return fail(404, 'not_found', 'Davet bulunamadı')
    if (inv.status !== 'pending') return fail(409, 'not_pending', 'Davet artık beklemede değil')
    tx.update(ref, { status: 'revoked', revokedBy: actorUid })
    return { ok: true as const }
  })
  if (result.ok) await writeWorkspaceAudit(db, { workspaceId, actorUid, action: 'invite.revoke', targetType: 'invitation', targetId: inviteId.slice(0, 12) }, now)
  return result
}

/**
 * Accept: single use, unexpired, bound to the invited e-mail (the signed-in
 * user's VERIFIED e-mail must match). Membership is created in the same
 * transaction that consumes the token.
 */
export async function acceptInvitation(
  db: Db,
  input: { token: unknown; uid: string; email: string | null; emailVerified: boolean },
  now = Date.now(),
): Promise<{ ok: true; workspaceId: string; role: WorkspaceRole } | StoreErr> {
  if (typeof input.token !== 'string' || input.token.length < 32 || input.token.length > 128) return fail(400, 'invalid_token', 'Davet bağlantısı geçersiz')
  const id = hashToken(input.token)
  const ref = db.collection(Collections.SOCIAL_WORKSPACE_INVITATIONS).doc(id)
  const result = await db.runTransaction(async (tx: Db) => {
    const snap = await tx.get(ref)
    if (!snap.exists) return fail(404, 'invalid_token', 'Davet bağlantısı geçersiz')
    const inv = parseInvitation(snap.id, snap.data())
    if (!inv) return fail(404, 'invalid_token', 'Davet bağlantısı geçersiz')
    if (inv.status === 'accepted') return fail(409, 'already_used', 'Bu davet daha önce kullanıldı')
    if (inv.status !== 'pending') return fail(410, 'revoked', 'Davet geçerli değil')
    if (inv.expiresAt <= now) {
      tx.update(ref, { status: 'expired' })
      return fail(410, 'expired', 'Davetin süresi doldu')
    }
    if (!input.email || !input.emailVerified || input.email.toLowerCase() !== inv.email) {
      return fail(403, 'email_mismatch', 'Davet başka bir e-posta adresine gönderildi')
    }
    const wsSnap = await tx.get(db.collection(Collections.SOCIAL_WORKSPACES).doc(inv.workspaceId))
    const ws = wsSnap.exists ? parseWorkspace(wsSnap.id, wsSnap.data()) : null
    if (!isWorkspaceUsable(ws, now)) return fail(410, 'workspace_inactive', 'Çalışma alanı etkin değil')
    const mRef = db.collection(Collections.SOCIAL_WORKSPACE_MEMBERS).doc(membershipDocId(inv.workspaceId, input.uid))
    const mSnap = await tx.get(mRef)
    const existing = mSnap.exists ? parseMembership(mSnap.id, mSnap.data()) : null
    if (existing && existing.status === 'active') return fail(409, 'already_member', 'Zaten bu çalışma alanının üyesisiniz')
    tx.update(ref, { status: 'accepted', acceptedBy: input.uid, acceptedAt: now })
    tx.set(mRef, {
      workspaceId: inv.workspaceId,
      uid: input.uid,
      role: inv.role,
      status: 'active',
      invitedBy: inv.invitedBy,
      acceptedAt: now,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      expiresAt: ws!.kind === 'reviewer' ? ws!.expiresAt : null,
    })
    return { ok: true as const, workspaceId: inv.workspaceId, role: inv.role }
  })
  if (result.ok) {
    await writeWorkspaceAudit(db, { workspaceId: result.workspaceId, actorUid: input.uid, action: 'invite.accept', targetType: 'membership', targetId: membershipDocId(result.workspaceId, input.uid), detail: { role: result.role } }, now)
  }
  return result
}

// ── membership management ───────────────────────────────────────────────────

async function activeOwnerCount(tx: Db, db: Db, workspaceId: string): Promise<number> {
  const snap = await tx.get(db.collection(Collections.SOCIAL_WORKSPACE_MEMBERS).where('workspaceId', '==', workspaceId).where('role', '==', 'WORKSPACE_OWNER').limit(20))
  return snap.docs.map((d: { id: string; data: () => unknown }) => parseMembership(d.id, d.data())).filter((m: WorkspaceMembership | null) => isMembershipActive(m)).length
}

/**
 * Change role / suspend / reactivate / remove a member.
 *   - target must be in THIS workspace (doc id is workspace-bound);
 *   - no self-escalation, no acting on a more powerful member;
 *   - the last active owner can't be demoted, suspended or removed.
 */
export async function changeMember(
  db: Db,
  input: {
    workspaceId: string
    actorUid: string
    actorRole: WorkspaceRole
    targetUid: string
    change: { role?: unknown; status?: unknown }
  },
  now = Date.now(),
): Promise<{ ok: true; membership: WorkspaceMembership } | StoreErr> {
  const ref = db.collection(Collections.SOCIAL_WORKSPACE_MEMBERS).doc(membershipDocId(input.workspaceId, input.targetUid))
  const result = await db.runTransaction(async (tx: Db) => {
    const snap = await tx.get(ref)
    const m = snap.exists ? parseMembership(snap.id, snap.data()) : null
    if (!m || m.workspaceId !== input.workspaceId || m.status === 'removed') return fail(404, 'not_found', 'Üye bulunamadı')
    if (!canActOnMember(input.actorRole, m.role)) return fail(403, 'forbidden', 'Bu üyeyi düzenleme yetkiniz yok')
    const update: Record<string, unknown> = { updatedAt: now }
    let newRole = m.role
    if (input.change.role !== undefined) {
      if (!isWorkspaceRole(input.change.role)) return fail(400, 'invalid_role', 'Rol geçersiz')
      if (input.targetUid === input.actorUid) return fail(403, 'self_role', 'Kendi rolünüzü değiştiremezsiniz')
      if (!canGrantRole(input.actorRole, input.change.role)) return fail(403, 'role_escalation', 'Kendi yetkinizden yüksek bir rol veremezsiniz')
      newRole = input.change.role
      update.role = newRole
    }
    let newStatus: MembershipStatus = m.status
    if (input.change.status !== undefined) {
      if (input.change.status !== 'active' && input.change.status !== 'suspended' && input.change.status !== 'removed') return fail(400, 'invalid_status', 'Durum geçersiz')
      newStatus = input.change.status
      update.status = newStatus
    }
    const losesOwner = m.role === 'WORKSPACE_OWNER' && m.status === 'active' && (newRole !== 'WORKSPACE_OWNER' || newStatus !== 'active')
    if (losesOwner && (await activeOwnerCount(tx, db, input.workspaceId)) <= 1) {
      return fail(409, 'last_owner', 'Son çalışma alanı sahibi kaldırılamaz veya düşürülemez')
    }
    tx.update(ref, update)
    return { ok: true as const, membership: { ...m, role: newRole, status: newStatus, updatedAt: now } }
  })
  if (result.ok) {
    await writeWorkspaceAudit(
      db,
      {
        workspaceId: input.workspaceId,
        actorUid: input.actorUid,
        action: input.change.status === 'removed' ? 'member.remove' : input.change.status !== undefined ? 'member.status' : 'member.role',
        targetType: 'membership',
        targetId: membershipDocId(input.workspaceId, input.targetUid),
        detail: { role: result.membership.role, status: result.membership.status },
      },
      now,
    )
  }
  return result
}

// ── brands ──────────────────────────────────────────────────────────────────

const HEX = /^#[0-9a-f]{6}$/i

export function parseBrand(id: string, r: Record<string, unknown>): WorkspaceBrand | null {
  if (!r || !str(r.workspaceId) || !str(r.name)) return null
  const colors = (r.colors && typeof r.colors === 'object' ? r.colors : {}) as Record<string, unknown>
  const voice = (r.voice && typeof r.voice === 'object' ? r.voice : {}) as Record<string, unknown>
  const auto = (r.automation && typeof r.automation === 'object' ? r.automation : {}) as Record<string, unknown>
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
  return {
    id,
    workspaceId: str(r.workspaceId)!,
    name: str(r.name)!,
    logoUrl: str(r.logoUrl),
    colors: { primary: str(colors.primary), secondary: str(colors.secondary) },
    accountIds: strs(r.accountIds),
    templateIds: strs(r.templateIds),
    language: str(r.language) ?? 'tr',
    voice: { provider: str(voice.provider), voiceId: str(voice.voiceId) },
    defaultHashtags: strs(r.defaultHashtags),
    automation: { autoShare: auto.autoShare === true, approvalRequired: auto.approvalRequired !== false },
    managedBy: r.managedBy === 'nahaber_network' ? 'nahaber_network' : 'workspace',
    createdAt: num(r.createdAt) ?? 0,
    updatedAt: num(r.updatedAt) ?? 0,
  }
}

export async function listBrands(db: Db, workspaceId: string): Promise<WorkspaceBrand[]> {
  const snap = await db.collection(Collections.SOCIAL_WORKSPACE_BRANDS).where('workspaceId', '==', workspaceId).limit(200).get()
  return snap.docs.map((d: { id: string; data: () => Record<string, unknown> }) => parseBrand(d.id, d.data())).filter(Boolean)
}

/**
 * Create / update a brand. `accountWorkspace(accountId)` resolves each linked
 * account's workspace server-side: an account of another workspace is
 * refused (same "not found" answer — ids reveal nothing).
 */
export async function upsertBrand(
  db: Db,
  input: { workspaceId: string; actorUid: string; brandId?: string | null; raw: Record<string, unknown> },
  accountWorkspace: (accountId: string) => Promise<string | null>,
  now = Date.now(),
): Promise<{ ok: true; brand: WorkspaceBrand } | StoreErr> {
  const r = input.raw
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 80) : ''
  if (name.length < 2) return fail(400, 'invalid_name', 'Marka adı en az 2 karakter olmalı')
  const colors = (r.colors && typeof r.colors === 'object' ? r.colors : {}) as Record<string, unknown>
  for (const c of [colors.primary, colors.secondary]) if (c != null && c !== '' && !(typeof c === 'string' && HEX.test(c))) return fail(400, 'invalid_color', 'Renk #RRGGBB biçiminde olmalı')
  const accountIds = Array.isArray(r.accountIds) ? [...new Set(r.accountIds.filter((x): x is string => typeof x === 'string'))].slice(0, 100) : []
  for (const id of accountIds) {
    if ((await accountWorkspace(id)) !== input.workspaceId) return fail(404, 'account_not_found', 'Hesap bulunamadı')
  }
  const hashtags = Array.isArray(r.defaultHashtags) ? r.defaultHashtags.filter((h): h is string => typeof h === 'string' && /^#?[\p{L}\p{N}_]{1,60}$/u.test(h)).slice(0, 30) : []
  const ref = input.brandId ? db.collection(Collections.SOCIAL_WORKSPACE_BRANDS).doc(input.brandId) : db.collection(Collections.SOCIAL_WORKSPACE_BRANDS).doc()
  if (input.brandId) {
    const snap = await ref.get()
    const existing = snap.exists ? parseBrand(snap.id, snap.data()) : null
    if (!existing || existing.workspaceId !== input.workspaceId) return fail(404, 'not_found', 'Marka bulunamadı')
    if (existing.managedBy === 'nahaber_network') return fail(409, 'network_brand', 'İl/bölge ağı markası buradan değiştirilemez')
  }
  const doc = {
    workspaceId: input.workspaceId,
    name,
    logoUrl: typeof r.logoUrl === 'string' && /^https:\/\//.test(r.logoUrl) ? r.logoUrl.slice(0, 400) : null,
    colors: { primary: (colors.primary as string) || null, secondary: (colors.secondary as string) || null },
    accountIds,
    templateIds: Array.isArray(r.templateIds) ? r.templateIds.filter((x): x is string => typeof x === 'string').slice(0, 50) : [],
    language: typeof r.language === 'string' && /^[a-z]{2}(-[A-Z]{2})?$/.test(r.language) ? r.language : 'tr',
    voice: {
      provider: typeof (r.voice as Record<string, unknown>)?.provider === 'string' ? ((r.voice as Record<string, unknown>).provider as string) : null,
      voiceId: typeof (r.voice as Record<string, unknown>)?.voiceId === 'string' ? ((r.voice as Record<string, unknown>).voiceId as string) : null,
    },
    defaultHashtags: hashtags,
    automation: {
      autoShare: (r.automation as Record<string, unknown>)?.autoShare === true,
      approvalRequired: (r.automation as Record<string, unknown>)?.approvalRequired !== false,
    },
    managedBy: 'workspace',
    updatedAt: now,
    ...(input.brandId ? {} : { createdAt: now }),
  }
  if (input.brandId) await ref.update(doc)
  else await ref.set(doc)
  await writeWorkspaceAudit(db, { workspaceId: input.workspaceId, actorUid: input.actorUid, action: input.brandId ? 'brand.update' : 'brand.create', targetType: 'brand', targetId: ref.id, detail: { name, accounts: accountIds.length } }, now)
  return { ok: true, brand: parseBrand(ref.id, { ...doc, createdAt: now })! }
}
