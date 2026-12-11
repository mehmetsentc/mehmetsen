/**
 * POST /api/admin/gmail/messages/bulk { ids, action: 'trash'|'archive'|'read'|'unread'|'move', labelId? }
 * En çok 1000 mail. Kalıcı silme yok: silme = çöp kutusu. Kısmi başarıda hangi mailler işlendiği döner.
 */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { bulkModifyGmailMessages } from '@/services/gmailService'
import { gmailJsonError } from '@/lib/gmail/http'
import { bulkFailureText, BULK_REQUEST_MAX, type BulkAction } from '@/lib/gmail/bulk'

export const runtime = 'nodejs'

const ACTIONS: readonly BulkAction[] = ['trash', 'archive', 'read', 'unread', 'move']
const ID_RE = /^[a-zA-Z0-9_-]{1,64}$/

export async function POST(request: Request) {
  const user = await verifyCmsToken(request, 'news:read')
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = (await request.json().catch(() => ({}))) as { ids?: unknown; action?: unknown; labelId?: unknown }
  const ids = Array.isArray(body.ids) ? [...new Set(body.ids.filter((x): x is string => typeof x === 'string' && ID_RE.test(x)))] : []
  const action = ACTIONS.find((a) => a === body.action)
  const labelId = typeof body.labelId === 'string' && ID_RE.test(body.labelId) ? body.labelId : undefined

  if (!action || ids.length === 0 || ids.length > BULK_REQUEST_MAX) {
    return NextResponse.json({ error: 'invalid_request', message: 'Geçersiz toplu işlem isteği.' }, { status: 400 })
  }
  if (action === 'move' && !labelId) {
    return NextResponse.json({ error: 'label_required', message: 'Hedef klasör seçilmedi.' }, { status: 400 })
  }
  try {
    const result = await bulkModifyGmailMessages(ids, action, labelId)
    const failed = result.failedIds.length
    return NextResponse.json({
      ok: failed === 0,
      succeededIds: result.succeededIds,
      failedIds: result.failedIds,
      errorCode: result.errorCode ?? null,
      message: bulkFailureText(ids.length, failed, result.errorCode),
    })
  } catch (err) {
    return gmailJsonError(err)
  }
}
