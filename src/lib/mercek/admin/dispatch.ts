/**
 * MERCEK yönetim API'sinin tek kapısı: bayrak → oturum ve mercek:read → uç yetkisi → köken (CSRF) → son giriş → işleyici.
 * Her uç yetkisini kendi satırında bildirmek zorundadır; bildirmeyen derlenmez.
 */
import 'server-only'
import { signedInRecently } from '@/lib/apiCenter/admin/dispatch'
import { errorResponse, readLimitedBuffer, respond } from '@/lib/apiCenter/http'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { checkRateLimit } from '@/lib/rateLimit'
import { isSameOriginRequest } from '@/lib/social/accounts/connect/routeHelpers'
import { hasPermission } from '@/types/cms'
import { isMercekEnabled } from '../flags'
import { audit } from '../store'
import { contentHandlers } from './contents'
import { researchHandlers } from './research'
import { settingsHandlers } from './settings'
import type { Handler } from './types'

export const HANDLERS: Handler[] = [...settingsHandlers, ...researchHandlers, ...contentHandlers]

function match(method: string, segments: string[]): { handler: Handler; params: string[] } | null {
  for (const handler of HANDLERS) {
    const want = handler.path.split('/')
    if (handler.method !== method || want.length !== segments.length) continue
    const params: string[] = []
    if (want.every((w, i) => (w === ':id' ? /^[A-Za-z0-9_-]{1,64}$/.test(segments[i]!) && params.push(segments[i]!) > 0 : w === segments[i]))) return { handler, params }
  }
  return null
}

export async function dispatch(request: Request, segments: string[]): Promise<Response> {
  if (!isMercekEnabled()) return respond({ error: 'Not found' }, 404)
  try {
    const ctx = await verifyCmsToken(request, 'mercek:read')
    if (!ctx) return respond({ error: 'Yetkiniz yok', code: 'UNAUTHORIZED' }, 401)
    if (!checkRateLimit(`mercek:${ctx.uid}`, 300, 60_000)) return respond({ error: 'Çok fazla istek', code: 'RATE_LIMITED' }, 429)
    const m = match(request.method, segments)
    if (!m) return respond({ error: 'Bulunamadı', code: 'NOT_FOUND' }, 404)
    const { handler, params } = m
    if (!hasPermission(ctx.role, handler.need)) return respond({ error: 'Bu işlem için yetkiniz yok', code: 'FORBIDDEN' }, 403)
    let body: unknown
    if (handler.method !== 'GET') {
      if (!isSameOriginRequest(request)) return respond({ error: 'Geçersiz istek kaynağı', code: 'BAD_ORIGIN' }, 403)
      if (handler.reauth && !(await signedInRecently(request))) {
        await audit({ actor: ctx.uid, action: 'reauth.required', type: 'endpoint', id: handler.path }).catch(() => undefined)
        return respond({ error: 'Bu işlem için yeniden giriş yapın', code: 'REAUTH_REQUIRED' }, 403)
      }
      const raw = await readLimitedBuffer(request, handler.raw ?? 256 * 1024)
      if (handler.raw) body = raw
      else {
        try { body = raw.length ? JSON.parse(raw.toString('utf8')) : {} } catch { return respond({ error: 'Geçersiz JSON', code: 'INVALID_REQUEST' }, 400) }
      }
    }
    const out = await handler.run({ params, query: new URL(request.url).searchParams, body, ctx, request })
    return out instanceof Response ? out : respond(out)
  } catch (e) {
    return errorResponse(e, `mercek ${request.method} ${segments[0] ?? ''}`)
  }
}
