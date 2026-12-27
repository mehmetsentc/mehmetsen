/**
 * HABER LİSTESİ — satırdaki görsel önizlemesi ve hızlı görsel düzenleme (saf modül; istemci + test).
 *
 * Haberin görselleri üç yerde durur: kapak (`coverImageUrl` + `imageCaption`), ek görseller
 * (`additionalImages`) ve `mediaItems` içindeki resimler (taranan haberlerde yalnız burada olabilir).
 * Liste sırası: kapak → ek görseller → yalnız mediaItems'ta olanlar. Aynı adres bir kez.
 *
 * Kayıt, düzenleyicinin kullandığı `PUT /api/admin/news/{id}` ile yapılır: ilk görsel kapak,
 * kalanlar ek görsel; haberin videosu korunur (gönderilmezse mediaItems'tan düşerdi).
 * `imageAlt` gönderilmez — o alan dağıtım alanlarını (sosyal başlık vb.) yeniden hesaplatır.
 */
import type { Post } from '@/types/post'

export type NewsImage = { url: string; caption: string; alt: string; filename: string }

export const MAX_NEWS_IMAGES = 30

type ImagePost = Pick<Post, 'coverImageUrl' | 'mediaItems'> & {
  imageCaption?: string | null
  imageAlt?: string | null
  additionalImages?: Array<{ url: string; caption?: string; alt?: string; filename?: string }>
}

const clean = (u: unknown) => (typeof u === 'string' ? u.trim() : '')

export function newsImagesOf(post: ImagePost): NewsImage[] {
  const out: NewsImage[] = []
  const seen = new Set<string>()
  const push = (img: NewsImage) => {
    if (!img.url || seen.has(img.url) || out.length >= MAX_NEWS_IMAGES) return
    seen.add(img.url)
    out.push(img)
  }
  const cover = clean(post.coverImageUrl)
  if (cover) push({ url: cover, caption: clean(post.imageCaption), alt: clean(post.imageAlt), filename: '' })
  for (const a of post.additionalImages ?? []) push({ url: clean(a?.url), caption: clean(a?.caption), alt: clean(a?.alt), filename: clean(a?.filename) })
  const media = [...(post.mediaItems ?? [])].filter((m) => m?.type === 'image').sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  for (const m of media) push({ url: clean(m.url), caption: clean(m.caption), alt: clean(m.alt), filename: '' })
  return out
}

/** Haberdeki video (görsel düzenlemede korunur). */
export function newsVideoUrlOf(post: Pick<Post, 'mediaItems'>): string {
  return clean(post.mediaItems?.find((m) => m?.type === 'video')?.url)
}

export function isHttpImageUrl(u: string): boolean {
  return /^https:\/\/[^\s]{4,2000}$/i.test(u.trim())
}

/** Son görsel silinemez (kapaksız haber paylaşım / kart üretiminde sorun çıkarır) — değiştirilir. */
export function canRemoveImage(list: NewsImage[]): boolean {
  return list.length > 1
}

export function removeImage(list: NewsImage[], i: number): NewsImage[] {
  if (!canRemoveImage(list) || i < 0 || i >= list.length) return list
  return list.filter((_, k) => k !== i)
}

export function replaceImage(list: NewsImage[], i: number, url: string): NewsImage[] {
  const u = url.trim()
  if (!u || i < 0 || i >= list.length || list.some((x, k) => k !== i && x.url === u)) return list
  return list.map((x, k) => (k === i ? { url: u, caption: '', alt: '', filename: '' } : x))
}

export function addImages(list: NewsImage[], urls: string[]): NewsImage[] {
  const out = [...list]
  for (const raw of urls) {
    const u = raw.trim()
    if (!u || out.some((x) => x.url === u) || out.length >= MAX_NEWS_IMAGES) continue
    out.push({ url: u, caption: '', alt: '', filename: '' })
  }
  return out
}

/** Görseli bir adım öne / arkaya taşır (0. sıra kapak). */
export function moveImage(list: NewsImage[], i: number, dir: -1 | 1): NewsImage[] {
  const j = i + dir
  if (i < 0 || i >= list.length || j < 0 || j >= list.length) return list
  const out = [...list]
  ;[out[i], out[j]] = [out[j]!, out[i]!]
  return out
}

export function makeCover(list: NewsImage[], i: number): NewsImage[] {
  if (i <= 0 || i >= list.length) return list
  return [list[i]!, ...list.filter((_, k) => k !== i)]
}

export const sameImageList = (a: NewsImage[], b: NewsImage[]) => a.length === b.length && a.every((x, i) => x.url === b[i]!.url)

export type NewsImagesPayload = {
  thumbnail: string
  imageCaption: string
  additionalImages: Array<{ url: string; caption: string; alt: string; filename: string }>
  videoUrl?: string
}

export function imagesPayload(list: NewsImage[], videoUrl: string): NewsImagesPayload {
  if (!list.length) throw new Error('En az bir görsel gerekli')
  const [cover, ...rest] = list
  return {
    thumbnail: cover!.url,
    imageCaption: cover!.caption,
    additionalImages: rest.map((x) => ({ url: x.url, caption: x.caption, alt: x.alt, filename: x.filename })),
    ...(videoUrl ? { videoUrl } : {}),
  }
}

/** Kayıttan sonra listedeki satırı güncellemek için (sunucunun yazdığıyla aynı biçim). */
export function postPatchFromImages(list: NewsImage[], videoUrls: string | string[], prevMedia: Post['mediaItems']): Partial<Post> & { additionalImages: NewsImagesPayload['additionalImages']; imageCaption: string } {
  // ÇOKLU VİDEO: önceki kayıttaki video öğeleri, verilen adres sırasıyla korunur
  const urls = (Array.isArray(videoUrls) ? videoUrls : [videoUrls]).filter(Boolean)
  const p = imagesPayload(list, urls[0] ?? '')
  const prevVideos = (prevMedia ?? []).filter((m) => m.type === 'video')
  const videos = urls.map((u) => prevVideos.find((m) => m.url === u) ?? { type: 'video' as const, url: u, thumbnailUrl: null, caption: null, order: 0 })
  let order = 0
  return {
    coverImageUrl: p.thumbnail,
    imageCaption: p.imageCaption,
    additionalImages: p.additionalImages,
    mediaItems: [
      ...videos.map((v) => ({ ...v, order: order++ })),
      ...list.map((x) => ({ type: 'image' as const, url: x.url, thumbnailUrl: x.url, caption: x.caption || null, alt: x.alt || x.caption || null, order: order++ })),
    ],
  }
}
