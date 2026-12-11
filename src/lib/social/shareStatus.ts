/**
 * Haberler listesi paylaşım özeti — saf yardımcılar (sunucu + istemci).
 * Sunucu: /api/admin/news/share-status. İstemci: satırdaki «Paylaşıldı / Paylaşılmadı» etiketi.
 */

export interface ShareEntry {
  platform: string
  format: string
  /** Hesap adı; eski ana hesap paylaşımlarında ya da silinmiş hesapta null */
  account: string | null
  at: number | null
}

export interface ShareStatus {
  shared: ShareEntry[]
  /** Tamamlanmış video üretimi sayısı */
  videos: number
}

const PLATFORM_WORD: Record<string, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  threads: 'Threads',
  twitter: 'X',
  x: 'X',
  tiktok: 'TikTok',
  youtube: 'YouTube',
}
const FORMAT_WORD: Record<string, string> = { post: 'Gönderi', story: 'Hikâye', reel: 'Reels', video_story: 'Video hikâye' }

export const platformWord = (p: string) => PLATFORM_WORD[p] ?? p
export const formatWord = (f: string) => FORMAT_WORD[f] ?? f

/** Eski (hesap seçilmeden yapılan) ana hesap paylaşımları haber belgesindeki kimliklerden okunur. */
export function legacySharesFromNewsDoc(d: Record<string, unknown>): ShareEntry[] {
  const has = (k: string) => typeof d[k] === 'string' && (d[k] as string).trim() !== ''
  const out: ShareEntry[] = []
  if (has('facebookPostId')) out.push({ platform: 'facebook', format: 'post', account: null, at: null })
  if (has('instagramMediaId')) out.push({ platform: 'instagram', format: 'post', account: null, at: null })
  if (has('threadsPostId')) out.push({ platform: 'threads', format: 'post', account: null, at: null })
  if (has('twitterTweetId')) out.push({ platform: 'twitter', format: 'post', account: null, at: null })
  if (has('instagramStoryId')) out.push({ platform: 'instagram', format: 'story', account: null, at: null })
  if (has('facebookStoryId')) out.push({ platform: 'facebook', format: 'story', account: null, at: null })
  // Kimlik yazılmamış ama bayrak açık (çok eski kayıtlar)
  if (!out.some((e) => e.format === 'post') && d.socialPublished === true) out.push({ platform: '', format: 'post', account: null, at: null })
  if (!out.some((e) => e.format === 'story') && d.storyPublished === true) out.push({ platform: '', format: 'story', account: null, at: null })
  return out
}

/** Defter kayıtları önce; aynı platform+biçim için adsız eski kayıt tekrar eklenmez. */
export function mergeShares(ledger: ShareEntry[], legacy: ShareEntry[]): ShareEntry[] {
  const out = [...ledger]
  for (const l of legacy) {
    const dup = out.some((e) => e.format === l.format && (l.platform === '' || e.platform === l.platform))
    if (!dup) out.push(l)
  }
  return out
}

/** Üzerine gelince gösterilen satırlar: «Instagram · Reels — NaHaber Ankara (@nahaberankara)» */
export function shareLines(s: ShareStatus): string[] {
  const lines = s.shared.map((e) => {
    const where = [e.platform ? platformWord(e.platform) : 'Sosyal medya', formatWord(e.format)].join(' · ')
    return `${where} — ${e.account ?? 'Ana hesap'}`
  })
  if (s.videos > 0) lines.push(`Bu haber için ${s.videos} video üretildi`)
  return lines
}
