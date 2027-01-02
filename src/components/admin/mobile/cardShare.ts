/**
 * Hazır kartın hesaplara gönderimi. Sunucu 202 ile yalnız İŞ başlatır; «yayımlandı» ancak iş bitip platform
 * başarı dönünce yazılır. Sonucu okunamayan hedef «belirsiz» kalır ve kendiliğinden yeniden gönderilmez.
 */
import type { TargetRowLike } from '@/lib/social/shareResultText'
import { reelsCall, type ApiResult } from '@/components/admin/social/reelsApi'

export type CardTarget = { accountId: string; platform: string; name: string | null }
export type CardJob = { jobId: string; status: string; error?: string | null; result?: { result?: { success?: boolean; error?: string; code?: string; platformId?: string; ledgerStatus?: string } } | null }
type Call = <T>(method: 'GET' | 'POST', path: string, body?: unknown) => Promise<ApiResult<T>>

const UNCERTAIN = 'Sonuç okunamadı; platformda kontrol edin'

export function emptyRow(t: CardTarget): TargetRowLike {
  return { platform: t.platform, accountId: t.accountId, accountName: t.name, format: 'post', success: false, code: null, error: null, ledgerStatus: null, externalPostId: null }
}

/** Biten işin satırı; iş sürüyorsa null. */
export function cardJobRow(t: CardTarget, job: CardJob): TargetRowLike | null {
  if (!['done', 'failed', 'error'].includes(job.status)) return null
  const r = job.result?.result
  // Platform yanıtı olmadan biten iş (sunucu yenilendi, süre doldu) gönderiyi yayımlamış olabilir
  if (!r) return { ...emptyRow(t), code: 'uncertain', ledgerStatus: 'uncertain', error: UNCERTAIN }
  const success = job.status === 'done' && r.success === true
  return { ...emptyRow(t), success, code: r.code ?? null, error: success ? null : r.error ?? job.error ?? 'Paylaşılamadı', ledgerStatus: r.ledgerStatus ?? null, externalPostId: r.platformId ?? null }
}

/** Bir hedef: işi başlat, bitene kadar izle. `onStarted` iş sunucuya geçince çağrılır. */
export async function shareCardTo(newsId: string, key: string, template: string, t: CardTarget, onStarted: () => void, opts: { call?: Call; wait?: (ms: number) => Promise<void>; tries?: number; format?: 'post' | 'story'; caption?: string | null; /** Onaylanan dosyanın özeti; sunucu başka dosyayı göndermez */ digest?: string } = {}): Promise<TargetRowLike> {
  const row = await runCardShare(newsId, key, template, t, onStarted, opts)
  return { ...row, format: opts.format ?? 'post' }
}

async function runCardShare(newsId: string, key: string, template: string, t: CardTarget, onStarted: () => void, opts: NonNullable<Parameters<typeof shareCardTo>[5]>): Promise<TargetRowLike> {
  const call = opts.call ?? (reelsCall as Call)
  const wait = opts.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const path = `/api/admin/news/${encodeURIComponent(newsId)}/cards`
  const started = await call<{ job?: CardJob }>('POST', path, { action: 'share', key, accountId: t.accountId, template, ...(opts.format === 'story' ? { format: 'story' } : {}), ...(opts.caption ? { caption: opts.caption } : {}), ...(opts.digest ? { digest: opts.digest } : {}) })
  // Yanıt gelmediyse ya da geçit hatasıysa istek sunucuya ulaşmış olabilir: başarısız değil, belirsiz
  if (!started.ok) return !started.status || started.status >= 500 ? { ...emptyRow(t), code: 'uncertain', ledgerStatus: 'uncertain', error: UNCERTAIN } : { ...emptyRow(t), error: started.error }
  onStarted()
  const first = started.data.job
  if (!first?.jobId) return { ...emptyRow(t), code: 'uncertain', ledgerStatus: 'uncertain', error: UNCERTAIN }
  let job: CardJob = first
  for (let i = 0; i < (opts.tries ?? 60); i++) {
    const row = cardJobRow(t, job)
    if (row) return row
    await wait(i < 12 ? 3000 : 10_000)
    const next: ApiResult<{ job: CardJob }> = await call<{ job: CardJob }>('GET', `${path}?job=${encodeURIComponent(job.jobId)}`)
    if (next.ok && next.data.job) job = next.data.job
  }
  return cardJobRow(t, job) ?? { ...emptyRow(t), code: 'uncertain', ledgerStatus: 'uncertain', error: UNCERTAIN }
}
