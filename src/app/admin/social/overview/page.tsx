'use client'

/**
 * Faz 01.2 — Operasyon panosu (Genel Bakış). Yalnız gerçek veri:
 *   hesaplar /api/social/accounts · kurallar /api/social/rules · son kayıtlar /api/social/history
 *   tüm hesap yayın özeti /api/admin/social/overview-stats (yönetici)
 *   belirsiz yayın /api/admin/social/publish-records `total` (K43 — her sayaç aynı sayı)
 *   sistem uyarıları /api/admin/social/health (yönetici)
 * Yetkisi olmayan ya da okunamayan değer "—" gösterilir, asla 0 değil.
 */
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react'
import { AdminOsMetricGrid, AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { SocialAdminNav } from '@/components/admin/social/SocialAdminNav'
import { useSocialNetwork } from '@/components/admin/social/useSocialNetwork'
import { PLATFORM_LABEL, ownerLabel, socialApi } from '@/components/social/socialClient'
import { TARGET_BLOCKER_TEXT } from '@/lib/social/accounts/capabilities'
import type { SocialHealthReport } from '@/lib/social/health/report'
import type { PublishWindowStats } from '@/lib/social/health/publishStats'
import { cn } from '@/lib/utils'

const card = 'rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4'
const muted = 'text-[rgb(var(--color-muted))]'
const PLATFORMS = ['instagram', 'facebook', 'threads', 'tiktok', 'youtube'] as const
const STATUS_LABEL: Record<string, string> = { succeeded: 'Yayınlandı', failed: 'Başarısız', uncertain: 'Belirsiz', publishing: 'Gönderiliyor' }
const fmt = (ms: number) => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(ms))

type Alert = { tone: 'warn' | 'bad'; text: string; href?: string }

export default function SocialOverviewPage() {
  const { accounts, rules, records, loading, error } = useSocialNetwork()
  const [uncertain, setUncertain] = useState<number | null>(null)
  const [stats, setStats] = useState<{ day: PublishWindowStats; week: PublishWindowStats } | null>(null)
  const [health, setHealth] = useState<SocialHealthReport | null>(null)
  const [managerData, setManagerData] = useState<'loading' | 'ok' | 'denied'>('loading')

  useEffect(() => {
    let alive = true
    void Promise.all([
      socialApi<{ records: unknown[]; total?: number }>('/api/admin/social/publish-records'),
      socialApi<{ day: PublishWindowStats; week: PublishWindowStats }>('/api/admin/social/overview-stats'),
      socialApi<SocialHealthReport>('/api/admin/social/health'),
    ]).then(([u, s, h]) => {
      if (!alive) return
      // K43: `total` — the same count as the desk panel and Sistem Sağlığı (not the capped list length).
      setUncertain(u.ok ? (typeof u.data.total === 'number' ? u.data.total : u.data.records.length) : null)
      setStats(s.ok ? s.data : null)
      setHealth(h.ok ? h.data : null)
      setManagerData(s.ok || h.ok ? 'ok' : 'denied')
    })
    return () => {
      alive = false
    }
  }, [])

  const ready = accounts.filter((a) => a.status === 'active' && !a.health.publishBlocker)
  const needsAction = accounts.filter((a) => a.status === 'needs_reauth' || a.health.tokenWarning || a.health.publishBlocker)
  const enabledRules = rules.filter((r) => r.enabled)

  const byPlatform = useMemo(
    () =>
      PLATFORMS.map((p) => {
        const list = accounts.filter((a) => a.platform === p)
        return {
          p,
          total: list.length,
          ready: list.filter((a) => a.status === 'active' && !a.health.publishBlocker).length,
          action: list.filter((a) => a.status === 'needs_reauth' || a.health.tokenWarning || a.health.publishBlocker).length,
        }
      }).filter((r) => r.total > 0),
    [accounts],
  )
  const maxPlatform = Math.max(1, ...byPlatform.map((r) => r.total))

  // Eksik izin / yayın engeli: engel türüne göre grupla (hesap adları ayrıntıda).
  const blockers = useMemo(() => {
    const m = new Map<string, number>()
    for (const a of accounts) if (a.health.publishBlocker) m.set(a.health.publishBlocker, (m.get(a.health.publishBlocker) ?? 0) + 1)
    return [...m.entries()].sort((x, y) => y[1] - x[1])
  }, [accounts])

  const alerts: Alert[] = []
  if (uncertain) alerts.push({ tone: 'warn', text: `${uncertain} paylaşımın sonucu belirsiz — platformda kontrol edilmeden yeniden yayımlanmaz.`, href: '/admin/social/uncertain' })
  const reauth = accounts.filter((a) => a.status === 'needs_reauth').length
  if (reauth) alerts.push({ tone: 'bad', text: `${reauth} hesap yeniden bağlanmalı.`, href: '/admin/social/accounts' })
  const tokenSoon = accounts.filter((a) => a.health.tokenWarning).length
  if (tokenSoon) alerts.push({ tone: 'warn', text: `${tokenSoon} hesabın erişim süresi yakında doluyor.`, href: '/admin/social/accounts' })
  if (health) {
    if (health.worker?.ageMinutes != null && health.worker.ageMinutes > 30) alerts.push({ tone: 'bad', text: `Sosyal otomasyon işçisi ${health.worker.ageMinutes} dakikadır tur atmadı.`, href: '/admin/social/health' })
    if (!health.worker) alerts.push({ tone: 'warn', text: 'Otomasyon işçisi kaydı okunamadı.', href: '/admin/social/health' })
    if (!health.webhook.verifyTokenConfigured) alerts.push({ tone: 'bad', text: 'Meta webhook doğrulama anahtarı tanımlı değil.', href: '/admin/social/health' })
    if (health.compliance?.unprocessed) alerts.push({ tone: 'warn', text: `${health.compliance.unprocessed} veri silme / yetki kaldırma talebi yeniden denenecek.`, href: '/admin/social/health' })
    if (health.worker?.tokens?.failed) alerts.push({ tone: 'warn', text: `Son turda ${health.worker.tokens.failed} token yenilemesi başarısız oldu.`, href: '/admin/social/health' })
  }
  if (stats?.day.byStatus.failed) alerts.push({ tone: 'warn', text: `Son 24 saatte ${stats.day.byStatus.failed} yayın başarısız.`, href: '/admin/social/history' })

  const day = stats?.day
  const dayValue = (k: string) => (day ? String(day.byStatus[k] ?? 0) + (day.capped ? '+' : '') : '—')

  return (
    <AdminOsPageShell title="Genel Bakış" subtitle="Hesaplar, yayınlar, bağlantı sağlığı ve sistem uyarıları (gerçek veri)">
      <SocialAdminNav />
      {loading ? (
        <p className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Yükleniyor…</p>
      ) : error ? (
        <p className="rounded-lg bg-red-500/10 px-3 py-3 text-sm text-red-700 dark:text-red-300">{error}</p>
      ) : (
        <div className="space-y-4">
          <AdminOsMetricGrid
            items={[
              { label: 'Görünen hesap', value: String(accounts.length) },
              { label: 'Yayına hazır', value: String(ready.length), tone: 'ok' },
              { label: 'İşlem gerekli', value: String(needsAction.length), tone: needsAction.length ? 'warn' : 'default' },
              { label: 'Açık otomasyon kuralı', value: String(enabledRules.length) },
              { label: 'Son 24 saat yayın', value: dayValue('succeeded'), tone: 'ok' },
              { label: 'Belirsiz sonuç', value: uncertain === null ? '—' : String(uncertain), tone: uncertain ? 'warn' : 'default' },
            ]}
          />
          {managerData === 'denied' ? (
            <p className={cn('text-xs', muted)}>Tüm hesapların yayın özeti ve sistem uyarıları merkez hesap yöneticisine görünür; bu yüzden bazı kutular «—».</p>
          ) : null}

          <section className={card} aria-labelledby="ov-alerts">
            <h2 id="ov-alerts" className="mb-2 text-sm font-bold">Sistem uyarıları</h2>
            {managerData === 'loading' ? (
              <p className={cn('text-sm', muted)}>Okunuyor…</p>
            ) : alerts.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="h-4 w-4" aria-hidden /> Açık uyarı yok.</p>
            ) : (
              <ul className="space-y-1.5">
                {alerts.map((a, i) => (
                  <li key={i} className={cn('flex items-start gap-2 rounded-lg px-3 py-2 text-sm', a.tone === 'bad' ? 'bg-red-500/10 text-red-800 dark:text-red-200' : 'bg-amber-500/10 text-amber-900 dark:text-amber-200')}>
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <span className="flex-1">{a.text}</span>
                    {a.href ? <Link href={a.href} className="shrink-0 text-xs font-semibold underline">İncele</Link> : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className={card} aria-labelledby="ov-platforms">
              <h2 id="ov-platforms" className="mb-3 text-sm font-bold">Platform dağılımı</h2>
              <ul className="space-y-2">
                {byPlatform.map((r) => (
                  <li key={r.p}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="font-semibold">{PLATFORM_LABEL[r.p]}</span>
                      <span className={muted}>{r.total} hesap · {r.ready} hazır{r.action ? ` · ${r.action} işlem gerekli` : ''}</span>
                    </div>
                    <div className="flex h-2 overflow-hidden rounded-full bg-[rgb(var(--color-border))]" aria-hidden>
                      <div className="bg-emerald-500" style={{ width: `${(r.ready / maxPlatform) * 100}%` }} />
                      <div className="bg-amber-500" style={{ width: `${((r.total - r.ready) / maxPlatform) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
              {health ? (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className={muted}>
                      <tr><th className="py-1 pr-2 font-semibold">Platform</th><th className="py-1 pr-2 font-semibold">Ortam</th><th className="py-1 pr-2 font-semibold">Herkese açık bağlama</th><th className="py-1 font-semibold">Yayın doğrulaması</th></tr>
                    </thead>
                    <tbody>
                      {health.platforms.map((p) => (
                        <tr key={p.platform} className="border-t border-[rgb(var(--color-border))]">
                          <td className="py-1 pr-2">{p.label}</td>
                          <td className="py-1 pr-2">{p.environment === 'SANDBOX' ? 'Sandbox' : p.environment === 'PRODUCTION' ? 'Production' : 'Bilinmiyor'}</td>
                          <td className="py-1 pr-2">{p.publicOnboarding === 'AVAILABLE' ? 'Açık' : 'Kapalı'}</td>
                          <td className="py-1">{p.publishingVerification === 'PASS' ? 'Doğrulandı' : 'Test edilmedi'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <Link href="/admin/social/health" className="mt-2 inline-block text-xs underline">Tüm durumlar: Sistem Sağlığı</Link>
                </div>
              ) : null}
            </section>

            <section className={card} aria-labelledby="ov-publish">
              <h2 id="ov-publish" className="mb-3 text-sm font-bold">Yayın durumları (tüm hesaplar)</h2>
              {stats ? (
                <table className="w-full text-left text-sm">
                  <thead className={cn('text-xs', muted)}>
                    <tr><th className="py-1 font-semibold">Durum</th><th className="py-1 text-right font-semibold">24 saat</th><th className="py-1 text-right font-semibold">7 gün</th></tr>
                  </thead>
                  <tbody>
                    {['succeeded', 'failed', 'uncertain', 'publishing'].map((k) => (
                      <tr key={k} className="border-t border-[rgb(var(--color-border))]">
                        <td className="py-1">{STATUS_LABEL[k]}</td>
                        <td className="py-1 text-right tabular-nums">{stats.day.byStatus[k] ?? 0}{stats.day.capped ? '+' : ''}</td>
                        <td className="py-1 text-right tabular-nums">{stats.week.byStatus[k] ?? 0}{stats.week.capped ? '+' : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className={cn('text-sm', muted)}>— (merkez yönetici yetkisi gerekli)</p>
              )}
              <p className={cn('mt-2 text-xs', muted)}>Kaynak: yayın defteri. «Belirsiz» sütunu pencere içinde güncellenen kayıtlardır; karar bekleyen toplam yukarıdaki kutudadır.</p>
            </section>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className={card} aria-labelledby="ov-action">
              <h2 id="ov-action" className="mb-2 text-sm font-bold">Bağlantı sağlığı ve eksik izinler</h2>
              {blockers.length ? (
                <ul className="mb-3 flex flex-wrap gap-2 text-xs">
                  {blockers.map(([k, v]) => (
                    <li key={k} className="rounded-md bg-amber-500/15 px-2 py-1 font-semibold text-amber-900 dark:text-amber-200">
                      {TARGET_BLOCKER_TEXT[k as keyof typeof TARGET_BLOCKER_TEXT] ?? k}: {v}
                    </li>
                  ))}
                </ul>
              ) : null}
              {needsAction.length === 0 ? (
                <p className={cn('text-sm', muted)}>İşlem gerektiren hesap yok.</p>
              ) : (
                <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">
                  {needsAction.map((a) => (
                    <li key={a.id}>
                      <b>{a.displayName}</b> · {PLATFORM_LABEL[a.platform]} · {ownerLabel(a)} —{' '}
                      {a.status === 'needs_reauth' ? 'yeniden bağlanmalı' : a.health.publishBlocker ? TARGET_BLOCKER_TEXT[a.health.publishBlocker] : 'erişim süresi yakında doluyor'}
                    </li>
                  ))}
                </ul>
              )}
              <Link href="/admin/social/accounts" className="mt-2 inline-block text-xs underline">Hesap Merkezi</Link>
            </section>

            <section className={card} aria-labelledby="ov-recent">
              <h2 id="ov-recent" className="mb-2 text-sm font-bold">Son işlemler</h2>
              {records.length === 0 ? (
                <p className={cn('text-sm', muted)}>Kayıt yok.</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {records.slice(0, 8).map((r, i) => {
                    const acc = accounts.find((a) => a.id === r.accountId)
                    return (
                      <li key={`${r.accountId}-${r.newsId}-${i}`} className="flex justify-between gap-2">
                        <span className="truncate">{acc?.displayName ?? PLATFORM_LABEL[r.platform] ?? r.platform} · {STATUS_LABEL[r.status] ?? r.status}</span>
                        <span className={cn('shrink-0 tabular-nums', muted)}>{r.updatedAt ? fmt(r.updatedAt) : '—'}</span>
                      </li>
                    )
                  })}
                </ul>
              )}
              <Link href="/admin/social/history" className="mt-2 inline-block text-xs underline">Yayın Geçmişi</Link>
            </section>
          </div>
        </div>
      )}
    </AdminOsPageShell>
  )
}
