/**
 * Resolve a user's effective workspace roles on the server, per request.
 * Nothing is cached across requests: removing a membership ends access on
 * the very next request (Faz 02 §17 "gecikmeden").
 *
 * Only memberships that are active, unexpired AND whose workspace is active
 * and unexpired count. Errors fail closed (no workspace rights).
 */
import { Collections } from '@/lib/firebase/collections'
import { isMembershipActive, isWorkspaceUsable, listActiveMembershipsForUser, parseWorkspace, type Db } from './store'
import type { WorkspaceRole } from './types'

export async function resolveWorkspaceRoles(db: Db, uid: string, now = Date.now()): Promise<Record<string, WorkspaceRole>> {
  try {
    const memberships = (await listActiveMembershipsForUser(db, uid, now)).filter((m) => isMembershipActive(m, now))
    if (memberships.length === 0) return {}
    const refs = memberships.map((m) => db.collection(Collections.SOCIAL_WORKSPACES).doc(m.workspaceId))
    const snaps = await db.getAll(...refs)
    const usable = new Set<string>()
    for (const s of snaps) {
      if (s.exists && isWorkspaceUsable(parseWorkspace(s.id, s.data()), now)) usable.add(s.id)
    }
    const out: Record<string, WorkspaceRole> = {}
    for (const m of memberships) if (usable.has(m.workspaceId)) out[m.workspaceId] = m.role
    return out
  } catch {
    return {}
  }
}
