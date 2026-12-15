/**
 * Platform support access (Faz 02 §9). No silent impersonation exists.
 *
 * A platform super admin who must look at sensitive customer data (messages,
 * comments, media) for a support case:
 *   1. requests a grant: reason (≥ 20 chars), minimum scope, duration ≤ 4 h;
 *   2. the workspace must allow support access (setting) AND a workspace owner
 *      approves the request (customer authorisation);
 *   3. the grant is active only between approval and expiry;
 *   4. every step is written to the workspace audit log.
 * Tokens are never in scope — no grant can reveal a token.
 */
import { Collections } from '@/lib/firebase/collections'
import { getWorkspace, writeWorkspaceAudit, type Db, type StoreErr } from './store'

export const SUPPORT_SCOPES = ['inbox:read', 'comments:read', 'media:view', 'analytics:view'] as const
export type SupportScope = (typeof SUPPORT_SCOPES)[number]
export const MAX_SUPPORT_MS = 4 * 3_600_000

export interface SupportGrant {
  id: string
  workspaceId: string
  requestedBy: string
  reason: string
  scopes: SupportScope[]
  durationMs: number
  status: 'pending' | 'active' | 'denied' | 'revoked'
  approvedBy: string | null
  approvedAt: number | null
  expiresAt: number | null
  createdAt: number
}

const fail = (status: number, code: string, message: string): StoreErr => ({ ok: false, status, code, message })

export function parseGrant(id: string, r: Record<string, unknown>): SupportGrant | null {
  if (!r || typeof r.workspaceId !== 'string' || typeof r.requestedBy !== 'string') return null
  return {
    id,
    workspaceId: r.workspaceId,
    requestedBy: r.requestedBy,
    reason: typeof r.reason === 'string' ? r.reason : '',
    scopes: Array.isArray(r.scopes) ? (r.scopes.filter((s) => (SUPPORT_SCOPES as readonly string[]).includes(s as string)) as SupportScope[]) : [],
    durationMs: typeof r.durationMs === 'number' ? r.durationMs : 0,
    status: (['pending', 'active', 'denied', 'revoked'] as const).find((s) => s === r.status) ?? 'denied',
    approvedBy: typeof r.approvedBy === 'string' ? r.approvedBy : null,
    approvedAt: typeof r.approvedAt === 'number' ? r.approvedAt : null,
    expiresAt: typeof r.expiresAt === 'number' ? r.expiresAt : null,
    createdAt: typeof r.createdAt === 'number' ? r.createdAt : 0,
  }
}

export async function requestSupportGrant(
  db: Db,
  input: { workspaceId: string; requestedBy: string; reason: unknown; scopes: unknown; durationMs: unknown },
  now = Date.now(),
): Promise<{ ok: true; grant: SupportGrant } | StoreErr> {
  const ws = await getWorkspace(db, input.workspaceId)
  if (!ws) return fail(404, 'not_found', 'Çalışma alanı bulunamadı')
  if (!ws.settings.allowSupportAccess) return fail(403, 'support_not_allowed', 'Bu çalışma alanı destek erişimine izin vermiyor')
  const reason = typeof input.reason === 'string' ? input.reason.trim().slice(0, 500) : ''
  if (reason.length < 20) return fail(400, 'reason_required', 'Gerekçe en az 20 karakter olmalı')
  const scopes = Array.isArray(input.scopes) ? [...new Set(input.scopes.filter((s): s is SupportScope => (SUPPORT_SCOPES as readonly string[]).includes(s as string)))] : []
  if (scopes.length === 0) return fail(400, 'scope_required', 'En az bir erişim kapsamı seçin')
  const durationMs = typeof input.durationMs === 'number' ? Math.min(Math.max(input.durationMs, 15 * 60_000), MAX_SUPPORT_MS) : 3_600_000
  const ref = db.collection(Collections.SOCIAL_SUPPORT_GRANTS).doc()
  const doc = { workspaceId: input.workspaceId, requestedBy: input.requestedBy, reason, scopes, durationMs, status: 'pending', approvedBy: null, approvedAt: null, expiresAt: null, createdAt: now }
  await ref.set(doc)
  await writeWorkspaceAudit(db, { workspaceId: input.workspaceId, actorUid: input.requestedBy, action: 'support.request', targetType: 'supportGrant', targetId: ref.id, detail: { scopes: scopes.join(','), minutes: Math.round(durationMs / 60_000) } }, now)
  return { ok: true, grant: parseGrant(ref.id, doc)! }
}

/** Owner decision. The grant must belong to this workspace. */
export async function decideSupportGrant(
  db: Db,
  input: { workspaceId: string; grantId: string; ownerUid: string; approve: boolean },
  now = Date.now(),
): Promise<{ ok: true; grant: SupportGrant } | StoreErr> {
  const ref = db.collection(Collections.SOCIAL_SUPPORT_GRANTS).doc(input.grantId)
  const snap = await ref.get()
  const g = snap.exists ? parseGrant(snap.id, snap.data()) : null
  if (!g || g.workspaceId !== input.workspaceId) return fail(404, 'not_found', 'Talep bulunamadı')
  if (g.status !== 'pending') return fail(409, 'not_pending', 'Talep beklemede değil')
  const update = input.approve ? { status: 'active', approvedBy: input.ownerUid, approvedAt: now, expiresAt: now + g.durationMs } : { status: 'denied', approvedBy: input.ownerUid, approvedAt: now }
  await ref.update(update)
  await writeWorkspaceAudit(db, { workspaceId: input.workspaceId, actorUid: input.ownerUid, action: input.approve ? 'support.approve' : 'support.deny', targetType: 'supportGrant', targetId: g.id }, now)
  return { ok: true, grant: { ...g, ...(update as Partial<SupportGrant>) } }
}

/** Is there an ACTIVE, unexpired grant for this admin, workspace and scope? */
export async function hasActiveSupportGrant(db: Db, workspaceId: string, adminUid: string, scope: SupportScope, now = Date.now()): Promise<boolean> {
  const snap = await db.collection(Collections.SOCIAL_SUPPORT_GRANTS).where('workspaceId', '==', workspaceId).where('requestedBy', '==', adminUid).limit(20).get()
  return snap.docs
    .map((d: { id: string; data: () => Record<string, unknown> }) => parseGrant(d.id, d.data()))
    .some((g: SupportGrant | null) => !!g && g.status === 'active' && g.expiresAt !== null && g.expiresAt > now && g.scopes.includes(scope))
}
