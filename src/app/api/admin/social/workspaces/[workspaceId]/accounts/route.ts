/**
 * GET — social accounts of THIS workspace (accounts:view). One query bounded
 * by ownership.workspaceId; never a full-collection read filtered later.
 * Public fields only (toPublicSocialAccount: no token, no secret).
 */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { Collections } from '@/lib/firebase/collections'
import { parseSocialAccount, toPublicSocialAccount } from '@/lib/social/accounts/types'
import { db, wsJson, type Ctx } from '@/lib/social/workspace/routeKit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'accounts:view', { mutation: false })
  if ('response' in g) return g.response
  const snap = await db().collection(Collections.SOCIAL_ACCOUNTS).where('ownership.workspaceId', '==', g.access.workspace.id).limit(500).get()
  const accounts = snap.docs
    .map((d) => parseSocialAccount(d.id, d.data()))
    .filter((a): a is NonNullable<typeof a> => !!a && a.ownership.workspaceId === g.access.workspace.id)
    .map((a) => toPublicSocialAccount(a))
  return wsJson({ accounts })
}
