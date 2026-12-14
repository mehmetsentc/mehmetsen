/**
 * Faz 01.7 — Sistem Sağlığı ve Uyum özeti (salt okunur, isteğe bağlı okunur; yoklama yok).
 *
 * Kurallar: sır/token/kişisel veri döndürmez (yalnız "tanımlı mı", sayılar, zaman damgası);
 * okunamayan değer null döner ve ekranda "—" görünür, asla 0 sayılmaz.
 * Gerçek veri silme (erasure) Faz 02 tenant izolasyonu bitmeden otomatik açılmaz: bu rapor yalnız gösterir.
 */
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { SOCIAL_ACCOUNT_PLATFORMS, type SocialAccountPlatform } from '@/lib/social/accounts/types'
import { getPlatformConfigStatus } from '@/lib/social/accounts/connect/oauthConfig'
import { countOpenUncertain } from '@/lib/social/accounts/publishLedger'
import { readWorkerHeartbeat, type WorkerHeartbeat } from '@/lib/social/automation/worker'
import { enforcedCallbacks } from '@/lib/social/compliance/model'
import { allowedInboxProviders } from '@/lib/social/inbox/aiPolicy'
import { webhookSecrets } from '@/lib/social/inbox/webhookAuth'
import { isSocialTestMode } from '@/lib/social/testEnvironment'
import { buildPlatformStatuses, type PlatformStatus } from './platformStatus'

export interface AccountCounts {
  total: number
  byPlatform: Record<string, { total: number; active: number; needsReauth: number; paused: number; disabled: number }>
}

export interface ComplianceSummary {
  enforced: string[]
  total: number
  byStatus: Record<string, number>
  pendingErasure: number
  unprocessed: number
  recent: Array<{ provider: string; event: string; status: string; matched: number | null; enforced: boolean; erasureState: string | null; receivedAt: number }>
}

export interface SocialHealthReport {
  generatedAt: number
  platforms: PlatformStatus[]
  accounts: AccountCounts | null
  webhook: { verifyTokenConfigured: boolean; signatureSecrets: number }
  worker: (WorkerHeartbeat & { ageMinutes: number | null }) | null
  publishing: { uncertain: number | null; uncertainCapped: boolean }
  compliance: ComplianceSummary | null
  erasure: { automatic: false; reason: string }
  inboxAi: { dm: boolean; comments: 'off' | 'manual' | 'all'; providers: string[] }
  flags: { testMode: boolean; fbLoginConfigFlag: boolean; publicAccess: string[] }
}

async function accountCounts(): Promise<AccountCounts | null> {
  try {
    const snap = await getAdminFirestore().collection(Collections.SOCIAL_ACCOUNTS).select('platform', 'status').get()
    const byPlatform: AccountCounts['byPlatform'] = {}
    for (const p of SOCIAL_ACCOUNT_PLATFORMS) byPlatform[p] = { total: 0, active: 0, needsReauth: 0, paused: 0, disabled: 0 }
    for (const d of snap.docs) {
      const { platform, status } = d.data() as { platform?: string; status?: string }
      if (!platform) continue
      const row = (byPlatform[platform] ??= { total: 0, active: 0, needsReauth: 0, paused: 0, disabled: 0 })
      row.total++
      if (status === 'active') row.active++
      else if (status === 'needs_reauth') row.needsReauth++
      else if (status === 'paused') row.paused++
      else if (status === 'disabled') row.disabled++
    }
    return { total: snap.size, byPlatform }
  } catch {
    return null
  }
}

async function complianceSummary(): Promise<ComplianceSummary | null> {
  try {
    const snap = await getAdminFirestore().collection(Collections.SOCIAL_COMPLIANCE_REQUESTS).orderBy('receivedAt', 'desc').limit(200).get()
    const byStatus: Record<string, number> = {}
    let pendingErasure = 0
    let unprocessed = 0
    const recent: ComplianceSummary['recent'] = []
    for (const d of snap.docs) {
      const r = d.data() as Record<string, unknown>
      const status = typeof r.status === 'string' ? r.status : 'unknown'
      byStatus[status] = (byStatus[status] ?? 0) + 1
      if (r.erasureState === 'pending') pendingErasure++
      if (r.processed === false) unprocessed++
      if (recent.length < 10) {
        // Kullanıcı kimliği / onay kodu karması döndürülmez.
        recent.push({
          provider: String(r.provider ?? ''),
          event: String(r.event ?? ''),
          status,
          matched: Array.isArray(r.matchedAccountIds) ? r.matchedAccountIds.length : null,
          enforced: r.enforced !== false,
          erasureState: typeof r.erasureState === 'string' ? r.erasureState : null,
          receivedAt: typeof r.receivedAt === 'number' ? r.receivedAt : 0,
        })
      }
    }
    return { enforced: [...enforcedCallbacks()].sort(), total: snap.size, byStatus, pendingErasure, unprocessed, recent }
  } catch {
    return null
  }
}

export async function buildSocialHealthReport(now: number, env: NodeJS.ProcessEnv = process.env): Promise<SocialHealthReport> {
  const oauthReady: Partial<Record<SocialAccountPlatform, boolean>> = {}
  for (const p of SOCIAL_ACCOUNT_PLATFORMS) {
    try {
      oauthReady[p] = getPlatformConfigStatus(p, env).ready
    } catch {
      oauthReady[p] = false
    }
  }
  const verifyTokenConfigured = (env.SOCIAL_META_WEBHOOK_VERIFY_TOKEN?.trim().length ?? 0) >= 16
  const [accounts, heartbeat, uncertain, compliance] = await Promise.all([
    accountCounts(),
    readWorkerHeartbeat(),
    countOpenUncertain(now).catch(() => null),
    complianceSummary(),
  ])
  const commentsRaw = env.SOCIAL_INBOX_AI_COMMENTS?.trim().toLowerCase()
  return {
    generatedAt: now,
    platforms: buildPlatformStatuses({ oauthReady, webhookVerifyConfigured: verifyTokenConfigured }, env),
    accounts,
    webhook: { verifyTokenConfigured, signatureSecrets: webhookSecrets(env).length },
    worker: heartbeat ? { ...heartbeat, ageMinutes: heartbeat.lastRunAt ? Math.round((now - heartbeat.lastRunAt) / 60_000) : null } : null,
    publishing: { uncertain: uncertain?.count ?? null, uncertainCapped: uncertain?.capped ?? false },
    compliance,
    erasure: { automatic: false, reason: 'Kalan kayıtların otomatik silinmesi çok kiracılı izolasyon (Faz 02) tamamlanana kadar kapalı; talepler kaydedilir ve bağlantı kapatılır.' },
    inboxAi: {
      dm: env.SOCIAL_INBOX_AI_DM?.trim() === '1',
      comments: commentsRaw === 'off' || commentsRaw === 'all' ? commentsRaw : 'manual',
      providers: allowedInboxProviders(env),
    },
    flags: {
      testMode: isSocialTestMode(env),
      fbLoginConfigFlag: env.SOCIAL_FB_LOGIN_USE_CONFIG?.trim() === '1',
      publicAccess: [...new Set((env.SOCIAL_PUBLIC_ACCESS ?? '').split(',').map((x) => x.trim()).filter(Boolean))],
    },
  }
}
