# NaHaber Yönetim Paneli — Hedef Harita (tek kabuk, 7 alan)

Tek tanım kaynağı: `src/lib/admin/adminNav.ts`. Yan menü, sekme satırı, üst çubuktaki konum, komut paleti (⌘K) ve telefon menüsü aynı tanımdan çizilir (`src/components/admin/shell/AdminShell.tsx`). Bu belgedeki «Sahip» sütunu betikle `adminLocation()` çağrılarak üretildi; elle yazılmadı.

## Kurallar

- Yan menüde **yalnız 7 alan** vardır. Alt bölümler sayfanın üstündeki **tek sekme satırında** durur; seyrek ekranlar satır sonundaki **tek «Diğer» menüsündedir**. Üçüncü menü düzeyi, iç içe açılır liste ve menü içinde menü yoktur.
- **Hiçbir adres kaldırılmadı.** Yer imleri, derin bağlantılar, yenile / geri / ileri ve yeni sekmede aç çalışır. 23 eski sosyal ekrandan yalnız karşılığı tam olan **6'sı** yeni adrese yönlenir; hepsi `?eski=1` ile eski hâliyle açılabilir. Kalan 17'si aynı adreste, aynı kabukta durur.
- Üst çubuktaki ana işlem bağlama göre tektir: Operasyon ve Haber Masası → «Yeni haber», Medya Stüdyosu → «Yeni içerik», Sosyal Medya → «İçerik oluştur» (hesap sayfasındayken hesap bağlamı `?hesap=` ile taşınır). Diğer alanlarda ana işlem yoktur; hedef ekranın kendisindeyken düğme gizlenir.
- Görev Merkezi (`/admin/gorev-merkezi`) tek genel görev sahibi, API Merkezi (`/admin/api-merkezi`) tek API yetkilisi, `/admin/sosyal/hesaplar` tek sosyal hesap envanteridir. İkinci bir kayıt ekranı açılmadı.
- İl / ilçe / kategori editörü yalnız kendi bölümünü görür (`scopedTabs`): Haberlerim, Onay Bekleyenler, Taslaklar, (yetkisi varsa) Yeni Haber, Reklamlarım, Ekibim.

## Alanlar ve sekmeler

### Operasyon Merkezi — giriş `/admin`

| Sekme | Adres | Yer |
|---|---|---|
| Genel Bakış | `/admin` | Sekme satırı |
| Canlı Merkez | `/admin/live-center` | Sekme satırı |
| Görev Merkezi | `/admin/gorev-merkezi` | Sekme satırı |
| Analitik | `/admin/analytics` | Sekme satırı |
| En Çok Okunanlar | `/admin/most-read` | Sekme satırı |
| AI Newsroom | `/admin/newsroom` | «Diğer» menüsü |
| Okur Şikâyetleri | `/admin/reports` | «Diğer» menüsü |

### Haber Masası — giriş `/admin/news`

| Sekme | Adres | Yer |
|---|---|---|
| Haberler | `/admin/news` | Sekme satırı |
| Onay Bekleyenler | `/admin/approvals` | Sekme satırı |
| Taslaklar | `/admin/news?filter=draft` | Sekme satırı |
| Planlananlar | `/admin/planlananlar` | Sekme satırı |
| Etkinlikler | `/admin/events` | Sekme satırı |
| Arşiv | `/admin/archive` | Sekme satırı |
| Mail Kutusu | `/admin/inbox` | Sekme satırı |
| Okur Haberleri | `/admin/submissions` | Sekme satırı |
| AI Haber Asistanı | `/admin/ai/news` | «Diğer» menüsü |
| Hızlı Haber | `/admin/quick` | «Diğer» menüsü |
| Yazarlar | `/admin/authors` | «Diğer» menüsü |
| Editörler | `/admin/editors` | «Diğer» menüsü |
| İş Kariyer | `/admin/job-classifieds` | «Diğer» menüsü |
| E-posta Bülteni | `/admin/newsletter` | «Diğer» menüsü |

### Medya Stüdyosu — giriş `/admin/video`

| Sekme | Adres | Yer |
|---|---|---|
| Ana Sayfa | `/admin/video` | Sekme satırı |
| Projelerim | `/admin/video?sekme=projeler` | Sekme satırı |
| Kaydedilen Reels | `/admin/media-studio/reels?mode=library` | Sekme satırı |
| Medya Kütüphanesi | `/admin/videos` | Sekme satırı |
| Şablonlar | `/admin/video?sekme=sablonlar` | Sekme satırı |
| AI Araçları | `/admin/ai-studyo` | Sekme satırı |
| Ayarlar | `/admin/media-studio/settings` | «Diğer» menüsü |

### Sosyal Medya — giriş `/admin/sosyal`

| Sekme | Adres | Yer |
|---|---|---|
| Genel Bakış | `/admin/sosyal` | Sekme satırı |
| Hesaplarım | `/admin/sosyal/hesaplar` | Sekme satırı |
| Gelen Kutusu | `/admin/sosyal/gelen-kutusu` | Sekme satırı |
| Yorumlar | `/admin/sosyal/yorumlar` | Sekme satırı |
| Paylaşımlar | `/admin/sosyal/paylasimlar` | Sekme satırı |
| İçerik Oluştur | `/admin/sosyal/olustur` | Sekme satırı |
| Yayın Takvimi | `/admin/sosyal/takvim` | Sekme satırı |
| Analizler | `/admin/sosyal/analiz` | Sekme satırı |
| Otomasyonlar | `/admin/sosyal/otomasyonlar` | «Diğer» menüsü |
| İl ve Marka Ağı | `/admin/sosyal/ag` | «Diğer» menüsü |
| Ekip ve Yetkiler | `/admin/sosyal/ekip` | «Diğer» menüsü |
| Platform İzinleri | `/admin/sosyal/izinler` | «Diğer» menüsü |
| Sistem Sağlığı | `/admin/sosyal/saglik` | «Diğer» menüsü |
| Ayarlar | `/admin/sosyal/ayarlar` | «Diğer» menüsü |
| Eski ekranlar | `/admin/social/overview` | «Diğer» menüsü |

### AI Yönetimi — giriş `/admin/crawler`

| Sekme | Adres | Yer |
|---|---|---|
| Crawler ve Kaynaklar | `/admin/crawler` | Sekme satırı |
| AI Organizasyonu | `/admin/ai-org` | Sekme satırı |
| AI Editörler | `/admin/ai-editors` | Sekme satırı |
| AI Ajanlar | `/admin/ai-agents` | Sekme satırı |
| AI Görevler | `/admin/ai-tasks` | Sekme satırı |
| Talimatlar | `/admin/ai-instructions` | Sekme satırı |
| Hafıza | `/admin/ai-memory` | Sekme satırı |
| Öğrenme | `/admin/ai-learning` | Sekme satırı |
| AI Maliyet | `/admin/ai-usage` | Sekme satırı |
| AI Modelleri | `/admin/ai-models` | «Diğer» menüsü |
| AI Performans | `/admin/ai-performance` | «Diğer» menüsü |
| AI Logları | `/admin/ai-logs` | «Diğer» menüsü |
| Akış Kalitesi | `/admin/feed-quality` | «Diğer» menüsü |

### Yayıncı ve İl Ağı — giriş `/admin/publishers`

| Sekme | Adres | Yer |
|---|---|---|
| Yayıncılar | `/admin/publishers` | Sekme satırı |
| Yayın Hakları | `/admin/canonical-drafts/rights` | Sekme satırı |
| 81 İl ve Lokasyon | `/admin/locations` | Sekme satırı |
| İl Ekipleri | `/admin/ekip` | Sekme satırı |
| Kullanıcılar | `/admin/users` | Sekme satırı |
| Roller ve Yetkiler | `/admin/roles` | Sekme satırı |

### Sistem Yönetimi — giriş `/admin/settings`

| Sekme | Adres | Yer |
|---|---|---|
| Global Ayarlar | `/admin/settings` | Sekme satırı |
| Kategoriler | `/admin/categories` | Sekme satırı |
| Sayfa Kontrolleri | `/admin/page-controls` | Sekme satırı |
| Global Dizilim | `/admin/global-layout` | Sekme satırı |
| Algoritma | `/admin/feed-algorithm` | Sekme satırı |
| Reklam Alanları | `/admin/ads` | Sekme satırı |
| API Merkezi | `/admin/api-merkezi` | Sekme satırı |
| Sistem Durumu | `/admin/system-health` | Sekme satırı |
| SEO | `/admin/seo` | «Diğer» menüsü |
| Cron | `/admin/cron` | «Diğer» menüsü |
| Denetim Kayıtları | `/admin/audit-logs` | «Diğer» menüsü |

## Rota → sahip eşlemesi

Sütunlar: **Sahip** = alan › sekme · **Erişim** = en kısa yol (tıklama sayısı, herhangi bir yönetim ekranından) · **Ana işlem** = üst çubuktaki bağlam düğmesi · **Adres** = derin bağlantı durumu · **Bağlam** = taşınan durum / süzgeç.

### Operasyon Merkezi

| Mevcut rota | Sahip (alan › sekme) | Erişim | Ana işlem | Adres | Bağlam |
|---|---|---|---|---|---|
| `/admin` | Operasyon Merkezi › Genel Bakış | Yan menü (1 tık) | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/analytics` | Operasyon Merkezi › Analitik | Yan menü + sekme (2 tık) | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/dashboard` | Operasyon Merkezi › Genel Bakış | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | Yeni haber | Var olan yönlendirme → `/admin` | Sayfanın kendi durumu (değişmedi) |
| `/admin/gorev-merkezi` | Operasyon Merkezi › Görev Merkezi | Yan menü + sekme (2 tık) | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/live-center` | Operasyon Merkezi › Canlı Merkez | Yan menü + sekme (2 tık) | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/menu` | Operasyon Merkezi › Telefon menüsü | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/most-read` | Operasyon Merkezi › En Çok Okunanlar | Yan menü + sekme (2 tık) | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/newsroom` | Operasyon Merkezi › AI Newsroom | Yan menü + «Diğer» menüsü (3 tık) | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/reports` | Operasyon Merkezi › Okur Şikâyetleri | Yan menü + «Diğer» menüsü (3 tık) | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |

### Haber Masası

| Mevcut rota | Sahip (alan › sekme) | Erişim | Ana işlem | Adres | Bağlam |
|---|---|---|---|---|---|
| `/admin/ai/news` | Haber Masası › AI Haber Asistanı | Yan menü + «Diğer» menüsü (3 tık) | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/approvals` | Haber Masası › Onay Bekleyenler | Yan menü + sekme (2 tık) | Yeni haber | Aynı | `?filter=`; düzenleme listeyi kapatmadan pencerede açılır |
| `/admin/approvals/[id]` | Haber Masası › Onay Bekleyenler | Üst ekrandaki satırdan (bağlamsal) | Yeni haber | Aynı | Kayıt kimliği adreste |
| `/admin/archive` | Haber Masası › Arşiv | Yan menü + sekme (2 tık) | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/authors` | Haber Masası › Yazarlar | Yan menü + «Diğer» menüsü (3 tık) | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/editors` | Haber Masası › Editörler | Yan menü + «Diğer» menüsü (3 tık) | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/events` | Haber Masası › Etkinlikler | Yan menü + sekme (2 tık) | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/inbox` | Haber Masası › Mail Kutusu | Yan menü + sekme (2 tık) | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/job-classifieds` | Haber Masası › İş Kariyer | Yan menü + «Diğer» menüsü (3 tık) | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/news` | Haber Masası › Haberler | Yan menü (1 tık) | Yeni haber | Aynı | `?filter=`; düzenleme listeyi kapatmadan pencerede açılır |
| `/admin/news/[id]/edit` | Haber Masası › Haberler | Yan menü (1 tık) | Yeni haber | Aynı | Kayıt kimliği adreste |
| `/admin/news/create` | Haber Masası › Haberler | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/newsletter` | Haber Masası › E-posta Bülteni | Yan menü + «Diğer» menüsü (3 tık) | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/planlananlar` | Haber Masası › Planlananlar | Yan menü + sekme (2 tık) | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/posts` | Haber Masası › Haberler | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/quick` | Haber Masası › Hızlı Haber | Yan menü + «Diğer» menüsü (3 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/submissions` | Haber Masası › Okur Haberleri | Yan menü + sekme (2 tık) | Yeni haber | Aynı | Sayfanın kendi durumu (değişmedi) |

### Medya Stüdyosu

| Mevcut rota | Sahip (alan › sekme) | Erişim | Ana işlem | Adres | Bağlam |
|---|---|---|---|---|---|
| `/admin/ai-studyo` | Medya Stüdyosu › AI Araçları | Yan menü + sekme (2 tık) | Yeni içerik | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/ai/video` | Medya Stüdyosu › AI Araçları | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | Yeni içerik | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/etkinlik-studyosu` | Medya Stüdyosu › Etkinlik videosu | Üst çubuk «Yeni içerik» (2 tık) | Yeni içerik | Aynı | `?sekme=`, `?start=`, `?e=` (açık proje) adreste |
| `/admin/karakter-studyosu` | Medya Stüdyosu › AI Araçları | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | Yeni içerik | Aynı | `?sekme=`, `?start=`, `?e=` (açık proje) adreste |
| `/admin/kart-studyosu` | Medya Stüdyosu › Şablonlar | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | Yeni içerik | Aynı | `?sekme=`, `?start=`, `?e=` (açık proje) adreste |
| `/admin/kaydedilen-reels` | Medya Stüdyosu › Kaydedilen Reels | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | Yeni içerik | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/liste-studyosu` | Medya Stüdyosu › Liste videosu | Üst çubuk «Yeni içerik» (2 tık) | Yeni içerik | Aynı | `?sekme=`, `?start=`, `?e=` (açık proje) adreste |
| `/admin/media-studio` | Medya Stüdyosu › Medya Kütüphanesi | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | Yeni içerik | Aynı | `?sekme=`, `?start=`, `?e=` (açık proje) adreste |
| `/admin/media-studio/failed` | Medya Stüdyosu › Medya Kütüphanesi | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | Yeni içerik | Aynı | `?sekme=`, `?start=`, `?e=` (açık proje) adreste |
| `/admin/media-studio/jobs` | Medya Stüdyosu › Medya Kütüphanesi | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | Yeni içerik | Aynı | `?sekme=`, `?start=`, `?e=` (açık proje) adreste |
| `/admin/media-studio/library` | Medya Stüdyosu › Medya Kütüphanesi | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | Yeni içerik | Aynı | `?sekme=`, `?start=`, `?e=` (açık proje) adreste |
| `/admin/media-studio/reels` | Medya Stüdyosu › Reels / Shorts | Üst çubuk «Yeni içerik» (2 tık) | Yeni içerik | Aynı | `?sekme=`, `?start=`, `?e=` (açık proje) adreste |
| `/admin/media-studio/reels/ayarlar` | Medya Stüdyosu › AI Araçları | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | Yeni içerik | Aynı | `?sekme=`, `?start=`, `?e=` (açık proje) adreste |
| `/admin/media-studio/settings` | Medya Stüdyosu › Ayarlar | Yan menü + «Diğer» menüsü (3 tık) | Yeni içerik | Aynı | `?sekme=`, `?start=`, `?e=` (açık proje) adreste |
| `/admin/media-studio/workspaces/[id]` | Medya Stüdyosu › Medya Kütüphanesi | Üst ekrandaki satırdan (bağlamsal) | Yeni içerik | Aynı | `?sekme=`, `?start=`, `?e=` (açık proje) adreste |
| `/admin/reklam-studyosu` | Medya Stüdyosu › Reklam videosu | Üst çubuk «Yeni içerik» (2 tık) | Yeni içerik | Aynı | `?sekme=`, `?start=`, `?e=` (açık proje) adreste |
| `/admin/social/reels` | Medya Stüdyosu › sekmesiz (bilinçli) | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | Yeni içerik | Aynı (eski ekran korunur); yeni iş için `/admin/media-studio/reels (Medya Stüdyosu)` | Sayfanın kendi durumu (değişmedi) |
| `/admin/teknoloji-studyosu` | Medya Stüdyosu › Teknoloji videosu | Üst çubuk «Yeni içerik» (2 tık) | Yeni içerik | Aynı | `?sekme=`, `?start=`, `?e=` (açık proje) adreste |
| `/admin/video` | Medya Stüdyosu › Ana Sayfa | Yan menü (1 tık) | Yeni içerik | Aynı | `?sekme=`, `?start=`, `?e=` (açık proje) adreste |
| `/admin/videos` | Medya Stüdyosu › Medya Kütüphanesi | Yan menü + sekme (2 tık) | Yeni içerik | Aynı | `?sekme=`, `?start=`, `?e=` (açık proje) adreste |
| `/admin/videos/queue` | Medya Stüdyosu › Medya Kütüphanesi | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | Yeni içerik | Aynı | `?sekme=`, `?start=`, `?e=` (açık proje) adreste |

### Sosyal Medya

| Mevcut rota | Sahip (alan › sekme) | Erişim | Ana işlem | Adres | Bağlam |
|---|---|---|---|---|---|
| `/admin/hesap-merkezi` | Sosyal Medya › Eski ekranlar | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | İçerik oluştur | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/smm` | Sosyal Medya › Eski ekranlar | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | İçerik oluştur | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/smm/queue` | Sosyal Medya › Eski ekranlar | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | İçerik oluştur | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/social` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/otomasyonlar` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/accounts` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/hesaplar` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/agent` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/otomasyonlar` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/analytics` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/analiz` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/automation` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/otomasyonlar` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/calendar` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/takvim` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/comments` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/yorumlar` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/gorsel` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/kart-studyosu (Medya Stüdyosu › Şablonlar)` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/health` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/saglik` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/history` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/paylasimlar` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/inbox` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/gelen-kutusu` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/network` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/ag` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/overview` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» menüsü (3 tık) | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/places` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/ag` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/settings` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/ayarlar` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/shares` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/olustur` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/sound` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/media-studio/reels/ayarlar (Medya Stüdyosu › Ayarlar)` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/studio` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/olustur` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/team` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/ekip` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/uncertain` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/paylasimlar?durum=belirsiz` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/workspace` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/ekip` | Sayfanın kendi durumu (değişmedi) |
| `/admin/social/workspace/accept` | Sosyal Medya › Eski ekranlar | Yan menü + «Diğer» › Eski ekranlar + eski sayfa içi gezinme | İçerik oluştur | Aynı (eski ekran korunur); yeni iş için `/admin/sosyal/ekip` | Sayfanın kendi durumu (değişmedi) |
| `/admin/sosyal/[[...path]]` | Sosyal Medya › bütün V3 sekmeleri (tek rota dosyası; ekranı `StudioRouter` seçer) | Yan menü (1 tık) + sekme (2 tık) | İçerik oluştur | Aynı | Hesap `…/hesap/:id/:sekme` adresinde; süzgeçler `?durum=`, `?hesap=` ile adreste |

### AI Yönetimi

| Mevcut rota | Sahip (alan › sekme) | Erişim | Ana işlem | Adres | Bağlam |
|---|---|---|---|---|---|
| `/admin/ai-agents` | AI Yönetimi › AI Ajanlar | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/ai-editors` | AI Yönetimi › AI Editörler | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/ai-editors/[id]` | AI Yönetimi › AI Editörler | Üst ekrandaki satırdan (bağlamsal) | — | Aynı | Kayıt kimliği adreste |
| `/admin/ai-instructions` | AI Yönetimi › Talimatlar | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/ai-learning` | AI Yönetimi › Öğrenme | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/ai-logs` | AI Yönetimi › AI Logları | Yan menü + «Diğer» menüsü (3 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/ai-memory` | AI Yönetimi › Hafıza | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/ai-models` | AI Yönetimi › AI Modelleri | Yan menü + «Diğer» menüsü (3 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/ai-org` | AI Yönetimi › AI Organizasyonu | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/ai-performance` | AI Yönetimi › AI Performans | Yan menü + «Diğer» menüsü (3 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/ai-tasks` | AI Yönetimi › AI Görevler | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/ai-usage` | AI Yönetimi › AI Maliyet | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/crawler` | AI Yönetimi › Crawler ve Kaynaklar | Yan menü (1 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/crawler/ai-cost` | AI Yönetimi › Crawler ve Kaynaklar | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/crawler/ai-dispatch` | AI Yönetimi › Crawler ve Kaynaklar | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/crawler/ai-drafts` | AI Yönetimi › Crawler ve Kaynaklar | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/crawler/clusters` | AI Yönetimi › Crawler ve Kaynaklar | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/crawler/clusters/[id]` | AI Yönetimi › Crawler ve Kaynaklar | Üst ekrandaki satırdan (bağlamsal) | — | Aynı | Kayıt kimliği adreste |
| `/admin/crawler/discover` | AI Yönetimi › Crawler ve Kaynaklar | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/crawler/failures` | AI Yönetimi › Crawler ve Kaynaklar | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/crawler/health` | AI Yönetimi › Crawler ve Kaynaklar | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/crawler/pre-ai` | AI Yönetimi › Crawler ve Kaynaklar | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/crawler/queue` | AI Yönetimi › Crawler ve Kaynaklar | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/crawler/raw-articles` | AI Yönetimi › Crawler ve Kaynaklar | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/crawler/sources` | AI Yönetimi › Crawler ve Kaynaklar | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/feed-quality` | AI Yönetimi › Akış Kalitesi | Yan menü + «Diğer» menüsü (3 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |

### Yayıncı ve İl Ağı

| Mevcut rota | Sahip (alan › sekme) | Erişim | Ana işlem | Adres | Bağlam |
|---|---|---|---|---|---|
| `/admin/canonical-drafts/rights` | Yayıncı ve İl Ağı › Yayın Hakları | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/ekip` | Yayıncı ve İl Ağı › İl Ekipleri | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/locations` | Yayıncı ve İl Ağı › 81 İl ve Lokasyon | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/publishers` | Yayıncı ve İl Ağı › Yayıncılar | Yan menü (1 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/publishers/[id]` | Yayıncı ve İl Ağı › Yayıncılar | Yan menü (1 tık) | — | Aynı | Kayıt kimliği adreste |
| `/admin/roles` | Yayıncı ve İl Ağı › Roller ve Yetkiler | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/users` | Yayıncı ve İl Ağı › Kullanıcılar | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |

### Sistem Yönetimi

| Mevcut rota | Sahip (alan › sekme) | Erişim | Ana işlem | Adres | Bağlam |
|---|---|---|---|---|---|
| `/admin/ads` | Sistem Yönetimi › Reklam Alanları | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/api-management` | Sistem Yönetimi › API Merkezi | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/api-merkezi` | Sistem Yönetimi › API Merkezi | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/api-merkezi/[section]` | Sistem Yönetimi › API Merkezi | Üst ekrandaki satırdan (bağlamsal) | — | Aynı | Kayıt kimliği adreste |
| `/admin/audit-logs` | Sistem Yönetimi › Denetim Kayıtları | Yan menü + «Diğer» menüsü (3 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/categories` | Sistem Yönetimi › Kategoriler | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/cron` | Sistem Yönetimi › Cron | Yan menü + «Diğer» menüsü (3 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/feed-algorithm` | Sistem Yönetimi › Algoritma | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/global-layout` | Sistem Yönetimi › Global Dizilim | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/page-controls` | Sistem Yönetimi › Sayfa Kontrolleri | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/seo` | Sistem Yönetimi › SEO | Yan menü + «Diğer» menüsü (3 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/settings` | Sistem Yönetimi › Global Ayarlar | Yan menü (1 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/system-health` | Sistem Yönetimi › Sistem Durumu | Yan menü + sekme (2 tık) | — | Aynı | Sayfanın kendi durumu (değişmedi) |
| `/admin/v1c2a-native-validation` | Sistem Yönetimi › sekmesiz (bilinçli) | Üst sekmenin sayfasındaki bağlantı ya da ⌘K | — | Aynı | Sayfanın kendi durumu (değişmedi) |

## Bilinçli olarak sekmesiz bırakılanlar

- `/admin/menu` — yalnız telefonda alt çubuktaki «Menü» ile açılır; 7 alanı ve telefonda en sık kullanılan 6 işi listeler.
- `/admin/etkinlik-studyosu`, `/admin/liste-studyosu`, `/admin/reklam-studyosu`, `/admin/teknoloji-studyosu`, `/admin/media-studio/reels` — üretim akışlarıdır; üst çubuktaki «Yeni içerik» ile açılır, üst çubukta akışın adı yazar.
- `/admin/social/reels` — eski Reels ekranı; Medya Stüdyosu alanında açılır, karşılığı `/admin/media-studio/reels`.
- `/admin/v1c2a-native-validation` — geliştirici doğrulama sayfası.

## 23 eski sosyal ekran — tek tek eşleştirme

Tek kaynak: `src/lib/admin/socialLegacyMap.ts`; tablo bu dosyadan üretildi. `socialLegacyMap.test.ts` tabloyu diskteki 23 `page.tsx` ile karşılaştırır: ekran silinirse ya da yeni ekran eklenirse test düşer. Yönlendirme yalnız `NEXT_PUBLIC_SOCIAL_STUDIO_V3` açıkken çalışır; bilinmeyen parametreler taşınır.

| # | Eski ekran | Yeni karşılığı | Durum | Yönlendirme | Eksik kalan |
|---|---|---|---|---|---|
| 1 | `/admin/social` — Paylaşım Masası | `/admin/sosyal/olustur` | Kısmi | Hayır, ekran duruyor | Kategori kuralları, otomatik paylaşım anahtarları, zorla yeniden paylaşım, eski yol belirteci, Facebook uygulaması bağlantısı (OAuth dönüşü bu adrese gelir), tanılama |
| 2 | `/admin/social/accounts` — Sosyal Hesaplar | `/admin/sosyal/hesaplar` | Kısmi | Hayır, ekran duruyor | Hesap bağlama / yeniden bağlama, bağlantı denetimi, duraklatma, kaldırma, yayın kapsamı, Facebook sayfa seçimi (OAuth dönüşü bu adrese gelir). Yeni ekran salt okur. |
| 3 | `/admin/social/agent` — Vekil Editör | — | Karşılığı yok | Hayır, ekran duruyor | Yeni karşılığı yok |
| 4 | `/admin/social/analytics` — Analiz | `/admin/sosyal/analiz` | Kısmi | Hayır, ekran duruyor | CSV ve PDF dışa aktarma, hesap raporları (dönem seçimi, elle ölçüm) |
| 5 | `/admin/social/automation` — Otomasyon Kuralları | `/admin/sosyal/otomasyonlar` | Tam karşılığı var | Evet (güvenli) | — |
| 6 | `/admin/social/calendar` — Planlı Paylaşımlar | `/admin/sosyal/takvim` | Tam karşılığı var | Evet (güvenli) | — |
| 7 | `/admin/social/comments` — Yorumlar | `/admin/sosyal/yorumlar` | Kısmi | Hayır, ekran duruyor | Çoklu seçimle toplu onay / ret, site yorumu durum sekmeleri, istek üzerine AI taslak |
| 8 | `/admin/social/gorsel` — Post Kartı | `/admin/kart-studyosu` | Başka alanda | Hayır, ekran duruyor | Medya Stüdyosu ekranı; çok görselli haberde kare başına görsel seçimi yalnız burada |
| 9 | `/admin/social/health` — Sistem Sağlığı ve Uyum | `/admin/sosyal/saglik` | Kısmi | Hayır, ekran duruyor | Veri silme / yetki kaldırma istekleri, işçi sayaçları |
| 10 | `/admin/social/history` — Yayın Geçmişi | `/admin/sosyal/paylasimlar` | Tam karşılığı var | Evet (güvenli) | — |
| 11 | `/admin/social/inbox` — Mesajlar | `/admin/sosyal/gelen-kutusu` | Kısmi | Hayır, ekran duruyor | Otomatik cevap ayarları (genel duraklatma, kaydetme, abonelik), AI taslak |
| 12 | `/admin/social/network` — İl Ağı | `/admin/sosyal/ag` | Kısmi | Hayır, ekran duruyor | Harita, il başına kurallar ve geçmiş |
| 13 | `/admin/social/overview` — Genel Bakış (eski) | `/admin/sosyal` | Kısmi | Hayır, ekran duruyor | Günlük / haftalık özet sayıları, açık kural sayısı, son kayıtlar. Bayrak kapalıyken açılış ekranı ve «Eski ekranlar» girişi budur. |
| 14 | `/admin/social/places` — Konumlar | — | Karşılığı yok | Hayır, ekran duruyor | Yeni karşılığı yok |
| 15 | `/admin/social/reels` — Reels | `/admin/media-studio/reels` | Başka alanda | Hayır, ekran duruyor | Medya Stüdyosu ekranı; adres ve parametreler zaten Medya Stüdyosuna çevriliyor (studioNav) |
| 16 | `/admin/social/settings` — Ayarlar | `/admin/sosyal/ayarlar` | Tam karşılığı var | Evet (güvenli) | — |
| 17 | `/admin/social/shares` — Hesaplara Paylaş | `/admin/sosyal/olustur` | Kısmi | Hayır, ekran duruyor | Belirsiz yayını onaylı yeniden gönderme, yayıncı kapsamlı haber listesi, telefondaki paylaşım merkezi (mobil menü bu adrese gider) |
| 18 | `/admin/social/sound` — İl Ses ve Renk | `/admin/media-studio/reels/ayarlar` | Başka alanda | Hayır, ekran duruyor | Medya Stüdyosu ekranı |
| 19 | `/admin/social/studio` — Video Stüdyosu | `/admin/media-studio/reels` | Başka alanda | Hayır, ekran duruyor | Medya Stüdyosu ekranı (karakter seçimi parametresi korunmalı) |
| 20 | `/admin/social/team` — Ekip ve Yetkiler | `/admin/sosyal/ekip` | Tam karşılığı var | Evet (güvenli) | — |
| 21 | `/admin/social/uncertain` — Belirsiz Yayınlar | `/admin/sosyal/paylasimlar?durum=belirsiz` | Kısmi | Hayır, ekran duruyor | İnsan onaylı yeniden gönderme yalnız eski ekranda (bilerek). Platformdan doğrulama yeni ekranda da var. |
| 22 | `/admin/social/workspace` — Çalışma Alanları | `/admin/sosyal/ekip?bolum=calisma-alanlari` | Tam karşılığı var | Evet (güvenli) | — |
| 23 | `/admin/social/workspace/accept` — Davet kabul | — | Karşılığı yok | Hayır, ekran duruyor | Davet belirteci adresin # bölümünde gelir; asla yönlendirilmez |

Toplam 23 · tam 6 · kısmi 10 · yok 3 · başka alan 4 · yönlendirilen 6

## Yetenek bilgisinin ortak kaynağı

| Soru | Yetkili kaynak |
|---|---|
| Hesap hangi biçimi yayımlayabilir? | `src/lib/social/accounts/capabilities.ts` (`supportedFormats`, `supportsReel`, `targetBlocker`, `automationBlocker`) — yayın motorunun gerçekten uyguladığı kural |
| Yönetim ekranları bunu nereden okur? | `src/lib/social/accounts/studioCapabilities.ts` — yukarıdaki kuraldan türetir. V3 hesap sayfası, içerik oluşturma, eski «Yetenek» sekmesi ve iletişim özeti artık aynı yeri okur |
| Müşteri paneli | `capabilityMatrix.ts` — **değiştirilmedi**, davranışı aynı |

## Açık kalan mimari işler

- Beş ayrı proje koleksiyonu (kurgu, AI video, kes-böl, liste, reklam) tek «proje» kaydında birleştirilmedi: veri taşıması ister, bu görevde yasaktır.
- Karşılığı kısmi olan 10 eski sosyal ekran: eksikleri yukarıdaki tabloda.
- Belirsiz yayını **yeniden gönderme** bilerek yalnız eski ekranda ve insan onayıyladır.
