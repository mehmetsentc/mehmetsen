/**
 * POST /api/admin/social/workspaces/invitations/accept { token }
 * Signed-in user whose VERIFIED e-mail equals the invited e-mail. Single use,
 * 7-day expiry, workspace-bound (store.acceptInvitation).
 */
import { requireSignedInUser } from '@/lib/social/workspace/guard'
import { isWorkspacesEnabled } from '@/lib/social/workspace/flags'
import { acceptInvitation } from '@/lib/social/workspace/store'
import { db, readBody, storeResult, wsJson } from '@/lib/social/workspace/routeKit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const auth = await requireSignedInUser(request, { mutation: true })
  if ('response' in auth) return auth.response
  if (!isWorkspacesEnabled()) return wsJson({ error: 'Özellik kapalı', code: 'feature_disabled' }, 404)
  const body = await readBody(request)
  return storeResult(await acceptInvitation(db(), { token: body.token, uid: auth.user.uid, email: auth.user.email, emailVerified: auth.user.emailVerified }))
}
