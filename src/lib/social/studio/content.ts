/**
 * Çalışma alanı içerik taslakları ve DENEME yayını (Faz 03 §17).
 *
 * Deneme yayını hiçbir platforma istek göndermez: hedef, izin, medya ve metin
 * kurallarını denetler, sonucu «deneme» olarak kaydeder. Gerçek müşteri yayını
 * Composer fazındadır (Faz 11) ve mevcut yayın defterini kullanacaktır; burada
 * ikinci bir yayın motoru kurulmaz.
 */
import { Collections } from '@/lib/firebase/collections'
import { parseSocialAccount, type SocialAccount, type SocialAccountPlatform } from '../accounts/types'
import { writeWorkspaceAudit, type Db } from '../workspace/store'
import { toStudioAccount } from './view'
import { parseMedia, type WorkspaceMedia } from './media'

export const CONTENT_STATUSES = ['draft', 'submitted', 'approved', 'rejected', 'test_published'] as const
export type ContentStatus = (typeof CONTENT_STATUSES)[number]

export interface TestTargetResult {
  accountId: string
  platform: SocialAccountPlatform
  label: string
  ok: boolean
  reason: string | null
}
export interface WorkspaceContent {
  id: string
  workspaceId: string
  text: string
  mediaIds: string[]
  accountIds: string[]
  status: ContentStatus
  createdBy: string
  createdAt: number
  updatedAt: number
  decidedBy: string | null
  /** Son deneme. `simulated` her zaman true: platforma gönderilmedi. */
  test: { at: number; by: string; simulated: true; results: TestTargetResult[] } | null
}

type Err = { ok: false; status: number; code: string; message: string }
const fail = (status: number, code: string, message: string): Err => ({ ok: false, status, code, message })
const ID = /^[A-Za-z0-9_-]{1,64}$/
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

export function parseContent(id: string, raw: unknown): WorkspaceContent | null {
  const r = (raw && typeof raw === 'object' ? raw : null) as Record<string, unknown> | null
  if (!r || typeof r.workspaceId !== 'string' || typeof r.text !== 'string' || typeof r.createdBy !== 'string') return null
  if (!(CONTENT_STATUSES as readonly unknown[]).includes(r.status)) return null
  return {
    id,
    workspaceId: r.workspaceId,
    text: r.text,
    mediaIds: strs(r.mediaIds),
    accountIds: strs(r.accountIds),
    status: r.status as ContentStatus,
    createdBy: r.createdBy,
    createdAt: Number(r.createdAt) || 0,
    updatedAt: Number(r.updatedAt) || 0,
    decidedBy: typeof r.decidedBy === 'string' ? r.decidedBy : null,
    test: r.test && typeof r.test === 'object' ? (r.test as WorkspaceContent['test']) : null,
  }
}

const col = (db: Db) => db.collection(Collections.SOCIAL_WORKSPACE_CONTENT)

async function accountsOf(db: Db, workspaceId: string, ids: string[]): Promise<SocialAccount[] | null> {
  if (ids.length === 0) return []
  const snaps = (await db.getAll(...ids.map((id) => db.collection(Collections.SOCIAL_ACCOUNTS).doc(id)))) as Array<{ id: string; exists: boolean; data: () => unknown }>
  const rows = snaps.map((s) => (s.exists ? parseSocialAccount(s.id, s.data()) : null))
  return rows.every((a) => a && a.ownership.workspaceId === workspaceId) ? (rows as SocialAccount[]) : null
}
async function mediaOf(db: Db, workspaceId: string, ids: string[]): Promise<WorkspaceMedia[] | null> {
  if (ids.length === 0) return []
  const snaps = (await db.getAll(...ids.map((id) => db.collection(Collections.SOCIAL_WORKSPACE_MEDIA).doc(id)))) as Array<{ id: string; exists: boolean; data: () => unknown }>
  const rows = snaps.map((s) => (s.exists ? parseMedia(s.id, s.data()) : null))
  return rows.every((m) => m && m.workspaceId === workspaceId) ? (rows as WorkspaceMedia[]) : null
}

/** Belge kimliği sırasıyla (bileşik dizin gerekmez); en yeni üstte olsun diye kimlik zaman önekli. */
export async function listContent(db: Db, workspaceId: string, limit = 50): Promise<WorkspaceContent[]> {
  const snap = await col(db).where('workspaceId', '==', workspaceId).orderBy('__name__', 'asc').limit(Math.min(limit, 100)).get()
  return (snap.docs as Array<{ id: string; data: () => unknown }>).map((d) => parseContent(d.id, d.data())).filter((c): c is WorkspaceContent => !!c && c.workspaceId === workspaceId)
}

/** Azalan zaman öneki: küçük kimlik = daha yeni kayıt. */
function contentId(now: number): string {
  return `${(9_999_999_999_999 - now).toString(36).padStart(9, '0')}_${Math.random().toString(36).slice(2, 10)}`
}

export async function saveContent(
  db: Db,
  input: { workspaceId: string; actorUid: string; id?: string | null; raw: Record<string, unknown> },
  now = Date.now(),
): Promise<{ ok: true; content: WorkspaceContent } | Err> {
  const text = typeof input.raw.text === 'string' ? input.raw.text.trim() : ''
  if (text.length > 5000) return fail(400, 'text_too_long', 'Metin en çok 5.000 karakter olabilir')
  const mediaIds = [...new Set(strs(input.raw.mediaIds))].slice(0, 10)
  const accountIds = [...new Set(strs(input.raw.accountIds))].slice(0, 50)
  if (!text && mediaIds.length === 0) return fail(400, 'empty', 'Metin yazın ya da medya ekleyin')
  if (mediaIds.some((i) => !ID.test(i)) || accountIds.some((i) => !ID.test(i) && !/^[a-z]+_[0-9A-Za-z_-]{1,64}$/.test(i))) return fail(404, 'not_found', 'Kayıt bulunamadı')
  if (!(await accountsOf(db, input.workspaceId, accountIds))) return fail(404, 'account_not_found', 'Hesap bulunamadı')
  if (!(await mediaOf(db, input.workspaceId, mediaIds))) return fail(404, 'media_not_found', 'Medya bulunamadı')
  if (input.id && !ID.test(input.id)) return fail(404, 'not_found', 'İçerik bulunamadı')
  const ref = col(db).doc(input.id ?? contentId(now))
  const r = await db.runTransaction(async (tx: Db) => {
    const snap = input.id ? await tx.get(ref) : null
    const prev = snap?.exists ? parseContent(snap.id, snap.data()) : null
    if (input.id && (!prev || prev.workspaceId !== input.workspaceId)) return fail(404, 'not_found', 'İçerik bulunamadı')
    const doc = {
      workspaceId: input.workspaceId,
      text,
      mediaIds,
      accountIds,
      // Düzenlenen içerik yeniden taslaktır: eski onay yeni metne taşınmaz.
      status: 'draft' as ContentStatus,
      createdBy: prev?.createdBy ?? input.actorUid,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
      decidedBy: null,
      test: prev?.test ?? null,
    }
    if (prev) tx.update(ref, doc)
    else tx.create(ref, doc)
    return { ok: true as const, content: parseContent(ref.id, doc)! }
  })
  if (r.ok) await writeWorkspaceAudit(db, { workspaceId: input.workspaceId, actorUid: input.actorUid, action: input.id ? 'content.update' : 'content.create', targetType: 'content', targetId: ref.id, detail: { accounts: accountIds.length, media: mediaIds.length } }, now)
  return r
}

const NEXT: Record<'submit' | 'approve' | 'reject', { from: ContentStatus[]; to: ContentStatus }> = {
  submit: { from: ['draft', 'rejected'], to: 'submitted' },
  approve: { from: ['submitted'], to: 'approved' },
  reject: { from: ['submitted', 'approved'], to: 'rejected' },
}

export async function moveContent(db: Db, input: { workspaceId: string; actorUid: string; id: string; action: 'submit' | 'approve' | 'reject' }, now = Date.now()): Promise<{ ok: true; status: ContentStatus } | Err> {
  if (!ID.test(input.id)) return fail(404, 'not_found', 'İçerik bulunamadı')
  const ref = col(db).doc(input.id)
  const step = NEXT[input.action]
  const r = await db.runTransaction(async (tx: Db) => {
    const snap = await tx.get(ref)
    const c = snap.exists ? parseContent(snap.id, snap.data()) : null
    if (!c || c.workspaceId !== input.workspaceId) return fail(404, 'not_found', 'İçerik bulunamadı')
    if (!step.from.includes(c.status)) return fail(409, 'invalid_state', 'İçerik bu adım için uygun durumda değil')
    tx.update(ref, { status: step.to, updatedAt: now, ...(input.action === 'submit' ? {} : { decidedBy: input.actorUid }) })
    return { ok: true as const, status: step.to }
  })
  if (r.ok) await writeWorkspaceAudit(db, { workspaceId: input.workspaceId, actorUid: input.actorUid, action: `content.${input.action}`, targetType: 'content', targetId: input.id }, now)
  return r
}

const TEXT_MAX: Record<SocialAccountPlatform, number> = { facebook: 63_206, instagram: 2200, threads: 500, tiktok: 2200, youtube: 5000 }
const NAME: Record<SocialAccountPlatform, string> = { facebook: 'Facebook', instagram: 'Instagram', threads: 'Threads', tiktok: 'TikTok', youtube: 'YouTube' }

export function targetProblem(a: SocialAccount, text: string, media: WorkspaceMedia[], now: number): string | null {
  const v = toStudioAccount(a, now)
  if (!v.publishReady) return v.connection === 'paused' ? 'Hesap duraklatılmış' : 'Hesap yayına hazır değil; yeniden bağlayın'
  const video = media.some((m) => m.contentType.startsWith('video/'))
  if ((a.platform === 'tiktok' || a.platform === 'youtube') && !video) return `${NAME[a.platform]} video ister`
  if (a.platform === 'instagram' && media.length === 0) return 'Instagram görsel ya da video ister'
  if (text.length > TEXT_MAX[a.platform]) return `${NAME[a.platform]} metin sınırı ${TEXT_MAX[a.platform]} karakter`
  return null
}

export async function testPublish(
  db: Db,
  input: { workspaceId: string; actorUid: string; id: string; isTestWorkspace: boolean; requireApproval: boolean },
  now = Date.now(),
): Promise<{ ok: true; simulated: true; results: TestTargetResult[] } | Err> {
  if (!input.isTestWorkspace) return fail(409, 'composer_not_released', 'Müşteri yayını henüz açılmadı')
  if (!ID.test(input.id)) return fail(404, 'not_found', 'İçerik bulunamadı')
  const ref = col(db).doc(input.id)
  const snap = await ref.get()
  const c = snap.exists ? parseContent(snap.id, snap.data()) : null
  if (!c || c.workspaceId !== input.workspaceId) return fail(404, 'not_found', 'İçerik bulunamadı')
  if (input.requireApproval && c.status !== 'approved') return fail(409, 'approval_required', 'Bu çalışma alanında yayın için onay gerekiyor')
  if (c.accountIds.length === 0) return fail(400, 'no_target', 'En az bir hesap seçin')
  const [accounts, media] = await Promise.all([accountsOf(db, input.workspaceId, c.accountIds), mediaOf(db, input.workspaceId, c.mediaIds)])
  if (!accounts) return fail(404, 'account_not_found', 'Hesap bulunamadı')
  if (!media) return fail(404, 'media_not_found', 'Medya bulunamadı')
  const results: TestTargetResult[] = accounts.map((a) => {
    const reason = targetProblem(a, c.text, media, now)
    return { accountId: a.id, platform: a.platform, label: a.username ? `@${a.username}` : a.displayName, ok: !reason, reason }
  })
  const passed = results.every((r) => r.ok)
  await ref.update({ status: passed ? 'test_published' : c.status, updatedAt: now, test: { at: now, by: input.actorUid, simulated: true, results } })
  await writeWorkspaceAudit(db, { workspaceId: input.workspaceId, actorUid: input.actorUid, action: 'content.test_publish', targetType: 'content', targetId: c.id, detail: { simulated: true, ok: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length } }, now)
  return { ok: true, simulated: true, results }
}
