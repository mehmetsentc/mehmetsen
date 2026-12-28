'use client'

/**
 * İL AĞI HARİTASI (Dashboard + İl Ağı sayfası) — gerçek bağlantı / kural / paylaşım verisi:
 * en son paylaşım yapılan il kırmızı, ondan önceki turuncu; ile tıklayınca o ilin haberleri
 * «Paylaşıldı» etiketiyle haritanın altında açılır.
 */
import { useEffect, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { TurkeySmmMap } from '@/components/admin/os/TurkeySmmMap'
import { CityNewsPanel } from './CityNewsPanel'
import { useSocialNetwork } from './useSocialNetwork'

export function ProvinceNetworkMap({ initialCity = null, network }: { initialCity?: string | null; network?: ReturnType<typeof useSocialNetwork> }) {
  const own = useSocialNetwork(!network)
  const { byProvince, accounts, records, loading, error } = network ?? own
  const [picked, setPicked] = useState<string | null>(null)
  const focus = picked ?? initialCity
  // dışarıdan (tablo / adres) il seçilince harita seçimi ona uyar
  useEffect(() => setPicked(null), [initialCity])
  const activeSlugs = useMemo(() => new Set([...byProvince].filter(([, v]) => v.enabledRules > 0).map(([k]) => k)), [byProvince])
  const warnSlugs = useMemo(() => new Set([...byProvince].filter(([, v]) => v.enabledRules === 0).map(([k]) => k)), [byProvince])
  const [recentSlug, previousSlug] = useMemo(() => {
    const slugOf = new Map(accounts.filter((a) => a.ownerKind === 'province' && a.ownership.citySlug).map((a) => [a.id, a.ownership.citySlug as string]))
    const order: string[] = []
    for (const r of [...records].filter((x) => x.status === 'succeeded').sort((a, b) => b.updatedAt - a.updatedAt)) {
      const s = slugOf.get(r.accountId)
      if (s && !order.includes(s)) order.push(s)
      if (order.length >= 2) break
    }
    return [order[0] ?? null, order[1] ?? null]
  }, [accounts, records])

  if (loading) return <p className="flex items-center gap-2 p-4 text-sm"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Harita yükleniyor…</p>
  if (error) return <p className="rounded-lg bg-red-50 px-3 py-3 text-sm text-red-800 dark:bg-red-500/15 dark:text-red-300">{error}</p>
  return (
    <div className="space-y-3">
      <TurkeySmmMap
        activeSlugs={activeSlugs}
        warnSlugs={warnSlugs}
        hrefFor={(slug) => `/admin/social/network?city=${encodeURIComponent(slug)}`}
        onSelect={(slug) => setPicked(slug)}
        recentSlug={recentSlug}
        previousSlug={previousSlug}
        selectedSlug={focus}
        legend={{ active: 'Otomasyon açık', warn: 'Hesap bağlı, otomasyon kapalı', unknown: 'Bağlı hesap yok' }}
        className="min-h-[240px]"
      />
      {focus ? (
        <CityNewsPanel slug={focus} onClose={() => setPicked(null)} />
      ) : (
        <p className="text-xs text-[rgb(var(--color-muted))]">Bir ilin üzerine tıklayın: o ilin son haberleri ve paylaşılanlar burada açılır.</p>
      )}
    </div>
  )
}
