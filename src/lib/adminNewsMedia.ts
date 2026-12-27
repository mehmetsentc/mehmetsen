export interface EditorAdditionalImage {
  url: string
  caption?: string
  alt?: string
  filename?: string
}

export interface EditorMediaItem {
  type: 'image' | 'video'
  url: string
  thumbnailUrl: string | null
  caption: string | null
  alt?: string | null
  order: number
}

export function sanitizeAdditionalImages(
  images?: EditorAdditionalImage[]
): EditorAdditionalImage[] {
  if (!Array.isArray(images)) return []
  return images
    .filter((img) => img?.url?.trim())
    .map((img) => ({
      url: img.url.trim(),
      caption: img.caption?.trim() ?? '',
      alt: img.alt?.trim() ?? '',
      filename: img.filename?.trim() ?? '',
    }))
}

/** Haberde en çok bu kadar video (reel motoru da en çok 4 video dosyası kullanır). */
export const MAX_NEWS_VIDEOS = 4

/** Boşları atar, aynı adresi (sorgu dizesi farklı olsa da) bir kez alır, en çok MAX_NEWS_VIDEOS. */
export function uniqueVideoUrls(urls: ReadonlyArray<string | null | undefined>): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const raw of urls) {
    const u = typeof raw === 'string' ? raw.trim() : ''
    if (!u) continue
    const key = u.split('?')[0]!
    if (seen.has(key)) continue
    seen.add(key)
    out.push(u)
    if (out.length >= MAX_NEWS_VIDEOS) break
  }
  return out
}

/** Admin editöründen gelen medyayı Firestore mediaItems şemasına çevirir. */
export function buildEditorMediaItems(input: {
  thumbnail?: string
  thumbnailCaption?: string
  thumbnailAlt?: string
  videoUrl?: string
  /** ÇOKLU VİDEO (27 Ara 2026): sıralı video adresleri; verilirse `videoUrl` yerine geçer (ilk = ana video). */
  videoUrls?: string[]
  videoAlt?: string
  additionalImages?: EditorAdditionalImage[]
}): EditorMediaItem[] {
  const items: EditorMediaItem[] = []
  const thumb = input.thumbnail?.trim() ?? ''
  const videos = uniqueVideoUrls(input.videoUrls ?? (input.videoUrl ? [input.videoUrl] : []))
  const thumbCaption = input.thumbnailCaption?.trim() ?? ''
  const thumbAlt = input.thumbnailAlt?.trim() || thumbCaption
  let order = 0

  for (const [i, video] of videos.entries()) {
    items.push({
      type: 'video',
      url: video,
      thumbnailUrl: i === 0 && thumb ? thumb : null,
      caption: input.videoAlt?.trim() || null,
      alt: input.videoAlt?.trim() || null,
      order: order++,
    })
  }

  if (thumb) {
    items.push({
      type: 'image',
      url: thumb,
      thumbnailUrl: thumb,
      caption: thumbCaption || null,
      alt: thumbAlt || null,
      order: order++,
    })
  }

  for (const img of sanitizeAdditionalImages(input.additionalImages)) {
    if (img.url === thumb) continue
    const caption = img.caption || null
    items.push({
      type: 'image',
      url: img.url,
      thumbnailUrl: img.url,
      caption,
      alt: img.alt?.trim() || caption,
      order: order++,
    })
  }

  return items
}
