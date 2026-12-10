/**
 * OLAYIN GELİŞMELERİ — yayın anında eski habere yeni gelişmenin bağlantısını yazar.
 *
 * Gelişme haberi (`followUpOf` dolu) yayımlanınca her önceki habere `storyDevelopments`
 * listesine bu haber eklenir ve o haberin sayfa önbelleği bırakılır; böylece eski haberi
 * okuyan da «Yeni gelişme» bağlantısını görür. Hata yayını asla bozmaz.
 * Maliyet: önceki haber başına bir okuma + bir yazma (en fazla 3 haber).
 */
import type { Firestore } from 'firebase-admin/firestore'
import { Collections } from '@/lib/firebase/admin'
import { mergeStoryLinks, parseStoryLinks, storyLinkForStore } from '@/lib/news/storyLinks'
import { revalidatePublishedNews } from '@/lib/revalidateHome'
import { ROUTES } from '@/constants/routes'

const MAX_TARGETS = 3

function toMs(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string') {
    const t = Date.parse(raw)
    return Number.isFinite(t) ? t : null
  }
  const o = raw as { toMillis?: () => number } | null
  return o && typeof o.toMillis === 'function' ? o.toMillis() : null
}

export async function linkStoryDevelopments(
  db: Firestore,
  newsId: string,
  doc: Record<string, unknown>,
): Promise<number> {
  try {
    const ids = Array.isArray(doc.followUpOf)
      ? [...new Set(doc.followUpOf.filter((x): x is string => typeof x === 'string' && !!x.trim() && x !== newsId))].slice(0, MAX_TARGETS)
      : []
    const title = typeof doc.title === 'string' ? doc.title.trim() : ''
    if (ids.length === 0 || !title) return 0
    const link = {
      id: newsId,
      title: title.slice(0, 200),
      slug: typeof doc.slug === 'string' && doc.slug.trim() ? doc.slug.trim() : null,
      publishedAt: toMs(doc.publishedAt) ?? Date.now(),
    }
    let linked = 0
    for (const id of ids) {
      const ref = db.collection(Collections.NEWS).doc(id)
      const slug = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref)
        if (!snap.exists) return null
        const data = snap.data() as Record<string, unknown>
        const next = mergeStoryLinks(parseStoryLinks(data.storyDevelopments), [link])
        tx.update(ref, { storyDevelopments: next.map(storyLinkForStore) })
        return typeof data.slug === 'string' ? data.slug : ''
      })
      if (slug === null) continue
      linked++
      // eski haber sayfası «Yeni gelişme» bağlantısıyla yeniden üretilsin
      if (slug) {
        revalidatePublishedNews(slug)
        try {
          const { revalidatePath } = await import('next/cache')
          revalidatePath(ROUTES.NEWS_DETAIL(slug))
        } catch {
          /* istek dışı (işçi) çağrıda sayfa kendi süresiyle yenilenir */
        }
      }
    }
    if (linked) console.log(`[story] ${newsId} gelişmesi ${linked} önceki habere bağlandı`)
    return linked
  } catch (err) {
    console.warn('[story] gelişme bağlantısı yazılamadı:', err instanceof Error ? err.message.slice(0, 160) : err)
    return 0
  }
}

/**
 * Editör bir önceki haberi listeden çıkarınca (10 Ara): o haberdeki «yeni gelişme» bağlantısı
 * silinir. Hata kaydı asla bozmaz. Maliyet: haber başına bir okuma + bir yazma (en fazla 5).
 */
export async function unlinkStoryDevelopments(db: Firestore, newsId: string, fromIds: string[]): Promise<number> {
  let n = 0
  for (const id of [...new Set(fromIds)].filter((x) => x && x !== newsId).slice(0, 5)) {
    try {
      const ref = db.collection(Collections.NEWS).doc(id)
      const slug = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref)
        if (!snap.exists) return null
        const data = snap.data() as Record<string, unknown>
        const cur = parseStoryLinks(data.storyDevelopments)
        if (!cur.some((l) => l.id === newsId)) return null
        tx.update(ref, { storyDevelopments: cur.filter((l) => l.id !== newsId).map(storyLinkForStore) })
        return typeof data.slug === 'string' ? data.slug : ''
      })
      if (slug === null) continue
      n++
      if (slug) revalidatePublishedNews(slug)
    } catch (err) {
      console.warn('[story] bağlantı kaldırılamadı:', err instanceof Error ? err.message.slice(0, 160) : err)
    }
  }
  return n
}
