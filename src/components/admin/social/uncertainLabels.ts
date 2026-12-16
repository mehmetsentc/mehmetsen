/**
 * «Belirsiz Yayınlar» ekranının metinleri. Tür listesi sunucununkiyle aynıdır: yeni bir platform ya da
 * biçim eklenirse derleme burada hata verir. Bilinmeyen değer ekranı çökertmez, olduğu gibi yazılır.
 */
import type { AutomationFormat } from '@/lib/social/accounts/capabilities'
import type { SocialAccountPlatform } from '@/lib/social/accounts/types'

const PLATFORM: Record<SocialAccountPlatform, string> = { facebook: 'Facebook', instagram: 'Instagram', threads: 'Threads', youtube: 'YouTube', tiktok: 'TikTok' }
const FORMAT: Record<AutomationFormat, string> = { post: 'Gönderi', story: 'Hikâye', reel: 'Reels', video_story: 'Video hikâye' }

export const platformLabel = (p: string): string => (PLATFORM as Record<string, string>)[p] ?? p
export const formatLabel = (f: string): string => (FORMAT as Record<string, string>)[f] ?? f
