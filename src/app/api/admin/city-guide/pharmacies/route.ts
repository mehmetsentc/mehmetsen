/** GET /api/admin/city-guide/pharmacies?city= → günlük görevin kaydettiği nöbetçi eczane listesi (1 okuma, 2 dk önbellek). */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { guideCity } from '@/lib/cityGuide/cityGuide'
import { getDutyPharmaciesServer } from '@/services/dutyPharmacyService.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  if (!(await verifyCmsToken(request, 'news:read'))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const city = guideCity(new URL(request.url).searchParams.get('city'))
  if (!city) return NextResponse.json({ error: 'Geçersiz il' }, { status: 400 })
  return NextResponse.json({ snapshot: await getDutyPharmaciesServer(city.slug) }, { headers: { 'Cache-Control': 'no-store' } })
}
