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
import { NEWS_CARD_TEMPLATES, applyCardEdits, buildCardContent, contentProblem, suggestCardTemplate, type CardSignature, type NewsCardContent, type NewsCardInput, type NewsCardTemplate } from './newsCardModel'
import { cardTemplateFit, isSeriousForCards, safeCardTemplate, type CardFitInput } from './newsCardFit'
import type { CardAspect } from './newsCardRender'
import { isPublicSiteClosed } from '@/lib/siteMode'
import { accountMarkMeta } from '@/lib/social/accountMarkRules'

const BUCKET = process.env.FIREBASE_STORAGE_BUCKET ?? `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`
const publicUrl = (name: string) => `https://storage.googleapis.com/${BUCKET}/${name}`
const str = (v: unknown) => (typeof v === 'string' ? v : '')

export type NewsForCards = { doc: Record<string, unknown>; input: NewsCardInput; categoryId: string; sensitive: boolean; sensitivityLevel: number; status: string }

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
  const sensitivityLevel = classifySensitivity({ title: input.title, summary: input.summary, body: input.body }).level
  return { doc: d, input, categoryId, sensitive: sensitivityLevel >= 2, sensitivityLevel, status: str(d.status) }
}

/** Haberin kendi görselleri: kart görseli yalnız bunlardan biriyle değiştirilebilir. */
export function newsOwnImages(d: Record<string, unknown>): string[] {
  const list = Array.isArray(d.images) ? d.images : []
  return [d.imageUrl, d.image, ...list].filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim())
}

const fitInput = (n: NewsForCards): CardFitInput => ({ ...n.input, categoryId: n.categoryId, sensitivityLevel: n.sensitivityLevel })

/** Şablon başına uygunluk: kapalı şablonun editöre gösterilecek nedeni (uygunsa null). */
export function cardTemplateBlocks(n: NewsForCards): Record<NewsCardTemplate, string | null> {
  const input = fitInput(n)
  return Object.fromEntries(NEWS_CARD_TEMPLATES.map((t) => {
    const f = cardTemplateFit(t, input)
    return [t, f.ok ? null : f.reason]
  })) as Record<NewsCardTemplate, string | null>
}

/** Hassas haber: kart paylaşılmadan önce bir editörün gözden geçirmesi istenir (paylaşımı engellemez). */
export const cardsNeedReview = (n: NewsForCards) => isSeriousForCards(fitInput(n))

/**
 * `blocked`: istenen şablon bu habere uygun değilse nedeni. O durumda içerik güvenli varsayılanla
 * (önerilen; o da uygun değilse Manşet) hazırlanır; uygunsuz şablon hiçbir yoldan çizilmez.
 */
export function cardsFor(n: NewsForCards, template: NewsCardTemplate | null, edits?: unknown): { template: NewsCardTemplate; suggested: NewsCardTemplate; content: NewsCardContent; problem: string | null; blocked: { template: NewsCardTemplate; reason: string } | null } {
  const input = fitInput(n)
  const suggested = safeCardTemplate(suggestCardTemplate({ ...n.input, categoryId: n.categoryId, sensitive: n.sensitive }), input)
  const fit = template ? cardTemplateFit(template, input) : null
  const blocked = template && fit && !fit.ok ? { template, reason: fit.reason } : null
  const t = blocked ? suggested : template ?? suggested
  const content = applyCardEdits(buildCardContent(t, n.input), blocked ? undefined : edits, { allowedImages: newsOwnImages(n.doc) })
  return { template: t, suggested, content, problem: contentProblem(t, content), blocked }
}

export function cardsKeyOf(t: NewsCardTemplate, c: NewsCardContent, aspect: CardAspect, sig: CardSignature): string {
  return createHash('sha1').update(JSON.stringify({ v: 1, t, c, aspect, sig, ...(sig.mode === 'nahaber' && isPublicSiteClosed() ? { hesap: 1 } : {}) })).digest('hex').slice(0, 20)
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
    await f.save(bufs[i]!, { resumable: false, metadata: { contentType: 'image/jpeg', cacheControl: 'public, max-age=604800', ...(sig.mode === 'nahaber' ? { metadata: accountMarkMeta('kart') } : {}) } })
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
