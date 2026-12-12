/**
 * Gölge editör geri bildirimi — Haberler ekranı il/ilçe önerisi.
 * POST { districtSlug, action: 'reject' | 'accept' } → «Yoksay» ret, «Öneriyi uygula» kabul sayılır.
 * POST { newsId, lock: ['category' | 'geo'] } → bu haberde o alan için bir daha öneri gösterilmez (haberin `suggestLock` alanı).
 * GET → öğrenilmiş (artık önerilmeyen) ilçeler ve sayaçlar.
 */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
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
  const body = (await request.json().catch(() => ({}))) as { districtSlug?: unknown; action?: unknown; newsId?: unknown; lock?: unknown }
  // Haber bazlı kilit: «Yoksay» denen öneri bu haberde bir daha çıkmaz (tarayıcıdan bağımsız, bütün editörler için)
  if (typeof body.newsId === 'string' && Array.isArray(body.lock)) {
    const id = body.newsId.trim()
    const fields = body.lock.filter((f): f is 'category' | 'geo' => f === 'category' || f === 'geo')
    if (!/^[A-Za-z0-9_-]{4,128}$/.test(id) || !fields.length) return NextResponse.json({ ok: false, error: 'Geçersiz kilit' }, { status: 400 })
    const ref = getAdminFirestore().collection(Collections.NEWS).doc(id)
    const snap = await ref.get()
    if (!snap.exists) return NextResponse.json({ ok: false, error: 'Haber bulunamadı' }, { status: 404 })
    const now = Date.now()
    await ref.update(Object.fromEntries(fields.map((f) => [`suggestLock.${f}`, now])))
    if (body.action !== 'reject' || typeof body.districtSlug !== 'string') return NextResponse.json({ ok: true })
  }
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
