/**
 * Onay bekleyen taslak kaydederken yayına geçerse sunucu YENİ bir haber kaydı açar ve
 * `newsId` döndürür. Listedeki satır eski taslak kimliğinde kalırsa sonraki düzenleme
 * (il, kategori…) taslağa gider ve paylaşım penceresi haberi bulamaz.
 */
export function publishedRowPatch(
  res: unknown
): { id: string; slug?: string; adminSource: 'news' } | Record<string, never> {
  const r = (res ?? {}) as { newsId?: unknown; slug?: unknown }
  if (typeof r.newsId !== 'string' || !r.newsId) return {}
  return {
    id: r.newsId,
    ...(typeof r.slug === 'string' && r.slug ? { slug: r.slug } : {}),
    adminSource: 'news',
  }
}
