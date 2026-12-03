'use client'

/**
 * SESLENDİRME KOTALARI — her ses türü için bu ayki kullanım ve kalan ücretsiz hak.
 * Google her ses türüne ayrı ücretsiz kota verir: Standard ve WaveNet ayda 4 milyon,
 * Chirp 3 HD, Neural2 ve Studio ayda 1 milyon karakter. Sistem her türde %95'te durur
 * (ücretli kullanıma ancak açık onayla geçilir). Sayılar sunucudaki sayaçtan gelir.
 */
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { reelsCall } from './reelsApi'

export type TtsUsage = { month: string; overageApproved: boolean; tiers: Array<{ tier: string; used: number; cap: number; free?: number }> }

const TIER: Record<string, { label: string; paid: boolean }> = {
  standard: { label: 'Standard', paid: false },
  wavenet: { label: 'WaveNet', paid: false },
  chirp: { label: 'Chirp 3 HD', paid: true },
  neural2: { label: 'Neural2', paid: true },
  studio: { label: 'Studio', paid: true },
}
const ORDER = ['standard', 'wavenet', 'chirp', 'neural2', 'studio']

/** 1.234.567 → «1,23 M», 278.282 → «278 bin» */
export function shortChars(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} M`
  if (n >= 1_000) return `${Math.round(n / 1_000).toLocaleString('tr-TR')} bin`
  return n.toLocaleString('tr-TR')
}

function barColor(ratio: number, paid: boolean): string {
  if (ratio >= 0.9) return 'bg-red-500'
  if (ratio >= 0.7) return 'bg-amber-500'
  return paid ? 'bg-violet-500' : 'bg-emerald-500'
}

/**
 * compact: üst çubuk için tek satır (kullanılan türler + Chirp her zaman).
 * Tam görünüm: bütün türler, kalan hak ve açıklama.
 */
export function TtsUsageMeters({ usage: given, compact = false }: { usage?: TtsUsage | null; compact?: boolean }) {
  const [own, setOwn] = useState<TtsUsage | null>(null)
  useEffect(() => {
    if (given !== undefined) return
    void reelsCall<{ usage: TtsUsage }>('GET', '/api/admin/social/reels/tts-usage').then((r) => r.ok && setOwn(r.data.usage))
  }, [given])
  const usage = given ?? own
  if (!usage) return null
  const tiers = ORDER.map((id) => usage.tiers.find((t) => t.tier === id)).filter((t): t is TtsUsage['tiers'][number] => !!t)
  const shown = compact ? tiers.filter((t) => t.used > 0 || t.tier === 'standard' || t.tier === 'chirp') : tiers

  if (compact) {
    return (
      <span className="flex flex-wrap items-center gap-x-4 gap-y-1" aria-label={`Seslendirme kotaları ${usage.month}`}>
        {shown.map((t) => {
          const meta = TIER[t.tier] ?? { label: t.tier, paid: true }
          const ratio = t.cap ? Math.min(1, t.used / t.cap) : 0
          const left = Math.max(0, t.cap - t.used)
          return (
            <span key={t.tier} className="flex items-center gap-1.5" title={`${meta.label}: ${t.used.toLocaleString('tr-TR')} / ${t.cap.toLocaleString('tr-TR')} karakter kullanıldı · kalan ${left.toLocaleString('tr-TR')}${meta.paid ? ' · sınırdan sonrası ücretli' : ''}`}>
              <span className={cn('font-bold', meta.paid && 'text-violet-700 dark:text-violet-300')}>{meta.label}</span>
              <span className="h-1.5 w-16 overflow-hidden rounded bg-[rgb(var(--color-border))]">
                <span className={cn('block h-full', barColor(ratio, meta.paid))} style={{ width: `${ratio * 100}%` }} />
              </span>
              <span>kalan {shortChars(left)}</span>
            </span>
          )
        })}
      </span>
    )
  }

  return (
    <div className="space-y-2" data-tts-usage>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-extrabold">Seslendirme kotaları · {usage.month}</p>
        <p className="text-[11px] text-[rgb(var(--color-muted))]">
          Her ses türünün ayrı ücretsiz hakkı var; sistem %95'te durur{usage.overageApproved ? ' (bu ay ücretli kullanım onaylı)' : ', ücretli kullanıma onaysız geçmez'}.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {tiers.map((t) => {
          const meta = TIER[t.tier] ?? { label: t.tier, paid: true }
          const ratio = t.cap ? Math.min(1, t.used / t.cap) : 0
          const left = Math.max(0, t.cap - t.used)
          return (
            <div key={t.tier} className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-extrabold">{meta.label}</span>
                <span className={cn('rounded px-1.5 py-0.5 text-[9px] font-bold', meta.paid ? 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200')}>
                  {meta.paid ? 'profesyonel' : 'standart'}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded bg-[rgb(var(--color-border))]">
                <div className={cn('h-full', barColor(ratio, meta.paid))} style={{ width: `${ratio * 100}%` }} />
              </div>
              <p className="mt-1 text-[11px]"><b>Kalan {shortChars(left)}</b> <span className="text-[rgb(var(--color-muted))]">/ {shortChars(t.cap)}</span></p>
              <p className="text-[10px] text-[rgb(var(--color-muted))]">Kullanılan {t.used.toLocaleString('tr-TR')} · {meta.paid ? 'sınırdan sonrası ücretli' : 'sınırdan sonrası ücretli (onaysız geçilmez)'}</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}
