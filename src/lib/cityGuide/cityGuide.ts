/**
 * ŞEHİR REHBERİ (31 Ara 2026): paneldeki Eczaneler ve İş İlanları ekranlarının saf kuralları.
 * Veriyi mevcut zamanlı görevler toplar; bu modül onu yalnız süzer ve paylaşım için düz metne çevirir.
 */
import type { DutyPharmacyGroup, DutyPharmacySnapshot } from '@/types/dutyPharmacy'
import type { JobListing } from '@/types/jobListing'

/** Eczane ve iş ilanı toplayan zamanlı görevlerin çalıştığı iller. */
export const GUIDE_CITIES = [
  { slug: 'canakkale', name: 'Çanakkale' },
  { slug: 'antalya', name: 'Antalya' },
] as const
export type GuideCitySlug = (typeof GUIDE_CITIES)[number]['slug']

export function guideCity(v: string | null | undefined): (typeof GUIDE_CITIES)[number] | null {
  return GUIDE_CITIES.find((c) => c.slug === v) ?? null
}

export type GuideJob = Omit<JobListing, 'raw'>

/** Günlük görev atlanırsa liste eskir; eski nöbet listesi paylaşılmasın diye ekranda uyarılır. */
const STALE_MS = 30 * 60 * 60 * 1000
export function isStale(fetchedAt: string | null | undefined, now: number): boolean {
  const t = Date.parse(fetchedAt ?? '')
  return !Number.isFinite(t) || now - t > STALE_MS
}

const fold = (s: string) => s.toLocaleLowerCase('tr-TR')
const hit = (q: string, parts: Array<string | null | undefined>) => fold(parts.filter(Boolean).join(' ')).includes(q)

export function filterPharmacies(groups: DutyPharmacyGroup[], query: string, district: string): DutyPharmacyGroup[] {
  const q = fold(query.trim())
  return groups
    .filter((g) => !district || g.districtSlug === district)
    .map((g) => (q ? { ...g, pharmacies: g.pharmacies.filter((p) => hit(q, [p.name, p.address, g.district])) } : g))
    .filter((g) => g.pharmacies.length > 0)
}

export function filterJobs(jobs: GuideJob[], query: string, district: string): GuideJob[] {
  const q = fold(query.trim())
  return jobs.filter((j) => (!district || j.district === district) && (!q || hit(q, [j.title, j.employer, j.district])))
}

export function dayLabel(v: string | null | undefined): string {
  const t = Date.parse(v ?? '')
  return Number.isFinite(t) ? new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' }).format(t) : ''
}

export function pharmacyText(cityName: string, snap: Pick<DutyPharmacySnapshot, 'dutyDate' | 'sourceLabel'>, groups: DutyPharmacyGroup[]): string {
  const date = dayLabel(snap.dutyDate)
  return [
    `${cityName} nöbetçi eczaneler${date ? ` · ${date}` : ''}`,
    ...groups.map((g) => [g.district, ...g.pharmacies.map((p) => [p.name, p.address, p.phone].filter(Boolean).join('\n'))].join('\n\n')),
    `Kaynak: ${snap.sourceLabel}`,
  ].join('\n\n')
}

export const jobSourceLabel = (s: JobListing['source']) => (s === 'iskur' ? 'İŞKUR' : s === 'kariyer' ? 'Kariyer.net' : 'Panel')

export function jobText(j: GuideJob): string {
  return [
    j.title,
    j.employer,
    [j.district, j.cityName].filter(Boolean).join(', '),
    j.workType ? `Çalışma şekli: ${j.workType}` : null,
    j.openPositions ? `Alınacak kişi: ${j.openPositions}` : null,
    j.deadlineAt ? `Son başvuru: ${dayLabel(j.deadlineAt)}` : null,
    `Kaynak: ${jobSourceLabel(j.source)}`,
  ].filter(Boolean).join('\n')
}
