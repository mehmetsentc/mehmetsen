/** UI-OS-1 fikstür API — Şehir Rehberi (YALNIZ `next dev` + fikstür bayrağı). Bütün kayıtlar uydurmadır. Antalya: boş ve hata durumu. */
import type { FixtureRoute } from './uiOsFixtureApiTypes'
import type { GuideJob } from '@/lib/cityGuide/cityGuide'
import type { DutyPharmacy, DutyPharmacySnapshot } from '@/types/dutyPharmacy'

const now = () => new Date().toISOString()
const ph = (n: number): DutyPharmacy => ({ name: `Fikstür Eczanesi ${n}`, address: `Deneme Mahallesi, Uydurma Caddesi No: ${n}`, phone: '0000 000 00 00', phoneHref: 'tel:0', dutyLabel: '18:00 – 08:30', dutyStart: null, dutyEnd: null, mapsUrl: null, lat: null, lng: null })
const snapshot = (): DutyPharmacySnapshot => ({
  citySlug: 'canakkale', sourceUrl: 'https://fikstur.invalid', sourceLabel: 'Fikstür Eczacı Odası', fetchedAt: now(), dutyDate: now().slice(0, 10), pharmacyCount: 5,
  groups: [{ district: 'Merkez', districtSlug: 'merkez', pharmacies: [ph(1), ph(2), ph(3)] }, { district: 'Biga', districtSlug: 'biga', pharmacies: [ph(4), ph(5)] }],
})
const jobs = (): GuideJob[] => ['Aşçı', 'Garson', 'Uzun adlı fikstür ilanı: vardiyalı çalışacak depo ve sevkiyat sorumlusu'].map((title, i) => ({
  id: `fxjob${i}`, citySlug: 'canakkale', cityName: 'Çanakkale', title, employer: `Fikstür İşletme ${i + 1}`, employerType: null, district: i ? 'Merkez' : 'Biga', locationLabel: null, workType: 'Tam zamanlı',
  openPositions: i + 1, deadlineAt: '2027-01-15T00:00:00Z', publishedAt: null, applyUrl: 'https://fikstur.invalid/ilan', source: i ? 'kariyer' : 'iskur', sourceId: String(i), listingKind: 'normal', isActive: true, fetchedAt: now(), syncedAt: now(),
}))
const isMain = (s: URLSearchParams) => s.get('city') === 'canakkale'

export const CITY_GUIDE_FIXTURE_ROUTES: FixtureRoute[] = [
  { method: 'GET', path: '/api/admin/city-guide/pharmacies', respond: ({ search }) => ({ json: { snapshot: isMain(search) ? snapshot() : null } }) },
  { method: 'GET', path: '/api/admin/city-guide/jobs', respond: ({ search }) => (isMain(search) ? { json: { items: jobs(), totalActive: 40 } } : { status: 500, json: { error: 'İş ilanları alınamadı' } }) },
]
