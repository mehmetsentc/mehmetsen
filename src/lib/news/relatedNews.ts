/**
 * OLAYIN ÖNCEKİ HABERLERİ — «Haberi Düzenle» penceresinde elle iliştirme (10 Ara 2026).
 *
 * Pipeline'ın kendiliğinden bulduğu gelişme bağlantılarıyla AYNI alana yazar:
 *  - `relatedNews` (StoryLink[]): bu haberin önceki haberleri → haber sayfasındaki «Olayın
 *    gelişmeleri» kutusu, sosyal medya editörü ve Reels seslendirmesi (`storyHistoryOf`)
 *  - `followUpOf` (id[]): yayında eski habere «yeni gelişme» bağlantısı yazılır (`linkStoryDevelopments`)
 * Saf modül (I/O yok).
 */
import { parseStoryLinks, STORY_LINKS_MAX, storyLinkForStore, type StoryLink } from './storyLinks'

export const RELATED_NEWS_MAX = STORY_LINKS_MAX

/** API gövdesinden / kayıttan güvenli liste: tekrarsız, kendisi hariç, geçersiz id yok, en çok 5. */
export function sanitizeRelatedNews(raw: unknown, selfId?: string): StoryLink[] {
  return parseStoryLinks(raw)
    .filter((l) => l.id !== selfId && !/[/\s]/.test(l.id))
    .slice(0, RELATED_NEWS_MAX)
}

/** Arama sonucundaki / önerilen haberden bağlantı. */
export function storyLinkFromPost(p: {
  id: string
  title: string
  slug?: string | null
  publishedAt?: unknown
  summary?: string | null
  spot?: string | null
}): StoryLink {
  const [l] = parseStoryLinks([{ id: p.id, title: p.title, slug: p.slug ?? null, publishedAt: p.publishedAt ?? null, summary: p.summary || p.spot || '' }])
  return l ?? { id: p.id, title: p.title, slug: p.slug ?? null, publishedAt: null }
}

/**
 * Kayda yazılacak alanlar. Editörün sırası korunur (sayfa kutusu tarihe göre kendisi sıralar).
 * Boş liste: haber artık gelişme haberi değil.
 */
export function relatedNewsUpdate(links: StoryLink[]): { relatedNews: Record<string, unknown>[]; followUpOf: string[] } {
  return { relatedNews: links.map(storyLinkForStore), followUpOf: links.map((l) => l.id) }
}

/** Eski ve yeni listeye göre bağlantısı kaldırılan önceki haberler. */
export function removedLinks(prev: unknown, next: StoryLink[]): string[] {
  const keep = new Set(next.map((l) => l.id))
  return parseStoryLinks(prev)
    .map((l) => l.id)
    .filter((id) => !keep.has(id))
}
