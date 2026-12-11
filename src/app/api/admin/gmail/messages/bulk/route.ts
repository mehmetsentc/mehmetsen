/**
 * POST /api/admin/gmail/messages/bulk { ids: string[], action: 'trash'|'archive'|'read'|'unread'|'move', labelId? }
 * Toplu işlem (en çok 100 mail). Kalıcı silme yok: silme = çöp kutusu.
 */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { bulkModifyGmailMessages, type BulkMailAction } from '@/services/gmailService'
import { gmailJsonError } from '@/lib/gmail/http'

export const runtime = 'nodejs'

const ACTIONS: readonly BulkMailAction[] = ['trash', 'archive', 'read', 'unread', 'move']
const ID_RE = /^[a-zA-Z0-9_-]{1,64}$/

export async function POST(request: Request) {
  const user = await verifyCmsToken(request, 'news:read')
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = (await request.json().catch(() => ({}))) as { ids?: unknown; action?: unknown; labelId?: unknown }
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === 'string' && ID_RE.test(x)) : []
  const action = ACTIONS.find((a) => a === body.action)
  const labelId = typeof body.labelId === 'string' && ID_RE.test(body.labelId) ? body.labelId : undefined

  if (!action || ids.length === 0 || ids.length > 100) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 })
  }
  if (action === 'move' && !labelId) {
    return NextResponse.json({ error: 'label_required' }, { status: 400 })
  }
  try {
    await bulkModifyGmailMessages(ids, action, labelId)
    return NextResponse.json({ ok: true, count: ids.length })
  } catch (err) {
    return gmailJsonError(err)
  }
}
