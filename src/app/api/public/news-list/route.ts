import { NextResponse } from 'next/server'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { NEWS_COLLECTION } from '@/lib/newsQueries'
import { newsDocToPost, type NewsDocument } from '@/lib/newsMapper'
import { newsCardFields, selectNewsCardFields } from '@/lib/news/cardFirestoreFields'
import { loadMirrorFeedDocs } from '@/services/newsMirror/newsMirrorReads'
import type { Post } from '@/types/post'
import { parseNewsListParams, type NewsListParams } from '@/lib/publicNewsList'

/**
 * GET /api/public/news-list?cats=spor,ekonomi&city=antalya&before=<ms>&limit=15
 *
 * FinOps 13 Dec (Firebase exit G3): browser components (son dakika şeridi, kişisel
 * akış, Dünya Kupası şeridi) used to query Firestore directly from every visitor's
 * browser. They now call this route, which reads the Neon mirror and is cached at
 * the CDN, so one read serves every visitor for a few minutes.
 * Neon errors fall back to one Firestore query (still CDN-cached).
 */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function loadFromMirror(p: NewsListParams): Promise<Post[]> {
  const rows = await loadMirrorFeedDocs({
    ...(p.cats.length ? { categoryIds: p.cats } : {}),
    ...(p.city ? { citySlug: p.city } : {}),
    ...(p.beforeMs ? { beforeMs: p.beforeMs } : {}),
    limit: p.limit,
    fields: newsCardFields(),
  })
  return rows.map((r) => newsDocToPost(r.id, r.data as NewsDocument)).filter((x): x is Post => x !== null)
}

async function loadFromFirestore(p: NewsListParams): Promise<Post[]> {
  let q = getAdminFirestore().collection(NEWS_COLLECTION).where('status', '==', 'published')
  if (p.cats.length === 1) q = q.where('categoryId', '==', p.cats[0])
  else if (p.cats.length > 1) q = q.where('categoryId', 'in', p.cats)
  if (p.city) q = q.where('citySlug', '==', p.city)
  if (p.beforeMs) q = q.where('publishedAt', '<', p.beforeMs)
  const snap = await selectNewsCardFields(q.orderBy('publishedAt', 'desc').limit(p.limit)).get()
  return snap.docs
    .map((d) => newsDocToPost(d.id, d.data() as NewsDocument))
    .filter((x): x is Post => x !== null)
}

export async function GET(request: Request) {
  const params = parseNewsListParams(new URL(request.url))
  if (!params) return NextResponse.json({ error: 'bad request' }, { status: 400 })

  let posts: Post[]
  try {
    posts = await loadFromMirror(params)
  } catch (mirrorError) {
    console.warn('[api/public/news-list] mirror failed, using Firestore:', mirrorError)
    try {
      posts = await loadFromFirestore(params)
    } catch (error) {
      console.warn('[api/public/news-list] Firestore failed:', error)
      return NextResponse.json({ posts: [] }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
    }
  }

  return NextResponse.json(
    { posts },
    {
      headers: {
        // Paged requests (before=) change rarely; the first page refreshes every 2 min.
        'Cache-Control': params.beforeMs
          ? 'public, s-maxage=1800, stale-while-revalidate=3600'
          : 'public, s-maxage=120, stale-while-revalidate=600',
      },
    }
  )
}
