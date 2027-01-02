/** Onay/red çakışmaları: hepsi 409, editöre ne olduğu söylenir. */
export function draftConflictOf(message: string): { code: string; error: string } | null {
  if (message.includes('already approved')) return { code: 'already_approved', error: 'Bu haber daha önce onaylanmış ve yayımlanmış.' }
  if (message.includes('approval_in_progress')) return { code: 'approval_in_progress', error: 'Bu haber şu anda onaylanıyor. Birkaç saniye sonra yeniden bakın.' }
  if (message.includes('draft_changed')) return { code: 'draft_changed', error: 'Haber siz incelerken değişti. Son hâlini okuyup yeniden karar verin.' }
  return null
}

/** İstekteki `seenAt` (isteğe bağlı gövde). */
export const seenAtOf = (body: unknown): number | null => {
  const v = (body as { seenAt?: unknown } | null)?.seenAt
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}
