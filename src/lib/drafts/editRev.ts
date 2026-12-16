/**
 * TASLAK SÜRÜMÜ — aynı projeyi iki pencerede açan kullanıcılar birbirinin çalışmasını sessizce silmesin.
 *
 * Projede `edit: { rev, by, seq }` tutulur; yalnız kullanıcı düzenlemesi sürümü artırır (üretim sonucu artırmaz).
 * İstemci her kayıtta gördüğü sürümü (`baseRev`), pencere kimliğini (`editSession`) ve sıra numarasını (`editSeq`) yollar.
 * Bu alanları yollamayan eski istemciler reddedilmez; kayıtları sürümü artırır, açık yeni pencereler farkı görür.
 */
export type EditRev = { rev: number; by: string | null; seq: number }
export type EditGuard = { baseRev: number; session: string; seq: number }

export const EDIT_CONFLICT = 'edit_conflict'
export const EDIT_CONFLICT_MESSAGE = 'Bu proje başka bir pencerede değiştirildi'

const SESSION_RE = /^[A-Za-z0-9-]{8,40}$/
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0

export const revOf = (cur: { edit?: EditRev } | null | undefined): number => cur?.edit?.rev ?? 0

/** Sürüm alanlarını gövdeden ayırır; eksik ya da bozuksa guard = null (eski istemci). */
export function splitGuard(raw: Record<string, unknown>): { guard: EditGuard | null; fields: Record<string, unknown> } {
  const { baseRev, editSession: _s, editSeq, ...fields } = raw
  const session = typeof _s === 'string' && SESSION_RE.test(_s) ? _s : null
  return { guard: session && isCount(baseRev) && isCount(editSeq) ? { baseRev, session, seq: editSeq } : null, fields }
}

/**
 * ok: yaz · stale: aynı pencerenin daha yeni kaydı zaten işlendi (geciken istek), yazma · conflict: başka pencere araya girdi.
 * Cevabı yolda kaybolan kaydın tekrarı çakışma sayılmaz: son yazan aynı penceredir.
 */
export function checkGuard(cur: EditRev | undefined, guard: EditGuard | null): 'ok' | 'stale' | 'conflict' {
  if (!guard) return 'ok'
  if (cur?.by === guard.session) return guard.seq <= cur.seq ? 'stale' : 'ok'
  return (cur?.rev ?? 0) === guard.baseRev ? 'ok' : 'conflict'
}

export const nextRev = (cur: EditRev | undefined, guard: EditGuard | null): EditRev => ({ rev: (cur?.rev ?? 0) + 1, by: guard?.session ?? null, seq: guard?.seq ?? 0 })

/**
 * Sunucunun eklediği düzenleme (ör. seslendirme). İsteyen pencere günceli gördüyse sürüm onun sayılır;
 * araya başka pencere girdiyse sahipsiz kalır ki o pencerenin sonraki kaydı çakışmayı fark etsin.
 */
export const serverRev = (cur: EditRev | undefined, guard: EditGuard | null): EditRev => {
  const own = guard && checkGuard(cur, guard) !== 'conflict' ? guard.session : null
  return { rev: (cur?.rev ?? 0) + 1, by: own, seq: own && cur?.by === own ? cur.seq : 0 }
}

const hex = (n: number) => {
  const a = new Uint8Array(n)
  crypto.getRandomValues(a)
  return Array.from(a, (x) => x.toString(16).padStart(2, '0')).join('')
}
export const newEditSession = () => hex(12)
/** İstemcinin ürettiği proje kimliği: kayıt ancak içerik gelince yazılır, tekrarlanan istek ikinci kayıt açmaz. */
export const newDraftId = (prefix: 'ep' | 'ad' | 'ls') => prefix + hex(8)
