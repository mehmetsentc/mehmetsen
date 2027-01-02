/** Hesabın yayın kapsamının okunur hâli: ayrıntı ekranı, telefon özeti ve «önce / sonra» listesi aynı sözleri kullanır. */
import { TURKISH_PROVINCES } from '@/constants/cities'
import type { AccountPublishScope } from '@/lib/social/accounts/publishScope'
import type { AutomationGeo } from '@/lib/social/automation/types'
import { categoriesText } from './CategoryPicker'

const provinceName = (slug: string) => TURKISH_PROVINCES.find((p) => p.slug === slug)?.name ?? slug

export function geoLong(g: AutomationGeo): string {
  switch (g.kind) {
    case 'any':
      return 'Tüm konumlar (konumu belirsiz haberler dahil)'
    case 'national':
      return 'Ulusal kategoriler (yerel, Kıbrıs, Dünya hariç)'
    case 'world':
      return 'Dünya haberleri'
    case 'all_provinces':
      return 'İl bilgisi olan tüm haberler'
    case 'provinces':
      return g.citySlugs.length ? g.citySlugs.map(provinceName).join(', ') : 'İl seçilmedi'
    case 'districts':
      return `${provinceName(g.citySlug)} · ${g.districtSlugs.length} ilçe`
  }
}

type Scope = Pick<AccountPublishScope, 'geo' | 'storyGeo' | 'allCategories' | 'categoryIds' | 'formats' | 'manualAccess'> & Partial<Pick<AccountPublishScope, 'storyAllCategories' | 'storyCategoryIds'>>

export function scopeRows(s: Scope): Array<{ label: string; value: string }> {
  const formats = [s.formats.includes('post') ? 'Görselli gönderi' : null, s.formats.includes('story') ? 'Hikâye' : null].filter(Boolean)
  return [
    { label: 'Gönderi konumu', value: geoLong(s.geo) },
    { label: 'Gönderi kategorileri', value: categoriesText(s.allCategories, s.categoryIds) },
    { label: 'Hikâye konumu', value: geoLong(s.storyGeo ?? s.geo) },
    { label: 'Hikâye kategorileri', value: categoriesText(s.storyAllCategories ?? s.allCategories, s.storyCategoryIds ?? s.categoryIds) },
    { label: 'İzinli biçimler', value: formats.join(', ') || 'Hiçbiri' },
    { label: 'Kimler paylaşabilir', value: s.manualAccess === 'scope_editors' ? 'Yönetenler ve kapsamdaki editörler' : 'Yalnız hesabı yönetenler' },
  ]
}

/** Kaydetmeden önce gösterilen fark. İlçe listesi gibi özeti aynı kalan değişiklikler de satır olarak görünür. */
export function scopeChanges(before: Scope, after: Scope): Array<{ label: string; before: string; after: string }> {
  const b = scopeRows(before)
  const a = scopeRows(after)
  const raw = (s: Scope) => [s.geo, [s.allCategories, s.categoryIds], s.storyGeo, [s.storyAllCategories ?? true, s.storyCategoryIds ?? []], [...s.formats].sort(), s.manualAccess].map((x) => JSON.stringify(x))
  const rb = raw(before)
  const ra = raw(after)
  return a.flatMap((r, i) => (rb[i] === ra[i] ? [] : [{ label: r.label, before: b[i]!.value, after: b[i]!.value === r.value ? `${r.value} (seçim değişti)` : r.value }]))
}
