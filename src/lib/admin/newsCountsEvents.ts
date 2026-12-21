/**
 * UI-OS-1 — Haber sayaçlarını (kenar çubuğu rozetleri, dashboard KPI) tam olarak
 * değişen anda tazelemek için tek tarayıcı olayı.
 *
 * Neden: toplu onay arka planda biter; sayfa yolu (pathname) değişmediği için
 * kenar çubuğu «Onay Bekleyenler 4» rozetini, dashboard ise 5 dakikalık modül
 * önbelleğini göstermeye devam ediyordu. Bu olay yalnız gerçek bir mutasyon
 * sonucunda yayınlanır; sayı uydurmaz, sadece ilgili sayımları yeniden okutur.
 */

export const NEWS_COUNTS_CHANGED_EVENT = 'nahaber:news-counts-changed'

/** Arka plan işi bittiğinde haber sayılarını etkileyen işler (toplu onay). */
export function jobAffectsNewsCounts(jobId: string | null | undefined): boolean {
  return typeof jobId === 'string' && jobId.startsWith('approve_')
}

type Target = Pick<EventTarget, 'dispatchEvent' | 'addEventListener' | 'removeEventListener'>

function defaultTarget(): Target | null {
  return typeof window === 'undefined' ? null : window
}

/**
 * Son sayaç değişikliğinin zamanı (ms). Dinleyici o an bağlı değilse (ör. Dashboard kapalıyken onay
 * yapıldı) önbellek sahibi açılışta bununla kendi önbellek zamanını karşılaştırır.
 */
let lastChangedAt = 0
export function getNewsCountsChangedAt(): number {
  return lastChangedAt
}
/** Önbellek, sayaç değişikliğinden önce mi yazıldı? */
export function isCacheStaleForNewsCounts(cachedAt: number): boolean {
  return lastChangedAt > 0 && cachedAt <= lastChangedAt
}

const invalidators = new Set<() => void>()
/** Sayaç değişince paylaşılan sayım önbelleklerini temizleyecek fonksiyon (döngüsel import olmasın diye kayıtla). */
export function registerNewsCountsInvalidator(fn: () => void): void {
  invalidators.add(fn)
}

export function notifyNewsCountsChanged(target: Target | null = defaultTarget(), now: number = Date.now()): void {
  lastChangedAt = Math.max(lastChangedAt, now)
  invalidators.forEach((fn) => fn())
  if (!target) return
  target.dispatchEvent(new Event(NEWS_COUNTS_CHANGED_EVENT))
}

/** Toplu onay işi bittiğinde, o an hangi sayfa açık olursa olsun damga güncellenir (dinleyicisiz). */
export function trackApproveJobsForNewsCounts(target: Target | null = defaultTarget()): () => void {
  if (!target) return () => {}
  const onJob = (e: Event) => {
    const jobId = (e as CustomEvent<{ jobId?: string }>).detail?.jobId
    if (jobAffectsNewsCounts(jobId)) {
      lastChangedAt = Math.max(lastChangedAt, Date.now())
      invalidators.forEach((fn) => fn())
    }
  }
  target.addEventListener('nahaber:job-finished', onJob)
  return () => target.removeEventListener('nahaber:job-finished', onJob)
}

/** Test yardımcısı */
export function __resetNewsCountsChangedAt(): void {
  lastChangedAt = 0
}

/**
 * Sayaç tazeleme olaylarını dinler: doğrudan sayaç olayı + sayıları etkileyen
 * arka plan işinin bitişi. Dinleyiciyi kaldıran fonksiyon döner.
 */
export function onNewsCountsChanged(cb: () => void, target: Target | null = defaultTarget()): () => void {
  if (!target) return () => {}
  const onCounts = () => cb()
  const onJob = (e: Event) => {
    const jobId = (e as CustomEvent<{ jobId?: string }>).detail?.jobId
    if (jobAffectsNewsCounts(jobId)) {
      lastChangedAt = Math.max(lastChangedAt, Date.now())
      invalidators.forEach((fn) => fn())
      cb()
    }
  }
  target.addEventListener(NEWS_COUNTS_CHANGED_EVENT, onCounts)
  target.addEventListener('nahaber:job-finished', onJob)
  return () => {
    target.removeEventListener(NEWS_COUNTS_CHANGED_EVENT, onCounts)
    target.removeEventListener('nahaber:job-finished', onJob)
  }
}
