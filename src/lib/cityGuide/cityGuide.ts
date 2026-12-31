/**
 * ŞEHİR REHBERİ (31 Ara 2026): paneldeki İş İlanları ekranının saf kuralları.
 * Veriyi mevcut zamanlı görevler toplar; bu modül onu yalnız süzer ve paylaşım için düz metne çevirir.
 */
import type { JobListing } from '@/types/jobListing'

/** İş ilanı toplayan zamanlı görevlerin çalıştığı iller. */
export const GUIDE_CITIES = [
  { slug: 'canakkale', name: 'Çanakkale' },
  { slug: 'antalya', name: 'Antalya' },
] as const
export type GuideCitySlug = (typeof GUIDE_CITIES)[number]['slug']

export function guideCity(v: string | null | undefined): (typeof GUIDE_CITIES)[number] | null {
  return GUIDE_CITIES.find((c) => c.slug === v) ?? null
}

export type GuideJob = Omit<JobListing, 'raw'>

const fold = (s: string) => s.toLocaleLowerCase('tr-TR')
const hit = (q: string, parts: Array<string | null | undefined>) => fold(parts.filter(Boolean).join(' ')).includes(q)

export function filterJobs(jobs: GuideJob[], query: string, district: string): GuideJob[] {
  const q = fold(query.trim())
  return jobs.filter((j) => (!district || j.district === district) && (!q || hit(q, [j.title, j.employer, j.district])))
}

export function dayLabel(v: string | null | undefined): string {
  const t = Date.parse(v ?? '')
  return Number.isFinite(t) ? new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' }).format(t) : ''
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
