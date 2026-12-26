/** TOPLU HABER paylaşım süreleri (saf; istemci + sunucu). Üretimde süre sınırı yoktur; sınır platformlarındır. */
import { SHARE_LIMITS, SHARE_PLATFORM_NAME, type ShareFormat, type SharePlatform } from '@/lib/listStudio/listModel'

/** Uzun bülten bu platformda bu biçimde paylaşılamıyorsa nedeni (null = uygun). */
export function digestShareProblem(platform: SharePlatform, format: ShareFormat, seconds: number): string | null {
  const max = format === 'video_story' ? SHARE_LIMITS[platform].storyMaxSec : SHARE_LIMITS[platform].reelMaxSec
  if (max === null) return `${SHARE_PLATFORM_NAME[platform]} video hikâyesi desteklemez`
  return seconds > max ? `${SHARE_PLATFORM_NAME[platform]} ${format === 'video_story' ? 'hikâyesi' : 'Reels videosu'} en çok ${max} saniye olabilir; bu video ${Math.ceil(seconds)} saniye.` : null
}
