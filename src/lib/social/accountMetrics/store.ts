/**
 * Hesap ölçümlerinin saklanması ve günlük toplanması (yalnız sunucu). Veri modeli: ./model.ts
 *
 * `SOCIAL_ACCOUNT_METRICS_ENABLED=true` olmadan hiçbir platform çağrısı yapılmaz.
 * Görünürlük mevcut hesap yetkisidir: merkez yönetici, üyesi olmadığı müşteri alanını göremez.
 * Kişisel (kullanıcıya ait) hesaplar ölçülmez; onları bu ekranda gösterebilecek kimse yoktur.
 */
import 'server-only'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { loadSocialAccount } from '../accounts/accountStore'
import { listAccountsForActor } from '../accounts/connect/flows'
import { resolvePublishTarget } from '../accounts/resolvePublishTarget'
import { ownershipKind, parseSocialAccount, type SocialAccount } from '../accounts/types'
import { canManageAccount, type SocialActor } from '../accounts/access'
import { errorLogFields, socialLog } from '../safeLog'
import { readAccount } from './fetchers'
import { ACCOUNT_METRICS, addDays, backfillLeft, buckets, daysToFetch, nextDailyRun, packDays, parseDays, summary, trDay, type AccountMetricsDoc, type AccountReport, type AccountReportRow, type Bucket, type Period } from './model'

const db = () => getAdminFirestore()
const ref = (id: string) => db().collection(ACCOUNT_METRICS).doc(id)
export const ACCOUNTS_PER_TICK = 3
const MANUAL_GAP_MS = 5 * 60_000

export const accountMetricsEnabled = () => process.env.SOCIAL_ACCOUNT_METRICS_ENABLED === 'true'
const measurable = (a: Pick<SocialAccount, 'ownership'>) => {
  const k = ownershipKind(a.ownership)
  return k !== null && k !== 'user'
}

export interface MetricsTickReport {
  enrolled: number
  measured: number
  failed: number
}

/** Günde bir: ölçüm belgesi olmayan hesaplar sıraya eklenir. */
let enrollChecked = ''
async function enrollOnce(now: number): Promise<number> {
  const today = trDay(now)
  if (enrollChecked === today) return 0
  const state = db().collection(Collections.SOCIAL_AUTOMATION_STATE).doc('accountMetrics')
  const s = await state.get()
  if (s.exists && (s.data() as { enrolledOn?: string }).enrolledOn === today) {
    enrollChecked = today
    return 0
  }
  const snap = await db().collection(Collections.SOCIAL_ACCOUNTS).limit(500).get()
  const accounts = snap.docs.map((d) => parseSocialAccount(d.id, d.data())).filter((a): a is SocialAccount => !!a && measurable(a))
  const have = accounts.length ? await db().getAll(...accounts.map((a) => ref(a.id))) : []
  let n = 0
  for (const [i, a] of accounts.entries()) {
    const d = have[i]?.exists ? (have[i]!.data() as AccountMetricsDoc) : null
    // nextAt null: hesap bir ara silinmişti, yeniden bağlanmış
    if (d && d.nextAt !== null) continue
    await ref(a.id).set(d ? { ...d, nextAt: now } : blank(a, now))
    n++
  }
  await state.set({ enrolledOn: today, at: now })
  enrollChecked = today
  return n
}
const blank = (a: SocialAccount, nextAt: number): AccountMetricsDoc => ({ accountId: a.id, platform: a.platform, daysJson: '{}', latest: null, states: {}, problem: null, measuredAt: null, nextAt, failures: 0 })

/** Ortak çalışanın turunda: sırası gelen en çok birkaç hesap ölçülür. */
export async function runAccountMetricsTick(now: () => number, opts: { deadline: number }): Promise<MetricsTickReport | null> {
  if (!accountMetricsEnabled()) return null
  const report: MetricsTickReport = { enrolled: await enrollOnce(now()), measured: 0, failed: 0 }
  const snap = await db().collection(ACCOUNT_METRICS).where('nextAt', '<=', now()).orderBy('nextAt', 'asc').limit(ACCOUNTS_PER_TICK).get()
  for (const d of snap.docs) {
    if (now() > opts.deadline) break
    try {
      if (await measureAccount(d.id, now())) report.measured++
      else report.failed++
    } catch (err) {
      report.failed++
      socialLog('error', 'cron', 'account_metrics_error', errorLogFields(err))
      await d.ref.update({ nextAt: now() + 6 * 3_600_000 }).catch(() => undefined)
    }
  }
  return report
}

export async function measureAccount(id: string, now: number): Promise<boolean> {
  const loaded = await loadSocialAccount(id)
  if (loaded.state !== 'ok' || !measurable(loaded.account)) {
    const s = await ref(id).get()
    if (s.exists) await ref(id).update({ nextAt: null, problem: 'not_found' }) // geçmiş korunur, artık sorulmaz
    return false
  }
  const account = loaded.account
  const snap = await ref(id).get()
  const before = snap.exists ? (snap.data() as AccountMetricsDoc) : blank(account, now)
  const today = trDay(now)
  if (account.platform === 'tiktok') {
    // İstatistik izni istenmiyor; jeton boşuna yenilenmez.
    const p = 'permission' as const
    await ref(id).set({ ...before, states: { followers: p, views: p, likes: p }, problem: null, measuredAt: now, nextAt: nextDailyRun(now, id), failures: 0 })
    return true
  }
  const target = await resolvePublishTarget(id, { expectedPlatform: account.platform, now })
  const r = target.ok ? await readAccount(target.target, account, daysToFetch(parseDays(before.daysJson), today)) : null

  return db().runTransaction(async (tx) => {
    const s = await tx.get(ref(id))
    const cur = s.exists ? (s.data() as AccountMetricsDoc) : before
    const next = nextDailyRun(now, id)
    if (!r) {
      tx.set(ref(id), { ...cur, problem: target.ok ? null : String(target.code), nextAt: next, failures: cur.failures + 1 })
      return false
    }
    const days = parseDays(cur.daysJson)
    for (const [d, x] of Object.entries(r.days)) days[d] = { ...days[d], ...x }
    // Takipçi yalnız "şu an" okunur: günün ilk ölçümü dünün kapanışı sayılır, aynı gün tekrar ölçüm onu bozmaz.
    const y = addDays(today, -1)
    const close = { ...days[y] }
    if (r.followers !== null) close.f ??= r.followers
    if (r.totalViews !== null) close.t ??= r.totalViews
    if (Object.keys(close).length) days[y] = close
    const asksDays = r.states.views === 'ok' && r.states.likes === 'ok'
    const failures = r.retry ? cur.failures + 1 : 0
    const nextAt = r.retry ? Math.min(next, now + Math.min(failures, 4) * 2 * 3_600_000) : asksDays && backfillLeft(days, today) ? now + 10 * 60_000 : next
    const doc: AccountMetricsDoc = {
      accountId: id,
      platform: account.platform,
      daysJson: packDays(days),
      latest: r.followers !== null ? { followers: r.followers, at: now } : cur.latest,
      states: r.states,
      problem: null,
      measuredAt: now,
      nextAt,
      failures,
    }
    tx.set(ref(id), { ...doc })
    return !r.retry
  })
}

// ── rapor ────────────────────────────────────────────────────────────────────

function ownerLabel(a: SocialAccount): string {
  const k = ownershipKind(a.ownership)
  return k === 'province' ? (a.ownership.citySlug ?? 'İl') : k === 'publisher' ? 'Yayıncı' : k === 'workspace' ? 'Müşteri alanı' : 'Merkez'
}
const visible = async (actor: SocialActor) => (await listAccountsForActor(actor)).filter((a) => measurable(a) && a.status !== 'disabled')

export async function accountReport(actor: SocialActor, period: Period, now: number): Promise<AccountReport> {
  const accounts = await visible(actor)
  const docs = accounts.length ? await db().getAll(...accounts.map((a) => ref(a.id))) : []
  const today = trDay(now)
  const rows = accounts.map((a, i): AccountReportRow => {
    const d = docs[i]?.exists ? (docs[i]!.data() as AccountMetricsDoc) : null
    const s = summary(parseDays(d?.daysJson), period, today)
    return { id: a.id, platform: a.platform, name: a.username ? `@${a.username}` : a.displayName, owner: ownerLabel(a), status: a.status, followers: d?.latest?.followers ?? null, measuredAt: d?.measuredAt ?? null, states: d?.states ?? {}, problem: d?.problem ?? null, now: s.now, before: s.before }
  })
  rows.sort((a, b) => (b.followers ?? -1) - (a.followers ?? -1) || a.name.localeCompare(b.name, 'tr'))
  const { from, to } = summary({}, period, today)
  return { enabled: accountMetricsEnabled(), period, from, to, rows }
}

/** null = hesap yok ya da görme yetkisi yok (ikisi ayırt edilmez). */
export async function accountDetail(actor: SocialActor, id: string, period: Period, now: number): Promise<Bucket[] | null> {
  if (!(await visible(actor)).some((a) => a.id === id)) return null
  const s = await ref(id).get()
  return buckets(parseDays(s.exists ? (s.data() as AccountMetricsDoc).daysJson : null), period, trDay(now))
}

export async function measureNow(actor: SocialActor, id: string, now: number): Promise<{ ok: true } | { ok: false; status: number; code: string; error: string }> {
  if (!accountMetricsEnabled()) return { ok: false, status: 409, code: 'disabled', error: 'Hesap ölçümü henüz açılmadı' }
  if (!(await visible(actor)).some((a) => a.id === id && canManageAccount(actor, a.ownership))) return { ok: false, status: 404, code: 'not_found', error: 'Hesap bulunamadı' }
  const s = await ref(id).get()
  const last = s.exists ? (s.data() as AccountMetricsDoc).measuredAt : null
  if (last && now - last < MANUAL_GAP_MS) return { ok: false, status: 429, code: 'too_soon', error: 'Bu hesap az önce ölçüldü; birkaç dakika sonra tekrar deneyin' }
  const ok = await measureAccount(id, now)
  return ok ? { ok: true } : { ok: false, status: 502, code: 'measure_failed', error: 'Hesap ölçülemedi; bağlantıyı ve izinleri kontrol edin' }
}
