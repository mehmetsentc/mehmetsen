/**
 * Yönetim API'sinin tek kapısı. Bütün uçlar buradan geçer; böylece bir uçta yetki denetimi
 * unutulamaz: bayrak → süper yönetici → köken (CSRF) → son giriş → işleyici.
 */
import 'server-only'
import { verifyCmsToken, type CmsAuthContext } from '@/lib/cmsAuthServer'
import { checkRateLimit } from '@/lib/rateLimit'
import { isSameOriginRequest } from '@/lib/social/accounts/connect/routeHelpers'
import { isApiCenterAdminEnabled } from '../flags'
import { errorResponse, readLimited, respond } from '../http'
import { audit } from '../store'
import { aiServiceHandlers } from './aiServices'
import { mediaHandlers } from './media'
import { providerHandlers } from './providers'
import { reportHandlers } from './reports'
import { hiddenProviders, withoutHidden } from './retired'
import type { Handler } from './shared'
import { vaultHandlers } from './vault'

export const HANDLERS: Handler[] = [...providerHandlers, ...vaultHandlers, ...reportHandlers, ...mediaHandlers, ...aiServiceHandlers]
export const REAUTH_SECONDS = 15 * 60

export function matchHandler(method: string, segments: string[]): { handler: Handler; params: string[] } | null {
  for (const handler of HANDLERS) {
    if (handler.method !== method) continue
    const want = handler.path.split('/')
    if (want.length !== segments.length) continue
    const params: string[] = []
    if (want.every((w, i) => (w === ':id' ? /^[A-Za-z0-9_-]{1,64}$/.test(segments[i]) && params.push(segments[i]) > 0 : w === segments[i]))) return { handler, params }
  }
  return null
}

/** Doğrulanmış kimlik jetonunun gerçek giriş zamanı (yenileme bunu değiştirmez). */
export async function signedInRecently(request: Request): Promise<boolean> {
  try {
    const { getAdminAuth } = await import('@/lib/firebase/admin')
    const t = await getAdminAuth().verifyIdToken((request.headers.get('authorization') ?? '').slice(7).trim(), true)
    return Date.now() / 1000 - t.auth_time <= REAUTH_SECONDS
  } catch {
    return false
  }
}

export async function dispatch(request: Request, segments: string[]) {
  if (!isApiCenterAdminEnabled()) return respond({ error: 'Not found' }, 404)
  const where = `admin ${request.method} ${segments[0] ?? ''}`
  let ctx: CmsAuthContext | null = null
  try {
    ctx = await verifyCmsToken(request, 'system:api_keys')
    if (!ctx) return respond({ error: 'Yetkiniz yok', code: 'UNAUTHORIZED' }, 401)
    if (ctx.role !== 'super_admin') return respond({ error: 'Yalnız süper yönetici', code: 'FORBIDDEN' }, 403)
    if (!checkRateLimit(`api-center-admin:${ctx.uid}`, 300, 60_000)) return respond({ error: 'Çok fazla istek', code: 'RATE_LIMITED' }, 429)

    const match = matchHandler(request.method, segments)
    if (!match) return respond({ error: 'Bulunamadı', code: 'NOT_FOUND' }, 404)
    const { handler, params } = match
    let body: unknown = undefined
    if (handler.method !== 'GET') {
      if (!isSameOriginRequest(request)) return respond({ error: 'Geçersiz istek kaynağı', code: 'BAD_ORIGIN' }, 403)
      if (handler.reauth && !(await signedInRecently(request))) {
        await audit({ actor: ctx.uid, actorType: 'USER', action: 'reauth.required', resourceType: 'endpoint', resourceId: handler.path, outcome: 'DENIED' }).catch(() => undefined)
        return respond({ error: 'Bu işlem için yeniden giriş yapın', code: 'REAUTH_REQUIRED' }, 403)
      }
      const raw = await readLimited(request, 64 * 1024)
      try {
        body = raw ? JSON.parse(raw) : {}
      } catch {
        return respond({ error: 'Geçersiz JSON', code: 'INVALID_REQUEST' }, 400)
      }
    }
    const result = await handler.run({ params, query: new URL(request.url).searchParams, body, ctx })
    return respond(handler.method === 'GET' && !params.length ? withoutHidden(result, await hiddenProviders(handler.path === 'credentials')) : result)
  } catch (e) {
    return errorResponse(e, where)
  }
}
