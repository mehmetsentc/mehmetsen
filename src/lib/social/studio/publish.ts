/**
 * Müşteri yayın geçidi (Faz 03.1 §8–15). TEK giriş noktası.
 *
 *   istek → enqueuePublish → smmQueue işi → runWorkspaceJob → publishToTarget
 *         → yayın defteri (socialPublishRecords) → Provider Registry adaptörü
 *
 * İkinci yayın motoru yoktur: kuyruk, kilit, tekrar önleme, hesap çözümü ve sonuç
 * sınıflandırması kurum yayınlarıyla aynı koddur. İşler ayrı bir türdür
 * (`workspace_publish`) ve ayrı zaman alanları kullanır (`wsDueAt`, `wsLeaseUntil`);
 * kurum çalışanı bu işleri, bu çalışan da kurum işlerini hiç görmez.
 *
 * İş belgesi yetki VERMEZ. Alan, üyelik, yayın izni, onay, hesap ve medya sahipliği
 * iş başlarken ve yayın çağrısından hemen önce sunucu kayıtlarından yeniden okunur.
 */
import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { Collections } from '@/lib/firebase/collections'
import { reserveSlot } from '../automation/limits'
import { ledgerRecordId, markVerified, PUBLISH_LEASE_MS, readLedger, settleUncertain, type LedgerRecord } from '../accounts/publishLedger'
import { resolvePublishTarget } from '../accounts/resolvePublishTarget'
import { publishToTarget, type TargetedPublishResult } from '../accounts/targetedPublish'
import type { SocialAccount, SocialAccountPlatform } from '../accounts/types'
import type { CustomerPost } from '../providers/customerPublish'
import { providerAdapter } from '../providers/adapters'
import { authorizeCore, type WorkspaceAccess } from '../workspace/authorize'
import { reviewerAccountAllowed } from '../workspace/reviewerGate'
import { isAnyWorkspacePublishingPossible, publishOpen } from '../workspace/flags'
import { PUBLISH_URL_TTL_MS } from '../workspace/media'
import { writeWorkspaceAudit, type Db } from '../workspace/store'
import { isWorkspaceOwned, workerTargetCheck } from '../workspace/workerGuard'
import { safeErrorText, socialLog } from '../safeLog'
import { accountsOf, approvalValid, contentHash, loadContent, mediaOf, parseContent, postKind, targetProblem, textFor, type ContentStatus, type ContentTarget, type TargetStatus, type WorkspaceContent } from './content'
import type { BucketLike, WorkspaceMedia } from './media'

export const WORKSPACE_JOB_KIND = 'workspace_publish' as const
/** Defter kirasından uzun: iş düşse bile önce defter sonuçlanır. */
export const WS_LEASE_MS = PUBLISH_LEASE_MS + 2 * 60_000
export const MAX_TARGETS = 10
const MAX_ATTEMPTS = 3
const PARALLEL = 3
const MIN_LEAD_MS = 5 * 60_000
const MAX_LEAD_MS = 60 * 86_400_000
/** Platform sınırlarının altında günlük tavanlar (Instagram 100/24 sa, Threads 250/24 sa). */
const DAILY_PER_ACCOUNT: Partial<Record<SocialAccountPlatform, number>> = { facebook: 50, instagram: 50, threads: 100 }
const DAILY_PER_WORKSPACE = 200

export interface WorkspaceJob {
  kind: typeof WORKSPACE_JOB_KIND
  workspaceId: string
  contentId: string
  accountId: string
  platform: SocialAccountPlatform
  format: 'post' | 'reel'
  /** Büyük harf: haber merkezinin `queued` sayaçlarına karışmaz. */
  status: TargetStatus
  revision: number
  hash: string
  approvalId: string | null
  requestedBy: string
  wsDueAt: number | null
  wsLeaseUntil: number | null
  attemptId: string | null
  attempts: number
  code: string | null
  createdAt: number
  updatedAt: number
  claimedAt: number | null
}

type Err = { ok: false; status: number; code: string; message: string }
const fail = (status: number, code: string, message: string): Err => ({ ok: false, status, code, message })
const jobs = (db: Db) => db.collection(Collections.SMM_QUEUE)
const contents = (db: Db) => db.collection(Collections.SOCIAL_WORKSPACE_CONTENT)
export const workspaceJobId = (contentId: string, accountId: string) => `ws__${contentId}__${accountId}`
const idempotencyKey = (j: Pick<WorkspaceJob, 'workspaceId' | 'contentId' | 'accountId' | 'hash'>) => createHash('sha256').update([j.workspaceId, j.contentId, j.accountId, j.hash].join('|')).digest('hex').slice(0, 40)

const TEXT: Record<string, string> = {
  publishing_closed: 'Platforma yayın henüz açık değil',
  member_not_allowed: 'Yayını isteyen kişinin yayın yetkisi kalmamış; gönderilmedi',
  content_changed: 'İçerik bu istekten sonra değişti; gönderilmedi',
  approval_required: 'Geçerli onay yok; gönderilmedi',
  account_not_in_workspace: 'Hesap artık bu çalışma alanında değil; gönderilmedi',
  account_not_allowlisted: 'Hesap inceleme izin listesinde değil; gönderilmedi',
  account_not_ready: 'Hesap bağlantısı etkin değil; gönderilmedi',
  media_not_found: 'Medya bulunamadı; gönderilmedi',
  daily_limit: 'Günlük yayın sınırına ulaşıldı; gönderilmedi',
  max_attempts: 'İş birkaç kez yarım kaldı; gönderilmedi',
  verification_pending: 'Platform gönderi kimliği verdi ama gönderi henüz okunamadı',
  uncertain: 'Sonuç belirsiz: platform gönderiyi almış olabilir. Yeniden gönderilmedi',
  cancelled_by_user: 'Yayın iptal edildi',
  tiktok_processing: 'TikTok videoyu birkaç dakika işleyebilir; sonucu «Platformda denetle» ile görün. Yeniden gönderilmedi',
  token_invalid: 'Platform hesabın erişim anahtarını kabul etmedi; hesabı yeniden bağlayıp tekrar gönderin',
}

export type ErrorCategory = 'AUTHORIZATION' | 'ACCOUNT' | 'VALIDATION' | 'RATE_LIMIT' | 'PLATFORM' | 'NETWORK' | 'UNCERTAIN'
export function errorCategory(code: string): ErrorCategory {
  if (['publishing_closed', 'member_not_allowed', 'approval_required', 'cancelled_by_user'].includes(code)) return 'AUTHORIZATION'
  if (['content_changed', 'media_not_found', 'validation', 'format_unsupported', 'invalid'].includes(code)) return 'VALIDATION'
  if (code === 'daily_limit') return 'RATE_LIMIT'
  if (['not_sent', 'max_attempts', 'platform_server_error_before_publish'].includes(code)) return 'NETWORK'
  if (['uncertain', 'verification_pending', 'exception', 'transport_error', 'platform_server_error', 'no_platform_id', 'uncertain_previous_attempt', 'lease_expired'].includes(code)) return 'UNCERTAIN'
  if (code === 'platform_rejected' || /^(container|no_container|tiktok_)/.test(code)) return 'PLATFORM'
  return 'ACCOUNT'
}

interface Outcome {
  status: TargetStatus
  code: string | null
  message: string | null
  externalPostId?: string | null
  permalink?: string | null
}

/** İçerik durumu hedeflerden türetilir; elle «yayınlandı» yazılamaz. */
export function aggregateStatus(targets: Record<string, ContentTarget>, scheduledAt: number | null): ContentStatus {
  const all = Object.values(targets).map((t) => t.status)
  const s = all.filter((x) => x !== 'REMOVED')
  const removed = s.length < all.length
  if (removed && s.length === 0) return 'removed'
  if (s.includes('PROCESSING')) return 'publishing'
  if (s.includes('QUEUED')) return scheduledAt ? 'scheduled' : 'publishing'
  if (s.includes('UNCERTAIN')) return 'uncertain'
  if (s.every((x) => x === 'PUBLISHED')) return 'published'
  // Silinmiş gönderisi olan içerik kilitli kalır: yeniden düzenlenip aynı hesaba gönderilemez.
  if (s.includes('PUBLISHED') || removed) return 'partial'
  return s.includes('FAILED') ? 'failed' : 'cancelled'
}

const label = (a: SocialAccount) => (a.username ? `@${a.username}` : a.displayName)
const target = (a: Pick<ContentTarget, 'platform' | 'label'>, o: Outcome, now: number): ContentTarget => ({
  platform: a.platform,
  label: a.label,
  status: o.status,
  code: o.code,
  message: o.message,
  category: o.code ? errorCategory(o.code) : null,
  externalPostId: o.externalPostId ?? null,
  permalink: o.permalink ?? null,
  at: now,
})

// ── İstek ───────────────────────────────────────────────────────────────────

const PUBLISHABLE: readonly ContentStatus[] = ['draft', 'approved', 'test_published', 'failed', 'partial', 'cancelled']

/**
 * Yayın isteğini kuyruğa alır. Çift tıklama ve tekrar istek yeni iş üretmez: iş kimliği
 * içerik + hesaptır, yayınlanmış / belirsiz / süren hedefler atlanır.
 */
export async function enqueuePublish(
  db: Db,
  input: { access: WorkspaceAccess; id: string; scheduledAt?: unknown },
  now = Date.now(),
): Promise<{ ok: true; jobIds: string[]; scheduledAt: number | null } | Err> {
  const ws = input.access.workspace
  if (!publishOpen(ws, input.access.reviewer)) return fail(409, 'publishing_closed', TEXT.publishing_closed!)
  let dueAt: number | null = null
  if (input.scheduledAt !== undefined && input.scheduledAt !== null) {
    if (typeof input.scheduledAt !== 'number' || !Number.isSafeInteger(input.scheduledAt) || input.scheduledAt < now + MIN_LEAD_MS || input.scheduledAt > now + MAX_LEAD_MS) return fail(400, 'invalid_schedule', 'Saat en az 5 dakika, en çok 60 gün sonrası olmalı')
    dueAt = input.scheduledAt
  }
  const c = await loadContent(db, ws.id, input.id)
  if (!c) return fail(404, 'not_found', 'İçerik bulunamadı')
  if (c.accountIds.length === 0) return fail(400, 'no_target', 'En az bir hesap seçin')
  if (c.accountIds.length > MAX_TARGETS) return fail(400, 'too_many_targets', `Bir içerik en çok ${MAX_TARGETS} hesaba gönderilebilir`)
  const [accounts, media] = await Promise.all([accountsOf(db, ws.id, c.accountIds), mediaOf(db, ws.id, c.mediaIds)])
  if (!accounts) return fail(404, 'account_not_found', 'Hesap bulunamadı')
  if (accounts.some((a) => !reviewerAccountAllowed(ws, input.access.reviewer, a.id))) return fail(403, 'account_not_allowlisted', TEXT.account_not_allowlisted!)
  if (!media) return fail(404, 'media_not_found', 'Medya bulunamadı')
  // Onaysız istek, hesap ayrıntısı göstermeden durur.
  if (ws.settings.requirePublishApproval && !approvalValid(c)) return fail(409, 'approval_required', 'Bu çalışma alanında yayın için onay gerekiyor')
  const done = (id: string) => ['PUBLISHED', 'REMOVED', 'UNCERTAIN', 'QUEUED', 'PROCESSING'].includes(c.targets[id]?.status ?? '')
  for (const a of accounts) {
    const problem = done(a.id) ? null : targetProblem(a, c, media, now)
    if (problem) return fail(422, 'target_problem', `${label(a)}: ${problem}`)
  }
  const format = postKind(c, media) === 'video' ? 'reel' : 'post'
  const ref = contents(db).doc(c.id)
  const r = await db.runTransaction(async (tx: Db) => {
    const snap = await tx.get(ref)
    const cur = snap.exists ? parseContent(snap.id, snap.data()) : null
    if (!cur || cur.workspaceId !== ws.id) return fail(404, 'not_found', 'İçerik bulunamadı')
    if (cur.status === 'publishing' || cur.status === 'scheduled') return fail(409, 'in_progress', 'Bu içerik zaten yayın sırasında')
    if (!PUBLISHABLE.includes(cur.status)) return fail(409, 'invalid_state', 'İçerik yayın için uygun durumda değil')
    if (cur.revision !== c.revision) return fail(409, 'content_changed', 'İçerik az önce değişti; yeniden denetleyin')
    if (ws.settings.requirePublishApproval && !approvalValid(cur)) return fail(409, 'approval_required', 'Bu çalışma alanında yayın için onay gerekiyor')
    const hash = contentHash(cur)
    const targets = { ...cur.targets }
    const ids: string[] = []
    for (const a of accounts) {
      if (['PUBLISHED', 'REMOVED', 'UNCERTAIN'].includes(targets[a.id]?.status ?? '')) continue
      const job: WorkspaceJob = {
        kind: WORKSPACE_JOB_KIND,
        workspaceId: ws.id,
        contentId: cur.id,
        accountId: a.id,
        platform: a.platform,
        format,
        status: 'QUEUED',
        revision: cur.revision,
        hash,
        approvalId: cur.approval?.id ?? null,
        requestedBy: input.access.uid,
        wsDueAt: dueAt ?? now,
        wsLeaseUntil: null,
        attemptId: null,
        attempts: 0,
        code: null,
        createdAt: now,
        updatedAt: now,
        claimedAt: null,
      }
      const id = workspaceJobId(cur.id, a.id)
      tx.set(jobs(db).doc(id), job)
      targets[a.id] = target({ platform: a.platform, label: label(a) }, { status: 'QUEUED', code: null, message: null }, now)
      ids.push(id)
    }
    if (ids.length === 0) return fail(409, 'nothing_to_publish', 'Gönderilecek hedef kalmadı')
    tx.update(ref, { targets, scheduledAt: dueAt, status: aggregateStatus(targets, dueAt), updatedAt: now })
    return { ok: true as const, jobIds: ids, scheduledAt: dueAt }
  })
  if (r.ok) await writeWorkspaceAudit(db, { workspaceId: ws.id, actorUid: input.access.uid, action: dueAt ? 'content.schedule' : 'content.publish', targetType: 'content', targetId: c.id, detail: { targets: r.jobIds.length, scheduledAt: dueAt, approval: c.approval?.id ?? null } }, now)
  return r
}

/** Henüz başlamamış işleri durdurur. Başlamış iş durdurulmaz (platforma gitmiş olabilir). */
export async function cancelPublish(db: Db, input: { workspaceId: string; actorUid: string; id: string }, now = Date.now()): Promise<{ ok: true; cancelled: number } | Err> {
  const c = await loadContent(db, input.workspaceId, input.id)
  if (!c) return fail(404, 'not_found', 'İçerik bulunamadı')
  const r = await db.runTransaction(async (tx: Db) => {
    const snap = await tx.get(contents(db).doc(c.id))
    const cur = snap.exists ? parseContent(snap.id, snap.data()) : null
    if (!cur || cur.workspaceId !== input.workspaceId) return fail(404, 'not_found', 'İçerik bulunamadı')
    const queued = Object.keys(cur.targets).filter((a) => cur.targets[a]!.status === 'QUEUED')
    const snaps = await Promise.all(queued.map((a) => tx.get(jobs(db).doc(workspaceJobId(cur.id, a)))))
    const targets = { ...cur.targets }
    let n = 0
    queued.forEach((a, i) => {
      if ((snaps[i].data() as WorkspaceJob | undefined)?.status !== 'QUEUED') return
      tx.update(jobs(db).doc(workspaceJobId(cur.id, a)), { status: 'CANCELLED', wsDueAt: null, code: 'cancelled_by_user', updatedAt: now })
      targets[a] = target(cur.targets[a]!, { status: 'CANCELLED', code: 'cancelled_by_user', message: TEXT.cancelled_by_user! }, now)
      n++
    })
    if (n === 0) return fail(409, 'nothing_to_cancel', 'İptal edilebilecek bekleyen yayın yok')
    tx.update(snap.ref ?? contents(db).doc(cur.id), { targets, status: aggregateStatus(targets, null), scheduledAt: null, updatedAt: now })
    return { ok: true as const, cancelled: n }
  })
  if (r.ok) await writeWorkspaceAudit(db, { workspaceId: input.workspaceId, actorUid: input.actorUid, action: 'content.publish_cancel', targetType: 'content', targetId: c.id, detail: { targets: r.cancelled } }, now)
  return r
}

// ── Çalışan ─────────────────────────────────────────────────────────────────

interface Ready {
  ok: true
  access: WorkspaceAccess
  content: WorkspaceContent
  account: SocialAccount
  media: WorkspaceMedia[]
}
type Stop = { ok: false; outcome: Outcome }
const stop = (status: 'CANCELLED' | 'FAILED', code: string, message = TEXT[code] ?? null): Stop => ({ ok: false, outcome: { status, code, message } })

/** Çalışma anı denetimi: işin içindeki hiçbir alan tek başına yetki sayılmaz. */
async function recheck(db: Db, j: WorkspaceJob, now: number): Promise<Ready | Stop> {
  const auth = await authorizeCore(db, j.requestedBy, j.workspaceId, 'content:publish', now)
  if (!auth.ok) return stop('CANCELLED', 'member_not_allowed')
  const ws = auth.access.workspace
  if (!publishOpen(ws, auth.access.reviewer)) return stop('CANCELLED', 'publishing_closed')
  const c = await loadContent(db, ws.id, j.contentId)
  if (!c || c.revision !== j.revision || contentHash(c) !== j.hash || !c.accountIds.includes(j.accountId)) return stop('CANCELLED', 'content_changed')
  if ((ws.settings.requirePublishApproval || j.approvalId) && (!approvalValid(c) || (j.approvalId && c.approval!.id !== j.approvalId))) return stop('CANCELLED', 'approval_required')
  const a = (await accountsOf(db, ws.id, [j.accountId]))?.[0]
  if (!a || a.platform !== j.platform || !isWorkspaceOwned(a.ownership) || !workerTargetCheck({ jobWorkspaceId: ws.id, account: a }).ok) return stop('CANCELLED', 'account_not_in_workspace')
  if (!reviewerAccountAllowed(ws, auth.access.reviewer, a.id)) return stop('CANCELLED', 'account_not_allowlisted')
  if (a.status !== 'active') return stop('CANCELLED', 'account_not_ready')
  const media = await mediaOf(db, ws.id, c.mediaIds)
  if (!media) return stop('FAILED', 'media_not_found')
  const problem = targetProblem(a, c, media, now)
  if (problem) return stop('FAILED', 'validation', problem)
  return { ok: true, access: auth.access, content: c, account: a, media }
}

async function claim(db: Db, id: string, now: number): Promise<WorkspaceJob | null> {
  return db.runTransaction(async (tx: Db) => {
    const snap = await tx.get(jobs(db).doc(id))
    const j = snap.exists ? (snap.data() as WorkspaceJob) : null
    if (!j || j.kind !== WORKSPACE_JOB_KIND || j.status !== 'QUEUED' || j.wsDueAt === null || j.wsDueAt > now) return null
    const cs = await tx.get(contents(db).doc(j.contentId))
    const c = cs.exists ? parseContent(cs.id, cs.data()) : null
    const next = { status: 'PROCESSING' as const, wsDueAt: null, wsLeaseUntil: now + WS_LEASE_MS, attemptId: randomBytes(12).toString('hex'), attempts: j.attempts + 1, claimedAt: now, updatedAt: now }
    tx.update(jobs(db).doc(id), next)
    // Aynı işlemde içerik kilitlenir; bundan sonra düzenlenemez.
    const t = c?.targets[j.accountId]
    if (c && t && c.revision === j.revision) {
      const targets = { ...c.targets, [j.accountId]: { ...t, status: 'PROCESSING' as const, at: now } }
      tx.update(contents(db).doc(c.id), { targets, status: 'publishing', updatedAt: now })
    }
    return { ...j, ...next }
  })
}

/** Sonucu işe ve içeriğe birlikte yazar; işi artık tutmayan çalışan yazamaz. */
async function settleJob(db: Db, id: string, j: Pick<WorkspaceJob, 'attemptId' | 'contentId' | 'accountId' | 'revision' | 'workspaceId'>, o: Outcome, now: number, requeueAt: number | null = null): Promise<boolean> {
  return db.runTransaction(async (tx: Db) => {
    const js = await tx.get(jobs(db).doc(id))
    const cur = js.exists ? (js.data() as WorkspaceJob) : null
    if (!cur || cur.status !== 'PROCESSING' || cur.attemptId !== j.attemptId) return false
    const cs = await tx.get(contents(db).doc(j.contentId))
    const c = cs.exists ? parseContent(cs.id, cs.data()) : null
    tx.update(jobs(db).doc(id), { status: o.status, code: o.code, wsLeaseUntil: null, wsDueAt: requeueAt, updatedAt: now })
    const t = c?.targets[j.accountId]
    if (c && t && c.workspaceId === j.workspaceId && c.revision === j.revision) {
      const targets = { ...c.targets, [j.accountId]: target(t, o, now) }
      tx.update(contents(db).doc(c.id), { targets, status: aggregateStatus(targets, c.scheduledAt), updatedAt: now })
    }
    return true
  })
}

export interface RunDeps {
  db: Db
  bucket: BucketLike
  now?: () => number
  sleep?: (ms: number) => Promise<void>
}

/** Defterdeki başarı yalnız gönderi platformdan geri okunduysa «yayınlandı» olur. */
function fromLedger(rec: LedgerRecord | null): Outcome {
  if (rec?.status === 'succeeded' && rec.verifiedAt) return { status: 'PUBLISHED', code: null, message: null, externalPostId: rec.externalPostId, permalink: rec.permalink ?? null }
  if (rec?.status === 'succeeded') return { status: 'UNCERTAIN', code: 'verification_pending', message: TEXT.verification_pending!, externalPostId: rec.externalPostId }
  return { status: 'UNCERTAIN', code: rec?.errorCode ?? 'uncertain', message: rec?.platform === 'tiktok' && rec.containerId ? TEXT.tiktok_processing! : TEXT.uncertain! }
}

export async function runWorkspaceJob(deps: RunDeps, id: string): Promise<Outcome | null> {
  const now = deps.now ?? Date.now
  const { db } = deps
  const j = await claim(db, id, now())
  if (!j) return null
  let outcome: Outcome
  let requeueAt: number | null = null
  const first = await recheck(db, j, now())
  const adapter = first.ok ? providerAdapter(j.platform)?.customer : null
  if (!first.ok) outcome = first.outcome
  else if (!adapter) outcome = stop('FAILED', 'validation', 'Bu platforma müşteri yayını yok').outcome
  else if (!(await reserveSlot(`ws__${j.workspaceId}`, { dailyLimit: DAILY_PER_WORKSPACE, minIntervalMinutes: 0, quietHours: [] }, now())).ok || !(await reserveSlot(`ws__${j.accountId}`, { dailyLimit: first.access.reviewer?.dailyPerAccount ?? DAILY_PER_ACCOUNT[j.platform] ?? 25, minIntervalMinutes: 0, quietHours: [] }, now())).ok) outcome = stop('FAILED', 'daily_limit').outcome
  else {
    const { content: c, media } = first
    let blocked: Stop | null = null
    let innerCode: string | undefined
    const res: TargetedPublishResult = await publishToTarget({
      newsId: c.id,
      platform: j.platform as 'facebook' | 'instagram' | 'threads' | 'tiktok',
      format: j.format,
      mode: j.format,
      accountId: j.accountId,
      force: false,
      actorUid: j.requestedBy,
      trigger: 'workspace',
      workspace: { workspaceId: j.workspaceId, contentId: c.id, approvalId: j.approvalId, idempotencyKey: idempotencyKey(j) },
      now,
      publish: async (t, attempt) => {
        const m = media[0]
        const post: CustomerPost = { text: textFor(c, j.platform), link: c.link, media: null, ...(j.platform === 'tiktok' ? { tiktok: c.tiktok[j.accountId] ?? null } : {}) }
        if (m) {
          // İmzalı adres yalnız bu değişkende yaşar; deftere, günlüğe, yanıta yazılmaz.
          const [url] = await deps.bucket.file(m.key).getSignedUrl({ version: 'v4', action: 'read', expires: Date.now() + PUBLISH_URL_TTL_MS, responseType: m.contentType })
          post.media = { kind: m.contentType.startsWith('video/') ? 'video' : 'image', url, contentType: m.contentType }
        }
        const r = await adapter.publish(post, t, {
          note: attempt.note,
          ...(deps.sleep ? { sleep: deps.sleep } : {}),
          beforePublish: async () => {
            const again = await recheck(db, j, now())
            if (!again.ok) blocked = again
            return again.ok
          },
        })
        innerCode = r.code
        if (!r.success) await attempt.note({ errorCategory: errorCategory(r.code ?? 'platform_rejected') })
        return r
      },
    })
    const b = blocked as Stop | null
    if (b) outcome = b.outcome
    else if (res.ledgerStatus === 'succeeded' || res.code === 'already_published' || res.ledgerStatus === 'uncertain' || res.code === 'uncertain_previous_attempt') outcome = fromLedger(await readLedger(c.id, j.accountId, j.format))
    else if (res.code === 'in_progress') {
      // Başka bir çalışan aynı kaydı tutuyor: ikinci gönderi yok, sonra yeniden bakılır.
      outcome = { status: 'QUEUED', code: 'in_progress', message: null }
      requeueAt = now() + PUBLISH_LEASE_MS
    } else {
      const code = res.code === 'platform_rejected' && innerCode ? innerCode : res.code
      outcome = { status: 'FAILED', code, message: (code === 'token_invalid' ? TEXT.token_invalid : res.error) ?? 'Platform gönderiyi reddetti' }
    }
  }
  await settleJob(db, id, j, outcome, now(), requeueAt)
  await writeWorkspaceAudit(db, { workspaceId: j.workspaceId, actorUid: j.requestedBy, action: 'content.publish_result', targetType: 'content', targetId: j.contentId, detail: { account: j.accountId, result: outcome.status, reason: outcome.code, post: outcome.externalPostId ?? null } }, now()).catch(() => undefined)
  return outcome
}

/** İşleri sınırlı eşzamanlılıkla çalıştırır; bir hedefin hatası ötekini durdurmaz. */
export async function runWorkspaceJobs(deps: RunDeps, ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += PARALLEL) {
    await Promise.all(
      ids.slice(i, i + PARALLEL).map((id) =>
        // Yarım kalan iş kirası dolunca deftere bakılarak kapanır (recoverJobs).
        runWorkspaceJob(deps, id).catch((err) => socialLog('error', 'publish', 'workspace_job_error', { job: id, error: safeErrorText(err) })),
      ),
    )
  }
}

/**
 * Çalışanı ölmüş işler. Karar deftere göre verilir:
 *   kayıt yok / bu denemeden eski → yayın çağrısı hiç başlamadı → yeniden sıraya
 *   başarılı → doğrulandıysa yayınlandı · kesin ret → başarısız · diğer → belirsiz
 */
async function recoverJobs(db: Db, now: number): Promise<number> {
  const snap = await jobs(db).where('wsLeaseUntil', '<=', now).limit(20).get()
  let n = 0
  for (const d of snap.docs as Array<{ id: string; data: () => unknown }>) {
    const j = d.data() as WorkspaceJob
    if (j.kind !== WORKSPACE_JOB_KIND || j.status !== 'PROCESSING') continue
    const rec = await readLedger(j.contentId, j.accountId, j.format)
    const fresh = !!rec && rec.workspaceId === j.workspaceId && rec.updatedAt >= (j.claimedAt ?? 0)
    let o: Outcome
    let requeueAt: number | null = null
    if (!fresh && rec?.status !== 'succeeded' && rec?.status !== 'uncertain') {
      if (j.attempts < MAX_ATTEMPTS) {
        o = { status: 'QUEUED', code: 'worker_restarted', message: null }
        requeueAt = now
      } else o = stop('FAILED', 'max_attempts').outcome
    } else if (rec!.status === 'failed') o = { status: 'FAILED', code: rec!.errorCode ?? 'platform_rejected', message: 'Platform gönderiyi reddetti' }
    else o = fromLedger(rec)
    if (await settleJob(db, d.id, j, o, now, requeueAt)) n++
  }
  return n
}

/** Beş dakikalık ortak turdan çağrılır. Bayrak kapalıyken hiçbir okuma yapmaz. */
export async function runWorkspacePublishTick(deps: RunDeps, options: { max?: number } = {}): Promise<{ enabled: boolean; recovered: number; processed: number }> {
  if (!isAnyWorkspacePublishingPossible()) return { enabled: false, recovered: 0, processed: 0 }
  const now = (deps.now ?? Date.now)()
  const recovered = await recoverJobs(deps.db, now)
  const due = await jobs(deps.db).where('wsDueAt', '<=', now).orderBy('wsDueAt', 'asc').limit(options.max ?? 6).get()
  const ids = (due.docs as Array<{ id: string }>).map((d) => d.id)
  await runWorkspaceJobs(deps, ids)
  return { enabled: true, recovered, processed: ids.length }
}

// ── Belirsiz sonucu denetleme ───────────────────────────────────────────────

/**
 * Belirsiz hedefi platformdan OKUYARAK netleştirir; gönderim yapmaz. Yalnız kanıtla
 * «yayınlandı» ya da «yayınlanmadı» olur; kanıt yoksa belirsiz kalır.
 */
export async function checkTarget(db: Db, input: { access: WorkspaceAccess; id: string; accountId: unknown }, now = Date.now()): Promise<{ ok: true; target: ContentTarget } | Err> {
  const ws = input.access.workspace
  const c = await loadContent(db, ws.id, input.id)
  const t = c && typeof input.accountId === 'string' && Object.hasOwn(c.targets, input.accountId) ? c.targets[input.accountId]! : null
  if (!c || !t) return fail(404, 'not_found', 'Kayıt bulunamadı')
  const accountId = input.accountId as string
  if (t.status !== 'UNCERTAIN') return fail(409, 'not_uncertain', 'Bu hedefin sonucu zaten belli')
  const a = (await accountsOf(db, ws.id, [accountId]))?.[0]
  const adapter = a && isWorkspaceOwned(a.ownership) ? providerAdapter(a.platform)?.customer : null
  if (a && !adapter && isWorkspaceOwned(a.ownership)) return fail(409, 'publishing_closed', 'Bu platforma yayın şu anda kapalı; platformda elle denetleyin')
  if (!a || !adapter) return fail(409, 'account_not_in_workspace', 'Hesap artık bu çalışma alanında değil; platformda elle denetleyin')
  if (!reviewerAccountAllowed(ws, input.access.reviewer, a.id)) return fail(403, 'account_not_allowlisted', 'Bu hesap inceleme izin listesinde değil')
  const js = await jobs(db).doc(workspaceJobId(c.id, accountId)).get()
  const j = js.exists ? (js.data() as WorkspaceJob) : null
  const rec = j ? await readLedger(c.id, accountId, j.format) : null
  if (!j || !rec || rec.workspaceId !== ws.id || !rec.attemptId) return fail(409, 'no_record', 'Yayın kaydı bulunamadı')
  if (rec.status === 'publishing' && (rec.leaseUntil ?? 0) > now) return fail(409, 'in_progress', 'Yayın hâlâ sürüyor; biraz sonra denetleyin')
  const resolved = await resolvePublishTarget(accountId, { expectedPlatform: a.platform, now })
  if (!resolved.ok) return fail(409, resolved.code, `${resolved.message}. Platformda elle denetleyin`)
  const recordId = ledgerRecordId(c.id, accountId, j.format)
  let o: Outcome | null = null
  if (rec.status === 'succeeded' && rec.externalPostId) {
    const seen = await adapter.read(resolved.target, rec.externalPostId)
    if (seen && (await markVerified({ recordId, workspaceId: ws.id, externalPostId: rec.externalPostId, permalink: seen.permalink, now }))) o = { status: 'PUBLISHED', code: null, message: null, externalPostId: rec.externalPostId, permalink: seen.permalink }
  } else if (rec.status !== 'failed') {
    const startedAt = j.claimedAt ?? rec.updatedAt
    const r = await adapter.reconcile({ target: resolved.target, text: textFor(c, a.platform), containerId: rec.containerId ?? null, startedAt, now })
    const base = { recordId, attemptId: rec.attemptId, workspaceId: ws.id, actorUid: input.access.uid, now }
    if (r.state === 'published' && (await settleUncertain({ ...base, status: 'succeeded', externalPostId: r.externalPostId, permalink: r.permalink }))) o = { status: 'PUBLISHED', code: null, message: null, externalPostId: r.externalPostId, permalink: r.permalink }
    else if (r.state === 'not_published' && (await settleUncertain({ ...base, status: 'failed', errorCode: r.code }))) o = { status: 'FAILED', code: r.code, message: 'Platformda yayınlanmadığı doğrulandı; yeniden gönderebilirsiniz' }
  }
  const next = o ? target(t, o, now) : { ...t, at: now }
  await db.runTransaction(async (tx: Db) => {
    const snap = await tx.get(contents(db).doc(c.id))
    const cur = snap.exists ? parseContent(snap.id, snap.data()) : null
    if (!cur || cur.targets[accountId]?.status !== 'UNCERTAIN') return
    const targets = { ...cur.targets, [accountId]: next }
    tx.update(contents(db).doc(c.id), { targets, status: aggregateStatus(targets, null), updatedAt: now })
    if (o) tx.update(jobs(db).doc(workspaceJobId(c.id, accountId)), { status: o.status, code: o.code, updatedAt: now })
  })
  await writeWorkspaceAudit(db, { workspaceId: ws.id, actorUid: input.access.uid, action: 'content.publish_check', targetType: 'content', targetId: c.id, detail: { account: accountId, result: next.status } }, now)
  return { ok: true, target: next }
}
