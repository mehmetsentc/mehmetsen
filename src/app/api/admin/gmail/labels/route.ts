/**
 * GET  /api/admin/gmail/labels → kullanıcı etiketleri (klasörler)
 * POST /api/admin/gmail/labels { name } → yeni etiket
 */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { listGmailLabels, createGmailLabel } from '@/services/gmailService'
import { gmailJsonError } from '@/lib/gmail/http'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const user = await verifyCmsToken(request, 'news:read')
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const labels = (await listGmailLabels()).filter((l) => l.type === 'user')
    return NextResponse.json({ labels }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return gmailJsonError(err)
  }
}

export async function POST(request: Request) {
  const user = await verifyCmsToken(request, 'news:read')
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = (await request.json().catch(() => ({}))) as { name?: unknown }
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : ''
  if (!name) return NextResponse.json({ error: 'name_required' }, { status: 400 })
  try {
    const label = await createGmailLabel(name)
    return NextResponse.json({ label })
  } catch (err) {
    return gmailJsonError(err)
  }
}
