import { hasDatabaseUrl } from '@/db'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { leadThenBody } from '@/lib/ai/editorial/headlineNews'
import { rawArticleDisplay } from './prefill'

const warn = (e: unknown) => console.warn('[kaynak metni] okunamadı:', e instanceof Error ? e.message.slice(0, 120) : 'hata')

/** Ham kaydın (`raw_…`) özgün manşeti ve metni. Kayıt yoksa ya da okunamazsa null; işi durdurmaz. */
export async function loadRawArticleText(rawId: string | null | undefined): Promise<{ title: string; body: string } | null> {
  if (!rawId?.startsWith('raw_') || !hasDatabaseUrl()) return null
  try {
    const { DrizzleCrawlerStore } = await import('@/services/crawler/store/drizzle')
    const article = await new DrizzleCrawlerStore().getRawArticle(rawId)
    if (!article) return null
    const d = rawArticleDisplay(article)
    return { title: d.title ?? '', body: leadThenBody(d.articleBodyText, d.description) }
  } catch (e) {
    warn(e)
    return null
  }
}

/** Haberin yazıldığı ham kaydın özgün manşeti ve metni. */
export async function loadRawSourceText(newsId: string): Promise<{ title: string; body: string } | null> {
  if (!newsId || newsId.includes('/') || !hasDatabaseUrl()) return null
  try {
    const snap = await getAdminFirestore().collection(Collections.NEWS).doc(newsId).get()
    return await loadRawArticleText(String(snap.data()?.rssGuid ?? ''))
  } catch (e) {
    warn(e)
    return null
  }
}
