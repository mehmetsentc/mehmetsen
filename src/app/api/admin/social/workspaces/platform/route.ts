/**
 * GET /api/admin/social/workspaces/platform — PLATFORM SUPER ADMIN inventory.
 * Operational metadata only (PlatformWorkspaceView): counts, kind, status,
 * test flag, AI processing flag. Never member e-mails, messages, tokens or media.
 */
import { requireSignedInUser, isPlatformSuperAdmin } from '@/lib/social/workspace/guard'
import { isWorkspacesEnabled } from '@/lib/social/workspace/flags'
import { Collections } from '@/lib/firebase/collections'
import { parseWorkspace } from '@/lib/social/workspace/store'
import type { PlatformWorkspaceView } from '@/lib/social/workspace/platformBoundary'
import { db, wsJson } from '@/lib/social/workspace/routeKit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await requireSignedInUser(request, { mutation: false })
  if ('response' in auth) return auth.response
  if (!isWorkspacesEnabled()) return wsJson({ error: 'Özellik kapalı', code: 'feature_disabled' }, 404)
  if (!(await isPlatformSuperAdmin(auth.user.uid))) return wsJson({ error: 'Bu işlem için yetkiniz yok', code: 'forbidden' }, 403)
  const snap = await db().collection(Collections.SOCIAL_WORKSPACES).limit(200).get()
  const out: PlatformWorkspaceView[] = []
  for (const d of snap.docs) {
    const w = parseWorkspace(d.id, d.data())
    if (!w) continue
    // count() aggregation: 1 billed read per 1000 index entries, not per doc.
    const [m, a] = await Promise.all([
      db().collection(Collections.SOCIAL_WORKSPACE_MEMBERS).where('workspaceId', '==', w.id).where('status', '==', 'active').count().get(),
      db().collection(Collections.SOCIAL_ACCOUNTS).where('ownership.workspaceId', '==', w.id).count().get(),
    ])
    out.push({ id: w.id, name: w.name, kind: w.kind, status: w.status, isTest: w.isTest, memberCount: m.data().count, accountCount: a.data().count, createdAt: w.createdAt, expiresAt: w.expiresAt, aiMessageProcessing: w.settings.aiMessageProcessing })
  }
  return wsJson({ workspaces: out })
}
