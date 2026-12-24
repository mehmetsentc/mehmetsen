import { hasDatabaseUrl } from '@/db'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { rawArticleDisplay } from './prefill'

/** Haberin yazıldığı ham kaydın özgün manşeti ve metni. Kayıt yoksa ya da okunamazsa null; haber hazırlamayı durdurmaz. */
export async function loadRawSourceText(newsId: string): Promise<{ title: string; body: string } | null> {
  if (!newsId || newsId.includes('/') || !hasDatabaseUrl()) return null
  try {
    const snap = await getAdminFirestore().collection(Collections.NEWS).doc(newsId).get()
    const rawId = String(snap.data()?.rssGuid ?? '')
    if (!rawId.startsWith('raw_')) return null
    const { DrizzleCrawlerStore } = await import('@/services/crawler/store/drizzle')
    const article = await new DrizzleCrawlerStore().getRawArticle(rawId)
    if (!article) return null
    const d = rawArticleDisplay(article)
    return { title: d.title ?? '', body: d.articleBodyText ?? '' }
  } catch (e) {
    console.warn('[kaynak metni] okunamadı:', e instanceof Error ? e.message.slice(0, 120) : 'hata')
    return null
  }
}
