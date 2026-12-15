/**
 * Compliance ↔ tenant scope (Faz 02 §21). A data-deletion / deauthorize
 * callback affects ONLY the accounts that the app-scoped user id really
 * authorized (exact id match, compliance/store.ts) and each of those is
 * attributed to its workspace. An account that no longer exists resolves to
 * "gone" (nothing to do); an existing account whose workspace can't be
 * verified resolves to null → still revoked (exact match), flagged for review.
 */
import { effectiveWorkspaceId } from './legacyClassification'

export type AccountWorkspace = string | null | 'gone'

export async function accountWorkspaceById(accountId: string): Promise<AccountWorkspace> {
  const [{ getAdminFirestore }, { Collections }] = await Promise.all([import('@/lib/firebase/admin'), import('@/lib/firebase/collections')])
  const snap = await getAdminFirestore().collection(Collections.SOCIAL_ACCOUNTS).doc(accountId).get()
  if (!snap.exists) return 'gone'
  return effectiveWorkspaceId({ id: snap.id, ownership: (snap.data() as Record<string, unknown>).ownership })
}

/**
 * Pure. Every matched account is acted on: the platform user revoked OUR app,
 * that connection's token is dead anyway and Meta requires the callback to be
 * honoured. Isolation comes from the exact app-scoped-id match (unrelated
 * accounts are never in `matched`). An account whose workspace can't be
 * verified is additionally listed in `review` so an operator checks the
 * attribution — it is not silently re-assigned anywhere.
 */
export function partitionForCompliance(matched: string[], workspaceOf: Map<string, AccountWorkspace>): { act: string[]; review: string[]; workspaces: string[] } {
  const review: string[] = []
  const ws = new Set<string>()
  for (const id of matched) {
    const w = workspaceOf.get(id)
    if (w === null || w === undefined) review.push(id)
    else if (w !== 'gone') ws.add(w)
  }
  return { act: [...matched], review, workspaces: [...ws].sort() }
}
