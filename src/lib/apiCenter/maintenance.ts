/** Zamanlanmış bakım: süresi dolan rezervasyonlar, sağlık denetimleri, uyarı değerlendirmesi. */
import 'server-only'
import { and, eq, gt, inArray, sql } from 'drizzle-orm'
import { getDb } from '@/db'
import { apiCredentials, apiCredentialVersions, apiCreditBalances, apiProviderAccounts, apiProviders, apiQuotaPolicies } from '@/db/schema/apiCenter'
import { isMediaOnly } from './adapters/media'
import { runCheck } from './checks'
import { isMeteringEnabled } from './flags'
import * as store from './store'
import { RATE_PERIODS } from './types'

const day = 86_400_000

export async function evaluateAlerts(now = Date.now()): Promise<{ raised: number }> {
  const db = getDb()
  const settings = await store.getSettings()
  let raised = 0
  const raise = async (a: Parameters<typeof store.raiseAlert>[0]) => { raised++; await store.raiseAlert(a) }

  const [policies, providers, accounts, creds, balances] = await Promise.all([
    db.select().from(apiQuotaPolicies).where(eq(apiQuotaPolicies.enabled, true)),
    db.select().from(apiProviders), db.select().from(apiProviderAccounts).where(eq(apiProviderAccounts.enabled, true)),
    db.select({ id: apiCredentials.id, label: apiCredentials.label, accountId: apiCredentials.accountId, expiresAt: apiCredentials.expiresAt }).from(apiCredentials).where(eq(apiCredentials.status, 'ACTIVE')),
    db.select().from(apiCreditBalances).where(gt(apiCreditBalances.observedAt, new Date(now - 60 * day))).orderBy(apiCreditBalances.observedAt),
  ])
  const name = (id: string | null) => providers.find((p) => p.id === id)?.name ?? 'Servis'
  const states = await store.quotaStates(policies)
  const levels = [...settings.quotaWarnPercents].sort((a, b) => b - a)

  for (const p of policies) {
    const s = states[p.id]
    if (!s || RATE_PERIODS.includes(p.period) || p.limitAmount <= 0) continue
    const pct = ((s.effectiveUsed + s.reserved) / p.limitAmount) * 100
    const level = levels.find((l) => pct >= l)
    if (level !== undefined) {
      await raise({ dedupeKey: `quota:${p.id}:${s.periodStart ?? 'once'}:${level}`, type: 'QUOTA_THRESHOLD', severity: level >= 100 ? 'CRITICAL' : 'WARNING', message: `${name(p.providerId)} — ${p.name}: kullanım %${Math.floor(pct)} (${level} eşiği).`, providerId: p.providerId, resourceId: p.id })
    }
    if (s.externalUsed !== null && s.externalUsed > s.used * 1.1 + 1) {
      await raise({ dedupeKey: `mismatch:${p.id}:${s.periodStart ?? 'once'}`, type: 'COUNTER_MISMATCH', severity: 'WARNING', message: `${name(p.providerId)} — ${p.name}: sağlayıcı sayacı yerel sayaçtan yüksek; anahtar başka yerde de kullanılıyor olabilir.`, providerId: p.providerId, resourceId: p.id })
    }
    if (p.validUntil && p.validUntil.getTime() - now < settings.expiryWarnDays * day) {
      await raise({ dedupeKey: `trial:${p.id}`, type: 'TRIAL_ENDING', severity: 'WARNING', message: `${name(p.providerId)} — ${p.name}: hak ${p.validUntil.toISOString().slice(0, 10)} tarihinde bitiyor.`, providerId: p.providerId, resourceId: p.id })
    }
  }
  for (const c of creds) {
    if (c.expiresAt && c.expiresAt.getTime() - now < settings.expiryWarnDays * day) {
      const provider = accounts.find((a) => a.id === c.accountId)?.providerId ?? null
      await raise({ dedupeKey: `key-expiry:${c.id}:${c.expiresAt.toISOString().slice(0, 10)}`, type: 'CREDENTIAL_EXPIRING', severity: 'WARNING', message: `${name(provider)}: anahtarın süresi ${c.expiresAt.toISOString().slice(0, 10)} tarihinde doluyor (${c.label}).`, providerId: provider, resourceId: c.id })
    }
  }
  for (const a of accounts) {
    if (a.circuitOpenUntil && a.circuitOpenUntil.getTime() > now) {
      await raise({ dedupeKey: `down:${a.id}`, type: 'PROVIDER_DOWN', severity: 'CRITICAL', message: `${name(a.providerId)} (${a.label}): art arda ${a.circuitFailures} hata; geçici olarak devre dışı.`, providerId: a.providerId, resourceId: a.id })
    }
    if (a.environment === 'production' && a.commercialUse === 'UNKNOWN' && !isMediaOnly(providers.find((p) => p.id === a.providerId)?.adapterId)) {
      await raise({ dedupeKey: `license:${a.id}`, type: 'LICENSE_VERIFICATION', severity: 'WARNING', message: `${name(a.providerId)} (${a.label}): ticari kullanım izni doğrulanmalı.`, providerId: a.providerId, resourceId: a.id })
    }
    const last = balances.filter((b) => b.accountId === a.id).at(-1)
    if (last?.granted && last.remaining !== null && last.remaining / last.granted <= 0.1) {
      await raise({ dedupeKey: `balance:${a.id}:${last.unit}`, type: 'BALANCE_CRITICAL', severity: 'CRITICAL', message: `${name(a.providerId)} (${a.label}): kalan bakiye %10'un altında.`, providerId: a.providerId, resourceId: a.id })
    }
  }
  const spikes = await store.rows<{ service_id: string; n: string }>(sql`SELECT service_id, count(*) AS n FROM api_usage_events WHERE created_at > now() - interval '1 hour' GROUP BY 1 HAVING count(*) > ${settings.unusualTrafficPerHour}::int`)
  const hour = new Date(now).toISOString().slice(0, 13)
  for (const s of spikes) await raise({ dedupeKey: `traffic:${s.service_id}:${hour}`, type: 'UNUSUAL_TRAFFIC', severity: 'WARNING', message: `Bir servis son bir saatte ${s.n} istek gönderdi.`, resourceId: s.service_id })
  const spend = await store.rows<{ provider_id: string; n: string }>(sql`SELECT provider_id, count(*) AS n FROM api_usage_events WHERE is_free = false AND status IN ('SUCCEEDED','UNCERTAIN') AND created_at > now() - interval '1 day' GROUP BY 1`)
  for (const s of spend) await raise({ dedupeKey: `paid:${s.provider_id}:${hour.slice(0, 10)}`, type: 'PAID_USAGE', severity: 'CRITICAL', message: `${name(s.provider_id)}: son 24 saatte ${s.n} ücretli çağrı yapıldı.`, providerId: s.provider_id })
  return { raised }
}

/** Yalnız aralığı açıkça ayarlanmış hesaplar; kota tüketmeyen bağlantı denetimi. */
export async function runDueHealthChecks(now = Date.now(), limit = 10): Promise<number> {
  if (!isMeteringEnabled()) return 0
  const db = getDb()
  const due = (await db.select().from(apiProviderAccounts).where(and(eq(apiProviderAccounts.enabled, true), gt(apiProviderAccounts.healthIntervalMinutes, 0))))
    .filter((a) => !a.lastHealthAt || now - a.lastHealthAt.getTime() >= a.healthIntervalMinutes * 60_000).slice(0, limit)
  if (!due.length) return 0
  const creds = await db.select({ id: apiCredentials.id, accountId: apiCredentials.accountId }).from(apiCredentials)
    .innerJoin(apiCredentialVersions, and(eq(apiCredentialVersions.credentialId, apiCredentials.id), eq(apiCredentialVersions.state, 'ACTIVE')))
    .where(and(inArray(apiCredentials.accountId, due.map((a) => a.id)), eq(apiCredentials.status, 'ACTIVE')))
  let n = 0
  for (const a of due) {
    const c = creds.find((x) => x.accountId === a.id)
    if (!c) continue
    await runCheck({ kind: 'connection', accountId: a.id, credentialId: c.id, actor: 'system' }).then(() => n++, () => undefined)
  }
  return n
}

export async function runSweep() {
  const settings = await store.getSettings()
  const swept = await store.sweep(settings.eventRetentionDays)
  const healthChecks = await runDueHealthChecks()
  const alerts = await evaluateAlerts()
  return { swept, healthChecks, ...alerts }
}
