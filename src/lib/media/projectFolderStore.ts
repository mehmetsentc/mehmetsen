import 'server-only'

/**
 * MEDYA MERKEZİ · PROJE KLASÖRLERİ — Firestore `mediaProjectFolders/shared` (yalnız Admin SDK).
 * Tüm merkez sosyal hesap yöneticileri aynı klasörleri görür. Her işlem transaction ile uygulanır.
 */
import { getAdminFirestore } from '@/lib/firebase/admin'
import { writeSocialAudit } from '@/lib/social/accounts/audit'
import { applyFolderOp, normalizeFolderState, type FolderOp, type FolderState } from './projectFolders'

const ref = () => getAdminFirestore().collection('mediaProjectFolders').doc('shared')

export async function getFolderState(): Promise<FolderState> {
  const s = await ref().get()
  return normalizeFolderState(s.exists ? s.data() : null)
}

export async function applyFolderChange(uid: string, op: FolderOp, now: number): Promise<{ ok: true; value: FolderState } | { ok: false; message: string }> {
  const r = await getAdminFirestore().runTransaction(async (tx) => {
    const s = await tx.get(ref())
    const cur = normalizeFolderState(s.exists ? s.data() : null)
    const next = applyFolderOp(cur, op, now)
    if (next.ok) tx.set(ref(), { ...next.value, updatedAt: now, updatedBy: uid })
    return next
  })
  if (r.ok && op.op !== 'move') {
    await writeSocialAudit({ actorId: uid, action: 'video.edit.save', entityType: 'mediaProject', entityId: op.id, meta: { what: `folder.${op.op}` } })
  }
  return r
}
