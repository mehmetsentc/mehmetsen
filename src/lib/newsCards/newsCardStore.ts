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
import { CARD_VERSION, NEWS_CARD_TEMPLATES, applyCardEdits, buildCardContent, contentProblem, isCardAspect, isNewsCardTemplate, suggestCardTemplate, type CardSignature, type NewsCardContent, type NewsCardInput, type NewsCardTemplate } from './newsCardModel'
import { cardTemplateFit, isSeriousForCards, safeCardTemplate, type CardFitInput } from './newsCardFit'
import type { CardAspect } from './newsCardDraw'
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
    imageUrl: newsOwnImages(d)[0] ?? null,
    publishedAt,
  }
  const sensitivityLevel = classifySensitivity({ title: input.title, summary: input.summary, body: input.body }).level
  return { doc: d, input, categoryId, sensitive: sensitivityLevel >= 2, sensitivityLevel, status: str(d.status) }
}

/** Haberin kendi görselleri: kart görseli yalnız bunlardan biriyle değiştirilebilir. */
export function newsOwnImages(d: Record<string, unknown>): string[] {
  const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
  const url = (x: unknown) => (x && typeof x === 'object' ? (x as { url?: unknown }).url : x)
  // yayındaki haberin kapağı coverImageUrl alanındadır; ilk sıradaki kartın varsayılan görselidir
  const all = [d.imageUrl, d.image, d.coverImageUrl, d.thumbnail, ...arr(d.images), ...arr(d.additionalImages).map(url)]
  return [...new Set(all.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim()))]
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
  return createHash('sha1').update(JSON.stringify({ v: CARD_VERSION, t, c, aspect, sig, ...(sig.mode === 'nahaber' && isPublicSiteClosed() ? { hesap: 1 } : {}) })).digest('hex').slice(0, 20)
}

const nameOf = (newsId: string, key: string, i: number) => `news-cards/${newsId}/${key}-${i}.jpg`

/** Dosyanın kendisinden ölçülen bilgiler; Storage nesnesinin özel alanlarında durur (veritabanı değişmez). */
export type CardMeta = { template: NewsCardTemplate; aspect: CardAspect; version: number; width: number; height: number; bytes: number[]; /** Karelerin sha256 özeti, sırayla */ digest: string; /** Alana sığmayıp kesilen yazı */ cut: string[] }
export type StoredCardSet = { urls: string[]; meta: CardMeta | null }

type FileLike = { name: string; metadata?: { metadata?: Record<string, unknown> | null; size?: string | number } }
const frameOf = (name: string) => Number(name.match(/-(\d+)\.jpg$/)?.[1] ?? 0)

/** Eski dosyalarda bu alanlar yoktur: null döner, kart yeniden hazırlanır. */
export function cardMetaOf(files: FileLike[]): CardMeta | null {
  const all = files.map((f) => f.metadata?.metadata ?? {})
  const m = all[0]
  if (!m || !isNewsCardTemplate(m.cardTemplate) || !isCardAspect(m.cardAspect) || all.some((x) => !x.cardDigest)) return null
  let cut: unknown = []
  try {
    cut = JSON.parse(String(m.cardCut ?? '[]'))
  } catch {
    // okunamayan alan uyarı sayılmaz
  }
  return {
    template: m.cardTemplate,
    aspect: m.cardAspect,
    version: Number(m.cardVersion) || 0,
    width: Number(m.cardWidth) || 0,
    height: Number(m.cardHeight) || 0,
    bytes: files.map((f) => Number(f.metadata?.size) || 0),
    digest: setDigest(all.map((x) => String(x.cardDigest))),
    cut: Array.isArray(cut) ? cut.filter((x): x is string => typeof x === 'string') : [],
  }
}
const setDigest = (each: string[]) => (each.length === 1 ? each[0]! : createHash('sha256').update(each.join('')).digest('hex'))

/** Bu anahtarın hazır kartları ve ölçülmüş bilgileri; yoksa boş liste. */
export async function storedCardSet(newsId: string, key: string): Promise<StoredCardSet> {
  if (!/^[a-f0-9]{20}$/.test(key)) return { urls: [], meta: null }
  const [found] = await getAdminStorage().bucket(BUCKET).getFiles({ prefix: `news-cards/${newsId}/${key}-` }).catch(() => [[]] as [never[]])
  const files = [...(found as unknown as FileLike[])].sort((a, b) => frameOf(a.name) - frameOf(b.name))
  return { urls: files.map((f) => publicUrl(f.name)), meta: files.length ? cardMetaOf(files) : null }
}

export type RenderedSet = { key: string; urls: string[]; reused: boolean; meta: CardMeta; /** Haberin görseli indirilemedi; kart görselsiz çizildi */ photoMissing: boolean }

/** Kartları çizer ve yükler; aynı anahtarla hazırsa yeniden çizmez. */
export async function renderNewsCardsAndStore(newsId: string, t: NewsCardTemplate, c: NewsCardContent, aspect: CardAspect, sig: CardSignature): Promise<RenderedSet> {
  const wanted = cardsKeyOf(t, c, aspect, sig)
  const ready = await storedCardSet(newsId, wanted)
  if (ready.urls.length && ready.meta) return { key: wanted, urls: ready.urls, reused: true, meta: ready.meta, photoMissing: false }
  const { renderNewsCardSet } = await import('./newsCardRender')
  const { cards, photoMissing } = await renderNewsCardSet(t, c, { aspect, signature: sig })
  // Görselsiz çizim, görselli kartın anahtarıyla saklanmaz: bir anlık indirme hatası kalıcı olmasın
  const key = photoMissing ? cardsKeyOf(t, { ...c, imageUrl: null }, aspect, sig) : wanted
  const bucket = getAdminStorage().bucket(BUCKET)
  const cut = [...new Set(cards.flatMap((x) => x.boxes.filter((b) => b.cut).map((b) => b.text)))].slice(0, 4)
  const each = cards.map((x) => createHash('sha256').update(x.jpeg).digest('hex'))
  const { width, height } = cards[0]!
  const urls: string[] = []
  for (let i = 0; i < cards.length; i++) {
    const f = bucket.file(nameOf(newsId, key, i))
    const metadata = { ...(sig.mode === 'nahaber' ? accountMarkMeta('kart') : {}), cardTemplate: t, cardAspect: aspect, cardVersion: String(CARD_VERSION), cardWidth: String(width), cardHeight: String(height), cardDigest: each[i]!, cardCut: JSON.stringify(cut) }
    await f.save(cards[i]!.jpeg, { resumable: false, metadata: { contentType: 'image/jpeg', cacheControl: 'public, max-age=604800', metadata } })
    await f.makePublic().catch(() => undefined)
    urls.push(publicUrl(nameOf(newsId, key, i)))
  }
  return { key, urls, reused: false, photoMissing, meta: { template: t, aspect, version: CARD_VERSION, width, height, bytes: cards.map((x) => x.jpeg.length), digest: setDigest(each), cut } }
}
