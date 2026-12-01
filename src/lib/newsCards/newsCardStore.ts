/**
 * Haber kart şablonları — sunucu tarafı: haberi okur, kartları çizer, Storage'a koyar.
 * Aynı şablon + içerik + boyut + imza aynı anahtarı üretir; hazır kartlar yeniden çizilmez.
 */
import { createHash } from 'node:crypto'
import { getAdminFirestore, getAdminStorage } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { getCategoryLabel } from '@/lib/newsMapper'
import { classifySensitivity } from '@/lib/social/sensitiveNews'
import { socialLocationFromDoc } from '@/lib/social/socialSeo'
import { applyCardEdits, buildCardContent, contentProblem, suggestCardTemplate, type CardSignature, type NewsCardContent, type NewsCardInput, type NewsCardTemplate } from './newsCardModel'
import type { CardAspect } from './newsCardRender'

const BUCKET = process.env.FIREBASE_STORAGE_BUCKET ?? `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`
const publicUrl = (name: string) => `https://storage.googleapis.com/${BUCKET}/${name}`
const str = (v: unknown) => (typeof v === 'string' ? v : '')

export type NewsForCards = { doc: Record<string, unknown>; input: NewsCardInput; categoryId: string; sensitive: boolean; status: string }

export async function loadNewsForCards(newsId: string): Promise<NewsForCards | null> {
  const snap = await getAdminFirestore().collection(Collections.NEWS).doc(newsId).get()
  if (!snap.exists) return null
  const d = snap.data() as Record<string, unknown>
  const categoryId = str(d.categoryId) || 'gundem'
  const loc = socialLocationFromDoc(d)
  const ts = d.publishedAt as { toMillis?: () => number } | number | string | undefined
  const publishedAt = typeof ts === 'number' ? ts : typeof ts === 'string' ? Date.parse(ts) || null : ts?.toMillis?.() ?? null
  const input: NewsCardInput = {
    title: str(d.title),
    summary: str(d.spot) || str(d.summary),
    body: str(d.content) || str(d.description),
    categoryLabel: getCategoryLabel(categoryId),
    cityName: loc.label,
    source: str(d.sourceName) || str(d.source) || null,
    imageUrl: str(d.imageUrl) || str(d.image) || null,
    publishedAt,
  }
  const sensitive = classifySensitivity({ title: input.title, summary: input.summary, body: input.body }).level >= 2
  return { doc: d, input, categoryId, sensitive, status: str(d.status) }
}

export function cardsFor(n: NewsForCards, template: NewsCardTemplate | null, edits?: unknown): { template: NewsCardTemplate; suggested: NewsCardTemplate; content: NewsCardContent; problem: string | null } {
  const suggested = suggestCardTemplate({ ...n.input, categoryId: n.categoryId, sensitive: n.sensitive })
  const t = template ?? suggested
  const content = applyCardEdits(buildCardContent(t, n.input), edits)
  return { template: t, suggested, content, problem: contentProblem(t, content) }
}

export function cardsKeyOf(t: NewsCardTemplate, c: NewsCardContent, aspect: CardAspect, sig: CardSignature): string {
  return createHash('sha1').update(JSON.stringify({ v: 1, t, c, aspect, sig })).digest('hex').slice(0, 20)
}

const nameOf = (newsId: string, key: string, i: number) => `news-cards/${newsId}/${key}-${i}.jpg`

/** Kartları çizer ve yükler; aynı anahtarla hazırsa yeniden çizmez. */
export async function renderNewsCardsAndStore(newsId: string, t: NewsCardTemplate, c: NewsCardContent, aspect: CardAspect, sig: CardSignature): Promise<{ key: string; urls: string[]; reused: boolean }> {
  const key = cardsKeyOf(t, c, aspect, sig)
  const bucket = getAdminStorage().bucket(BUCKET)
  const [files] = await bucket.getFiles({ prefix: `news-cards/${newsId}/${key}-` }).catch(() => [[]] as [never[]])
  if (files.length) {
    const names = files.map((f) => f.name).sort((a, b) => Number(a.match(/-(\d+)\.jpg$/)?.[1] ?? 0) - Number(b.match(/-(\d+)\.jpg$/)?.[1] ?? 0))
    return { key, urls: names.map(publicUrl), reused: true }
  }
  const { renderNewsCards } = await import('./newsCardRender')
  const bufs = await renderNewsCards(t, c, { aspect, signature: sig })
  const urls: string[] = []
  for (let i = 0; i < bufs.length; i++) {
    const f = bucket.file(nameOf(newsId, key, i))
    await f.save(bufs[i]!, { resumable: false, metadata: { contentType: 'image/jpeg', cacheControl: 'public, max-age=604800' } })
    await f.makePublic().catch(() => undefined)
    urls.push(publicUrl(nameOf(newsId, key, i)))
  }
  return { key, urls, reused: false }
}

/** Paylaşımdan önce: bu anahtarın kartları gerçekten var mı? */
export async function storedCards(newsId: string, key: string): Promise<string[]> {
  if (!/^[a-f0-9]{20}$/.test(key)) return []
  const [files] = await getAdminStorage().bucket(BUCKET).getFiles({ prefix: `news-cards/${newsId}/${key}-` }).catch(() => [[]] as [never[]])
  return files
    .map((f) => f.name)
    .sort((a, b) => Number(a.match(/-(\d+)\.jpg$/)?.[1] ?? 0) - Number(b.match(/-(\d+)\.jpg$/)?.[1] ?? 0))
    .map(publicUrl)
}
