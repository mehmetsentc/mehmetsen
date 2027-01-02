import 'server-only'
import { randomUUID } from 'node:crypto'
import { Collections, type getAdminFirestore } from '@/lib/firebase/admin'

/**
 * TEK YAYIN: onay hakkı ve haberin kimliği tek işlemde ayrılır. Çift dokunma ya da ikinci editör aynı
 * taslağı yeniden yayımlayamaz; yarıda kalan onay aynı kimlikle sürer, kopya haber doğmaz.
 */
export type ApprovalClaim = { id: string; at: number; newsId: string } | null | undefined
/** Bir onay en çok bu kadar sürer; çöken sunucunun bıraktığı hak bu süre sonunda açılır. */
const CLAIM_MS = 5 * 60_000

type Db = ReturnType<typeof getAdminFirestore>
type Ref = ReturnType<ReturnType<Db['collection']>['doc']>

export function assertNotClaimed(claim: ApprovalClaim): void {
  if (claim && Date.now() - claim.at < CLAIM_MS) throw new Error('approval_in_progress')
}

/** `check`, belgenin o anki hâline bakar ve onaylanamıyorsa hata atar. */
export async function claimApproval(db: Db, ref: Ref, check: (data: Record<string, unknown>) => void): Promise<{ newsId: string; release: () => Promise<void> }> {
  const claimId = randomUUID()
  const newsId = await db.runTransaction(async (tx) => {
    const cur = (await tx.get(ref)).data()
    if (!cur) throw new Error('Draft not found')
    check(cur)
    const claim = cur.approvalClaim as ApprovalClaim
    assertNotClaimed(claim)
    const id = claim?.newsId ?? db.collection(Collections.NEWS).doc().id
    tx.update(ref, { approvalClaim: { id: claimId, at: Date.now(), newsId: id } })
    return id
  })
  return {
    newsId,
    /** Onay tamamlanmadı: hak hemen bırakılır (haber kimliği saklanır), editör yeniden deneyebilir. */
    release: () =>
      db
        .runTransaction(async (tx) => {
          const claim = (await tx.get(ref)).data()?.approvalClaim as ApprovalClaim
          if (claim?.id === claimId) tx.update(ref, { approvalClaim: { ...claim, at: 0 } })
        })
        .catch((e) => console.warn('[onay] onay hakkı bırakılamadı; süresi dolunca kendiliğinden açılır', e)),
  }
}
