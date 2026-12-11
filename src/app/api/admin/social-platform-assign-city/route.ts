/**
 * Merkez (central) sosyal hesaplara kullanıcı adından il atar — super admin only.
 * POST { dryRun?: boolean } — dryRun varsayılan true: yalnız önizleme döner, hiçbir şey yazmaz.
 */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { TURKISH_PROVINCES } from '@/constants/cities'
import { cityFromUsername } from '@/lib/social/accounts/cityFromUsername'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }
const CITY_SLUGS: ReadonlySet<string> = new Set(TURKISH_PROVINCES.map((p) => p.slug))

type Row = { id: string; username: string; platform: string; citySlug: string }

export async function POST(request: Request) {
  const ctx = await verifyCmsToken(request)
  if (!ctx || ctx.role !== 'super_admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE })
  }
  const body = (await request.json().catch(() => ({}))) as { dryRun?: unknown }
  const dryRun = body.dryRun !== false

  const db = getAdminFirestore()
  const snap = await db.collection(Collections.SOCIAL_ACCOUNTS).limit(300).get()

  const matched: Row[] = []
  const unmatched: { id: string; username: string | null; platform: string }[] = []
  for (const doc of snap.docs) {
    const d = doc.data() as Record<string, unknown>
    const ownership = (d.ownership ?? {}) as Record<string, unknown>
    const isCentral = ownership.central === true && !ownership.citySlug && !ownership.publisherId && !ownership.ownerUid
    if (!isCentral || d.status === 'disabled') continue
    const username = typeof d.username === 'string' ? d.username : null
    const platform = typeof d.platform === 'string' ? d.platform : 'instagram'
    const citySlug = cityFromUsername(username, CITY_SLUGS)
    if (citySlug) matched.push({ id: doc.id, username: username ?? '', platform, citySlug })
    else unmatched.push({ id: doc.id, username, platform })
  }

  if (!dryRun) {
    const now = Date.now()
    const batch = db.batch()
    for (const row of matched) {
      batch.update(db.collection(Collections.SOCIAL_ACCOUNTS).doc(row.id), {
        ownership: { citySlug: row.citySlug, publisherId: null },
        updatedBy: ctx.uid,
        updatedAt: now,
      })
    }
    await batch.commit()
  }

  return NextResponse.json({ dryRun, matched, unmatched }, { headers: NO_STORE })
}
