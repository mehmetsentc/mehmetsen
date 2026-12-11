/**
 * Toplu Kaldır onay metni: kaç haber yayından kalkacak (arşiv), kaçı kalıcı silinecek.
 * 7 Ara 2026: 47 yayındaki haber tek onayla arşive gitti; süren Reels paylaşımları
 * «Haber yayında değil» ile durdu. Onay, yayındaki haberleri ve sonuçlarını açıkça söyler.
 */
export function bulkRemoveSummary(statuses: ReadonlyArray<string | undefined>): string {
  let live = 0
  let permanent = 0
  let other = 0
  for (const s of statuses) {
    if (s === 'published') live++
    else if (s === 'draft' || s === 'archived') permanent++
    else other++
  }
  const parts: string[] = []
  if (live) parts.push(`${live} yayındaki haber siteden kalkacak; bu haberlerde süren sosyal paylaşımlar durur`)
  if (permanent) parts.push(`${permanent} taslak/arşiv haber kalıcı silinecek`)
  if (other) parts.push(`${other} haber arşive alınacak`)
  return `${parts.join(' · ')}. Emin misiniz?`
}
