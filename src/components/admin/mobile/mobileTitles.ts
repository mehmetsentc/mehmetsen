/** Telefon başlığı: ekranın kendi adı. Kök sekmeler, süzgeçli listeler ve yönetim merkezleri tek yerden adlandırılır. */
const EXACT: Record<string, string> = {
  '/admin': 'Bugün',
  '/admin/gorev-merkezi': 'İşler, bildirimler ve uyarılar',
  '/admin/olustur': 'Oluştur',
  '/admin/olustur/medya': 'Fotoğraf, video ve yükleme',
  '/admin/ai/news': 'AI ile haber hazırla',
  '/admin/social/shares': 'Paylaşım merkezi ve geçmiş',
  '/admin/sosyal/takvim': 'Yayın takvimi ve planlananlar',
  '/admin/social/calendar': 'Yayın takvimi ve planlananlar',
  '/admin/sosyal/hesaplar': 'Sosyal hesaplar ve izinler',
  '/admin/social/accounts': 'Sosyal hesaplar ve izinler',
  '/admin/sosyal/gelen-kutusu': 'Gelen kutusu, yorum ve mesaj',
  '/admin/sosyal/yorumlar': 'Gelen kutusu, yorum ve mesaj',
  '/admin/social/inbox': 'Gelen kutusu, yorum ve mesaj',
  '/admin/videos': 'Medya kütüphanesi',
  '/admin/planlananlar': 'Planlanan web yayınları',
  '/admin/analytics': 'Analiz ve raporlama',
  '/admin/system-health': 'Sistem sağlığı',
  '/admin/crawler': 'Kaynaklar ve crawler',
  '/admin/api-merkezi': 'AI sağlayıcı, kullanım ve kota',
}
const STUDIO: Record<string, string> = { projeler: 'Projeler, kayıt ve çıktı geçmişi', sablonlar: 'Şablon kütüphanesi', uretimler: 'Üretimler' }
export const HUB_TITLES: Record<string, string> = {
  kaynak: 'Kaynaklar, AI ve kota yönetimi',
  organizasyon: 'İl, yayıncı, ekip ve analitik',
  sistem: 'Sistem sağlığı, güvenlik ve ayarlar',
}

export function mobileTitle(pathname: string, search: string): string | null {
  const q = new URLSearchParams(search)
  if (pathname === '/admin/news') {
    const f = q.get('filter')
    if (!f || f === 'raw') return q.get('queue') === 'ai_queue' ? 'AI iş ön kontrolü ve ilerleme' : 'Ham haberler'
    if (f === 'pending') return 'Onay bekleyenler'
    if (f === 'published') return 'Yayındaki haberler'
    return 'Taslaklar, planlananlar ve arşiv'
  }
  if (pathname === '/admin/video') return STUDIO[q.get('sekme') ?? ''] ?? (q.get('start') || q.get('olustur') ? 'Hızlı video kurgu' : 'Stüdyo')
  if (pathname === '/admin/menu') return HUB_TITLES[q.get('bolum') ?? ''] ?? 'Profil ve yönetim'
  if (/^\/admin\/sosyal\/hesap\/[^/]+/.test(pathname)) return 'Hesap kapsamı ve izin ayrıntısı'
  if (/^\/admin\/news\/[^/]+$/.test(pathname)) return 'Haber ayrıntısı ve paylaşım özeti'
  return EXACT[pathname] ?? null
}
