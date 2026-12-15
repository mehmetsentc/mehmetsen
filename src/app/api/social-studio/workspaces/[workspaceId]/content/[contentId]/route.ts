/**
 * PATCH { text, … } düzenle · POST { action }:
 *   submit | approve | reject | test_publish (platforma istek göndermez)
 *   publish { scheduledAt? } | cancel | check { accountId } → yayın geçidi (studio/publish.ts)
 * Yayın, yanıt döndükten sonra sürer: tarayıcı kapansa da iş kuyruktan tamamlanır.
 */
import { after } from 'next/server'
import { getAdminStorage } from '@/lib/firebase/admin'
import { requireWorkspace } from '@/lib/social/workspace/guard'
import type { WorkspacePermission } from '@/lib/social/workspace/permissions'
import { db, readBody, storeResult, wsJson } from '@/lib/social/workspace/routeKit'
import { moveContent, saveContent, testPublish } from '@/lib/social/studio/content'
import { cancelPublish, checkTarget, enqueuePublish, runWorkspaceJobs } from '@/lib/social/studio/publish'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 800

type Ctx = { params: Promise<{ workspaceId: string; contentId: string }> }

export async function PATCH(request: Request, { params }: Ctx) {
  const { workspaceId, contentId } = await params
  const g = await requireWorkspace(request, workspaceId, 'content:draft', { mutation: true })
  if ('response' in g) return g.response
  return storeResult(await saveContent(db(), { workspaceId: g.access.workspace.id, actorUid: g.access.uid, id: contentId, raw: await readBody(request) }))
}

const NEED: Record<string, WorkspacePermission> = { submit: 'content:draft', approve: 'content:approve', reject: 'content:approve', test_publish: 'content:publish', publish: 'content:publish', check: 'content:publish', cancel: 'content:cancel' }

export async function POST(request: Request, { params }: Ctx) {
  const { workspaceId, contentId } = await params
  const body = await readBody(request)
  const action = typeof body.action === 'string' && Object.hasOwn(NEED, body.action) ? body.action : null
  const g = await requireWorkspace(request, workspaceId, action ? NEED[action]! : 'content:draft', { mutation: true })
  if ('response' in g) return g.response
  if (!action) return wsJson({ error: 'İşlem geçersiz', code: 'invalid_action' }, 400)
  const base = { workspaceId: g.access.workspace.id, actorUid: g.access.uid, id: contentId }
  if (action === 'test_publish') return storeResult(await testPublish(db(), { ...base, isTestWorkspace: g.access.workspace.isTest, requireApproval: g.access.workspace.settings.requirePublishApproval }))
  if (action === 'publish') {
    const r = await enqueuePublish(db(), { access: g.access, id: contentId, scheduledAt: body.scheduledAt })
    if (r.ok && !r.scheduledAt) after(() => runWorkspaceJobs({ db: db(), bucket: getAdminStorage().bucket() }, r.jobIds))
    return r.ok ? wsJson({ ok: true, queued: r.jobIds.length, scheduledAt: r.scheduledAt }, 202) : storeResult(r)
  }
  if (action === 'cancel') return storeResult(await cancelPublish(db(), base))
  if (action === 'check') return storeResult(await checkTarget(db(), { access: g.access, id: contentId, accountId: body.accountId }))
  return storeResult(await moveContent(db(), { ...base, action: action as 'submit' | 'approve' | 'reject', role: g.access.role, requireApproval: g.access.workspace.settings.requirePublishApproval }))
}
