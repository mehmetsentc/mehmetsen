import { formatWord, type ShareStatus } from '@/lib/social/shareStatus'

/**
 * Haberler satırı etiketi için paylaşılan biçimler, sabit sırayla ve tekrarsız: «Reels · Gönderi · Hikâye».
 * Biçimi bilinmeyen eski kayıtlar sayılır ama etikete eklenmez.
 */
export function sharedFormatsLabel(s: ShareStatus): string {
  const order = ['reel', 'post', 'story', 'video_story']
  const seen = new Set(s.shared.map((e) => e.format))
  return order.filter((f) => seen.has(f)).map(formatWord).join(' · ')
}
