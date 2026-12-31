'use client'

import { useState } from 'react'
import { Briefcase, ExternalLink } from 'lucide-react'
import { AdminOsEmptyState, AdminOsErrorState, AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { CARD, CopyButton, GuideFilters, GuideLoading, useGuideData } from '@/components/admin/cityGuide/GuideShared'
import { dayLabel, filterJobs, jobSourceLabel, jobText, type GuideCitySlug, type GuideJob } from '@/lib/cityGuide/cityGuide'

/** İş ilanları: İŞKUR / Kariyer.net görevlerinin topladığı açık ilanlar. Kullanıcı ilanları İş Kariyer ekranındadır. */
export default function AdminJobListingsPage() {
  const [city, setCity] = useState<GuideCitySlug>('canakkale')
  const [query, setQuery] = useState('')
  const [district, setDistrict] = useState('')
  const { data, error, reload } = useGuideData<{ items: GuideJob[]; totalActive: number | null }>('jobs', city)
  const all = data?.items ?? []
  const items = filterJobs(all, query, district)
  const districts = [...new Set(all.map((j) => j.district).filter((d): d is string => !!d))].sort((a, b) => a.localeCompare(b, 'tr'))

  return (
    <AdminOsPageShell title="İş İlanları" subtitle="İŞKUR ve Kariyer.net kaynaklarından alınan açık ilanlar">
      <GuideFilters
        city={city} onCity={(c) => { setCity(c); setDistrict('') }}
        query={query} onQuery={setQuery} placeholder="İş, işveren ya da ilçe ara"
        district={district} onDistrict={setDistrict}
        districts={districts.map((d) => ({ value: d, label: d }))}
      />
      {error ? <AdminOsErrorState title="İş ilanları yüklenemedi" description={error} onRetry={reload} /> : !data ? <GuideLoading /> : all.length === 0 ? (
        <AdminOsEmptyState icon={Briefcase} title="Açık ilan yok" description="Bu il için kayıtlı ve süresi geçmemiş ilan bulunmuyor." />
      ) : (
        <>
          <p className="text-sm text-[rgb(var(--color-muted))]">
            {items.length} ilan gösteriliyor{data.totalActive && data.totalActive > all.length ? ` · kayıtlı ${data.totalActive} ilanın ${all.length} tanesi yüklendi` : ''}
          </p>
          {items.length === 0 ? <AdminOsEmptyState icon={Briefcase} title="Eşleşen ilan yok" description="Aramayı ya da ilçeyi değiştirin." /> : (
            <ul className="grid gap-3 lg:grid-cols-2">
              {items.map((j) => (
                <li key={j.id} className={`${CARD} flex flex-col gap-3`}>
                  <div className="min-w-0">
                    <p className="font-semibold text-[rgb(var(--color-text))] [overflow-wrap:anywhere]">{j.title}</p>
                    <p className="mt-1 text-sm text-[rgb(var(--color-muted))]">{[j.employer, j.district ?? j.cityName].filter(Boolean).join(' · ')}</p>
                    <p className="mt-1 text-xs text-[rgb(var(--color-muted))]">{[j.workType, j.openPositions ? `${j.openPositions} kişi` : null, j.deadlineAt ? `Son başvuru ${dayLabel(j.deadlineAt)}` : null, jobSourceLabel(j.source)].filter(Boolean).join(' · ')}</p>
                  </div>
                  <div className="mt-auto flex flex-wrap gap-2">
                    <CopyButton label="Metni kopyala" text={() => jobText(j)} />
                    {j.applyUrl && /^https?:\/\//i.test(j.applyUrl) ? (
                      <a href={j.applyUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[rgb(var(--color-brand))]"><ExternalLink aria-hidden="true" className="h-4 w-4" /> Kaynakta aç</a>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </AdminOsPageShell>
  )
}
