/**
 * Central workspace guard (Faz 02 §10). Every workspace API route goes through
 * `requireWorkspace` — it never trusts a workspaceId from body/query/URL:
 *
 *   1. session  — Firebase ID token verified (Bearer; never a cookie)
 *   2. member   — `socialWorkspaceMembers/{ws}__{uid}` read from the server
 *   3. active   — membership active + unexpired, workspace active + unexpired
 *   4. role     — the role holds the required permission
 *   5. record   — callers then check record ownership with `assertInWorkspace`
 *   6. action   — performed by the route
 *   7. audit    — store.ts writes the workspace audit entry
 *
 * A non-member gets the same 404 as a missing workspace (ids reveal nothing).
 * Platform super admins are NOT members by default.
 */
import { authorizeCore, type WorkspaceAccess } from './authorize'
import type { WorkspacePermission } from './permissions'

export type { WorkspaceAccess } from './authorize'
export { authorizeCore, assertInWorkspace } from './authorize'

type Fail = { response: Response }

const NO_STORE = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Content-Type': 'application/json' }
export function wsJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: NO_STORE })
}

export interface VerifiedUser {
  uid: string
  email: string | null
  emailVerified: boolean
}

/** Step 1 only: the signed-in user (no workspace yet). */
export async function requireSignedInUser(request: Request, options: { mutation: boolean }): Promise<{ user: VerifiedUser } | Fail> {
  const { isSameOriginRequest } = await import('../accounts/connect/routeHelpers')
  if (options.mutation && !isSameOriginRequest(request)) return { response: wsJson({ error: 'Geçersiz istek kaynağı', code: 'bad_origin' }, 403) }
  const h = request.headers.get('authorization')
  const token = h?.startsWith('Bearer ') ? h.slice(7).trim() : ''
  if (!token) return { response: wsJson({ error: 'Giriş gerekli', code: 'unauthorized' }, 401) }
  try {
    const { getAdminAuth } = await import('@/lib/firebase/admin')
    const decoded = await getAdminAuth().verifyIdToken(token, true)
    return { user: { uid: decoded.uid, email: typeof decoded.email === 'string' ? decoded.email : null, emailVerified: decoded.email_verified === true } }
  } catch {
    return { response: wsJson({ error: 'Giriş gerekli', code: 'unauthorized' }, 401) }
  }
}

/** Platform super admin = unscoped CMS super_admin. Metadata only (platformView). */
export async function isPlatformSuperAdmin(uid: string): Promise<boolean> {
  const { resolveCmsAuthForUid } = await import('@/lib/cmsAuthServer')
  const ctx = await resolveCmsAuthForUid(uid).catch(() => null)
  return !!ctx && ctx.role === 'super_admin' && ctx.scope.kind === 'unscoped'
}

export async function hasCmsRole(uid: string): Promise<boolean> {
  const { resolveCmsAuthForUid } = await import('@/lib/cmsAuthServer')
  return !!(await resolveCmsAuthForUid(uid).catch(() => null))
}

/**
 * Full guard. Order: origin → auth (401) → feature flag (404) → membership /
 * role (404 / 403).
 */
export async function requireWorkspace(
  request: Request,
  workspaceId: string,
  permission: WorkspacePermission,
  options: { mutation: boolean },
): Promise<{ access: WorkspaceAccess; user: VerifiedUser } | Fail> {
  const auth = await requireSignedInUser(request, options)
  if ('response' in auth) return auth
  const { isStudioReachable, isWorkspacesEnabled } = await import('./flags')
  const closed = () => ({ response: wsJson({ error: 'Özellik kapalı', code: 'feature_disabled' }, 404) })
  if (!isStudioReachable()) return closed()
  const { getAdminFirestore } = await import('@/lib/firebase/admin')
  const r = await authorizeCore(getAdminFirestore(), auth.user.uid, workspaceId, permission)
  if (!r.ok) return { response: wsJson({ error: r.message, code: r.code }, r.status) }
  // Genel bayrak kapalıyken yalnız inceleyici kapısından geçen istek kalır.
  if (!isWorkspacesEnabled() && !r.access.reviewer) return closed()
  // İnceleyici kullanıcısına sonradan yönetim rolü verildiyse erişim durur.
  if (r.access.reviewer && (await hasCmsRole(auth.user.uid))) return { response: wsJson({ error: 'Çalışma alanı bulunamadı', code: 'not_found' }, 404) }
  return { access: r.access, user: auth.user }
}
