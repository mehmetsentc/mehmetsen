import 'server-only'

/**
 * PLANLI PAYLAŞIM (Aralık 2026) — editörün «Planla» dediği paylaşımlar.
 * Kayıt: mevcut `smmQueue` koleksiyonu (otomasyon işleriyle aynı kuyruk), id `plan__{haber}__{hesap}__{biçim}`,
 * kind `scheduled_share`, autoDueAt = plan saati. 5 dakikada bir çalışan otomasyon çalışanı zamanı gelen işi alır
 * (yeni servis / cron yok). Video ve kart PLANLAMA ANINDA hazırlanır; saatinde yalnız gönderim yapılır.
 * Aynı hesaba aynı haber ikinci kez gitmez (paylaşım defteri kilidi). Belirsiz sonuç otomatik tekrar edilmez.
 */
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { writeSocialAudit } from './accounts/audit'
import { SCHEDULED_SHARE_KIND, type AutomationJob, type JobOutcome } from './automation/jobs'
import type { SocialAccountPlatform } from './accounts/types'
import { scheduleProblem, type ScheduledMode } from './scheduledShareModel'

const col = () => getAdminFirestore().collection(Collections.SMM_QUEUE)
const NEWS_RE = /^[A-Za-z0-9_-]{1,128}$/

export type ScheduledTarget = { platform: SocialAccountPlatform; accountId: string; accountName: string | null }
export type ScheduledPayload = { mode: ScheduledMode; by: string; cardKey?: string | null; cardFrames?: number; /** Editörün yazdığı açıklama; yoksa saatinde haberden hazırlanır */ caption?: string | null }
export type ScheduledShare = AutomationJob & { payload: ScheduledPayload & Record<string, unknown> }

export const scheduledJobId = (newsId: string, accountId: string, mode: ScheduledMode) => `plan__${newsId}__${accountId}__${mode}`

/** Planla: hedef başına bir iş; aynı haber+hesap+biçim zaten planlıysa saati güncellenir. */
export async function createScheduledShares(input: {
  uid: string
  newsId: string
  newsTitle: string
  mode: ScheduledMode
  dueAt: number
  targets: ScheduledTarget[]
  cardKey?: string | null
  cardFrames?: number
  caption?: string | null
  now: number
}): Promise<{ created: string[]; updated: string[]; rejected: Array<{ accountId: string; reason: string }> }> {
  const problem = scheduleProblem(input.dueAt, input.now)
  if (problem) throw new Error(problem)
  if (!NEWS_RE.test(input.newsId)) throw new Error('Haber kimliği geçersiz')
  const created: string[] = []
  const updated: string[] = []
  const rejected: Array<{ accountId: string; reason: string }> = []
  const db = getAdminFirestore()
  for (const t of input.targets.slice(0, 30)) {
    const id = scheduledJobId(input.newsId, t.accountId, input.mode)
    const ref = col().doc(id)
    const res = await db.runTransaction(async (tx) => {
      const s = await tx.get(ref)
      const cur = s.exists ? (s.data() as ScheduledShare) : null
      if (cur && (cur.status === 'processing' || cur.status === 'published')) return { rejected: cur.status === 'published' ? 'Bu hesapta zaten paylaşıldı' : 'Şu an gönderiliyor' }
      const job: ScheduledShare = {
        id,
        kind: SCHEDULED_SHARE_KIND,
        newsId: input.newsId,
        accountId: t.accountId,
        platform: t.platform,
        format: input.mode,
        ruleIds: [],
        status: 'queued',
        autoDueAt: input.dueAt,
        autoLeaseUntil: null,
        autoCreatedAt: cur?.autoCreatedAt ?? input.now,
        attemptId: null,
        attempts: 0,
        citySlug: null,
        newsTitle: input.newsTitle.slice(0, 160),
        eligibleAt: null,
        errorCode: null,
        errorMessage: null,
        externalPostId: null,
        createdAt: cur?.createdAt ?? input.now,
        updatedAt: input.now,
        history: [...(cur?.history ?? []), { at: input.now, status: 'queued' as const, code: cur ? 'rescheduled' : 'scheduled' }].slice(-10),
        priority: 'normal',
        scheduledAt: input.dueAt,
        payload: { mode: input.mode, by: input.uid, accountName: t.accountName, ...(input.cardKey ? { cardKey: input.cardKey, cardFrames: input.cardFrames ?? 1, ...(input.caption ? { caption: input.caption } : {}) } : {}) },
      }
      tx.set(ref, job)
      return { ok: cur ? 'updated' : 'created' }
    })
    if ('rejected' in res) rejected.push({ accountId: t.accountId, reason: res.rejected! })
    else (res.ok === 'created' ? created : updated).push(id)
  }
  if (created.length || updated.length) {
    await writeSocialAudit({ actorId: input.uid, action: 'social.schedule.create', entityType: 'socialAutomationJob', entityId: input.newsId, meta: { mode: input.mode, dueAt: input.dueAt, accounts: created.length + updated.length } }).catch(() => undefined)
  }
  return { created, updated, rejected }
}

/** Planlananlar listesi (son 60 gün + gelecek); tek alanlı sorgu, sıralama bellekte. */
export async function listScheduledShares(limit = 400): Promise<ScheduledShare[]> {
  const snap = await col().where('kind', '==', SCHEDULED_SHARE_KIND).limit(limit).get()
  return snap.docs.map((d) => ({ ...(d.data() as ScheduledShare), id: d.id }))
}

/** Bekleyen planı iptal et ya da saatini değiştir. */
export async function updateScheduledShare(uid: string, id: string, change: { cancel: true } | { dueAt: number }, now: number): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!/^plan__/.test(id)) return { ok: false, message: 'Plan bulunamadı' }
  if ('dueAt' in change) {
    const p = scheduleProblem(change.dueAt, now)
    if (p) return { ok: false, message: p }
  }
  const ref = col().doc(id)
  const r = await getAdminFirestore().runTransaction(async (tx) => {
    const s = await tx.get(ref)
    if (!s.exists) return 'Plan bulunamadı'
    const j = s.data() as ScheduledShare
    if (j.kind !== SCHEDULED_SHARE_KIND) return 'Plan bulunamadı'
    if (j.status !== 'queued' && !('dueAt' in change && (j.status === 'failed' || j.status === 'cancelled' || j.status === 'skipped'))) return j.status === 'processing' ? 'Şu an gönderiliyor' : 'Bu plan artık bekleyen durumda değil'
    const hist = [...(j.history ?? []), { at: now, status: ('cancel' in change ? 'cancelled' : 'queued') as 'queued', code: 'cancel' in change ? 'cancelled_by_editor' : 'rescheduled' }].slice(-10)
    tx.update(ref, 'cancel' in change
      ? { status: 'cancelled', autoDueAt: null, errorCode: 'cancelled_by_editor', errorMessage: null, updatedAt: now, history: hist }
      : { status: 'queued', autoDueAt: change.dueAt, scheduledAt: change.dueAt, attempts: 0, errorCode: null, errorMessage: null, updatedAt: now, history: hist })
    return null
  })
  if (r) return { ok: false, message: r }
  await writeSocialAudit({ actorId: uid, action: 'social.schedule.update', entityType: 'socialAutomationJob', entityId: id, meta: 'cancel' in change ? { cancel: true } : { dueAt: change.dueAt } }).catch(() => undefined)
  return { ok: true }
}

/** Çalışan: zamanı gelen planı gönderir (kurallar, sessiz saat ve günlük sınır UYGULANMAZ — editör kararı). */
async function scheduledWorkspaceGate(job: AutomationJob, by: string): Promise<JobOutcome | null> {
  const { loadSocialAccount } = await import('./accounts/accountStore')
  const loaded = await loadSocialAccount(job.accountId)
  if (loaded.state !== 'ok') return null // existing publish path reports the missing account
  const { workerTargetCheck, isWorkspaceOwned } = await import('./workspace/workerGuard')
  const check = workerTargetCheck({ jobWorkspaceId: (job as { workspaceId?: string | null }).workspaceId ?? null, account: loaded.account })
  if (!check.ok) return { status: 'cancelled', code: check.code, message: check.message }
  if (!isWorkspaceOwned(loaded.account.ownership)) return null
  const { resolveSocialActorForUid } = await import('./accounts/actor')
  const { canPublishToAccount } = await import('./accounts/access')
  const actor = await resolveSocialActorForUid(by)
  if (!actor || !canPublishToAccount(actor, loaded.account.ownership)) {
    return { status: 'cancelled', code: 'member_no_access', message: 'Planlayan kullanıcının bu çalışma alanında yayın yetkisi kalmadı — yayın yapılmadı' }
  }
  return null
}

export async function runScheduledShare(job: AutomationJob): Promise<JobOutcome> {
  const p = (job.payload ?? {}) as Partial<ScheduledPayload>
  const mode = (p.mode ?? job.format) as ScheduledMode
  const by = typeof p.by === 'string' && p.by ? p.by : null
  if (!by) return { status: 'failed', code: 'no_actor', message: 'Planlayan kullanıcı bilinmiyor' }
  // Faz 02: workspace-owned accounts — the scheduler must STILL be an active
  // member with content:publish, and the job must belong to that workspace.
  const wsGate = await scheduledWorkspaceGate(job, by)
  if (wsGate) return wsGate
  const snap = await getAdminFirestore().collection(Collections.NEWS).doc(job.newsId).get()
  if (!snap.exists) return { status: 'cancelled', code: 'news_removed', message: 'Haber silinmiş' }
  if ((snap.get('status') as string) !== 'published') return { status: 'cancelled', code: 'news_unpublished', message: 'Haber yayında değil' }

  // KART GÖNDERİ / HİKÂYE: planlama anında çizilen kartlar
  if ((mode === 'post' || mode === 'story') && p.cardKey) {
    const { publishStoredCards } = await import('@/lib/newsCards/newsCardShare')
    const res = await publishStoredCards({ newsId: job.newsId, key: p.cardKey, platform: job.platform as 'instagram' | 'facebook', accountId: job.accountId, actorUid: by, trigger: 'scheduled', format: mode, caption: p.caption ?? null })
    return outcomeOf(res)
  }
  const { publishOneSocial } = await import('./publishOneSocial')
  const r = await publishOneSocial(job.newsId, {
    mode,
    targets: { [job.platform]: job.accountId },
    manual: true,
    actorUid: by,
    trigger: 'scheduled',
    // video planlama anında hazırlandı: kayıtlı video olduğu gibi gönderilir (saatinde çizim yok)
    ...(mode === 'reel' || mode === 'video_story' ? { reelTemplate: 'kayitli' } : {}),
  })
  if (r.skipped) return { status: 'failed', code: 'publish_skipped', message: String(r.reason ?? 'Paylaşım atlandı').slice(0, 300) }
  const set = mode === 'post' ? r.post : mode === 'story' ? r.story : r.reel
  const res = set ? (set as unknown as Record<string, { success?: boolean; code?: string; error?: string; platformId?: string; ledgerStatus?: string } | undefined>)[job.platform] : undefined
  return outcomeOf(res ? { success: !!res.success, code: res.code ?? null, error: res.error ?? null, platformId: res.platformId ?? null, ledgerStatus: res.ledgerStatus ?? null } : null)
}

function outcomeOf(res: { success: boolean; code?: string | null; error?: string | null; platformId?: string | null; ledgerStatus?: string | null } | null): JobOutcome {
  if (!res) return { status: 'uncertain', code: 'no_result', message: 'Platform sonucu alınamadı — platformda kontrol edin; otomatik tekrar yok.' }
  if (res.success) return { status: 'published', externalPostId: res.platformId ?? null, code: 'published' }
  if (res.code === 'already_published') return { status: 'published', externalPostId: res.platformId ?? null, code: 'already_published' }
  if (res.code === 'uncertain_previous_attempt' || res.ledgerStatus === 'uncertain') return { status: 'uncertain', code: res.code || 'uncertain', message: (res.error ?? '').slice(0, 300) || null }
  return { status: 'failed', code: res.code || 'failed', message: (res.error ?? 'Paylaşım başarısız').slice(0, 300) }
}
