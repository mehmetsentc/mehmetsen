/**
 * POST  platform super admin → request time-boxed support access
 *       (reason, scopes, duration ≤ 4 h). Never a membership, never tokens.
 * PATCH { grantId, approve } → a WORKSPACE OWNER decides (ai:policy is owner-only,
 *       used here as the "owner" permission).
 */
import { requireSignedInUser, requireWorkspace, isPlatformSuperAdmin } from '@/lib/social/workspace/guard'
import { isWorkspacesEnabled } from '@/lib/social/workspace/flags'
import { decideSupportGrant, requestSupportGrant } from '@/lib/social/workspace/supportAccess'
import { isWorkspaceIdShape } from '@/lib/social/workspace/types'
import { db, readBody, storeResult, wsJson, type Ctx } from '@/lib/social/workspace/routeKit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const auth = await requireSignedInUser(request, { mutation: true })
  if ('response' in auth) return auth.response
  if (!isWorkspacesEnabled()) return wsJson({ error: 'Özellik kapalı', code: 'feature_disabled' }, 404)
  if (!(await isPlatformSuperAdmin(auth.user.uid))) return wsJson({ error: 'Bu işlem için yetkiniz yok', code: 'forbidden' }, 403)
  if (!isWorkspaceIdShape(workspaceId)) return wsJson({ error: 'Çalışma alanı bulunamadı', code: 'not_found' }, 404)
  const body = await readBody(request)
  return storeResult(await requestSupportGrant(db(), { workspaceId, requestedBy: auth.user.uid, reason: body.reason, scopes: body.scopes, durationMs: body.durationMs }))
}

export async function PATCH(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'ai:policy', { mutation: true })
  if ('response' in g) return g.response
  const body = await readBody(request)
  if (typeof body.grantId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(body.grantId)) return wsJson({ error: 'Talep bulunamadı', code: 'not_found' }, 404)
  return storeResult(await decideSupportGrant(db(), { workspaceId: g.access.workspace.id, grantId: body.grantId, ownerUid: g.access.uid, approve: body.approve === true }))
}
