'use client'

/**
 * Faz 01.7 — Sistem Sağlığı ve Uyum. Salt okunur; açılınca ve «Yenile» ile okunur (yoklama yok).
 * Okunamayan değer "—" gösterilir, asla 0 değil. Sır / token / kişisel veri gösterilmez.
 */
import { useCallback, useEffect, useState } from 'react'
import { Loader2, RefreshCw } from 'lucide-react'
import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { SocialAdminNav } from '@/components/admin/social/SocialAdminNav'
import { socialApi } from '@/components/social/socialClient'
import { cn } from '@/lib/utils'
import type { SocialHealthReport } from '@/lib/social/health/report'

const card = 'rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4'
const muted = 'text-[rgb(var(--color-muted))]'

const TONE: Record<string, string> = {
  good: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  warn: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  bad: 'bg-red-500/15 text-red-700 dark:text-red-300',
  neutral: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
}

const LABEL: Record<string, [string, keyof typeof TONE]> = {
  PRODUCTION: ['Production', 'good'],
  SANDBOX: ['Sandbox', 'warn'],
  DEVELOPMENT: ['Geliştirme', 'warn'],
  UNKNOWN: ['Bilinmiyor', 'neutral'],
  APPROVED: ['Onaylı', 'good'],
  NOT_SUBMITTED: ['Gönderilmedi', 'warn'],
  NOT_REQUIRED: ['Gerekmez', 'neutral'],
  ADVANCED: ['Advanced', 'good'],
  STANDARD_ONLY: ['Yalnız Standard', 'warn'],
  NOT_APPLICABLE: ['Uygulanmaz', 'neutral'],
  AVAILABLE: ['Açık', 'good'],
  NOT_AVAILABLE: ['Kapalı', 'warn'],
  REQUIRED: ['Gerekli', 'warn'],
  PASS: ['Doğrulandı', 'good'],
  FAIL: ['Başarısız', 'bad'],
  NOT_TESTED: ['Test edilmedi', 'neutral'],
  NOT_CONFIGURED: ['Ayarlı değil', 'bad'],
}

function Badge({ value }: { value: string }) {
  const [text, tone] = LABEL[value] ?? [value, 'neutral']
  return <span className={cn('inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold', TONE[tone])} title={value}>{text}</span>
}

function YesNo({ ok, yes = 'Evet', no = 'Hayır' }: { ok: boolean; yes?: string; no?: string }) {
  return <span className={cn('inline-block rounded-md px-2 py-0.5 text-xs font-semibold', ok ? TONE.good : TONE.warn)}>{ok ? yes : no}</span>
}

const fmt = (ms: number | null | undefined) =>
  ms ? new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'short' }).format(new Date(ms)) : '—'
const n = (v: number | null | undefined) => (typeof v === 'number' ? String(v) : '—')

const COMPLIANCE_STATUS: Record<string, string> = {
  received: 'Alındı',
  connection_revoked: 'Bağlantı kapatıldı',
  no_matching_account: 'Eşleşen hesap yok',
  pending_review: 'İncelemede',
  completed: 'Tamamlandı',
}

export default function SocialHealthPage() {
  const [data, setData] = useState<SocialHealthReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const res = await socialApi<SocialHealthReport>('/api/admin/social/health')
    if (res.ok) {
      setData(res.data)
      setError(null)
    } else {
      setError(res.status === 401 || res.status === 403 ? 'Bu ekran için merkez hesap yöneticisi yetkisi gerekli.' : res.error || 'Sağlık özeti okunamadı.')
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <AdminOsPageShell
      title="Sistem Sağlığı ve Uyum"
      subtitle="Platform erişimi, webhook, arka plan işçisi, belirsiz yayınlar, veri silme talepleri"
      actions={
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] px-3 py-2 text-xs font-semibold"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} aria-hidden /> Yenile
        </button>
      }
    >
      <SocialAdminNav />
      {loading && !data ? (
        <p className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Yükleniyor…</p>
      ) : null}
      {error ? <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-3 text-sm text-red-700 dark:text-red-300">{error}</p> : null}

      {data ? (
        <div className="space-y-4">
          <p className={cn('text-xs', muted)}>Okunma: {fmt(data.generatedAt)}. Ortam ve onay sütunları Meta / TikTok panellerinden elle okunup belgelendi (kaynak sütunu); API ile doğrulanamaz.</p>

          <section className={card}>
            <h2 className="mb-1 text-sm font-bold">Platform erişimi</h2>
            <p className={cn('mb-3 text-xs', muted)}>
              Her sütun ayrı bir kavramdır. «Production» ortamı herkese açık erişim demek değildir; webhook doğrulaması mesaj izni demek değildir.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-left text-sm">
                <thead className={cn('border-b border-[rgb(var(--color-border))] text-xs', muted)}>
                  <tr>
                    {['Platform', 'OAuth ayarı', 'Ortam', 'App Review', 'Erişim düzeyi', 'Herkese açık bağlama', 'Production onayı', 'Yayın doğrulaması', 'Webhook', 'Bağlı hesap'].map((h) => (
                      <th key={h} className="px-2 py-2 font-semibold">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.platforms.map((p) => {
                    const c = data.accounts?.byPlatform[p.platform]
                    return (
                      <tr key={p.platform} className="border-b border-[rgb(var(--color-border))] align-top last:border-0">
                        <td className="px-2 py-2">
                          <div className="font-semibold">{p.label}</div>
                          <div className={cn('max-w-[220px] text-xs', muted)}>{p.note}</div>
                          <div className={cn('text-[11px]', muted)}>Kaynak: {p.source}</div>
                        </td>
                        <td className="px-2 py-2"><YesNo ok={p.oauthConfigured} yes="Tanımlı" no="Eksik" /></td>
                        <td className="px-2 py-2"><Badge value={p.environment} /></td>
                        <td className="px-2 py-2"><Badge value={p.appReview} /></td>
                        <td className="px-2 py-2"><Badge value={p.advancedAccess} /></td>
                        <td className="px-2 py-2"><Badge value={p.publicOnboarding} /></td>
                        <td className="px-2 py-2"><Badge value={p.productionApproval} /></td>
                        <td className="px-2 py-2"><Badge value={p.publishingVerification} /></td>
                        <td className="px-2 py-2"><Badge value={p.webhookVerification} /></td>
                        <td className="px-2 py-2 text-xs">
                          {c ? (
                            <>
                              <div className="font-semibold">{c.total} hesap</div>
                              <div className={muted}>{c.active} aktif · {c.needsReauth} yeniden bağlanmalı{c.paused ? ` · ${c.paused} durdurulmuş` : ''}{c.disabled ? ` · ${c.disabled} kapalı` : ''}</div>
                            </>
                          ) : '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid gap-4 lg:grid-cols-3">
            <section className={card}>
              <h2 className="mb-2 text-sm font-bold">Arka plan işçisi (sosyal otomasyon)</h2>
              {data.worker ? (
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between gap-2"><dt className={muted}>Son tur</dt><dd>{fmt(data.worker.lastRunAt)}{data.worker.ageMinutes != null ? ` (${data.worker.ageMinutes} dk önce)` : ''}</dd></div>
                  <div className="flex justify-between gap-2"><dt className={muted}>Süre</dt><dd>{data.worker.durationMs != null ? `${Math.round(data.worker.durationMs / 1000)} sn` : '—'}</dd></div>
                  <div className="flex justify-between gap-2"><dt className={muted}>İşlenen iş</dt><dd>{n(data.worker.jobsProcessed)}</dd></div>
                  <div className="flex justify-between gap-2"><dt className={muted}>Açık kural</dt><dd>{n(data.worker.enabledRules)}</dd></div>
                  <div className="flex justify-between gap-2"><dt className={muted}>Token kontrolü</dt><dd>{fmt(data.worker.tokenCheckedAt)}</dd></div>
                  {data.worker.tokens ? (
                    <div className="flex justify-between gap-2"><dt className={muted}>Token</dt><dd>{data.worker.tokens.refreshed} yenilendi · {data.worker.tokens.failed} hata · {data.worker.tokens.expired} süresi dolmuş</dd></div>
                  ) : null}
                  {data.worker.tokenError ? <p className="text-xs text-red-600">Son token hatası kaydı var (ayrıntı loglarda).</p> : null}
                  {data.worker.ageMinutes != null && data.worker.ageMinutes > 30 ? (
                    <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">İşçi 30 dakikadan uzun süredir tur atmadı.</p>
                  ) : null}
                </dl>
              ) : (
                <p className={cn('text-sm', muted)}>İşçi kaydı okunamadı ya da hiç yazılmadı (—).</p>
              )}
            </section>

            <section className={card}>
              <h2 className="mb-2 text-sm font-bold">Webhook ve yayın</h2>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between gap-2"><dt className={muted}>Meta verify token</dt><dd><YesNo ok={data.webhook.verifyTokenConfigured} yes="Tanımlı" no="Eksik" /></dd></div>
                <div className="flex justify-between gap-2"><dt className={muted}>İmza sırrı sayısı</dt><dd>{data.webhook.signatureSecrets}</dd></div>
                <div className="flex justify-between gap-2"><dt className={muted}>Belirsiz yayın</dt><dd>{n(data.publishing.uncertain)}{data.publishing.uncertainCapped ? '+' : ''}</dd></div>
                <div className="flex justify-between gap-2"><dt className={muted}>Herkese açık bağlama</dt><dd>{data.flags.publicAccess.length ? data.flags.publicAccess.join(', ') : 'Kapalı'}</dd></div>
                <div className="flex justify-between gap-2"><dt className={muted}>FB Login yapılandırma bayrağı</dt><dd><YesNo ok={data.flags.fbLoginConfigFlag} yes="Açık" no="Kapalı" /></dd></div>
                <div className="flex justify-between gap-2"><dt className={muted}>Test modu</dt><dd>{data.flags.testMode ? 'Açık' : 'Kapalı'}</dd></div>
              </dl>
            </section>

            <section className={card}>
              <h2 className="mb-2 text-sm font-bold">Gelen kutusu AI aktarımı (K40)</h2>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between gap-2"><dt className={muted}>Özel mesajlar AI'ya</dt><dd><YesNo ok={!data.inboxAi.dm} yes="Gönderilmez" no="Gönderilir" /></dd></div>
                <div className="flex justify-between gap-2"><dt className={muted}>Yorumlar AI'ya</dt><dd>{data.inboxAi.comments === 'off' ? 'Gönderilmez' : data.inboxAi.comments === 'manual' ? 'Yalnız editör isteğiyle' : 'Otomatik dahil'}</dd></div>
                <div className="flex justify-between gap-2"><dt className={muted}>İzinli sağlayıcı</dt><dd>{data.inboxAi.providers.join(', ') || '—'}</dd></div>
              </dl>
              <p className={cn('mt-2 text-xs', muted)}>Gönderilen metinde e-posta, telefon, TC, IBAN, kart, bağlantı ve @kullanıcı adları maskelenir.</p>
            </section>
          </div>

          <section className={card}>
            <h2 className="mb-1 text-sm font-bold">Veri silme ve yetki kaldırma talepleri</h2>
            <p className={cn('mb-3 text-xs', muted)}>{data.erasure.reason}</p>
            {data.compliance ? (
              <>
                <div className="mb-3 flex flex-wrap gap-3 text-sm">
                  <span>Son 200 kayıtta: <b>{data.compliance.total}</b></span>
                  {Object.entries(data.compliance.byStatus).map(([k, v]) => (
                    <span key={k}>{COMPLIANCE_STATUS[k] ?? k}: <b>{v}</b></span>
                  ))}
                  <span>Silme bekleyen: <b>{data.compliance.pendingErasure}</b></span>
                  <span>Yeniden denenecek: <b>{data.compliance.unprocessed}</b></span>
                </div>
                <p className={cn('mb-2 text-xs', muted)}>Uygulanan geri çağrılar: {data.compliance.enforced.join(', ') || 'yok'} (diğerleri yalnız kaydedilir ve eşleştirilir).</p>
                {data.compliance.recent.length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead className={muted}>
                        <tr>{['Zaman', 'Platform', 'Olay', 'Durum', 'Eşleşen hesap', 'Uygulandı', 'Silme'].map((h) => <th key={h} className="px-2 py-1 font-semibold">{h}</th>)}</tr>
                      </thead>
                      <tbody>
                        {data.compliance.recent.map((r, i) => (
                          <tr key={i} className="border-t border-[rgb(var(--color-border))]">
                            <td className="px-2 py-1">{fmt(r.receivedAt)}</td>
                            <td className="px-2 py-1">{r.provider}</td>
                            <td className="px-2 py-1">{r.event === 'data-deletion' ? 'Veri silme' : 'Yetki kaldırma'}</td>
                            <td className="px-2 py-1">{COMPLIANCE_STATUS[r.status] ?? r.status}</td>
                            <td className="px-2 py-1">{r.matched ?? '—'}</td>
                            <td className="px-2 py-1">{r.enforced ? 'Evet' : 'Hayır (yalnız kayıt)'}</td>
                            <td className="px-2 py-1">{r.erasureState === 'pending' ? 'Bekliyor (otomatik değil)' : r.erasureState === 'completed' ? 'Tamamlandı' : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className={cn('text-sm', muted)}>Henüz talep yok.</p>
                )}
              </>
            ) : (
              <p className={cn('text-sm', muted)}>Talep kayıtları okunamadı (—).</p>
            )}
          </section>
        </div>
      ) : null}
    </AdminOsPageShell>
  )
}
