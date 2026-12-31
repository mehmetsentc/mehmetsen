/** UI-OS-1 fikstür API — Şehir Rehberi (YALNIZ `next dev` + fikstür bayrağı). Bütün kayıtlar uydurmadır. Antalya: hata durumu. */
import type { FixtureRoute } from './uiOsFixtureApiTypes'
import type { GuideJob } from '@/lib/cityGuide/cityGuide'

const now = () => new Date().toISOString()
const jobs = (): GuideJob[] => ['Aşçı', 'Garson', 'Uzun adlı fikstür ilanı: vardiyalı çalışacak depo ve sevkiyat sorumlusu'].map((title, i) => ({
  id: `fxjob${i}`, citySlug: 'canakkale', cityName: 'Çanakkale', title, employer: `Fikstür İşletme ${i + 1}`, employerType: null, district: i ? 'Merkez' : 'Biga', locationLabel: null, workType: 'Tam zamanlı',
  openPositions: i + 1, deadlineAt: '2027-01-15T00:00:00Z', publishedAt: null, applyUrl: 'https://fikstur.invalid/ilan', source: i ? 'kariyer' : 'iskur', sourceId: String(i), listingKind: 'normal', isActive: true, fetchedAt: now(), syncedAt: now(),
}))
const isMain = (s: URLSearchParams) => s.get('city') === 'canakkale'

export const CITY_GUIDE_FIXTURE_ROUTES: FixtureRoute[] = [
  { method: 'GET', path: '/api/admin/city-guide/jobs', respond: ({ search }) => (isMain(search) ? { json: { items: jobs(), totalActive: 40 } } : { status: 500, json: { error: 'İş ilanları alınamadı' } }) },
]
