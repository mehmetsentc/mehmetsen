/**
 * ŞABLON GALERİSİ (Aralık 2026) — «Reels oluştur»da açılan Canva tarzı şablon sayfasının verisi.
 * Saf modül (istemci + test). Kaynak: REEL_TEMPLATES (+ «Otomatik» ve «Kategori kartı»).
 * Sunucu (/api/admin/social/reels/share) aynı kimlikleri kabul eder: 'kart' | ReelTemplateId.
 */
import { REEL_TEMPLATES, defaultTemplateFor, templateHasVoice, type ReelTextStyle, type ReelTemplateId } from './reelTemplates'

export type GalleryId = 'auto' | 'kart' | ReelTemplateId
export type GalleryFilter = 'tumu' | 'onerilen' | 'seslendirmeli' | 'muzikli' | 'orijinal' | 'yazisiz'

export type GalleryItem = {
  id: GalleryId
  label: string
  description: string
  /** küçük resimde ekrandaki yazının görünümü */
  look: ReelTextStyle | 'kart' | 'auto'
  voice: boolean
  /** haberin kendi videosunun sesi kullanılır (video yoksa yedek şablona düşer) */
  original: boolean
  needsVideo: boolean
  tags: string[]
}

export const GALLERY_FILTERS: Array<{ id: GalleryFilter; label: string }> = [
  { id: 'tumu', label: 'Tümü' },
  { id: 'onerilen', label: 'Önerilen' },
  { id: 'seslendirmeli', label: 'Seslendirmeli' },
  { id: 'muzikli', label: 'Müzikli · seslendirmesiz' },
  { id: 'orijinal', label: 'Orijinal ses' },
  { id: 'yazisiz', label: 'Yazısız / temiz' },
]

export const GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'auto',
    label: 'Otomatik',
    description: 'AI medya editörü haberin video ve fotoğraflarına göre en uygun şablonu seçer.',
    look: 'auto',
    voice: true,
    original: false,
    needsVideo: false,
    tags: ['ai', 'otomatik', 'akıllı'],
  },
  ...REEL_TEMPLATES.map((t): GalleryItem => ({
    id: t.id,
    label: t.label,
    description: t.description,
    look: t.textStyle,
    voice: templateHasVoice(t),
    original: t.audioMode !== 'music_only' && t.audioMode !== 'voice_then_video',
    needsVideo: t.needsVideoAudio,
    tags: [t.textStyle, t.textStyle === 'scenes' || t.textStyle === 'captions' ? 'altyazılı altyazı' : '', t.audioMode === 'music_only' ? 'müzik' : '', t.id === 'sondakika' ? 'son dakika flaş' : '', t.id === 'spor' ? 'maç gol' : ''].filter(Boolean),
  })),
  {
    id: 'kart',
    label: 'Kategori Kartı',
    description: 'Kategori rengindeki kartta haber fotoğrafı ve başlık; spiker seslendirir. Az malzemeli haberler için.',
    look: 'kart',
    voice: true,
    original: false,
    needsVideo: false,
    tags: ['kart', 'kategori', 'fotoğraf'],
  },
]

/** Türkçe büyük/küçük harf ve şapka duyarsız karşılaştırma için sadeleştirme. */
export function foldTr(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .replace(/[âà]/g, 'a')
    .replace(/[îı]/g, 'i')
    .replace(/[ûü]/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .trim()
}

/** Bu haber için önerilen şablon — sunucudaki «Otomatik» kategori kuralıyla aynı (defaultTemplateFor). */
export function suggestedGalleryId(s: { videos: number; photos: number; sensitive?: boolean; breaking?: boolean; categoryId?: string | null }): GalleryId {
  return defaultTemplateFor(s).template
}

export function filterGallery(items: GalleryItem[], query: string, filter: GalleryFilter, suggested?: GalleryId | null): GalleryItem[] {
  const words = foldTr(query).split(/\s+/).filter(Boolean)
  return items.filter((it) => {
    if (filter === 'onerilen' && it.id !== suggested && it.id !== 'auto') return false
    if (filter === 'seslendirmeli' && !it.voice) return false
    if (filter === 'muzikli' && (it.voice || it.original)) return false
    if (filter === 'orijinal' && !it.original) return false
    if (filter === 'yazisiz' && it.look !== 'clean' && it.look !== 'intro') return false
    if (!words.length) return true
    const hay = foldTr([it.label, it.description, ...it.tags, it.voice ? 'seslendirmeli spiker' : 'seslendirmesiz sessiz', it.original ? 'orijinal ses video' : ''].join(' '))
    return words.every((w) => hay.includes(w))
  })
}
