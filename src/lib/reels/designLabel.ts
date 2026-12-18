/**
 * ŞABLON ETİKETİ (18 Ara 2026, kullanıcı kararı): hiçbir şablon tek kategoriye kilitli değildir; etiket her zaman
 * haberin kendi kategorisidir (son dakika işaretli haberde «Son Dakika»). Son Dakika şablonunda asayiş haberi
 * «Asayiş», Vefat şablonunda gündem haberi «Gündem» yazar. Saf modül (istemci + sunucu).
 */
export function designLabel(c: { category: string; breaking?: boolean | null }): string {
  return c.breaking ? 'Son Dakika' : c.category.replace(/\s+/g, ' ').trim() || 'Haber'
}
