/**
 * Pure-ish authorization core (db injected) shared by the HTTP guard, the
 * worker, the webhook router and the tests.
 */
import { roleAllows, type WorkspacePermission } from './permissions'
import { getMembership, getWorkspace, isMembershipActive, isWorkspaceUsable, type Db } from './store'
import { loadReviewerGate, type ReviewerGate } from './reviewerGate'
import { isWorkspaceIdShape, type Workspace, type WorkspaceMembership, type WorkspaceRole } from './types'

export interface WorkspaceAccess {
  uid: string
  workspace: Workspace
  membership: WorkspaceMembership
  role: WorkspaceRole
  /** Yalnız `reviewer` alanında dolu: geçerli izin listesi. */
  reviewer: ReviewerGate | null
}

export type AuthzResult = { ok: true; access: WorkspaceAccess } | { ok: false; status: number; code: string; message: string }

const NOT_FOUND = { ok: false as const, status: 404, code: 'not_found', message: 'Çalışma alanı bulunamadı' }

export async function authorizeCore(db: Db, uid: string, workspaceId: unknown, permission: WorkspacePermission, now = Date.now()): Promise<AuthzResult> {
  if (!uid || !isWorkspaceIdShape(workspaceId)) return NOT_FOUND
  const [membership, workspace] = await Promise.all([getMembership(db, workspaceId, uid), getWorkspace(db, workspaceId)])
  if (!membership || membership.uid !== uid || membership.workspaceId !== workspaceId) return NOT_FOUND
  if (!isMembershipActive(membership, now)) return NOT_FOUND
  if (!isWorkspaceUsable(workspace, now)) return NOT_FOUND
  const reviewer = await loadReviewerGate(db, workspace!, uid, now)
  if (workspace!.kind === 'reviewer' && !reviewer) return NOT_FOUND
  if (!roleAllows(membership.role, permission)) return { ok: false, status: 403, code: 'forbidden', message: 'Bu işlem için yetkiniz yok' }
  return { ok: true, access: { uid, workspace: workspace!, membership, role: membership.role, reviewer } }
}

/**
 * Record ownership check (step 5): a record of another workspace is reported
 * exactly like a missing record.
 */
export function assertInWorkspace<T extends { workspaceId?: string | null }>(
  record: T | null | undefined,
  workspaceId: string,
): { ok: true; record: T } | { ok: false; status: 404; code: 'not_found'; message: string } {
  if (!record || !record.workspaceId || record.workspaceId !== workspaceId) return { ok: false, status: 404, code: 'not_found', message: 'Kayıt bulunamadı' }
  return { ok: true, record }
}
