/**
 * GET /api/admin/social/reels/news?q=&filter=&before= — Reels stüdyosu haber seçici.
 *
 * Yalnız sayısal publishedAt (≤ şimdi) ile en yeniden eskiye sıralanır (farklı tipte
 * tarihi olan eski kayıtlar artık başa çıkmaz). Arama ve süzgeçler sunucuda, sayfa
 * sayfa taranarak uygulanır (düz listede 40, süzgeçte ≤ 400, aramada ≤ 600 okuma);
 * `nextBefore` ile «Daha fazla» aynı yerden devam eder.
 */
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { requireActor } from '@/lib/social/accounts/connect/actorRoute'
import { json } from '@/lib/social/accounts/connect/routeHelpers'
import { getCategoryLabel } from '@/lib/newsMapper'
import { extractImageUrl } from '@/lib/social/publishOneSocial'
import { reelSourceFromDoc } from '@/lib/reels/reelService'
import { getReelVoiceSettings } from '@/lib/reels/voiceSettings'
import { newsHasVideo, resolveNewsVideo } from '@/lib/social/newsVideo'
import { DEVELOPMENT_MAX } from '@/lib/reels/developmentStory'
import { matchesFilter, matchesQuery, parseBefore, parsePickerFilter, queryTokens, scanLimitFor } from '@/lib/reels/newsPickerQuery'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const WANT = 30
const PAGE = 100

export async function GET(request: Request) {
  const auth = await requireActor(request, { mutation: false })
  if ('response' in auth) return auth.response
  const sp = new URL(request.url).searchParams
  const idsParam = sp.get('ids')
  const tokens = queryTokens((sp.get('q') ?? '').slice(0, 80))
  const filter = parsePickerFilter(sp.get('filter'))
  const now = Date.now()
  let before = parseBefore(sp.get('before'), now)
  const scanLimit = scanLimitFor(tokens, filter)
  const policy = { alwaysUseMedia: (await getReelVoiceSettings()).alwaysUseMedia !== false }
  const db = getAdminFirestore()

  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const toItem = (d: QueryDocumentSnapshot) => {
    const x = d.data() as Record<string, unknown>
    return {
      newsId: d.id,
      title: str(x.title).slice(0, 160),
      category: getCategoryLabel(str(x.categoryId) || 'gundem'),
      city: str(x.city) || null,
      district: str(x.district) || null,
      publishedAt: typeof x.publishedAt === 'number' ? x.publishedAt : null,
      // GELİŞME HABERİ: kaynağın haberi geçtiği an (bizim yayın anımız değil)
      sourceAt: typeof x.sourcePublishedAt === 'number' ? x.sourcePublishedAt : null,
      imageUrl: extractImageUrl(x) ?? null,
      hasVideo: newsHasVideo(x) || typeof x.reelVideoItemId === 'string',
      // file = the reel uses the story's own video; youtube / embed = photos (never downloaded)
      // HABER VİDEOSU YÜKLEME: dosyası yüklenip bağlanan video «file» sayılır
      videoKind: typeof x.reelVideoItemId === 'string' ? ('file' as const) : resolveNewsVideo(x).kind,
      sourceVideoKind: resolveNewsVideo(x).kind,
      boundVideo: typeof x.reelVideoItemId === 'string' ? str(x.reelVideoTitle) || 'Yüklenen video' : null,
      mediaOk: reelSourceFromDoc(x, policy).mediaAllowed,
      rightsOk: reelSourceFromDoc(x).mediaAllowed,
      approved: !!(x.reelMediaApproval && typeof x.reelMediaApproval === 'object'),
      featured: x.isFeatured === true || x.featured === true,
      citySlug: str(x.citySlug) || null,
    }
  }

  const items: ReturnType<typeof toItem>[] = []
  let scanned = 0
  let exhausted = false
  // İlk sayfa «≤ şimdi» (gelecek tarihli/zamanlanmış kayıtlar hariç); devamı «< imleç».
  let first = !sp.get('before')
  // ?ids=a,b,c — seçili haberlerin başlıkları (Haberler'den «Tek videoda» ile gelen, listede olmayan haberler)
  if (idsParam) {
    const ids = [...new Set(idsParam.split(',').map((x) => x.trim()).filter((x) => /^[A-Za-z0-9_-]{4,128}$/.test(x)))].slice(0, DEVELOPMENT_MAX)
    if (!ids.length) return json({ items: [], nextBefore: null, scanned: 0 })
    const snaps = await db.getAll(...ids.map((id) => db.collection(Collections.NEWS).doc(id)))
    return json({ items: snaps.filter((d) => d.exists).map((d) => toItem(d as QueryDocumentSnapshot)), nextBefore: null, scanned: snaps.length })
  }

  while (items.length < WANT && scanned < scanLimit) {
    const size = Math.min(PAGE, scanLimit - scanned)
    const snap = await db
      .collection(Collections.NEWS)
      .where('status', '==', 'published')
      .where('publishedAt', first ? '<=' : '<', before)
      .orderBy('publishedAt', 'desc')
      .limit(size)
      .get()
    first = false
    scanned += snap.size
    for (const d of snap.docs) {
      const it = toItem(d)
      if (!it.title || !matchesQuery(tokens, [it.title, it.city, it.district, it.category])) continue
      if (!matchesFilter(filter, it)) continue
      items.push(it)
      if (items.length >= WANT) break
    }
    const last = snap.docs[snap.docs.length - 1]?.get('publishedAt')
    if (snap.size < size || typeof last !== 'number') {
      exhausted = true
      break
    }
    before = last
  }
  // Devam imleci: son gösterilen ya da son taranan haberin zamanı.
  const lastShown = items[items.length - 1]?.publishedAt
  const nextBefore = exhausted && items.length < WANT ? null : items.length >= WANT && lastShown ? lastShown : before
  return json({ items, nextBefore, scanned })
}
