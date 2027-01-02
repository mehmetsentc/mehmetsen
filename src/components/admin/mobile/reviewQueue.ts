/** Hızlı incelemenin sırası: onay listesinde o an görünen haberler (yalnız bu sekmede saklanır). */
import type { AdminNewsSource } from '@/services/adminNewsService'

const KEY = 'nh:mobile-review-queue:v1'
export type ReviewRef = { id: string; source: AdminNewsSource }

export function saveReviewQueue(items: ReviewRef[]): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(items))
  } catch {
    // Saklama kapalı: inceleme AI taslak sırasıyla sürer.
  }
}

export function readReviewQueue(): ReviewRef[] {
  try {
    const v: unknown = JSON.parse(window.sessionStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? (v as ReviewRef[]).filter((x) => x && typeof x.id === 'string' && typeof x.source === 'string') : []
  } catch {
    return []
  }
}

export function reviewProgress(queue: ReviewRef[], id: string, source: AdminNewsSource) {
  const idx = queue.findIndex((x) => x.id === id && x.source === source)
  return idx < 0 ? null : { current: idx + 1, total: queue.length, next: queue[idx + 1] ?? null }
}

export const reviewHref = (r: ReviewRef, rapid: boolean) => `/admin/approvals/${encodeURIComponent(r.id)}?source=${r.source}${rapid ? '&mode=rapid' : ''}`
