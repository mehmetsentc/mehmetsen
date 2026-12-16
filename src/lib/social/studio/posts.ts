/**
 * Gönderi Yönetim Merkezi (Faz 04B.2 §11): hesap başına bir satır, süzme, ayrıntı ve
 * yayınlanmış gönderiyi düzenleme / silme. Yetenekler Provider Registry'den okunur.
 *
 * Platformdaki bir gönderiye yalnız yayın defterindeki kayıt üzerinden dokunulur: gönderi
 * kimliği istemciden alınmaz. Platformun «tamam» demesi yetmez; sonuç geri okunur.
 */
import 'server-only'
import { Collections } from '@/lib/firebase/collections'
import { ledgerRecordId, noteRemoval, readLedger, type LedgerRecord } from '../accounts/publishLedger'
import { markTokenRejected, TOKEN_REJECTED_CODES } from '../accounts/connectionCheck'
import { resolvePublishTarget } from '../accounts/resolvePublishTarget'
import { parseSocialAccount, type SocialAccount, type SocialAccountPlatform } from '../accounts/types'
import { providerAdapter } from '../providers/adapters'
import { sameText } from '../providers/customerPublish'
import { postActionProblem, PROVIDERS, type PostAction } from '../providers/registry'
import type { ManageResult } from '../providers/customerPublish'
import { metaCodeFromSafeError } from '../shareResultText'
import type { WorkspaceAccess } from '../workspace/authorize'
import { publishOpen } from '../workspace/flags'
import { reviewerAccountAllowed } from '../workspace/reviewerGate'
import { writeWorkspaceAudit, type Db } from '../workspace/store'
import { isWorkspaceOwned } from '../workspace/workerGuard'
import { accountsOf, loadContent, mediaOf, parseContent, postKind, targetProblem, textFor, type ContentTarget, type WorkspaceContent } from './content'
import { toPublicMedia, type PublicMedia } from './media'
import { aggregateStatus, workspaceJobId, type WorkspaceJob } from './publish'
import type { PostFilter, PostHistoryEntry, PostRow, PostState } from './postTypes'
import { POST_STATES } from './postTypes'

type Err = { ok: false; status: number; code: string; message: string }
const fail = (status: number, code: string, message: string): Err => ({ ok: false, status, code, message })
const contents = (db: Db) => db.collection(Collections.SOCIAL_WORKSPACE_CONTENT)

// ── Liste ───────────────────────────────────────────────────────────────────

function stateOf(c: WorkspaceContent, t: ContentTarget | undefined): PostState {
  if (t) {
    if (t.status === 'QUEUED') return c.scheduledAt ? 'scheduled' : 'queued'
    return ({ PROCESSING: 'publishing', PUBLISHED: 'published', FAILED: 'failed', UNCERTAIN: 'uncertain', CANCELLED: 'cancelled', REMOVED: 'removed' } as const)[t.status]
  }
  return c.status === 'submitted' ? 'pending' : c.status === 'approved' ? 'approved' : c.status === 'rejected' ? 'rejected' : 'draft'
}

function rowOf(c: WorkspaceContent, accountId: string | null, account: SocialAccount | undefined): PostRow {
  const t = accountId && Object.hasOwn(c.targets, accountId) ? c.targets[accountId] : undefined
  const platform = (t?.platform ?? account?.platform ?? null) as SocialAccountPlatform | null
  return {
    contentId: c.id,
    accountId,
    platform,
    label: t?.label ?? (account ? (account.username ? `@${account.username}` : account.displayName) : null),
    state: stateOf(c, t),
    text: t?.edited?.text ?? (platform ? textFor(c, platform) : c.text),
    link: c.link,
    mediaIds: c.mediaIds,
    createdBy: c.createdBy,
    approvedBy: c.approval?.by ?? null,
    approvedAt: c.approval?.at ?? null,
    createdAt: c.createdAt,
    scheduledAt: c.scheduledAt,
    at: t?.at ?? c.updatedAt,
    externalPostId: t?.externalPostId ?? null,
    permalink: t?.status === 'REMOVED' ? null : (t?.permalink ?? null),
    message: t?.message ?? null,
    category: t?.category ?? null,
    edited: t?.edited ? { at: t.edited.at, by: t.edited.by } : null,
    removed: t?.removed ?? null,
  }
}

const BATCH = 100
const MAX_BATCHES = 5
const PAGE_ROWS = 25

export function parsePostFilter(q: URLSearchParams): PostFilter | null {
  const state = q.get('state')
  const platform = q.get('platform')
  const account = q.get('account')
  const cursor = q.get('cursor')
  if (state && !(POST_STATES as readonly string[]).includes(state)) return null
  if (platform && !Object.hasOwn(PROVIDERS, platform)) return null
  if (account && !/^[a-z]+_[0-9A-Za-z_-]{1,64}$/.test(account)) return null
  if (cursor && !/^[A-Za-z0-9_-]{1,64}$/.test(cursor)) return null
  return { state: (state as PostState) || null, platform: platform || null, account: account || null, cursor: cursor || null }
}

/** En yeni üstte. Süzgeç bellekte uygulanır; okuma sayısı sınırlıdır, kaldığı yerden devam eder. */
export async function listPosts(db: Db, workspaceId: string, f: PostFilter): Promise<{ posts: PostRow[]; nextCursor: string | null }> {
  const posts: PostRow[] = []
  let cursor = f.cursor
  for (let i = 0; i < MAX_BATCHES; i++) {
    let q = contents(db).where('workspaceId', '==', workspaceId).orderBy('__name__', 'asc')
    if (cursor) q = q.startAfter(cursor)
    const docs = (await q.limit(BATCH).get()).docs as Array<{ id: string; data: () => unknown }>
    const rows = docs.map((d) => parseContent(d.id, d.data()))
    const ids = [...new Set(rows.flatMap((c) => (c ? c.accountIds.filter((a) => !Object.hasOwn(c.targets, a)) : [])))]
    const snaps = ids.length ? ((await db.getAll(...ids.map((a) => db.collection(Collections.SOCIAL_ACCOUNTS).doc(a)))) as Array<{ id: string; exists: boolean; data: () => unknown }>) : []
    const accounts = new Map(snaps.flatMap((s) => {
      const a = s.exists ? parseSocialAccount(s.id, s.data()) : null
      return a && a.ownership.workspaceId === workspaceId ? [[a.id, a] as const] : []
    }))
    for (const [n, c] of rows.entries()) {
      cursor = docs[n]!.id
      if (c && c.workspaceId === workspaceId) {
        const all = c.accountIds.length ? c.accountIds.map((a) => rowOf(c, a, accounts.get(a))) : [rowOf(c, null, undefined)]
        posts.push(...all.filter((p) => (!f.state || p.state === f.state) && (!f.platform || p.platform === f.platform) && (!f.account || p.accountId === f.account)))
      }
      // Aynı içeriğin satırları bölünmez; imleç içerik sınırındadır.
      if (posts.length >= PAGE_ROWS) return { posts, nextCursor: n < docs.length - 1 || docs.length === BATCH ? cursor : null }
    }
    if (docs.length < BATCH) return { posts, nextCursor: null }
  }
  return { posts, nextCursor: cursor }
}

// ── Ayrıntı ─────────────────────────────────────────────────────────────────

const owned = (c: WorkspaceContent | null, accountId: unknown): c is WorkspaceContent => !!c && (accountId === null || (typeof accountId === 'string' && c.accountIds.includes(accountId)))

async function ledgerOf(db: Db, c: WorkspaceContent, accountId: string): Promise<{ rec: LedgerRecord; recordId: string } | null> {
  const js = await db.collection(Collections.SMM_QUEUE).doc(workspaceJobId(c.id, accountId)).get()
  const j = js.exists ? (js.data() as WorkspaceJob) : null
  const rec = j && j.workspaceId === c.workspaceId ? await readLedger(c.id, accountId, j.format) : null
  return rec && rec.workspaceId === c.workspaceId ? { rec, recordId: ledgerRecordId(c.id, accountId, j!.format) } : null
}

export interface PostDetail {
  post: PostRow
  media: PublicMedia[]
  attempts: number
  history: PostHistoryEntry[]
  /** null = yapılabilir; metin = neden yapılamadığı. Kişinin yetkisi ayrıca denetlenir. */
  actions: Record<PostAction, string | null>
}

export async function postDetail(db: Db, access: WorkspaceAccess, id: string, accountId: string | null): Promise<({ ok: true } & PostDetail) | Err> {
  const ws = access.workspace
  const c = await loadContent(db, ws.id, id)
  if (!owned(c, accountId)) return fail(404, 'not_found', 'Gönderi bulunamadı')
  const [accounts, media, led] = await Promise.all([accountId ? accountsOf(db, ws.id, [accountId]) : [], mediaOf(db, ws.id, c.mediaIds), accountId ? ledgerOf(db, c, accountId) : null])
  const post = rowOf(c, accountId, accounts?.[0])
  const problem = (a: PostAction): string | null => {
    if (post.state !== 'published' || !post.platform) return 'Yalnız yayınlanmış gönderide kullanılır'
    if (!accounts?.[0]) return 'Hesap artık bu çalışma alanında bağlı değil'
    if (!publishOpen(ws, access.reviewer)) return 'Platforma yazma henüz açık değil'
    return approvalBlocks(a, access) ?? postActionProblem(post.platform, a, postKind(c, media ?? []))
  }
  return {
    ok: true,
    post,
    media: (media ?? []).map(toPublicMedia),
    attempts: led?.rec.attempts ?? 0,
    history: (led?.rec.history ?? []).map((h) => ({ status: h.status, at: h.at, by: h.by, code: h.errorCode })),
    actions: { edit: problem('edit'), remove: problem('remove') },
  }
}

/** Onay zorunluysa yayındaki metin onaysız değişemez; kendi içeriğini onaylayabilen tek kişi sahiptir. */
const approvalBlocks = (a: PostAction, access: WorkspaceAccess): string | null =>
  a === 'edit' && access.workspace.settings.requirePublishApproval && access.role !== 'WORKSPACE_OWNER' ? 'Onay zorunlu: yayınlanmış metni yalnız çalışma alanı sahibi değiştirebilir' : null

// ── Düzenleme ve silme ──────────────────────────────────────────────────────

/** Platform silme isteğini «böyle bir nesne yok» (100/33) diye mi reddetti? */
function saysMissing(r: ManageResult): boolean {
  const code = r.state === 'rejected' ? metaCodeFromSafeError(r.error) : null
  return code?.code === 100 && code.subcode === 33
}

export async function managePost(
  db: Db,
  input: { access: WorkspaceAccess; id: string; accountId: unknown; change: { text: unknown } | 'remove' },
  now = Date.now(),
): Promise<{ ok: true; state: 'edited' | 'removed' } | Err> {
  const { access } = input
  const ws = access.workspace
  const action: PostAction = input.change === 'remove' ? 'remove' : 'edit'
  const c = await loadContent(db, ws.id, input.id)
  const t = c && typeof input.accountId === 'string' && Object.hasOwn(c.targets, input.accountId) ? c.targets[input.accountId]! : null
  if (!c || !t) return fail(404, 'not_found', 'Gönderi bulunamadı')
  const accountId = input.accountId as string
  if (!publishOpen(ws, access.reviewer)) return fail(409, 'publishing_closed', 'Platforma yazma henüz açık değil')
  if (t.status !== 'PUBLISHED' || !t.externalPostId) return fail(409, 'not_published', 'Yalnız yayınlandığı doğrulanmış gönderi değiştirilebilir')
  const blocked = approvalBlocks(action, access)
  if (blocked) return fail(403, 'approval_required', blocked)
  const [accounts, media, led] = await Promise.all([accountsOf(db, ws.id, [accountId]), mediaOf(db, ws.id, c.mediaIds), ledgerOf(db, c, accountId)])
  const a = accounts?.[0]
  const adapter = a && isWorkspaceOwned(a.ownership) ? providerAdapter(a.platform)?.customer : null
  if (!a || !adapter) return fail(409, 'account_not_in_workspace', 'Hesap artık bu çalışma alanında değil')
  if (!reviewerAccountAllowed(ws, access.reviewer, a.id)) return fail(403, 'account_not_allowlisted', 'Bu hesap inceleme izin listesinde değil')
  // Medya sonradan silinmişse gönderinin türü bilinemez; türü kayıttaki dosya sayısı belirler.
  const kind = c.mediaIds.length ? (media?.length ? postKind(c, media) : 'image') : postKind(c, [])
  const unsupported = postActionProblem(a.platform, action, kind)
  if (unsupported) return fail(409, 'unsupported', unsupported)
  if (!led || led.rec.status !== 'succeeded' || led.rec.externalPostId !== t.externalPostId) return fail(409, 'no_record', 'Yayın kaydı bulunamadı; gönderiyi platformda yönetin')
  const postId = t.externalPostId
  let text = ''
  if (input.change !== 'remove') {
    text = typeof input.change.text === 'string' ? input.change.text.trim() : ''
    if (!text || text.length > 5000) return fail(400, 'invalid_text', text ? 'Metin en çok 5.000 karakter olabilir' : 'Metin boş olamaz')
    const problem = targetProblem(a, { text, texts: {}, link: c.link }, media ?? [], now)
    if (problem) return fail(422, 'target_problem', problem)
  }
  const resolved = await resolvePublishTarget(accountId, { expectedPlatform: a.platform, now })
  if (!resolved.ok) return fail(409, resolved.code, resolved.message)

  const audit = (result: string) => writeWorkspaceAudit(db, { workspaceId: ws.id, actorUid: access.uid, action: action === 'remove' ? 'content.post_remove' : 'content.post_edit', targetType: 'content', targetId: c.id, detail: { account: accountId, post: postId, result } }, now)
  const r = await adapter.manage(resolved.target, postId, action === 'remove' ? 'remove' : { text })
  const ledgerKey = { recordId: led.recordId, workspaceId: ws.id, externalPostId: postId, now }
  if (action === 'remove' && r.state !== 'rejected') await noteRemoval({ ...ledgerKey, patch: { removeSentAt: now } })
  const meta = r.state === 'rejected' ? metaCodeFromSafeError(r.error) : null
  if (meta && TOKEN_REJECTED_CODES.has(meta.code)) {
    await markTokenRejected(accountId, { by: access.uid, now, source: `manage:${a.platform}`, code: meta.code, subcode: meta.subcode }).catch(() => undefined)
    await audit('token_invalid')
    return fail(409, 'token_invalid', 'Platform hesabın erişim anahtarını kabul etmedi; hesabı yeniden bağlayın')
  }
  const look = await adapter.look(resolved.target, postId)
  // Facebook silinmiş gönderinin OKUNMASINA «yok» yerine başka bir hata dönebiliyor; aynı
  // kimliğe ikinci silme isteği ise 100/33 alır (16 Ara 2026, canlı). Bu kod «erişimin yok»
  // anlamına da geldiğinden, hesabın gönderi listesi okunup gönderinin orada olmadığı da
  // görülmeden «silindi» denmez. Gönderi hâlâ okunuyorsa zaten silinmemiştir.
  let gone = look.state === 'gone'
  if (action === 'remove' && look.state === 'unknown') gone = saysMissing(r.state === 'accepted' ? await adapter.manage(resolved.target, postId, 'remove') : r)
  if (action === 'remove' && gone) gone = await adapter.absent(resolved.target, postId)
  let done: boolean
  // Daha önce gönderilmiş silme isteğinin sonucu ancak şimdi görülmüş olabilir.
  if (action === 'remove') done = gone && (r.state !== 'rejected' || !!led.rec.removeSentAt)
  else done = r.state !== 'rejected' && look.state === 'found' && sameText(look.text, text)
  if (!done) {
    await audit(r.state === 'rejected' ? 'rejected' : 'unconfirmed')
    if (r.state === 'rejected') return gone ? fail(409, 'missing_on_platform', 'Gönderi platformda bulunamadı; silinmiş olabilir. Platformda elle denetleyin') : fail(409, 'platform_rejected', r.error)
    return fail(409, 'unconfirmed', action === 'remove' ? 'Silme isteği gönderildi ama silindiği doğrulanamadı. Biraz sonra yeniden deneyin' : 'Düzenleme isteği gönderildi ama yeni metin platformda doğrulanamadı. Gönderiyi platformda denetleyin')
  }
  if (action === 'remove') await noteRemoval({ ...ledgerKey, patch: { removedAt: now, removedBy: access.uid } })
  await db.runTransaction(async (tx: Db) => {
    const snap = await tx.get(contents(db).doc(c.id))
    const cur = snap.exists ? parseContent(snap.id, snap.data()) : null
    const ct = cur?.targets[accountId]
    if (!cur || !ct || ct.externalPostId !== postId) return
    const next: ContentTarget = action === 'remove' ? { ...ct, status: 'REMOVED', permalink: null, removed: { at: now, by: access.uid } } : { ...ct, edited: { at: now, by: access.uid, text } }
    const targets = { ...cur.targets, [accountId]: next }
    tx.update(contents(db).doc(c.id), { targets, status: aggregateStatus(targets, cur.scheduledAt), updatedAt: now })
  })
  await audit(action === 'remove' ? 'removed' : 'edited')
  return { ok: true, state: action === 'remove' ? 'removed' : 'edited' }
}
