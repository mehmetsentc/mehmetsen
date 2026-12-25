/**
 * Haberler ekranı — «Düzeltilmesi gerekenler»: yüklenmiş sayfadaki haberlerde kayıt hatası taraması.
 * Ek veritabanı okuması yok; yalnız listede zaten bulunan alanlar kullanılır.
 */
import { DISTRICT_TO_PROVINCE_SLUG } from '@/constants/cities'
import { newsDepth, type NewsDepth } from '@/lib/reels/voiceEditor/newsDepth'

export type NewsProblemCode = 'il_yok' | 'ilce_uyumsuz' | 'kategori_yok' | 'yerel_kategori_eksik' | 'bilgi_az'

export const NEWS_PROBLEM_TEXT: Record<NewsProblemCode, string> = {
  il_yok: 'Yerel haber ama il yok',
  ilce_uyumsuz: 'İlçe bu ile ait değil',
  kategori_yok: 'Kategori yok / genel',
  yerel_kategori_eksik: 'Yerel alt kategori yok',
  bilgi_az: 'Bilgi az, araştırıp ekleyin',
}

export type NewsProblemInput = { categoryId?: string | null; citySlug?: string | null; districtSlug?: string | null } & ArticleText

type ArticleText = { title?: string | null; summary?: string | null; content?: string | null }
/** Haberin bilgi puanı; gövde yüklenmemişse (kısaltılmış liste kaydı) null, yanlış uyarı çıkmaz. */
export function articleDepth(p: ArticleText): NewsDepth | null {
  const body = (p.content ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').trim()
  return body ? newsDepth({ title: p.title ?? '', summary: p.summary ?? '', body }) : null
}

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
  if (articleDepth(p)?.level === 'dusuk') out.push('bilgi_az')
  return out
}
