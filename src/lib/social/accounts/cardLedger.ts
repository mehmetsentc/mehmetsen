/**
 * Kart paylaşımları deftere `card_{haber}_{anahtar}` adıyla yazılır; metin ya da oran değişince anahtar da değişir.
 * Bu yüzden haberin bütün kart kayıtları birlikte okunur (yalnız newsId aralığı; ek dizin gerekmez).
 */
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'

export type CardLedgerRow = { newsId: string; accountId: string; platform: string; format: string; status: string; updatedAt: number }

/** `a` haberinin kaydı, kimliği `a_…` ile başlayan başka haberin kaydıyla karışmaz. */
export const isCardRecordOf = (newsId: string, ledgerNewsId: string): boolean => {
  const prefix = `card_${newsId}_`
  return ledgerNewsId.startsWith(prefix) && /^[A-Za-z0-9]{1,12}$/.test(ledgerNewsId.slice(prefix.length))
}

export async function cardRecords(newsId: string): Promise<CardLedgerRow[]> {
  const prefix = `card_${newsId}_`
  const snap = await getAdminFirestore().collection(Collections.SOCIAL_PUBLISH_RECORDS).where('newsId', '>=', prefix).where('newsId', '<', `${prefix}\uf8ff`).limit(300).get()
  return snap.docs
    .map((x) => x.data() as Record<string, unknown>)
    .filter((d) => isCardRecordOf(newsId, String(d.newsId ?? '')))
    .map((d) => ({ newsId: String(d.newsId), accountId: String(d.accountId ?? ''), platform: String(d.platform ?? ''), format: String(d.format ?? ''), status: String(d.status ?? ''), updatedAt: Number(d.updatedAt ?? 0) }))
}

/** Aynı haberin BAŞKA bir kartı bu hesapta sonuçsuz mu? Öyleyse yeni gönderim ikinci gönderi olabilir. */
export const isUnresolvedFor = (rows: CardLedgerRow[], accountId: string, exceptLedgerId: string): boolean =>
  rows.some((r) => r.accountId === accountId && r.newsId !== exceptLedgerId && (r.status === 'uncertain' || r.status === 'publishing'))

export async function unresolvedCardShare(newsId: string, accountId: string, exceptLedgerId: string): Promise<boolean> {
  return isUnresolvedFor(await cardRecords(newsId), accountId, exceptLedgerId)
}
