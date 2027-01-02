/** TOPLU HABER paylaşım süreleri (saf; istemci + sunucu). Üretimde süre sınırı yoktur; sınır platformlarındır. */
import { SHARE_LIMITS, SHARE_PLATFORM_NAME, type ShareFormat, type SharePlatform } from '@/lib/listStudio/listModel'

/** Uzun bülten bu platformda bu biçimde paylaşılamıyorsa nedeni (null = uygun). */
export function digestShareProblem(platform: SharePlatform, format: ShareFormat, seconds: number): string | null {
  const max = format === 'video_story' ? SHARE_LIMITS[platform].storyMaxSec : SHARE_LIMITS[platform].reelMaxSec
  if (max === null) return `${SHARE_PLATFORM_NAME[platform]} video hikâyesi desteklemez`
  return seconds > max ? `${SHARE_PLATFORM_NAME[platform]} ${format === 'video_story' ? 'hikâyesi' : 'Reels videosu'} en çok ${max} saniye olabilir; bu video ${Math.ceil(seconds)} saniye.` : null
}

/** YouTube: dikey video en çok 3 dakikaysa Short, daha uzunsa normal video olarak yüklenir. */
export function digestYouTubeMeta(d: { title: string; caption: string; seconds: number }): { title: string; description: string; tags: string[]; long: boolean } {
  const long = d.seconds > 180
  // açıklamanın ilk satırı «başlık · tarih»tir; aynı adlı videolar kanalda ayırt edilsin
  const head = d.caption.split('\n')[0]?.trim() || d.title
  return { title: head.slice(0, 95), description: long ? d.caption : `${d.caption}\n\n#Shorts`, tags: ['haber', 'gündem', 'son dakika'], long }
}

/** YouTube yüklemesi herkese açık değilse görünürlük adı (açıksa undefined). */
export const youtubeHiddenLabel = (privacy: string | null | undefined): string | undefined => (privacy === 'private' ? 'gizli' : privacy === 'unlisted' ? 'liste dışı' : undefined)

export const DIGEST_FILTER_RELEVANT = 'ilgili'
export const DIGEST_FILTER_ALL = 'tumu'
export interface DigestFilterAccount {
  accountId: string
  relevant?: boolean | null
  categories?: Array<{ id: string; label: string }>
}

/** Süzgeç: «ilgili», «tumu» ya da bir kategori kimliği (o kategori için ayrılmış hesaplar). */
export function filterDigestAccounts<T extends DigestFilterAccount>(accounts: T[], filter: string): T[] {
  if (filter === DIGEST_FILTER_ALL) return accounts
  if (filter === DIGEST_FILTER_RELEVANT) return accounts.filter((a) => a.relevant !== false)
  return accounts.filter((a) => a.categories?.some((c) => c.id === filter))
}

/**
 * Süzgeç seçenekleri, hesap sayılarıyla. İlgisiz hesap yoksa «İlgili hesaplar» ayrıca gösterilmez.
 * Aynı hesapları gösteren kategoriler tek satırda birleşir: çok kategorili tek hesap listeyi onlarca satır uzatmasın.
 */
export function digestFilterOptions(accounts: DigestFilterAccount[]): Array<{ id: string; label: string; count: number }> {
  const rel = filterDigestAccounts(accounts, DIGEST_FILTER_RELEVANT).length
  const cats = new Map<string, { label: string; on: string[] }>()
  for (const a of accounts) for (const c of a.categories ?? []) {
    const x = cats.get(c.id) ?? { label: c.label, on: [] }
    x.on.push(a.accountId)
    cats.set(c.id, x)
  }
  const groups = new Map<string, { id: string; labels: string[]; count: number }>()
  for (const [id, c] of cats) {
    const key = c.on.join('|')
    const g = groups.get(key)
    if (g) g.labels.push(c.label)
    else groups.set(key, { id, labels: [c.label], count: c.on.length })
  }
  return [
    ...(rel < accounts.length ? [{ id: DIGEST_FILTER_RELEVANT, label: 'İlgili hesaplar', count: rel }] : []),
    { id: DIGEST_FILTER_ALL, label: 'Tüm hesaplar', count: accounts.length },
    ...[...groups.values()]
      .map((g) => ({ id: g.id, label: g.labels.slice(0, 3).join(', ') + (g.labels.length > 3 ? ` +${g.labels.length - 3}` : ''), count: g.count }))
      .sort((a, b) => a.label.localeCompare(b.label, 'tr')),
  ]
}
