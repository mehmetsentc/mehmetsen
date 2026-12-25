import 'server-only'
import { hasDatabaseUrl } from '@/db'
import { TURKISH_PROVINCES } from '@/constants/cities'
import { mergeSiblings, sameEvent, type SiblingText } from '@/lib/news/sameEvent'
import { titleStems } from '@/lib/news/storySimilarity'
import { loadStoryWindow, sourceRoot } from './sameStory.server'

/** Skor, kur, hava gibi haberlerde aynı adlar her gün geçer; başlık da aynı olayı söylemeli. */
const STRICT = /spor|futbol|basketbol|voleybol|lig|ekonomi|finans|borsa|hava|astroloji/
const HOUR = 3600_000
/** Metni okunacak en çok aday (tek veritabanı sorgusu) */
const MAX_CANDIDATES = 40
const PROVINCES = TURKISH_PROVINCES.map((p) => p.name)

/**
 * AYNI OLAYIN DİĞER KAYNAKLARI (26 Ara 2026): son 48 saatin ham haberlerinden aynı olayı anlatanlar bulunur ve
 * haberimizde olmayan cümleleri döner (en yeni kaynak önce). Yapay zekâ çağrısı ve Firestore okuması yok; hata işi durdurmaz.
 */
export async function siblingFacts(i: { titles: string[]; text: string; rawId?: string | null; categoryId: string }): Promise<{ text: string; sources: string[] }> {
  const none = { text: '', sources: [] }
  if (!hasDatabaseUrl()) return none
  try {
    const w = await loadStoryWindow()
    const own = w.rows.find((r) => r.id === i.rawId)
    const titles = i.titles.map(titleStems).filter((t) => t.length >= 2)
    const strict = STRICT.test(i.categoryId)
    const found = w.rows
      .filter((r) => r.id !== i.rawId && (!own || r.at >= own.at - 12 * HOUR))
      .map((r) => {
        const best = titles.map((t) => w.index.score(t, r.stems)).sort((a, b) => b.sim - a.sim)[0]
        // başlıklar aynı olayı çok farklı yazar («iki kadına çarptı» / «Mardin'de korkunç olay»): başlık yalnız aday bulur, kararı metin verir
        const ok = !!best && (strict ? titles.some((t) => w.index.same(t, r.stems)) : best.sim >= 0.1)
        return { r, sim: ok ? best.sim : 0 }
      })
      .filter((x) => x.sim > 0)
      .sort((a, b) => b.sim - a.sim)
      .slice(0, MAX_CANDIDATES)
    if (!found.length) return none
    const [{ DrizzleCrawlerStore }, { rawArticleDisplay }, { leadThenBody }] = await Promise.all([
      import('@/services/crawler/store/drizzle'),
      import('@/services/crawler/editorial/prefill'),
      import('@/lib/ai/editorial/headlineNews'),
    ])
    const texts = await new DrizzleCrawlerStore().getRawArticlesTextByIds(found.map((x) => x.r.id))
    const seen = new Set<string>()
    const siblings: SiblingText[] = []
    for (const { r } of found.sort((a, b) => b.r.at - a.r.at)) {
      const raw = texts.get(r.id)
      if (!raw || seen.has(sourceRoot(r.source))) continue
      const d = rawArticleDisplay(raw)
      const text = leadThenBody(d.articleBodyText, d.description)
      if (!sameEvent(i.text, `${r.title}.\n${text}`, PROVINCES)) continue
      seen.add(sourceRoot(r.source))
      siblings.push({ source: r.source.split(' · ')[0]!, text })
      if (siblings.length >= 5) break
    }
    return mergeSiblings(i.text, siblings)
  } catch (e) {
    console.warn('[seslendirme] diğer kaynaklar okunamadı:', e instanceof Error ? e.message.slice(0, 120) : 'hata')
    return none
  }
}
