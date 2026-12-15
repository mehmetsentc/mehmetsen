/**
 * GET   members of the workspace (members:view)
 * PATCH { uid, role? , status? } — role change (members:role) or
 *       suspend / reactivate / remove (members:remove). Escalation and
 *       last-owner rules are enforced in store.changeMember.
 */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { changeMember, listMembers } from '@/lib/social/workspace/store'
import { db, readBody, storeResult, wsJson, type Ctx } from '@/lib/social/workspace/routeKit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'members:view', { mutation: false })
  if ('response' in g) return g.response
  const members = (await listMembers(db(), g.access.workspace.id)).filter((m) => m.status !== 'removed')
  // Display data for members of THIS workspace only (no other user is looked up).
  const profiles = new Map<string, { email: string | null; displayName: string | null }>()
  try {
    const { getAdminAuth } = await import('@/lib/firebase/admin')
    const res = await getAdminAuth().getUsers(members.slice(0, 100).map((m) => ({ uid: m.uid })))
    for (const u of res.users) profiles.set(u.uid, { email: u.email ?? null, displayName: u.displayName ?? null })
  } catch {
    /* profiles are optional */
  }
  return wsJson({
    members: members.map((m) => ({ ...m, email: profiles.get(m.uid)?.email ?? null, displayName: profiles.get(m.uid)?.displayName ?? null, isMe: m.uid === g.access.uid })),
    myRole: g.access.role,
  })
}

export async function PATCH(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const body = await readBody(request)
  const permission = body.status !== undefined ? 'members:remove' : 'members:role'
  const g = await requireWorkspace(request, workspaceId, permission, { mutation: true })
  if ('response' in g) return g.response
  if (typeof body.uid !== 'string' || !body.uid) return wsJson({ error: 'Üye seçilmedi', code: 'invalid' }, 400)
  if (body.role !== undefined && body.status !== undefined) {
    const { roleAllows } = await import('@/lib/social/workspace/permissions')
    if (!roleAllows(g.access.role, 'members:role')) return wsJson({ error: 'Bu işlem için yetkiniz yok', code: 'forbidden' }, 403)
  }
  return storeResult(
    await changeMember(db(), {
      workspaceId: g.access.workspace.id,
      actorUid: g.access.uid,
      actorRole: g.access.role,
      targetUid: body.uid,
      change: { role: body.role, status: body.status },
    }),
  )
}
