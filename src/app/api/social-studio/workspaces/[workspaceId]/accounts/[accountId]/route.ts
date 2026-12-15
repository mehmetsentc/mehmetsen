/** GET hesap ayrıntısı (accounts:view) · DELETE bağlantıyı kaldır (accounts:disconnect). */
import { wsJson } from '@/lib/social/workspace/routeKit'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { writeWorkspaceAudit } from '@/lib/social/workspace/store'
import { requireWorkspaceAccount, workspaceActor, type AccountCtx } from '@/lib/social/studio/guard'
import { invalidateAccountCounts } from '@/lib/social/studio/accountPages'
import { toStudioAccountDetail } from '@/lib/social/studio/view'
import { providerAdapter } from '@/lib/social/providers/adapters'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: AccountCtx) {
  const { workspaceId, accountId } = await params
  const g = await requireWorkspaceAccount(request, workspaceId, accountId, 'accounts:view', { mutation: false })
  if ('response' in g) return g.response
  return wsJson({ account: toStudioAccountDetail(g.account, Date.now()) })
}

export async function DELETE(request: Request, { params }: AccountCtx) {
  const { workspaceId, accountId } = await params
  const g = await requireWorkspaceAccount(request, workspaceId, accountId, 'accounts:disconnect', { mutation: true })
  if ('response' in g) return g.response
  const actor = await workspaceActor(g.access)
  const adapter = providerAdapter(g.account.platform)
  if (!actor || !adapter) return wsJson({ error: 'Hesap bulunamadı', code: 'not_found' }, 404)
  const r = await adapter.disconnect(actor, g.account.id)
  if (!r.ok) return wsJson({ error: r.message, code: r.code }, r.status)
  invalidateAccountCounts(g.access.workspace.id)
  await writeWorkspaceAudit(getAdminFirestore(), { workspaceId: g.access.workspace.id, actorUid: g.access.uid, action: 'account.disconnect', targetType: 'account', targetId: g.account.id, detail: { platform: g.account.platform } })
  return wsJson({ ok: true, jobsCancelled: r.jobsCancelled, rulesDisabled: r.rulesDisabled })
}
