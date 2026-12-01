/**
 * POST /api/admin/news/same-story — Haberler listesi: «Aynı haber · N kaynak» ve yayındaki kopyalar.
 * Body: { items: [{ id, title, source? }] } (en çok 80). Neon ham haber penceresi (48 sa), Firestore okuması yok.
 */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const auth = await verifyCmsToken(request, 'news:read')
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = (await request.json().catch(() => ({}))) as { items?: unknown }
  const items = (Array.isArray(body.items) ? body.items : [])
    .slice(0, 80)
    .map((x) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {}))
    .filter((x) => typeof x.id === 'string' && typeof x.title === 'string')
  try {
    const { loadStoryWindow, sameStoryFor } = await import('@/services/news/sameStory.server')
    const w = await loadStoryWindow()
    const info: Record<string, { sources: string[]; published: Array<{ newsId: string; title: string; source: string }> }> = {}
    for (const it of items) {
      const r = sameStoryFor(w, { title: String(it.title), newsId: String(it.id), source: typeof it.source === 'string' ? it.source : null })
      if (r.sources.length > 1 || r.published.length) info[String(it.id)] = { sources: r.sources, published: r.published.map(({ newsId, title, source }) => ({ newsId, title, source })) }
    }
    return NextResponse.json({ info, window: w.rows.length }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[news/same-story]', err instanceof Error ? err.message : err)
    return NextResponse.json({ info: {} }, { status: 200 })
  }
}
