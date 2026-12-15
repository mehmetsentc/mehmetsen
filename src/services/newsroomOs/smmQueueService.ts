/**
 * SMM queue — schedule social posts without blocking HTTP publish path.
 */
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'

export type SmmQueueItem = {
  id: string
  newsId?: string | null
  citySlug?: string | null
  platform?: string | null
  /** cancelled / uncertain / skipped: account-bound automation jobs (kind: 'account_automation'). */
  status: 'queued' | 'processing' | 'published' | 'failed' | 'dead' | 'cancelled' | 'uncertain' | 'skipped'
  priority?: string
  errorMessage?: string | null
  scheduledAt?: number | null
  createdAt: number
  updatedAt: number
  payload?: Record<string, unknown>
}

function col() {
  return getAdminFirestore().collection(Collections.SMM_QUEUE)
}

export async function listSmmQueue(limit = 80): Promise<SmmQueueItem[]> {
  // Faz 00.2 (K3): order on the server. The former unordered `limit(150)` returned
  // an arbitrary (document-id ordered) subset, so the screen showed stale rows.
  // All writers store `createdAt` as epoch ms (number); single-field index is automatic.
  const snap = await col().orderBy('createdAt', 'desc').limit(Math.min(limit, 150)).get()
  // Müşteri yayın işleri aynı kuyruktadır ama haber merkezi ekranında görünmez.
  return snap.docs.filter((d) => (d.data() as { kind?: string }).kind !== 'workspace_publish').map((d) => ({ id: d.id, ...(d.data() as Omit<SmmQueueItem, 'id'>) }))
}

export async function enqueueSmmItem(input: {
  newsId?: string | null
  citySlug?: string | null
  platform?: string
  priority?: string
  payload?: Record<string, unknown>
  scheduledAt?: number | null
}): Promise<SmmQueueItem> {
  const now = Date.now()
  const ref = col().doc()
  const row: SmmQueueItem = {
    id: ref.id,
    newsId: input.newsId ?? null,
    citySlug: input.citySlug ?? null,
    platform: input.platform ?? 'facebook',
    status: 'queued',
    priority: input.priority ?? 'normal',
    errorMessage: null,
    scheduledAt: input.scheduledAt ?? now,
    createdAt: now,
    updatedAt: now,
    payload: input.payload ?? {},
  }
  await ref.set(row)
  return row
}
