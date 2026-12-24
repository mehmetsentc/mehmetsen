/**
 * UI-OS-1 görsel test fikstürü — örnek haber satırları (yalnız `next dev` + fikstür bayrağı).
 * Gerçek kişi/kurum adı yok; başlıklar uzun Türkçe başlıkların taşma ve satır düzenini sınamak içindir.
 */
import type { NewsDocument } from '@/lib/newsMapper'

const BASE_TIME = Date.UTC(2026, 11, 21, 13, 0, 0)

const TITLES = [
  'Belediye meclisinde ulaşım bütçesi ve yeni otobüs hatları için uzun süren görüşme tamamlandı',
  'Kış lastiği uygulaması başladı: sürücüler için kontrol noktaları ve ceza tutarları',
  'Şehir stadyumunda sezonun son maçı öncesi bilet satışları ve ulaşım planı açıklandı',
  'Üniversite öğrencileri için yurt başvurusu sonuçları bu hafta ilan edilecek',
  'Sahil yolunda yenileme çalışması nedeniyle iki gün boyunca tek şerit trafik',
  'Yerel üreticilerin katıldığı kış pazarında yoğunluk: fiyatlar ve ziyaretçi sayısı',
  'Hastanede yeni acil servis bölümü hizmete girdi, bekleme süreleri kısalacak',
  'Kültür merkezinde haftasonu konser programı ve ücretsiz etkinlik listesi',
]
const CATS = ['gundem', 'ekonomi', 'spor', 'egitim', 'yasam', 'saglik', 'kultur-sanat', 'teknoloji']
// Aynı kaynak (/public) içindeki sahte illüstrasyonlar — dış URL yok; bazı satırlar bilerek görselsiz kalır.
const MOCK_IMAGES = ['city', 'coast', 'market', 'harbor', 'night', 'stone'].map((n) => `/media-studio/mock/${n}.svg`)
const STATUSES: Array<NewsDocument['status']> = ['published', 'published', 'pending', 'draft', 'published', 'archived']

export function uiOsFixtureNewsDocs(count = 36): Array<{ id: string; data: NewsDocument }> {
  return Array.from({ length: count }, (_, i) => ({
    id: `uios-fixture-${i + 1}`,
    data: {
      title: `${TITLES[i % TITLES.length]}${i >= TITLES.length ? ` (${i + 1})` : ''}`,
      summary: 'Fikstür özeti: bu satır yalnız yerel görsel test içindir; gerçek haber değildir.',
      content: `<p>Fikstür metni: ${TITLES[i % TITLES.length]}. Bu metin yalnız yerel görsel test içindir.</p><h2>Ne değişiyor?</h2><p>İkinci paragraf, düzenleyicinin uzun metin ve ara başlık görünümünü sınar.</p>`,
      spot: 'Fikstür spotu: yalnız yerel görsel test içindir.',
      author: 'fikstur',
      categoryId: CATS[i % CATS.length],
      status: STATUSES[i % STATUSES.length],
      citySlug: i % 3 === 0 ? 'ankara' : undefined,
      city: i % 3 === 0 ? 'Ankara' : undefined,
      createdAt: BASE_TIME - i * 37 * 60_000,
      viewsCount: (count - i) * 113,
      ...(i % 3 !== 1 ? { coverImageUrl: MOCK_IMAGES[i % MOCK_IMAGES.length] } : {}),
    } as NewsDocument,
  }))
}

/** Tek haber (düzenleme ve onay ekranı); listedeki kayıtla aynıdır. */
export const uiOsFixtureNewsDoc = (id: string): NewsDocument | null => uiOsFixtureNewsDocs().find((d) => d.id === id)?.data ?? null
