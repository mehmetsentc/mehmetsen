import { isDeepStrictEqual } from 'node:util'
import { nextRev, type EditGuard, type EditRev } from './editRev'

type Doc = { edit?: EditRev; updatedAt: number }

/**
 * Düzenlemeyi sürümle birlikte uygular (yalnız sunucu).
 * İçeriği değiştirmeyen kayıt sürümü artırmaz: sekme kapanırken aynı gövde iki kez gelir, ikincisi
 * yeniden açılmış pencerede sahte çakışma uyarısı üretmemeli. Dönen nesne `cur` ise yazmaya gerek yoktur.
 */
export function applyRev<T extends Doc>(cur: T, next: T, guard: EditGuard | null): T {
  const bare = (x: T) => ({ ...x, edit: null, updatedAt: 0 })
  if (!isDeepStrictEqual(bare(cur), bare(next))) return { ...next, edit: nextRev(cur.edit, guard) }
  // aynı pencerenin sırası yine de ilerler: daha eski, geciken istek sonradan yazamasın
  if (guard && cur.edit?.by === guard.session) return { ...cur, edit: { ...cur.edit, seq: guard.seq } }
  return cur
}
