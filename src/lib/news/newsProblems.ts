/**
 * Haberler ekranı — «Düzeltilmesi gerekenler»: yüklenmiş sayfadaki haberlerde kayıt hatası taraması.
 * Ek veritabanı okuması yok; yalnız listede zaten bulunan alanlar kullanılır.
 */
import { DISTRICT_TO_PROVINCE_SLUG } from '@/constants/cities'

export type NewsProblemCode = 'il_yok' | 'ilce_uyumsuz' | 'kategori_yok' | 'yerel_kategori_eksik'

export const NEWS_PROBLEM_TEXT: Record<NewsProblemCode, string> = {
  il_yok: 'Yerel haber ama il yok',
  ilce_uyumsuz: 'İlçe bu ile ait değil',
  kategori_yok: 'Kategori yok / genel',
  yerel_kategori_eksik: 'Yerel alt kategori yok',
}

export type NewsProblemInput = { categoryId?: string | null; citySlug?: string | null; districtSlug?: string | null }

const GENERIC = new Set(['', 'genel', 'diger', 'diğer', 'uncategorized'])

export function newsProblems(p: NewsProblemInput): NewsProblemCode[] {
  const out: NewsProblemCode[] = []
  const cat = (p.categoryId ?? '').trim()
  const city = (p.citySlug ?? '').trim()
  const district = (p.districtSlug ?? '').trim()
  const yerel = cat === 'yerel-haber' || cat.startsWith('yerel-') || cat.startsWith('yerel/')
  if (yerel && !city) out.push('il_yok')
  if (district && city) {
    const prov = DISTRICT_TO_PROVINCE_SLUG[district]
    if (prov && prov !== city) out.push('ilce_uyumsuz')
  }
  if (GENERIC.has(cat.toLowerCase())) out.push('kategori_yok')
  if (cat === 'yerel-haber' && city) out.push('yerel_kategori_eksik')
  return out
}
