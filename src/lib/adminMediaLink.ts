/**
 * Düzenle penceresi: yapıştırılan bağlantıyı görsele / videoya çevirir (saf mantık; ağ işleri dışarıdan verilir).
 */
import { isDirectImageUrl, isLikelyVideoUrl } from '@/lib/adminMediaUrlDetect'

export type MediaLinkImage = { url: string; caption?: string; alt?: string; filename?: string }
export type ResolvedMediaLink = { type: 'image' | 'video'; url: string; thumbnailUrl?: string | null; fromPage?: boolean }
export type MediaLinkPatch = { thumbnail?: string; additionalImages?: MediaLinkImage[]; videoUrl?: string }

export interface MediaLinkDeps {
  /** Dosyayı kendi depomuza kopyalar; kaynak site engellerse hata fırlatır. */
  importMedia: (url: string) => Promise<{ url: string; type: 'image' | 'video' }>
  scrapeVideo: (url: string) => Promise<{ playUrl: string; thumbnailUrl: string | null; source: string }>
  /** Adres tarayıcıda görsel olarak açılıyor mu? */
  loadsAsImage: (url: string) => Promise<boolean>
}

export async function resolveMediaLink(raw: string, deps: MediaLinkDeps): Promise<ResolvedMediaLink> {
  const url = raw.trim()
  if (!isLikelyVideoUrl(url) && (isDirectImageUrl(url) || (await deps.loadsAsImage(url)))) {
    try {
      return await deps.importMedia(url)
    } catch (err) {
      // Kaynak site sunucudan indirmeyi engelliyor olabilir: görsel açılıyorsa bağlantısı kullanılır.
      if (/^https:\/\//i.test(url) && (await deps.loadsAsImage(url))) return { type: 'image', url }
      throw err
    }
  }
  try {
    const v = await deps.scrapeVideo(url)
    return { type: 'video', url: v.playUrl, thumbnailUrl: v.thumbnailUrl, fromPage: v.source === 'page' }
  } catch (videoErr) {
    try {
      return await deps.importMedia(url)
    } catch {
      throw videoErr
    }
  }
}

/** Yalnız değişen alanlar: kapak yoksa görsel kapak olur, varsa ek görsellere eklenir. */
export function mediaLinkPatch(
  current: { thumbnail: string; additionalImages: MediaLinkImage[] },
  link: ResolvedMediaLink
): MediaLinkPatch {
  if (link.type === 'video') {
    return { videoUrl: link.url, ...(link.thumbnailUrl && !current.thumbnail ? { thumbnail: link.thumbnailUrl } : {}) }
  }
  if (!current.thumbnail) return { thumbnail: link.url }
  if (current.thumbnail === link.url || current.additionalImages.some((x) => x.url === link.url)) return {}
  return { additionalImages: [...current.additionalImages, { url: link.url, caption: '' }] }
}
