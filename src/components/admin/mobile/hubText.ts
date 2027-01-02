/** Yönetim satırlarının kısa açıklamaları (menü adresine göre). Açıklaması olmayan ekran yalnız adıyla görünür. */
/** Bölümle ilgili ama menüde başka alanda duran gerçek ekranlar. `via` kullanıcının menüsünde yoksa satır çıkmaz. */
export const HUB_EXTRA: Record<string, ReadonlyArray<{ href: string; via: string; label: string; desc: string }>> = {
  kaynak: [
    { href: '/admin/api-merkezi/kotalar', via: '/admin/api-merkezi', label: 'AI sağlayıcıları ve kota', desc: 'Kalan hak ve yenilenme' },
    { href: '/admin/media-studio/reels/ayarlar', via: '/admin/media-studio/reels/ayarlar', label: 'Seslendirme profilleri', desc: 'Kategori sesleri ve müzik' },
  ],
  organizasyon: [{ href: '/admin/analytics', via: '/admin/analytics', label: 'Analizler ve raporlar', desc: 'Yayın ve hesap sonuçları' }],
  sistem: [
    { href: '/admin/sosyal/izinler', via: '/admin/sosyal/izinler', label: 'Platform izinleri', desc: 'Hesapların eksik izinleri' },
    { href: '/admin/api-merkezi/guvenlik', via: '/admin/api-merkezi', label: 'API güvenliği', desc: 'Anahtar kasası ve erişim' },
  ],
}

export const HUB_DESC: Record<string, string> = {
  '/admin/crawler': 'Kaynak tarama durumu',
  '/admin/crawler/sources': 'RSS ve site kaynakları',
  '/admin/crawler/health': 'Kaynakların çalışma durumu',
  '/admin/ai-org': 'Ajanlar ve görev dağılımı',
  '/admin/ai-editors': 'Editör ayarları',
  '/admin/ai-agents': 'Ajan listesi ve durumu',
  '/admin/ai-tasks': 'Bekleyen ve biten AI işleri',
  '/admin/ai-instructions': 'Yazım talimatları',
  '/admin/ai-memory': 'AI hafıza kayıtları',
  '/admin/ai-learning': 'Düzeltmelerden öğrenme',
  '/admin/ai-performance': 'Ajan sonuçları',
  '/admin/ai-usage': 'Kullanım ve maliyet',
  '/admin/ai-models': 'Kullanılan modeller',
  '/admin/ai-logs': 'AI işlem kayıtları',
  '/admin/feed-quality': 'Akıştaki haber kalitesi',
  '/admin/publishers': 'Yayıncı başvuruları ve sahiplik',
  '/admin/canonical-drafts/rights': 'Görsel ve metin hakları',
  '/admin/locations': 'İl sayfaları ve ilçeler',
  '/admin/ekip': 'İl editörleri ve bölümleri',
  '/admin/users': 'Kayıtlı kullanıcılar',
  '/admin/roles': 'Kim neyi yapabilir',
  '/admin/settings': 'Site genelindeki ayarlar',
  '/admin/categories': 'Haber kategorileri',
  '/admin/page-controls': 'Açık ve kapalı sayfalar',
  '/admin/global-layout': 'Sayfa düzeni',
  '/admin/feed-algorithm': 'Haber sıralama kuralları',
  '/admin/ads': 'Reklam yerleri',
  '/admin/api-merkezi': 'Sağlayıcı, kullanım ve kota',
  '/admin/system-health': 'API, veri tabanı, iş kuyrukları',
  '/admin/seo': 'Arama motoru ayarları',
  '/admin/cron': 'Zamanlı işler',
  '/admin/audit-logs': 'Hata ve işlem geçmişi',
}
