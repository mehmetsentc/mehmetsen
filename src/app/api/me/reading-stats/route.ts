/**
 * GET  /api/me/reading-stats → giriş yapan kullanıcının okuma özeti
 * POST /api/me/reading-stats { articlesRead?: 0|1, minutesRead?: 0..30 } → sayaçları artırır
 * Veri `readingStats/{uid}` içinde; istemci kuralları kapalı, yalnız bu uç yazar.
 */
import { NextRequest, NextResponse } from 'next/server'
import { FieldValue } from 'firebase-admin/firestore'
import { getAdminAuth, getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }
const MAX_MINUTES_PER_CALL = 30

async function uidFromRequest(request: NextRequest): Promise<string | null> {
  const header = request.headers.get('authorization') ?? ''
  if (!header.startsWith('Bearer ')) return null
  try {
    const decoded = await getAdminAuth().verifyIdToken(header.slice(7).trim())
    return decoded.uid
  } catch {
    return null
  }
}

export async function GET(request: NextRequest) {
  const uid = await uidFromRequest(request)
  if (!uid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE })
  const snap = await getAdminFirestore().collection(Collections.READING_STATS).doc(uid).get()
  const d = (snap.data() ?? {}) as { articlesRead?: number; minutesRead?: number }
  return NextResponse.json(
    { articlesRead: d.articlesRead ?? 0, minutesRead: d.minutesRead ?? 0 },
    { headers: NO_STORE },
  )
}

export async function POST(request: NextRequest) {
  const uid = await uidFromRequest(request)
  if (!uid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE })

  const body = (await request.json().catch(() => ({}))) as { articlesRead?: unknown; minutesRead?: unknown }
  const articles = body.articlesRead === 1 ? 1 : 0
  const minutes =
    typeof body.minutesRead === 'number' && Number.isInteger(body.minutesRead)
      ? Math.min(Math.max(body.minutesRead, 0), MAX_MINUTES_PER_CALL)
      : 0
  if (articles === 0 && minutes === 0) return NextResponse.json({ ok: true })

  await getAdminFirestore()
    .collection(Collections.READING_STATS)
    .doc(uid)
    .set(
      {
        articlesRead: FieldValue.increment(articles),
        minutesRead: FieldValue.increment(minutes),
        updatedAt: Date.now(),
      },
      { merge: true },
    )
  return NextResponse.json({ ok: true }, { headers: NO_STORE })
}
