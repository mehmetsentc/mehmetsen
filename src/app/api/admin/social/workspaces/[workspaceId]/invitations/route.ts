/**
 * GET    pending/past invitations (members:invite)
 * POST   { email, role } → returns the one-time accept link ONCE.
 *        Faz 02: no e-mail is sent; real customer invitations stay off
 *        (only test workspaces exist).
 * DELETE ?id=<inviteId> → revoke (members:invite)
 */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { createInvitation, listInvitations, revokeInvitation } from '@/lib/social/workspace/store'
import { db, readBody, storeResult, wsJson, type Ctx } from '@/lib/social/workspace/routeKit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'members:invite', { mutation: false })
  if ('response' in g) return g.response
  const invites = await listInvitations(db(), g.access.workspace.id)
  // Invitation ids are token hashes: expose only a short prefix.
  return wsJson({ invitations: invites.map((i) => ({ ...i, id: i.id, ref: i.id.slice(0, 12) })) })
}

export async function POST(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'members:invite', { mutation: true })
  if ('response' in g) return g.response
  const body = await readBody(request)
  const r = await createInvitation(db(), {
    workspaceId: g.access.workspace.id,
    email: body.email,
    role: body.role,
    actorUid: g.access.uid,
    actorRole: g.access.role,
    inviteDomain: g.access.workspace.settings.inviteDomain,
  })
  if (!r.ok) return storeResult(r)
  return wsJson({ ok: true, invitation: r.invitation, acceptPath: `/admin/social/workspace/accept#${r.token}` })
}

export async function DELETE(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'members:invite', { mutation: true })
  if ('response' in g) return g.response
  const id = new URL(request.url).searchParams.get('id') ?? ''
  if (!/^[a-f0-9]{64}$/.test(id)) return wsJson({ error: 'Davet bulunamadı', code: 'not_found' }, 404)
  return storeResult(await revokeInvitation(db(), g.access.workspace.id, id, g.access.uid))
}
