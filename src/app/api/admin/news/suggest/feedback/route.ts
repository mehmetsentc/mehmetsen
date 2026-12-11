/**
 * Gölge editör geri bildirimi — Haberler ekranı il/ilçe önerisi.
 * POST { districtSlug, action: 'reject' | 'accept' } → «Yoksay» ret, «Öneriyi uygula» kabul sayılır.
 * GET → öğrenilmiş (artık önerilmeyen) ilçeler ve sayaçlar.
 */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { getAdminFirestore } from '@/lib/firebase/admin'
import {
  LEARNED_GEO_COLLECTION,
  LEARNED_GEO_DOC,
  blockedDistrictsOf,
  isLearnableDistrict,
  recordDistrictFeedback,
  type LearnedGeoDoc,
} from '@/lib/ai/feedback/learnedGeo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const auth = await verifyCmsToken(request, 'news:edit')
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = (await request.json().catch(() => ({}))) as { districtSlug?: unknown; action?: unknown }
  const slug = typeof body.districtSlug === 'string' ? body.districtSlug.trim() : ''
  const action = body.action === 'accept' ? 'accept' : body.action === 'reject' ? 'reject' : null
  if (!action || !isLearnableDistrict(slug)) return NextResponse.json({ ok: false, error: 'Geçersiz geri bildirim' }, { status: 400 })
  const ok = await recordDistrictFeedback(getAdminFirestore(), slug, action)
  return NextResponse.json({ ok })
}

export async function GET(request: Request) {
  const auth = await verifyCmsToken(request, 'news:read')
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const snap = await getAdminFirestore().collection(LEARNED_GEO_COLLECTION).doc(LEARNED_GEO_DOC).get()
  const doc = (snap.data() ?? {}) as LearnedGeoDoc
  return NextResponse.json(
    { blocked: [...blockedDistrictsOf(doc)], districts: doc.districts ?? {} },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
