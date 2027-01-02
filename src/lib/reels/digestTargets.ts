/**
 * TOPLU VİDEO / GELİŞME HABERİ — hesap uygunluğu (saf).
 * Toplu video tek haber değildir; hesabın yayın kapsamı (konum + kategori) videodaki her haberle ayrı ayrı
 * karşılaştırılır. Haberlerin en az yarısına uyan hesap «ilgili» sayılır. Yalnız süzgeçtir: editör «Tüm
 * hesaplar»a geçip başka hesap da seçebilir.
 */
import { categoryLabel, newsCategoryKeys, type NewsFacts } from '@/lib/social/automation/match'
import { newsScopeProblemFor, type AccountPublishScope } from '@/lib/social/accounts/publishScope'
import { scopeFormatFor, type VideoFormat } from '@/lib/social/accounts/capabilities'

export interface DigestTargetMatch {
  /** null = haberler okunamadı (silinmiş haber, maç videosu): süzgeç uygulanmaz */
  relevant: boolean | null
  /** Hesabın kendisi için seçilmiş kategoriler; boş = hesap bütün kategorilere açık */
  categories: Array<{ id: string; label: string }>
}

export function digestTargetMatch(scope: AccountPublishScope, stories: NewsFacts[], format: VideoFormat): DigestTargetMatch {
  const f = scopeFormatFor(format)
  const all = f === 'story' ? scope.storyAllCategories : scope.allCategories
  const ids = all ? [] : f === 'story' ? scope.storyCategoryIds : scope.categoryIds
  const fits = stories.filter((n) => !newsScopeProblemFor(scope, n, f)).length
  return {
    relevant: stories.length ? fits * 2 >= stories.length : null,
    categories: ids.map((id) => ({ id, label: categoryLabel(id) })),
  }
}

/** Videodaki haberlerin kategorileri, en çok geçen önce (süzgecin yanında yazılır). */
export function digestCategories(stories: NewsFacts[]): string[] {
  const n = new Map<string, number>()
  for (const s of stories) {
    const id = newsCategoryKeys(s)[0]
    if (id) n.set(categoryLabel(id), (n.get(categoryLabel(id)) ?? 0) + 1)
  }
  return [...n].sort((a, b) => b[1] - a[1]).map(([l]) => l)
}
