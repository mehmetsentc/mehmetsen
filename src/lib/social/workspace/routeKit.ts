/**
 * Small helpers shared by /api/admin/social/workspaces/* routes.
 * Every route: requireWorkspace (or requireSignedInUser + explicit check)
 * FIRST; nothing is read before authorization.
 */
import 'server-only'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { wsJson } from './guard'

export const db = () => getAdminFirestore()
export { wsJson }

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const b = (await request.json()) as unknown
    return b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

export function storeResult<T extends { ok: boolean }>(r: T): Response {
  if (r.ok) return wsJson(r)
  const e = r as unknown as { status: number; code: string; message: string }
  return wsJson({ error: e.message, code: e.code }, e.status)
}

export type Ctx = { params: Promise<{ workspaceId: string }> }
