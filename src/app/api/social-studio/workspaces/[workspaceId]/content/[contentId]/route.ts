/**
 * PATCH { text, … } düzenle · POST { action: submit | approve | reject | test_publish }.
 * test_publish platforma istek göndermez (content.ts).
 */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import type { WorkspacePermission } from '@/lib/social/workspace/permissions'
import { db, readBody, storeResult, wsJson } from '@/lib/social/workspace/routeKit'
import { moveContent, saveContent, testPublish } from '@/lib/social/studio/content'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ workspaceId: string; contentId: string }> }

export async function PATCH(request: Request, { params }: Ctx) {
  const { workspaceId, contentId } = await params
  const g = await requireWorkspace(request, workspaceId, 'content:draft', { mutation: true })
  if ('response' in g) return g.response
  return storeResult(await saveContent(db(), { workspaceId: g.access.workspace.id, actorUid: g.access.uid, id: contentId, raw: await readBody(request) }))
}

const NEED: Record<string, WorkspacePermission> = { submit: 'content:draft', approve: 'content:approve', reject: 'content:approve', test_publish: 'content:publish' }

export async function POST(request: Request, { params }: Ctx) {
  const { workspaceId, contentId } = await params
  const body = await readBody(request)
  const action = typeof body.action === 'string' && Object.hasOwn(NEED, body.action) ? body.action : null
  const g = await requireWorkspace(request, workspaceId, action ? NEED[action]! : 'content:draft', { mutation: true })
  if ('response' in g) return g.response
  if (!action) return wsJson({ error: 'İşlem geçersiz', code: 'invalid_action' }, 400)
  const base = { workspaceId: g.access.workspace.id, actorUid: g.access.uid, id: contentId }
  if (action === 'test_publish') return storeResult(await testPublish(db(), { ...base, isTestWorkspace: g.access.workspace.isTest, requireApproval: g.access.workspace.settings.requirePublishApproval }))
  return storeResult(await moveContent(db(), { ...base, action: action as 'submit' | 'approve' | 'reject' }))
}
