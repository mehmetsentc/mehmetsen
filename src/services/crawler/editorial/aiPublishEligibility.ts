import type { CrawlerEditorialStatus } from '../types'

/** Ham Haberler satır / toplu AI yazımı. Yayında, silinmiş ve şu an yazılanlar hariç. Client-safe. */
export function isRawArticleAiPublishEligible(status: CrawlerEditorialStatus): boolean {
  return status !== 'PUBLISHED' && status !== 'DELETED' && status !== 'AI_PROCESSING'
}

export const AI_PUBLISH_IN_PROGRESS_TR = 'Bu haber zaten yazılıyor'
/** Yazıma alınmama nedeni; uygunsa null. */
export function aiPublishBlockReasonTr(status: CrawlerEditorialStatus | null): string | null {
  if (!status) return 'Ham haber bulunamadı'
  if (isRawArticleAiPublishEligible(status)) return null
  return status === 'PUBLISHED' ? 'Zaten yayında' : status === 'DELETED' ? 'Silinmiş kayıt' : AI_PUBLISH_IN_PROGRESS_TR
}

/** Client + server — wall-clock budget skip message (must stay in sync with aiPublish). */
export const AI_PUBLISH_TIMEOUT_SKIP_TR =
  'Süre doldu — bu haber işlenmedi. Kalan seçimi yeniden onaylayın.'
