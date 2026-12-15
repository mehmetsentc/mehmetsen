/**
 * GET ?platform&status&q&sort&limit&cursor — social accounts of THIS workspace
 * (accounts:view), one cursor page at a time (Faz 03; replaces the fixed 500 limit).
 * Public fields only (toPublicSocialAccount: no token, no secret).
 */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { toPublicSocialAccount } from '@/lib/social/accounts/types'
import { listWorkspaceAccountPage, parseAccountPageQuery } from '@/lib/social/studio/accountPages'
import { db, wsJson, type Ctx } from '@/lib/social/workspace/routeKit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'accounts:view', { mutation: false })
  if ('response' in g) return g.response
  const r = await listWorkspaceAccountPage(db(), g.access.workspace.id, { ...parseAccountPageQuery(new URL(request.url).searchParams), brandAccountIds: null })
  if (!r.ok) return wsJson({ error: 'Liste okunamadı', code: r.code }, r.code === 'invalid_cursor' ? 400 : 409)
  return wsJson({ accounts: r.accounts.map((a) => toPublicSocialAccount(a)), nextCursor: r.nextCursor })
}
