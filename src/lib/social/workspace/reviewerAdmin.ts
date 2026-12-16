/**
 * İnceleyici erişiminin yönetimi — yalnız platform süper yöneticisi (rota denetler).
 * Alan + üyelik + kapı kaydını birlikte kurar; CMS rolü olan ya da başka alanı
 * bulunan kullanıcı ve başka bir sahibe bağlı sosyal hesap kabul edilmez.
 */
import { Collections } from '@/lib/firebase/collections'
import { createWorkspace, getWorkspace, writeWorkspaceAudit, type Db, type StoreErr } from './store'
import { membershipDocId } from './types'
import { parseReviewerGate, REVIEWER_ACCOUNT_ID, REVIEWER_MAX_ACCOUNTS, REVIEWER_MAX_DAILY, REVIEWER_MAX_DAYS, REVIEWER_MAX_USERS, reviewerGateRef, type ReviewerGate } from './reviewerGate'

const fail = (status: number, code: string, message: string): StoreErr => ({ ok: false, status, code, message })
const DAY = 86_400_000
const validDays = (d: unknown): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= REVIEWER_MAX_DAYS
/** Alanın sahibi gerçek bir kişi değildir: inceleyici üye davet edemez, ayar değiştiremez. */
export const REVIEWER_WORKSPACE_OWNER = 'platform:reviewer'

export interface ReviewerUser {
  uid: string
  /** CMS rolü var mı (varsa reddedilir). */
  isCms: boolean
}

export async function createReviewerAccess(
  db: Db,
  input: { name: unknown; user: ReviewerUser; days: unknown; actorUid: string },
  now = Date.now(),
): Promise<{ ok: true; workspaceId: string } | StoreErr> {
  if (input.user.isCms) return fail(409, 'user_has_cms_role', 'Bu kullanıcının yönetim rolü var; inceleyici için rolsüz bir kullanıcı seçin')
  const days = input.days === undefined ? 14 : input.days
  if (!validDays(days)) return fail(400, 'invalid_days', `Süre 1–${REVIEWER_MAX_DAYS} gün olmalı`)
  const until = now + days * DAY
  const others = await db.collection(Collections.SOCIAL_WORKSPACE_MEMBERS).where('uid', '==', input.user.uid).where('status', '==', 'active').limit(1).get()
  if (!others.empty) return fail(409, 'user_has_workspace', 'Bu kullanıcı başka bir çalışma alanının üyesi; ayrı bir kullanıcı seçin')
  const r = await createWorkspace(db, { name: typeof input.name === 'string' ? input.name : '', kind: 'reviewer', ownerUid: REVIEWER_WORKSPACE_OWNER, createdBy: input.actorUid, isTest: true, expiresAt: until }, now)
  if (!r.ok) return r
  const id = r.workspace.id
  await db.collection(Collections.SOCIAL_WORKSPACE_MEMBERS).doc(membershipDocId(id, input.user.uid)).set({
    workspaceId: id, uid: input.user.uid, role: 'SOCIAL_MEDIA_MANAGER', status: 'active', invitedBy: input.actorUid, acceptedAt: now, createdAt: now, updatedAt: now, expiresAt: until,
  })
  // Kapalı başlar: açmak ve yayına izin vermek ayrı, bilinçli adımlardır.
  await reviewerGateRef(db, id).set({ workspaceId: id, enabled: false, publishing: false, userIds: [input.user.uid], accountIds: [], dailyPerAccount: 5, until, updatedAt: now, updatedBy: input.actorUid })
  await writeWorkspaceAudit(db, { workspaceId: id, actorUid: input.actorUid, action: 'reviewer.create', targetType: 'workspace', targetId: id, detail: { days } }, now)
  return { ok: true, workspaceId: id }
}

export async function updateReviewerAccess(
  db: Db,
  input: { workspaceId: unknown; actorUid: string; enabled?: unknown; publishing?: unknown; accountIds?: unknown; dailyPerAccount?: unknown; days?: unknown },
  now = Date.now(),
): Promise<{ ok: true; gate: ReviewerGate } | StoreErr> {
  const id = typeof input.workspaceId === 'string' && /^ws_[a-z0-9_]{1,60}$/.test(input.workspaceId) ? input.workspaceId : ''
  const ws = id ? await getWorkspace(db, id) : null
  if (!ws || ws.kind !== 'reviewer') return fail(404, 'not_found', 'İnceleme alanı bulunamadı')
  let accountIds: string[] | null = null
  if (input.accountIds !== undefined) {
    if (!Array.isArray(input.accountIds) || input.accountIds.length > REVIEWER_MAX_ACCOUNTS || !input.accountIds.every((a) => typeof a === 'string' && REVIEWER_ACCOUNT_ID.test(a))) {
      return fail(400, 'invalid_accounts', `En çok ${REVIEWER_MAX_ACCOUNTS} hesap; biçim: platform_kimlik (facebook, instagram, threads)`)
    }
    accountIds = [...new Set(input.accountIds as string[])]
    for (const a of accountIds) {
      const snap = await db.collection(Collections.SOCIAL_ACCOUNTS).doc(a).get()
      if (snap.exists && (snap.data() as { ownership?: { workspaceId?: unknown } }).ownership?.workspaceId !== id) return fail(409, 'account_in_use', 'Bu hesap NaHaber ya da başka bir sahip tarafından kullanılıyor; test hesabı olamaz')
    }
  }
  if (input.dailyPerAccount !== undefined && (typeof input.dailyPerAccount !== 'number' || !Number.isInteger(input.dailyPerAccount) || input.dailyPerAccount < 1 || input.dailyPerAccount > REVIEWER_MAX_DAILY)) return fail(400, 'invalid_quota', `Günlük sınır 1–${REVIEWER_MAX_DAILY} olmalı`)
  // Süre bugünden sayılır, birikmez: erişim hiçbir zaman REVIEWER_MAX_DAYS'ten uzun açık kalamaz.
  if (input.days !== undefined && !validDays(input.days)) return fail(400, 'invalid_days', `Süre 1–${REVIEWER_MAX_DAYS} gün olmalı`)
  const until = input.days === undefined ? null : now + (input.days as number) * DAY
  const r = await db.runTransaction(async (tx: Db) => {
    const snap = await tx.get(reviewerGateRef(db, id))
    const g = snap.exists ? parseReviewerGate(id, snap.data()) : null
    if (!g) return fail(404, 'not_found', 'İnceleme erişimi bulunamadı')
    const next: ReviewerGate = {
      ...g,
      ...(typeof input.enabled === 'boolean' ? { enabled: input.enabled } : {}),
      ...(typeof input.publishing === 'boolean' ? { publishing: input.publishing } : {}),
      ...(accountIds ? { accountIds } : {}),
      ...(input.dailyPerAccount !== undefined ? { dailyPerAccount: input.dailyPerAccount as number } : {}),
      ...(until ? { until } : {}),
      updatedAt: now,
      updatedBy: input.actorUid,
    }
    // Erişim kapanınca yayın izni de düşer; yeniden açılışta ayrıca verilmelidir.
    if (!next.enabled) next.publishing = false
    if (next.enabled && next.until <= now) return fail(409, 'expired', 'Süresi dolmuş; yeni inceleme erişimi oluşturun')
    if (next.userIds.length === 0 || next.userIds.length > REVIEWER_MAX_USERS) return fail(409, 'invalid_users', 'İzinli kullanıcı yok')
    tx.set(reviewerGateRef(db, id), next)
    if (until) {
      // Kapı, alan ve üyelik ayrı ayrı denetlenir; üçü birlikte uzamazsa erişim yine kesilir.
      tx.update(db.collection(Collections.SOCIAL_WORKSPACES).doc(id), { expiresAt: until, updatedAt: now })
      for (const uid of next.userIds) tx.update(db.collection(Collections.SOCIAL_WORKSPACE_MEMBERS).doc(membershipDocId(id, uid)), { expiresAt: until, updatedAt: now })
    }
    return { ok: true as const, gate: next }
  })
  if (r.ok) await writeWorkspaceAudit(db, { workspaceId: id, actorUid: input.actorUid, action: 'reviewer.update', targetType: 'workspace', targetId: id, detail: { enabled: r.gate.enabled, publishing: r.gate.publishing, accounts: r.gate.accountIds.join(','), daily: r.gate.dailyPerAccount } }, now)
  return r
}

export interface ReviewerAccessView extends ReviewerGate {
  name: string
  connected: string[]
  /** İzin listesinde olmadığı için reddedilen son bağlama denemeleri (hesap kimliği). */
  refused: string[]
}

export async function listReviewerAccess(db: Db): Promise<ReviewerAccessView[]> {
  const snap = await db.collection(Collections.SOCIAL_REVIEWER_ACCESS).limit(20).get()
  const rows = await Promise.all(
    (snap.docs as Array<{ id: string; data: () => unknown }>).map(async (d) => {
      const g = parseReviewerGate(d.id, d.data())
      const ws = g ? await getWorkspace(db, d.id) : null
      if (!g || !ws) return null
      const [acc, audit] = await Promise.all([
        db.collection(Collections.SOCIAL_ACCOUNTS).where('ownership.workspaceId', '==', d.id).limit(20).get(),
        db.collection(Collections.SOCIAL_WORKSPACE_AUDIT).where('workspaceId', '==', d.id).where('action', '==', 'reviewer.account_refused').limit(20).get(),
      ])
      const refused = (audit.docs as Array<{ data: () => { targetId?: unknown } }>).map((a) => a.data().targetId).filter((x): x is string => typeof x === 'string' && !g.accountIds.includes(x))
      return { ...g, name: ws.name, connected: (acc.docs as Array<{ id: string }>).map((a) => a.id), refused: [...new Set(refused)] }
    }),
  )
  return rows.filter((r): r is ReviewerAccessView => !!r).sort((a, b) => b.updatedAt - a.updatedAt)
}
