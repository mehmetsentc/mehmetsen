import 'server-only'

/**
 * ARKA PLAN AI YAZIMI — Ham Haberler'de toplu «AI ile yaz».
 *
 * Eskiden pencere, bütün seçim yazılana kadar (dakikalarca) açık bekliyordu; Cloudflare'in 100 sn
 * sınırı da uzun turları kesiyordu. Artık iş `reelJobs/aiwrite_*` olarak başlar ve yanıt hemen
 * döner; yazım aynı fonksiyonda `after()` ile sürer (maxDuration 800). Her haber bitince işin
 * `progressJson` alanı güncellenir; sağ alttaki Üretimler paneli bunu okuyup «hazır» bildirimi verir.
 * Ayrı kuyruk / cron / ücretli servis yok — video işlerinin altyapısı kullanılır.
 */
import { getAdminFirestore } from '@/lib/firebase/admin'
import { REEL_JOBS_COLLECTION, reelJobId, startReelJob, type ReelJobView } from '@/lib/reels/reelJobs'
import type { CrawlerStore } from '@/services/crawler/store/types'
import { publishRawArticlesWithAi, type AiPublishItemResult } from './aiPublish'
import { aiWriteItemOf, type AiWriteProgress } from '@/lib/reels/jobTracker'

/** Arka planda 800 sn fonksiyon sınırının altında kalan yazım süresi. */
export const AI_WRITE_BACKGROUND_BUDGET_MS = Number(process.env.AI_PUBLISH_BACKGROUND_BUDGET_MS ?? 700_000)

export async function startAiWriteJob(opts: { store: CrawlerStore; ids: string[]; by: string }): Promise<ReelJobView> {
  const jobId = `aiwrite_${reelJobId(null).replace(/^job_/, '')}`
  const ref = getAdminFirestore().collection(REEL_JOBS_COLLECTION).doc(jobId)
  return startReelJob({
    jobId,
    kind: 'build',
    newsId: 'aiwrite',
    by: opts.by,
    run: async () => {
      const titles = new Map<string, string>()
      for (const id of opts.ids) {
        const a = await opts.store.getRawArticle(id).catch(() => null)
        if (a?.title) titles.set(id, a.title)
      }
      const progress: AiWriteProgress = { total: opts.ids.length, items: [] }
      await ref.set({ progressJson: JSON.stringify(progress) }, { merge: true }).catch(() => undefined)
      const result = await publishRawArticlesWithAi({
        store: opts.store,
        ids: opts.ids,
        budgetMs: AI_WRITE_BACKGROUND_BUDGET_MS,
        onItem: async (item: AiPublishItemResult) => {
          progress.items.push(aiWriteItemOf(item, titles.get(item.rawArticleId) ?? null))
          await ref.set({ progressJson: JSON.stringify(progress) }, { merge: true })
        },
      })
      return { result }
    },
  })
}
