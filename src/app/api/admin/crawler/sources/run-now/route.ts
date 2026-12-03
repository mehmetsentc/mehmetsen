/**
 * «ŞİMDİ DENE» — POST /api/admin/crawler/sources/run-now { id, maxFetch? }
 * Kaynak zamanını beklemeden hemen taranır: keşif (RSS / site haritası / liste) + en çok 6 haber
 * çekilip Ham Haberler'e yazılır. Kümeleme, medya ve AI adımları olağan turda yapılır.
 * AI çağrısı yok. Yetki: kaynak yönetimi (system:settings).
 */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { hasDatabaseUrl } from '@/db'
import { runCrawlerTick } from '@/services/crawler/workers/tick'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 180

export async function POST(request: Request) {
  const auth = await verifyCmsToken(request, 'system:settings')
  if (!auth) return NextResponse.json({ error: 'Yetki yok' }, { status: 401 })
  if (!hasDatabaseUrl()) return NextResponse.json({ error: 'Veritabanı bağlantısı yok' }, { status: 503 })
  const body = (await request.json().catch(() => null)) as { id?: unknown; maxFetch?: unknown } | null
  const id = typeof body?.id === 'string' ? body.id.trim() : ''
  if (!/^[A-Za-z0-9_-]{6,80}$/.test(id)) return NextResponse.json({ error: 'Kaynak seçilmedi' }, { status: 400 })
  const maxFetch = Math.max(1, Math.min(10, Number(body?.maxFetch) || 6))
  const started = Date.now()
  try {
    const r = await runCrawlerTick({ onlySourceId: id, maxFetch })
    if (r.skipped) {
      const msg = r.reason === 'source_not_found' ? 'Kaynak bulunamadı' : r.reason === 'source_disabled' ? 'Kaynak kapalı (devre dışı)' : r.reason === 'CRAWLER_MAINTENANCE' ? 'Toplayıcı bakımda' : r.reason?.startsWith('GLOBAL_CRAWLER') ? 'Toplayıcı genel olarak kapalı' : r.reason ?? 'Çalıştırılamadı'
      return NextResponse.json({ error: msg }, { status: 409 })
    }
    return NextResponse.json({
      ok: true,
      seconds: Math.round((Date.now() - started) / 100) / 10,
      fetched: r.articlesFetched,
      duplicates: r.duplicates,
      ...r.sourceRun,
    })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message.slice(0, 200) : 'Deneme başarısız' }, { status: 500 })
  }
}
