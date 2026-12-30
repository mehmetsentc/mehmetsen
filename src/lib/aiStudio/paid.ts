/** Ücretli üretimin saf kuralları: iş kaç ücretli çağrı yapar, hangi türde? Ekran ve sunucu aynı hesabı kullanır. */
import type { MediaKind } from '@/lib/apiCenter/media'
import { IMAGE_SIZES, type AiJobInput, type AiJobType } from './model'
import { canvasOf, CLIP_SECONDS, clipsFor, partFrames, planParts } from './parts'

/** İşin ücretli servise bırakılabilen adımı. Seslendirme ve kurgu her zaman kendi ücretsiz yolundadır. */
export function paidKind(type: AiJobType, input: Pick<AiJobInput, 'musicKind'>): Extract<MediaKind, 'image' | 'video' | 'music' | 'sfx'> | null {
  if (type === 'image' || type === 'uzun' || type === 'sunum' || type === 'skec') return 'image'
  if (type === 'video' || type === 'film') return 'video'
  return type === 'muzik' ? (input.musicKind === 'efekt' ? 'sfx' : 'music') : null
}

export type PaidCall = { times: number; prompt: string; width: number; height: number; seconds: number; image: boolean; lyrics?: string }

/** Plan çıkmadan çağrı sayısı bilinmez; o zaman boş döner ve tutar gösterilmez. */
export function paidCalls(type: AiJobType, i: AiJobInput): PaidCall[] {
  const call = (x: Partial<PaidCall> & Pick<PaidCall, 'prompt'>): PaidCall => ({ times: 1, width: 0, height: 0, seconds: 0, image: false, ...x })
  if (type === 'image') {
    const { width, height } = IMAGE_SIZES[i.size ?? 'dikey']
    return [call({ prompt: i.text, times: i.count ?? 1, width, height })]
  }
  if (type === 'muzik') return [call({ prompt: i.text, seconds: i.duration ?? 60, lyrics: i.lyrics?.trim() || undefined })]
  const [width, height] = i.videoSize === 'yatay' ? [1280, 720] : [720, 1280]
  if (type === 'video') return [call({ prompt: i.text, width, height, seconds: CLIP_SECONDS, image: !!i.imagePath })]
  const parts = planParts(type, i)
  if (type === 'film') {
    const { w, h } = canvasOf(type, i)
    // Okuma süresi üretimden önce kestirilir; her sahneye bir klip pay bırakılır, artan tutar harcanmaz.
    return parts.flatMap((p) => {
      const n = clipsFor(partFrames(p.text.length / 12, p.gap)) + (p.text ? 1 : 0)
      const base = { prompt: p.clip!.prompt, width: w, height: h, seconds: CLIP_SECONDS }
      return [call({ ...base, image: !!i.imagePath }), ...(n > 1 ? [call({ ...base, times: n - 1, image: true })] : [])]
    })
  }
  const seen = new Set<string>()
  const pictures = parts.flatMap((p) => (p.image && p.image.photo === null && !seen.has(p.image.key) && seen.add(p.image.key) ? [call({ prompt: p.image.prompt, width: p.image.size[0], height: p.image.size[1] })] : []))
  return type === 'uzun' && pictures.length ? [...pictures, call({ prompt: i.longPlan?.title ?? '', width: 1280, height: 720 })] : pictures
}

// ── Uzun videonun toplam maliyeti ─────────────────────────────────────────
export type LongCostInput = {
  minutes: number
  /** AI görsel sayısı ve ücretli seçildiyse adedi */
  images: number
  imageUsd: number | null
  /** Onaylanacak AI video sahnesi (5 sn) ve modelin saniye fiyatı */
  scenes: number
  videoUsdPerSecond: number | null
}
export type LongCost = { imageUsd: number; videoUsd: number; totalUsd: number; fullVideoUsd: number | null }
/** `fullVideoUsd`: aynı sürenin tamamı AI videoyla üretilseydi. Karşılaştırma içindir; sistem bunu yapmaz. */
export function longVideoCost(i: LongCostInput): LongCost {
  const imageUsd = i.images * (i.imageUsd ?? 0)
  const videoUsd = i.scenes * CLIP_SECONDS * (i.videoUsdPerSecond ?? 0)
  return { imageUsd, videoUsd, totalUsd: imageUsd + videoUsd, fullVideoUsd: i.videoUsdPerSecond === null ? null : i.minutes * 60 * i.videoUsdPerSecond }
}
export const usdText = (n: number) => `${n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: n > 0 && n < 0.1 ? 4 : 2 })} $`
