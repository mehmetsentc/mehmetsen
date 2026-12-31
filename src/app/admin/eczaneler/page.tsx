'use client'

import { useState } from 'react'
import { MapPin, Phone, Pill } from 'lucide-react'
import { AdminOsEmptyState, AdminOsErrorState, AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { CARD, CopyButton, GuideFilters, GuideLoading, useGuideData } from '@/components/admin/cityGuide/GuideShared'
import { dayLabel, filterPharmacies, guideCity, isStale, pharmacyText, type GuideCitySlug } from '@/lib/cityGuide/cityGuide'
import type { DutyPharmacySnapshot } from '@/types/dutyPharmacy'

/** Nöbetçi eczaneler: günlük görevin topladığı liste, paylaşım metni olarak kopyalanabilir. */
export default function AdminPharmaciesPage() {
  const [city, setCity] = useState<GuideCitySlug>('canakkale')
  const [query, setQuery] = useState('')
  const [district, setDistrict] = useState('')
  const { data, error, reload } = useGuideData<{ snapshot: DutyPharmacySnapshot | null }>('pharmacies', city)
  const snap = data?.snapshot ?? null
  const groups = snap ? filterPharmacies(snap.groups, query, district) : []
  const count = groups.reduce((n, g) => n + g.pharmacies.length, 0)

  return (
    <AdminOsPageShell title="Nöbetçi Eczaneler" subtitle="Eczacı odalarından her sabah alınan liste">
      <GuideFilters
        city={city} onCity={(c) => { setCity(c); setDistrict('') }}
        query={query} onQuery={setQuery} placeholder="Eczane ya da adres ara"
        district={district} onDistrict={setDistrict}
        districts={(snap?.groups ?? []).map((g) => ({ value: g.districtSlug, label: g.district }))}
      >
        {snap && count > 0 ? <CopyButton label="Listeyi kopyala" text={() => pharmacyText(guideCity(city)!.name, snap, groups)} /> : null}
      </GuideFilters>
      {error ? <AdminOsErrorState title="Eczaneler yüklenemedi" description={error} onRetry={reload} /> : !data ? <GuideLoading /> : !snap ? (
        <AdminOsEmptyState icon={Pill} title="Kayıtlı liste yok" description="Bu il için nöbetçi eczane listesi henüz alınmamış." />
      ) : (
        <>
          <p className="text-sm text-[rgb(var(--color-muted))]">{[dayLabel(snap.dutyDate), `${count} eczane`, `Kaynak: ${snap.sourceLabel}`].filter(Boolean).join(' · ')}</p>
          {isStale(snap.fetchedAt, Date.now()) ? (
            <p role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-[rgb(var(--color-text))]">Liste güncel değil. Son alınma: {dayLabel(snap.fetchedAt) || 'bilinmiyor'}. Paylaşmadan önce kaynaktan kontrol edin.</p>
          ) : null}
          {count === 0 ? <AdminOsEmptyState icon={Pill} title="Eşleşen eczane yok" description="Aramayı ya da ilçeyi değiştirin." /> : groups.map((g) => (
            <section key={g.districtSlug} className="space-y-2">
              <h2 className="text-sm font-bold text-[rgb(var(--color-text))]">{g.district}</h2>
              <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {g.pharmacies.map((p) => (
                  <li key={`${p.name}-${p.address}`} className={CARD}>
                    <p className="font-semibold text-[rgb(var(--color-text))]">{p.name}</p>
                    <p className="mt-2 flex gap-2 text-sm text-[rgb(var(--color-muted))]"><MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />{p.address}</p>
                    {p.phone ? <p className="mt-1 flex gap-2 text-sm text-[rgb(var(--color-muted))]"><Phone aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />{p.phone}</p> : null}
                    {p.dutyLabel ? <p className="mt-2 text-xs text-[rgb(var(--color-muted))]">{p.dutyLabel}</p> : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </AdminOsPageShell>
  )
}
