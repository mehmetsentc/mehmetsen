/** GET / DELETE ortak işleyici · POST aynı mağaza işlevi, müşteri paneli bağlantısıyla. E-posta gönderilmez. */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { createInvitation } from '@/lib/social/workspace/store'
import { db, readBody, storeResult, wsJson, type Ctx } from '@/lib/social/workspace/routeKit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export { GET, DELETE } from '@/app/api/admin/social/workspaces/[workspaceId]/invitations/route'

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
  // Belirteç yalnız adres parçasında (#): sunucu günlüğüne ve Referer'a girmez.
  return wsJson({ ok: true, invitation: r.invitation, acceptPath: `/social-studio/invite#${r.token}` })
}
