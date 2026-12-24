'use client'

/**
 * Faz 01.3 — hesap «Yetenekler» sekmesi. §5: her kavram ayrı satır; biri diğerinin kanıtı sayılmaz.
 * Platform ortam/onay bilgisi Sistem Sağlığı özetinden (merkez yönetici); yoksa "—".
 */
import { useEffect, useState } from 'react'
import { socialApi, type SocialAccountRow } from '@/components/social/socialClient'
import { studioCapabilities } from '@/lib/social/accounts/studioCapabilities'
import type { PlatformStatus } from '@/lib/social/health/platformStatus'
import type { SocialHealthReport } from '@/lib/social/health/report'
import { cn } from '@/lib/utils'

const TONE = {
  good: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  warn: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  bad: 'bg-red-500/15 text-red-700 dark:text-red-300',
  neutral: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
} as const

function Pill({ text, tone }: { text: string; tone: keyof typeof TONE }) {
  return <span className={cn('inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold', TONE[tone])}>{text}</span>
}

const CAP: Record<string, [string, keyof typeof TONE]> = {
  granted: ['Var', 'good'],
  missing: ['İzin eksik', 'warn'],
  unknown: ['Doğrulanmadı', 'neutral'],
  unsupported: ['Desteklenmiyor', 'neutral'],
}

const ENV: Record<string, [string, keyof typeof TONE]> = {
  PRODUCTION: ['Production', 'good'],
  SANDBOX: ['Sandbox', 'warn'],
  DEVELOPMENT: ['Geliştirme', 'warn'],
  UNKNOWN: ['Bilinmiyor', 'neutral'],
}

let cache: Promise<PlatformStatus[] | null> | null = null
function loadPlatformStatuses(): Promise<PlatformStatus[] | null> {
  cache ??= socialApi<SocialHealthReport>('/api/admin/social/health').then((r) => (r.ok ? r.data.platforms : null))
  return cache
}

export function CapabilityTab({ account: a }: { account: SocialAccountRow }) {
  const [platform, setPlatform] = useState<PlatformStatus | null | 'loading'>('loading')
  useEffect(() => {
    let alive = true
    void loadPlatformStatuses().then((list) => {
      if (alive) setPlatform(list?.find((p) => p.platform === a.platform) ?? null)
    })
    return () => {
      alive = false
    }
  }, [a.platform])

  // Yönetim paneli tek kaynağı: yayın satırları yayın akışının kuralından (capabilities.ts) türetilir.
  const rows = studioCapabilities(a)
  const now = Date.now()
  const tokenRow: [string, keyof typeof TONE] =
    a.status === 'needs_reauth'
      ? ['Yeniden bağlanmalı', 'bad']
      : a.tokenExpiresAt && a.tokenExpiresAt < now
        ? ['Süresi dolmuş', 'bad']
        : a.health.tokenWarning
          ? ['Yakında doluyor', 'warn']
          : a.tokenExpiresAt && !a.tokenExpiryVerified
            ? ['Süre doğrulanmadı', 'neutral']
            : ['Sağlıklı', 'good']
  const p = platform === 'loading' ? null : platform
  const dash = platform === 'loading' ? '…' : '—'

  const statusRows: Array<{ label: string; value: React.ReactNode; hint?: string }> = [
    { label: 'Bağlantı durumu', value: a.status === 'active' ? <Pill text="Aktif" tone="good" /> : a.status === 'paused' ? <Pill text="Duraklatıldı" tone="warn" /> : a.status === 'disabled' ? <Pill text="Kapalı" tone="neutral" /> : <Pill text="Yeniden bağlanmalı" tone="bad" /> },
    { label: 'Token sağlığı', value: <Pill text={tokenRow[0]} tone={tokenRow[1]} /> },
    { label: 'Sağlayıcı ortamı', value: p ? <Pill text={ENV[p.environment][0]} tone={ENV[p.environment][1]} /> : dash, hint: 'Platform uygulamasının modu (ör. TikTok Sandbox).' },
    { label: 'App Review', value: p ? <Pill text={p.appReview === 'NOT_SUBMITTED' ? 'Gönderilmedi' : p.appReview === 'APPROVED' ? 'Onaylı' : 'Bilinmiyor'} tone={p.appReview === 'APPROVED' ? 'good' : 'warn'} /> : dash },
    { label: 'Erişim düzeyi', value: p ? <Pill text={p.advancedAccess === 'STANDARD_ONLY' ? 'Yalnız Standard' : p.advancedAccess === 'ADVANCED' ? 'Advanced' : 'Uygulanmaz'} tone={p.advancedAccess === 'ADVANCED' ? 'good' : p.advancedAccess === 'STANDARD_ONLY' ? 'warn' : 'neutral'} /> : dash },
    { label: 'Herkese açık bağlama', value: p ? <Pill text={p.publicOnboarding === 'AVAILABLE' ? 'Açık' : 'Kapalı'} tone={p.publicOnboarding === 'AVAILABLE' ? 'good' : 'warn'} /> : dash },
    { label: 'Yayın doğrulaması', value: p ? <Pill text={p.publishingVerification === 'PASS' ? 'Doğrulandı' : 'Test edilmedi'} tone={p.publishingVerification === 'PASS' ? 'good' : 'neutral'} /> : dash, hint: 'Production hesaplarda test yayını yapılmaz.' },
    { label: 'Webhook doğrulaması', value: p ? <Pill text={p.webhookVerification === 'PASS' ? 'Doğrulandı' : p.webhookVerification === 'NOT_APPLICABLE' ? 'Uygulanmaz' : p.webhookVerification === 'NOT_CONFIGURED' ? 'Ayarlı değil' : 'Test edilmedi'} tone={p.webhookVerification === 'PASS' ? 'good' : p.webhookVerification === 'NOT_CONFIGURED' ? 'bad' : 'neutral'} /> : dash, hint: 'Webhook doğrulaması mesaj izni demek değildir.' },
  ]

  return (
    <div className="space-y-4">
      <section>
        <h3 className="mb-2 text-sm font-bold">Bu hesapta yapılabilenler</h3>
        <table className="w-full text-left text-sm">
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-b border-[rgb(var(--color-border))] last:border-0">
                <td className="py-1.5 pr-2">{r.label}</td>
                <td className="py-1.5 text-right">
                  <Pill text={CAP[r.state][0]} tone={CAP[r.state][1]} />
                  {r.missing.length ? <div className="mt-0.5 text-[11px] text-[rgb(var(--color-muted))]">{r.missing.join(', ')}</div> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-1 text-xs text-[rgb(var(--color-muted))]">Hesaba verilen izinlerden hesaplanır. «Doğrulanmadı»: izin listesi okunamadı; işlem denenir, hata açıkça gösterilir.</p>
      </section>
      <section>
        <h3 className="mb-2 text-sm font-bold">Bağlantı ve platform durumu</h3>
        <dl className="text-sm">
          {statusRows.map((r) => (
            <div key={r.label} className="flex items-start justify-between gap-3 border-b border-[rgb(var(--color-border))] py-1.5 last:border-0">
              <dt>
                {r.label}
                {r.hint ? <div className="text-[11px] text-[rgb(var(--color-muted))]">{r.hint}</div> : null}
              </dt>
              <dd className="shrink-0">{r.value}</dd>
            </div>
          ))}
        </dl>
        {platform === null ? <p className="mt-1 text-xs text-[rgb(var(--color-muted))]">Platform onay bilgileri merkez hesap yöneticisine görünür.</p> : null}
        {p ? <p className="mt-1 text-[11px] text-[rgb(var(--color-muted))]">{p.note} Kaynak: {p.source}.</p> : null}
      </section>
    </div>
  )
}
