import { NextResponse } from 'next/server'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { getUpcomingStartsAtLowerBound } from '@/lib/eventUtils'
import { toMirrorJson } from '@/services/newsMirror/newsMirrorRow'

/**
 * GET /api/public/city-events?citySlug=antalya
 *
 * FinOps 13 Dec (Firebase exit G3): LocalCityEventsStrip used to run this Firestore
 * query from every visitor's browser. Same query, run once on the server and cached
 * at the CDN for 15 minutes per city.
 */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const FETCH_LIMIT = 80

export async function GET(request: Request) {
  const citySlug = new URL(request.url).searchParams.get('citySlug')?.trim().toLowerCase() ?? ''
  if (!/^[a-z0-9_-]{1,64}$/.test(citySlug)) {
    return NextResponse.json({ error: 'bad request' }, { status: 400 })
  }
  try {
    const snap = await getAdminFirestore()
      .collection(Collections.EVENTS)
      .where('citySlug', '==', citySlug)
      .where('startsAt', '>=', getUpcomingStartsAtLowerBound(new Date().toISOString()))
      .orderBy('startsAt', 'asc')
      .limit(FETCH_LIMIT)
      .get()
    const events = snap.docs.map((d) => ({ ...(toMirrorJson(d.data()) as Record<string, unknown>), id: d.id }))
    return NextResponse.json(
      { events },
      { headers: { 'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600' } }
    )
  } catch (error) {
    console.warn('[api/public/city-events] failed:', error)
    return NextResponse.json({ events: [] }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
