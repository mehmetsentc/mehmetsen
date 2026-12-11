import 'server-only'

/**
 * GÖREV MERKEZİ — çalışan arka plan işinin adımlarını kaydeder.
 *
 * `settleReelJob` işi `runInJob(jobId, …)` içinde çalıştırır; işin derinindeki kod (reelService,
 * renderScenes) iş kimliğini bilmeden `jobStep('ses')` / `jobProgress(0.4)` çağırır
 * (AsyncLocalStorage). Adımlar işin kendisinden gelir (`jobPlan` ile liste, `jobStep` ile geçiş). İş dışında (lokal deneme, test) çağrılar sessizce yok sayılır.
 * Yazımlar seyreltilir: yüzde güncellemesi en çok 2,5 sn'de bir Firestore'a gider.
 */
import { AsyncLocalStorage } from 'node:async_hooks'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { emptySteps, enterStep, finishSteps, noteStep, updateStep, type JobSteps } from './jobSteps'

const COLLECTION = 'reelJobs'
const FLUSH_MS = 2500

type Ctx = { jobId: string; steps: JobSteps; lastFlush: number; pending: boolean; timer: ReturnType<typeof setTimeout> | null }
const als = new AsyncLocalStorage<Ctx>()

function write(c: Ctx): Promise<void> {
  c.lastFlush = Date.now()
  c.pending = false
  if (c.timer) {
    clearTimeout(c.timer)
    c.timer = null
  }
  return getAdminFirestore()
    .collection(COLLECTION)
    .doc(c.jobId)
    .set({ stepsJson: JSON.stringify(c.steps).slice(0, 20_000) }, { merge: true })
    .then(() => undefined)
    .catch(() => undefined)
}

function flush(c: Ctx, force: boolean): void {
  if (force || Date.now() - c.lastFlush >= FLUSH_MS) {
    void write(c)
    return
  }
  c.pending = true
  c.timer ??= setTimeout(() => {
    c.timer = null
    if (c.pending) void write(c)
  }, FLUSH_MS)
}

/** İşi adım takibiyle çalıştır. Bitince adımlar kapanır (hata varsa çalışan adım kırmızı). */
export async function runInJob<T>(jobId: string, run: () => Promise<T>, defs: ReadonlyArray<{ id: string; label: string }> = []): Promise<T> {
  const c: Ctx = { jobId, steps: emptySteps(defs), lastFlush: 0, pending: false, timer: null }
  try {
    const out = await als.run(c, run)
    c.steps = finishSteps(c.steps, true)
    if (c.steps.steps.length) await write(c)
    return out
  } catch (err) {
    c.steps = finishSteps(c.steps, false, Date.now(), err instanceof Error ? err.message : String(err))
    if (c.steps.steps.length) await write(c)
    throw err
  }
}

/** İşin adım listesini baştan kur (ör. Reels: REEL_STEPS); iş zaten adımlıysa dokunmaz. */
export function jobPlan(defs: ReadonlyArray<{ id: string; label: string }>): void {
  const c = als.getStore()
  if (!c || c.steps.steps.length) return
  c.steps = emptySteps(defs)
  flush(c, true)
}

/** Yeni adıma geç (listede yoksa eklenir). */
export function jobStep(id: string, label?: string, note?: string): void {
  const c = als.getStore()
  if (!c) return
  c.steps = enterStep(c.steps, id, label)
  if (note) c.steps = updateStep(c.steps, { note })
  flush(c, true)
}

/** Çalışan adımın yüzdesi (0–1) ve isteğe bağlı notu. */
export function jobProgress(pct: number, note?: string): void {
  const c = als.getStore()
  if (!c) return
  c.steps = updateStep(c.steps, { pct, ...(note !== undefined ? { note } : {}) })
  flush(c, false)
}

/** Bir adıma açıklama (ör. AI yönetmenin kararı). */
export function jobNote(id: string, note: string): void {
  const c = als.getStore()
  if (!c) return
  c.steps = noteStep(c.steps, id, note)
  flush(c, true)
}

export const inJob = (): boolean => !!als.getStore()
