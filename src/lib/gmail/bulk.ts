/**
 * Toplu mail işlemleri — saf yardımcılar (sunucu/istemci ortak, I/O yok).
 */
import type { GmailErrorCode } from './errors'

export const BATCH_MODIFY_MAX = 1000
export const BULK_REQUEST_MAX = 1000
export const TRASH_CONCURRENCY = 8

export type BulkAction = 'trash' | 'archive' | 'read' | 'unread' | 'move'
export type LabelChange = { addLabelIds?: string[]; removeLabelIds?: string[] }

export function chunkIds(ids: string[], size = BATCH_MODIFY_MAX): string[][] {
  const out: string[][] = []
  for (let i = 0; i < ids.length; i += size) out.push(ids.slice(i, i + size))
  return out
}

/** `null` → çöpe taşıma tek tek `messages.trash` ile yapılır (batchModify'a TRASH eklemeye güvenilmez). */
export function bulkChange(action: BulkAction, labelId?: string): LabelChange | null {
  switch (action) {
    case 'trash': return null
    case 'archive': return { removeLabelIds: ['INBOX'] }
    case 'read': return { removeLabelIds: ['UNREAD'] }
    case 'unread': return { addLabelIds: ['UNREAD'] }
    case 'move': return { addLabelIds: [labelId ?? ''], removeLabelIds: ['INBOX'] }
  }
}

export async function runLimited<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const idx = next++
      try {
        results[idx] = { status: 'fulfilled', value: await fn(items[idx]) }
      } catch (reason) {
        results[idx] = { status: 'rejected', reason }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

const REASON_TR: Partial<Record<GmailErrorCode, string>> = {
  INSUFFICIENT_SCOPE: 'Gmail yazma izni eksik. "Yeniden bağla" ile hesabı yeniden yetkilendirin.',
  RECONNECT_REQUIRED: 'Gmail oturumu sona ermiş. "Yeniden bağla" ile hesabı yeniden bağlayın.',
  INVALID_GRANT: 'Gmail oturumu sona ermiş. "Yeniden bağla" ile hesabı yeniden bağlayın.',
  TOKEN_REFRESH_FAILED: 'Gmail oturumu yenilenemedi. "Yeniden bağla" ile hesabı yeniden bağlayın.',
  RATE_LIMITED: 'Google istek sınırına ulaştı. Birkaç dakika sonra tekrar deneyin.',
  PERMISSION_DENIED: 'Google bu işlemi reddetti (izin hatası).',
  GMAIL_API_DISABLED: 'Bu Google projesinde Gmail API etkin değil.',
  NOT_CONNECTED: 'Gmail hesabı bağlı değil.',
  CONFIGURATION_ERROR: 'Gmail yapılandırması eksik (sunucu tarafı).',
}

export function bulkFailureText(total: number, failed: number, code?: GmailErrorCode): string {
  const reason = (code && REASON_TR[code]) || 'Google bağlantısında geçici bir hata oluştu. Tekrar deneyin.'
  if (failed === 0) return `${total} mail işlendi.`
  if (failed >= total) return `${total} mail işlenemedi. ${reason}`
  return `${total - failed} mail işlendi, ${failed} mail işlenemedi. ${reason}`
}
