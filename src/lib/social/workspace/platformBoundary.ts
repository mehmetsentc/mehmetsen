/**
 * Platform super admin boundary (Faz 02 §9).
 *
 * The existing central admin screens (inbox, comments, accounts) were built for
 * NaHaber's own accounts. With customer workspaces, a central / platform admin
 * must NOT read customer messages, comments, tokens or media by default.
 * Every central-admin listing therefore drops records whose social account is
 * owned by an explicit workspace. Support access goes through a time-boxed,
 * reason-bound, audited grant (supportAccess.ts) — there is no silent
 * impersonation.
 */
import { Collections } from '@/lib/firebase/collections'
import { ownershipKind, type SocialAccountOwnership } from '../accounts/types'
import type { Db } from './store'

export function isCustomerWorkspaceOwnership(o: SocialAccountOwnership | Record<string, unknown> | null | undefined): boolean {
  return ownershipKind(o as SocialAccountOwnership) === 'workspace'
}

/** Ids (of the given) whose account belongs to a customer workspace → hidden from central admins. */
export async function customerWorkspaceAccountIds(db: Db, accountIds: string[]): Promise<Set<string>> {
  const out = new Set<string>()
  const ids = [...new Set(accountIds.filter((x) => typeof x === 'string' && x))]
  for (let i = 0; i < ids.length; i += 100) {
    const refs = ids.slice(i, i + 100).map((id) => db.collection(Collections.SOCIAL_ACCOUNTS).doc(id))
    const snaps = await db.getAll(...refs)
    for (const s of snaps) {
      if (!s.exists) continue
      const own = (s.data() as { ownership?: SocialAccountOwnership }).ownership
      if (isCustomerWorkspaceOwnership(own)) out.add(s.id)
    }
  }
  return out
}

/** Filter helper for central-admin listings. */
export async function dropCustomerWorkspaceRows<T extends { accountId: string }>(db: Db, rows: T[]): Promise<T[]> {
  if (rows.length === 0) return rows
  const hidden = await customerWorkspaceAccountIds(
    db,
    rows.map((r) => r.accountId),
  )
  return hidden.size === 0 ? rows : rows.filter((r) => !hidden.has(r.accountId))
}

/**
 * What a platform super admin may see about a workspace: operational
 * metadata only — never message text, tokens, media or member e-mails.
 */
export interface PlatformWorkspaceView {
  id: string
  name: string
  kind: string
  status: string
  isTest: boolean
  memberCount: number
  accountCount: number
  createdAt: number
  expiresAt: number | null
  aiMessageProcessing: boolean
}
