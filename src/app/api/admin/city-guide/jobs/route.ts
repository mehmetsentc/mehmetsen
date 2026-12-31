/** GET /api/admin/city-guide/jobs?city= → açık iş ilanları (İŞKUR / Kariyer.net görevlerinin kaydettiği). */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { guideCity } from '@/lib/cityGuide/cityGuide'
import { getCityJobListingsServer } from '@/services/jobListingService.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Okuma maliyeti sınırlı kalsın: servis en çok bunun iki katı belge okur. */
const LIMIT = 150

export async function GET(request: Request) {
  if (!(await verifyCmsToken(request, 'news:read'))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const city = guideCity(new URL(request.url).searchParams.get('city'))
  if (!city) return NextResponse.json({ error: 'Geçersiz il' }, { status: 400 })
  const { listings, totalActive } = await getCityJobListingsServer(city.slug, LIMIT)
  // Servis okuma hatasında boş liste ve null sayı döner; hata «ilan yok» gibi gösterilmez.
  if (!listings.length && totalActive === null) return NextResponse.json({ error: 'İş ilanları alınamadı' }, { status: 500 })
  const items = listings.map(({ raw: _raw, ...rest }) => rest)
  return NextResponse.json({ items, totalActive }, { headers: { 'Cache-Control': 'no-store' } })
}
