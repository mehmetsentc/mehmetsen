/**
 * Auth helpers for newsroom cron API routes.
 *
 * Faz 00.1: the cron secret is accepted ONLY in headers
 * (`Authorization: Bearer …` or `x-vercel-cron-auth-token`), compared in
 * constant time. The former `?secret=` / `?cron_secret=` query parameters were
 * removed — query strings end up in access logs, proxies and browser history.
 * Verified 14 Dec 2026: all 9 Coolify scheduled tasks send the Bearer header.
 */
import { createHash, timingSafeEqual } from 'node:crypto'
import { isSyncSecretAuthorized } from '@/lib/eventSyncAuth'
import { getBootstrapAdminUids } from '@/lib/cmsSecrets.server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'

export function getNewsroomSecret(): string | undefined {
  return (
    process.env.NEWSROOM_CRON_SECRET?.trim() ||
    process.env.NEWS_INGEST_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    undefined
  )
}

/** Constant-time string comparison (hashing first equalises lengths). */
export function secretsEqual(provided: string | null | undefined, expected: string): boolean {
  if (typeof provided !== 'string' || !provided || !expected) return false
  const a = createHash('sha256').update(provided, 'utf8').digest()
  const b = createHash('sha256').update(expected, 'utf8').digest()
  return timingSafeEqual(a, b)
}

export type NewsroomAuthOptions = {
  /**
   * Faz 00.2 (S12): accept view-only CMS staff (`ai:use` — includes `author`
   * and `video_editor`) on GET/HEAD. Opt-in ONLY for read-only status/list
   * handlers. Cron and publish routes keep the default (false), because many of
   * them run side effects on GET (Coolify scheduled tasks call them with GET).
   */
  allowViewerRead?: boolean
}

export async function isNewsroomAuthorized(
  request: Request,
  options: NewsroomAuthOptions = {},
): Promise<boolean> {
  if (isSyncSecretAuthorized(request)) return true

  const newsroomSecret = getNewsroomSecret()
  if (newsroomSecret) {
    const authHeader = request.headers.get('authorization')
    if (authHeader?.startsWith('Bearer ') && secretsEqual(authHeader.slice(7).trim(), newsroomSecret)) return true

    // Vercel Cron may also use x-vercel-cron-auth-token header
    if (secretsEqual(request.headers.get('x-vercel-cron-auth-token'), newsroomSecret)) return true
  }

  // Operate (run pipeline): cron:trigger or ai:configure
  const cmsOperate =
    (await verifyCmsToken(request, 'cron:trigger')) ||
    (await verifyCmsToken(request, 'ai:configure'))
  if (cmsOperate) return true

  // View-only CMS staff with ai:use — read-only routes that opted in.
  if (options.allowViewerRead === true && (request.method === 'GET' || request.method === 'HEAD')) {
    const cmsView = await verifyCmsToken(request, 'ai:use')
    if (cmsView) return true
  }

  const authHeader = request.headers.get('authorization')
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim()
    if (token) {
      try {
        const { getAdminAuth, getAdminFirestore } = await import('@/lib/firebase/admin')
        const decoded = await getAdminAuth().verifyIdToken(token)
        const userDoc = await getAdminFirestore().collection('users').doc(decoded.uid).get()
        const role = userDoc.data()?.role
        if (getBootstrapAdminUids().includes(decoded.uid)) return true
        // Legacy `admin` role: scoped staff (`cmsScope` set) never pass this global path.
        if (role === 'admin' && userDoc.data()?.cmsScope == null) return true
      } catch {
        // fall through
      }
    }
  }

  return false
}
