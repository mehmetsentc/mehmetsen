/**
 * GET ?account= gönderi ayrıntısı (workspace:view)
 * PATCH { text, … } düzenle · POST { action }:
 *   submit | approve | reject | test_publish (platforma istek göndermez)
 *   publish { scheduledAt? } | cancel | check { accountId } → yayın geçidi (studio/publish.ts)
 *   edit_post { accountId, text } | remove_post { accountId } → yayınlanmış gönderi (studio/posts.ts)
 * Yayın, yanıt döndükten sonra sürer: tarayıcı kapansa da iş kuyruktan tamamlanır.
 */
import { after } from 'next/server'
import { getAdminStorage } from '@/lib/firebase/admin'
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { roleAllows, type WorkspacePermission } from '@/lib/social/workspace/permissions'
import { db, readBody, storeResult, wsJson } from '@/lib/social/workspace/routeKit'
import { moveContent, saveContent, testPublish } from '@/lib/social/studio/content'
import { managePost, postDetail } from '@/lib/social/studio/posts'
import { cancelPublish, checkTarget, enqueuePublish, runWorkspaceJobs } from '@/lib/social/studio/publish'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 800

type Ctx = { params: Promise<{ workspaceId: string; contentId: string }> }

/** Kişi adları yalnız bu gönderide geçenler için; e-posta yalnız üyeleri görme yetkisiyle. */
async function people(uids: Array<string | null | undefined>, withEmail: boolean): Promise<Record<string, string>> {
  const ids = [...new Set(uids.filter((u): u is string => !!u))].slice(0, 20)
  if (!ids.length) return {}
  try {
    const { getAdminAuth } = await import('@/lib/firebase/admin')
    const { users } = await getAdminAuth().getUsers(ids.map((uid) => ({ uid })))
    return Object.fromEntries(users.map((u) => [u.uid, u.displayName ?? (withEmail ? u.email : null) ?? 'Ekip üyesi']))
  } catch {
    return {} // adlar isteğe bağlıdır
  }
}

export async function GET(request: Request, { params }: Ctx) {
  const { workspaceId, contentId } = await params
  const g = await requireWorkspace(request, workspaceId, 'workspace:view', { mutation: false })
  if ('response' in g) return g.response
  const r = await postDetail(db(), g.access, contentId, new URL(request.url).searchParams.get('account'))
  if (!r.ok) return storeResult(r)
  const p = r.post
  return wsJson({ ...r, people: await people([p.createdBy, p.approvedBy, p.edited?.by, p.removed?.by, ...r.history.map((h) => h.by)], roleAllows(g.access.role, 'members:view')) })
}

export async function PATCH(request: Request, { params }: Ctx) {
  const { workspaceId, contentId } = await params
  const g = await requireWorkspace(request, workspaceId, 'content:draft', { mutation: true })
  if ('response' in g) return g.response
  return storeResult(await saveContent(db(), { workspaceId: g.access.workspace.id, actorUid: g.access.uid, id: contentId, raw: await readBody(request) }))
}

const NEED: Record<string, WorkspacePermission> = { submit: 'content:draft', approve: 'content:approve', reject: 'content:approve', test_publish: 'content:publish', publish: 'content:publish', check: 'content:publish', cancel: 'content:cancel', edit_post: 'content:publish', remove_post: 'content:publish' }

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
  if (action === 'edit_post' || action === 'remove_post') return storeResult(await managePost(db(), { access: g.access, id: contentId, accountId: body.accountId, change: action === 'remove_post' ? 'remove' : { text: body.text } }))
  return storeResult(await moveContent(db(), { ...base, action: action as 'submit' | 'approve' | 'reject', role: g.access.role, requireApproval: g.access.workspace.settings.requirePublishApproval }))
}
