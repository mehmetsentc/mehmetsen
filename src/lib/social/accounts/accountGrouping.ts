/** Faz 01.3 — Hesap Merkezi gruplama (marka/sahiplik, il, bölge, platform). Saf fonksiyon. */
import { PROVINCE_REGION_BY_SLUG } from '@/services/crawler/provinceRegions'

export type AccountGroupBy = 'none' | 'platform' | 'owner' | 'province' | 'region'

export const GROUP_BY_LABEL: Record<AccountGroupBy, string> = {
  none: 'Gruplama yok',
  platform: 'Platforma göre',
  owner: 'Marka / sahipliğe göre',
  province: 'İle göre',
  region: 'Bölgeye göre',
}

type Groupable = { platform: string; ownerKind: string; ownership: { citySlug?: string | null; publisherId?: string | null } }

const PLATFORM_ORDER = ['instagram', 'facebook', 'threads', 'tiktok', 'youtube']
const PLATFORM_TR: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', threads: 'Threads', tiktok: 'TikTok', youtube: 'YouTube' }
const OWNER_TR: Record<string, string> = { central: 'NaHaber merkez', province: 'İl hesapları', publisher: 'Yayıncılar', user: 'Kişisel' }
const NO_PROVINCE = 'İl dışı (merkez, yayıncı, kişisel)'

export function groupKey(a: Groupable, by: AccountGroupBy, provinceName: (slug: string) => string, publisherNames: Record<string, string> = {}): string {
  switch (by) {
    case 'platform':
      return PLATFORM_TR[a.platform] ?? a.platform
    case 'owner':
      return a.ownerKind === 'publisher' && a.ownership.publisherId
        ? `Yayıncı · ${publisherNames[a.ownership.publisherId] ?? a.ownership.publisherId}`
        : OWNER_TR[a.ownerKind] ?? a.ownerKind
    case 'province':
      return a.ownerKind === 'province' && a.ownership.citySlug ? provinceName(a.ownership.citySlug) : NO_PROVINCE
    case 'region':
      return a.ownerKind === 'province' && a.ownership.citySlug ? PROVINCE_REGION_BY_SLUG[a.ownership.citySlug] ?? 'Bölgesi bilinmiyor' : NO_PROVINCE
    default:
      return ''
  }
}

/** Gruplar, sıralı (platform sabit sırada; diğerleri Türkçe alfabetik; "il dışı" en sonda). Grup içi sıra korunur. */
export function groupAccounts<T extends Groupable>(rows: T[], by: AccountGroupBy, provinceName: (slug: string) => string, publisherNames: Record<string, string> = {}): Array<{ key: string; items: T[] }> {
  if (by === 'none') return [{ key: '', items: rows }]
  const m = new Map<string, T[]>()
  for (const r of rows) {
    const k = groupKey(r, by, provinceName, publisherNames)
    const list = m.get(k) ?? []
    list.push(r)
    m.set(k, list)
  }
  const keys = [...m.keys()]
  const order = PLATFORM_ORDER.map((p) => PLATFORM_TR[p])
  if (by === 'platform') keys.sort((x, y) => order.indexOf(x) - order.indexOf(y))
  else keys.sort((x, y) => (x === NO_PROVINCE ? 1 : y === NO_PROVINCE ? -1 : x.localeCompare(y, 'tr')))
  return keys.map((key) => ({ key, items: m.get(key)! }))
}
