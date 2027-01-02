import 'server-only'

/**
 * ARKA PLAN AI YAZIMI — Ham Haberler'de toplu «AI ile yaz».
 *
 * Eskiden pencere, bütün seçim yazılana kadar (dakikalarca) açık bekliyordu; Cloudflare'in 100 sn
 * sınırı da uzun turları kesiyordu. Artık iş `reelJobs/aiwrite_*` olarak başlar ve yanıt hemen
 * döner; yazım aynı fonksiyonda `after()` ile sürer (maxDuration 800). Her haber bitince işin
 * `progressJson` alanı güncellenir; sağ alttaki Üretimler paneli bunu okuyup «hazır» bildirimi verir.
 * KALDIĞI YERDEN SÜRME: yeni sürüm yayınlanınca çalışan sunucu kapanır ve yazım yarıda kalırdı.
 * İş artık girdisini ve 15 sn'de bir canlılık sinyali yazar; 60 sn susarsa panelin sorgusu ya da
 * 5 dakikalık cron işi devralır ve yalnız bitmemiş haberleri yazar (en çok 3 kez).
 * Ayrı kuyruk / cron / ücretli servis yok — video işlerinin altyapısı kullanılır.
 */
import { createHash, randomBytes } from 'node:crypto'
import { after } from 'next/server'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { REEL_JOBS_COLLECTION, reelJobId, settleReelJob, startReelJob, type ReelJobView } from '@/lib/reels/reelJobs'
import type { CrawlerStore } from '@/services/crawler/store/types'
import { publishRawArticlesWithAi, type AiPublishItemResult } from './aiPublish'
import { aiWriteItemOf, parseAiWriteProgress, type AiWriteProgress } from '@/lib/reels/jobTracker'

/** Arka planda 800 sn fonksiyon sınırının altında kalan yazım süresi. */
export const AI_WRITE_BACKGROUND_BUDGET_MS = Number(process.env.AI_PUBLISH_BACKGROUND_BUDGET_MS ?? 700_000)
const HEARTBEAT_MS = 15_000
/** Bu kadar susan iş ölmüş sayılır (4 sinyal kaçırmış olur). */
export const AI_WRITE_DEAD_MS = 60_000
export const AI_WRITE_MAX_RESUMES = 3
/** Devralınan işe en az bu kadar süre kalmalı. */
const MIN_RESUME_BUDGET_MS = 60_000

type AiWriteDoc = {
  status?: string
  startedAt?: number
  heartbeatAt?: number | null
  argsJson?: string | null
  progressJson?: string | null
  runId?: string | null
  resumes?: number
}

const jobRef = (jobId: string) => getAdminFirestore().collection(REEL_JOBS_COLLECTION).doc(jobId)

function idsOf(d: AiWriteDoc): string[] {
  try {
    const ids = (JSON.parse(d.argsJson ?? '{}') as { ids?: unknown }).ids
    return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string' && !!x) : []
  } catch {
    return []
  }
}

function isDead(jobId: string, d: AiWriteDoc, now: number): boolean {
  return (
    jobId.startsWith('aiwrite_') &&
    d.status === 'running' &&
    !!d.heartbeatAt &&
    now - d.heartbeatAt > AI_WRITE_DEAD_MS &&
    (d.resumes ?? 0) < AI_WRITE_MAX_RESUMES &&
    AI_WRITE_BACKGROUND_BUDGET_MS - (now - (d.startedAt ?? 0)) >= MIN_RESUME_BUDGET_MS &&
    idsOf(d).length > 0
  )
}

/** Yazar; her yazma işin hâlâ bu sürece ait olduğunu doğrular. Devralınmışsa false. */
async function writeIfOwner(jobId: string, runId: string, patch: Record<string, unknown>): Promise<boolean> {
  return getAdminFirestore().runTransaction(async (tx) => {
    const ref = jobRef(jobId)
    const d = (await tx.get(ref)).data() as AiWriteDoc | undefined
    if (!d || d.status !== 'running' || (d.runId && d.runId !== runId)) return false
    tx.update(ref, { ...patch, runId, heartbeatAt: Date.now() })
    return true
  })
}

async function runAiWrite(opts: {
  jobId: string
  runId: string
  store: CrawlerStore
  ids: string[]
  done: AiWriteProgress['items']
  budgetMs: number
}): Promise<{ result: unknown; handedOver?: boolean }> {
  let lost = false
  const progress: AiWriteProgress = { total: opts.ids.length, items: [...opts.done] }
  // Yazmalar sırayla gider: 4 haber aynı anda bitince eski liste yenisinin üzerine yazılmasın.
  let chain: Promise<void> = Promise.resolve()
  const write = (): Promise<void> => {
    chain = chain.then(async () => {
      if (lost) return
      try {
        if (!(await writeIfOwner(opts.jobId, opts.runId, { progressJson: JSON.stringify(progress) }))) lost = true
      } catch {
        /* sinyal yazılamadı — yazım sürer, sonraki sinyal dener */
      }
    })
    return chain
  }
  await write()
  const beat = setInterval(() => void write(), HEARTBEAT_MS)
  try {
    const finished = new Set(opts.done.map((i) => i.id))
    const left = opts.ids.filter((id) => !finished.has(id))
    const titles = new Map<string, string>()
    for (const id of left) {
      const a = await opts.store.getRawArticle(id).catch(() => null)
      if (a?.title) titles.set(id, a.title)
    }
    const result = await publishRawArticlesWithAi({
      store: opts.store,
      ids: left,
      budgetMs: opts.budgetMs,
      shouldStop: () => lost,
      onItem: async (item: AiPublishItemResult) => {
        progress.items.push(aiWriteItemOf(item, titles.get(item.rawArticleId) ?? null))
        await write()
      },
    })
    await chain
    return { result, handedOver: lost }
  } finally {
    clearInterval(beat)
  }
}

/** Şu an yazılan haberler (bitenler hariç). Okunamazsa boş döner: yazım durmaz, boru hattı kopyayı ayrıca eler. */
export async function activeAiWriteIds(now = Date.now()): Promise<Set<string>> {
  const out = new Set<string>()
  try {
    const snap = await getAdminFirestore().collection(REEL_JOBS_COLLECTION).where('startedAt', '>=', now - AI_WRITE_BACKGROUND_BUDGET_MS).limit(50).get()
    for (const doc of snap.docs) {
      const d = doc.data() as AiWriteDoc
      if (!doc.id.startsWith('aiwrite_') || d.status !== 'running') continue
      const finished = new Set((parseAiWriteProgress(d.progressJson)?.items ?? []).map((i) => i.id))
      for (const id of idsOf(d)) if (!finished.has(id)) out.add(id)
    }
  } catch (err) {
    console.warn('[ai-write] süren işler okunamadı:', err instanceof Error ? err.message : err)
  }
  return out
}

/** `requestId`: çift dokunma ya da ağ tekrarı aynı işe bağlanır, ikinci iş açılmaz. */
export async function startAiWriteJob(opts: { store: CrawlerStore; ids: string[]; by: string; requestId?: string | null }): Promise<ReelJobView> {
  const tail = opts.requestId ? createHash('sha256').update(`${opts.by}|${opts.requestId}`).digest('hex').slice(0, 24) : reelJobId(null).replace(/^job_/, '')
  const jobId = `aiwrite_${tail}`
  const ids = [...new Set(opts.ids)]
  return startReelJob({
    jobId,
    kind: 'build',
    newsId: 'aiwrite',
    by: opts.by,
    resumeArgs: { ids },
    run: () =>
      runAiWrite({ jobId, runId: randomBytes(8).toString('hex'), store: opts.store, ids, done: [], budgetMs: AI_WRITE_BACKGROUND_BUDGET_MS }),
  })
}

/** Ölmüş işi tek süreç devralır (transaction). Devralındıysa işi çalıştıracak fonksiyonu döner. */
async function claimDeadAiWriteJob(jobId: string, now: number): Promise<(() => Promise<void>) | null> {
  const runId = randomBytes(8).toString('hex')
  const d = await getAdminFirestore().runTransaction(async (tx) => {
    const ref = jobRef(jobId)
    const cur = (await tx.get(ref)).data() as AiWriteDoc | undefined
    if (!cur || !isDead(jobId, cur, now)) return null
    tx.update(ref, { runId, heartbeatAt: now, resumes: (cur.resumes ?? 0) + 1 })
    return cur
  })
  if (!d) return null
  return () =>
    settleReelJob(jobId, async () => {
      const { DrizzleCrawlerStore } = await import('@/services/crawler/store/drizzle')
      return runAiWrite({
        jobId,
        runId,
        store: new DrizzleCrawlerStore(),
        ids: idsOf(d),
        done: parseAiWriteProgress(d.progressJson)?.items ?? [],
        budgetMs: AI_WRITE_BACKGROUND_BUDGET_MS - (now - (d.startedAt ?? now)),
      })
    })
}

/** Panel sorgusu için: iş ölmüşse devralır, yazım yanıttan sonra sürer. Hata paneli bozmaz. */
export async function resumeAiWriteJobIfDead(jobId: string, d: AiWriteDoc, now = Date.now()): Promise<boolean> {
  if (!isDead(jobId, d, now)) return false
  const run = await claimDeadAiWriteJob(jobId, now).catch(() => null)
  if (!run) return false
  after(run)
  return true
}

/** Cron güvenlik ağı: paneli kimse açmadıysa da yarıda kalan yazım tamamlanır. */
export async function sweepDeadAiWriteJobs(now = Date.now()): Promise<string[]> {
  const snap = await getAdminFirestore()
    .collection(REEL_JOBS_COLLECTION)
    .where('startedAt', '>=', now - AI_WRITE_BACKGROUND_BUDGET_MS)
    .limit(50)
    .get()
  const ran: string[] = []
  for (const doc of snap.docs) {
    if (!isDead(doc.id, doc.data() as AiWriteDoc, now)) continue
    const run = await claimDeadAiWriteJob(doc.id, now).catch(() => null)
    if (!run) continue
    ran.push(doc.id)
    await run()
  }
  return ran
}
