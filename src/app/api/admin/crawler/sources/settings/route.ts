/** GET ?id= · PUT { id, images, video } — kaynak kazıma ayarları (görsel sayısı, video). */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { getSourceScrapeSettings, saveSourceScrapeSettings } from '@/services/crawler/sourceSettings'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const ID_RE = /^src_[A-Za-z0-9-]{6,80}$/

export async function GET(request: Request) {
  const auth = await verifyCmsToken(request, 'news:read')
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const id = new URL(request.url).searchParams.get('id') ?? ''
  if (!ID_RE.test(id)) return NextResponse.json({ error: 'Geçersiz kaynak' }, { status: 400 })
  return NextResponse.json({ settings: await getSourceScrapeSettings(id) })
}

export async function PUT(request: Request) {
  const auth = await verifyCmsToken(request, 'system:settings')
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const id = typeof body.id === 'string' ? body.id : ''
  if (!ID_RE.test(id)) return NextResponse.json({ error: 'Geçersiz kaynak' }, { status: 400 })
  return NextResponse.json({ settings: await saveSourceScrapeSettings(id, body, auth.uid) })
}
