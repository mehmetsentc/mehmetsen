# NaHaber Yönetim Paneli — Mevcut Harita (değişiklik öncesi)

Bu belge 23 Aralık 2026 tarihli `7cb8ea0` sürümündeki (canlıdaki sürüm) gerçek koddan çıkarıldı. Rota listesi `src/app/admin/**/page.tsx` dosyalarından, eski menü `src/components/admin/CMSSidebar.tsx` (bu çalışmada silindi; `git show 7cb8ea0:src/components/admin/CMSSidebar.tsx`) dosyasından, arka uç adresleri sayfa ve ilk bileşen kaynaklarından betikle okundu. Elle uydurulmuş rota ya da dosya adı yoktur.

## Özet

- Toplam yönetim rotası: **120**
- Değişiklik öncesi **üç ayrı kabuk** vardı:
  - CMS kabuğu — `CMSSidebar` (7 grup, yaklaşık 40 bağlantı) + her sayfanın kendi `CMSHeaderBar` üst çubuğu
  - Medya Stüdyosu kabuğu — `StudioSidebar` + `StudioHeader` (CMS menüsünün yanında ikinci menü)
  - Sosyal Medya V3 kabuğu — `SocialShell` kendi yan menüsü ve üst çubuğu
- Alanlar arası geçiş `WorkspaceSwitcher` açılır listesiyle yapılıyordu; kabuk her geçişte yeniden kuruluyordu.
- Eski sosyal ekranlar (`/admin/social/*`): **23** rota, V3 ile aynı işi yapan çift ekranlar.
- Eski menüde doğrudan bağlantısı olan rota: **33**; geri kalanı yalnız sayfa içi bağlantıyla ya da adres yazarak açılıyordu.

| Alan | Rota sayısı |
|---|---|
| Operasyon Merkezi | 9 |
| Haber Masası | 17 |
| Medya Stüdyosu | 21 |
| Sosyal Medya | 26 |
| AI Yönetimi | 26 |
| Yayıncı ve İl Ağı | 7 |
| Sistem Yönetimi | 14 |

Sütunlar: **Ekran** = sayfa dosyasının çizdiği ilk bileşen · **Yetki** = sekmeyi gösteren izin · **Arka uç** = kaynakta geçen `/api` adresleri (en çok 4) · **Menü sahibi** = değişiklik öncesi menüdeki yeri · **Durum** = tek sahip / çift / eski.

## Operasyon Merkezi

| Rota | Ekran (bileşen) | Yetki | Arka uç | Menü sahibi (önce) | Sorun (önce) | Durum |
|---|---|---|---|---|---|---|
| `/admin` | `admin/mobile/MobileHome` | agents:manage / ai:use / social:view (sayfa içi) | `/api/admin/newsroom-agents`, `/api/admin/agent-tasks`, `/api/admin/os-ops`, `/api/admin/social/publish-records` | CMS menüsü › Dashboard | Başlık «Dashboard» idi; Türkçe değil ve menü adıyla uyuşmuyordu. Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/analytics` | `—` | analytics:read | `/api/admin/analytics` | CMS menüsü › Analitik | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/dashboard` | `→ /admin` | alan izni (yönetici oturumu) | — | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | YÖNLENDİRME → `/admin` |
| `/admin/gorev-merkezi` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/gorev-merkezi` | CMS menüsü › Görev Merkezi | Tek genel görev sahibi; değişmedi, yalnız kabuğa bağlandı. Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/live-center` | `admin/os/AdminOsPageShell` | news:read | — | CMS menüsü › Canlı Haber Merkezi | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/menu` | `admin/mobile/MobileMenu` | news:read / news:create (sayfa içi) | — | Menüde yok (sayfa içi bağlantı) | Telefon menüsü eski düz bağlantı listesini yineliyordu. Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/most-read` | `—` | analytics:read | `/api/admin/most-read` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/newsroom` | `—` | ai:use | `/api/ai/status`, `/api/ai/queue`, `/api/ai/logs`, `/api/ai/pipeline` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/reports` | `admin/ReportsTable` | users:read | — | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |

## Haber Masası

| Rota | Ekran (bileşen) | Yetki | Arka uç | Menü sahibi (önce) | Sorun (önce) | Durum |
|---|---|---|---|---|---|---|
| `/admin/ai/news` | `—` | ai:use | `/api/admin/ai-assist` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/approvals` | `—` | news:read | — | CMS menüsü › Onay Bekleyenler | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/approvals/[id]` | `admin/mobile/MobileApprovalReview` | news:read | — | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/archive` | `admin/os/AdminOsPageShell` | news:read | — | CMS menüsü › Arşiv | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/authors` | `—` | yalnız süper yönetici, authors:read | — | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/editors` | `—` | yalnız süper yönetici, editors:read | — | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/events` | `admin/os/AdminOsPageShell` | news:read | `/api/admin/events/desk`, `/api/admin/events/desk/news`, `/api/events/sync`, `/api/admin/list-studio/events` | CMS menüsü › Etkinlikler | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/inbox` | `—` | news:read | `/api/admin/gmail/send`, `/api/admin/gmail/connect`, `/api/admin/gmail/messages`, `/api/admin/gmail/labels` | CMS menüsü › Mail Kutusu | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/job-classifieds` | `—` | news:publish | `/api/admin/job-classifieds` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/news` | `admin/social/TikTokPostDialog` | news:read | `/api/admin/ai-assist`, `/api/admin/crawler/articles/cluster`, `/api/admin/news/bulk-approve`, `/api/admin/editorial-review/batch` | CMS menüsü › Haberler | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/news/[id]/edit` | `admin/social/ReelTemplateGallery` | news:read | `/api/admin/social/reels/template-prefs`, `/api/admin/news`, `/api/admin/ai-editors`, `/api/admin/ai-assist` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/news/create` | `admin/AdminNewsEditor` | news:read | `/api/admin/news`, `/api/admin/ai-editors`, `/api/admin/ai-assist` | CMS menüsü › Yeni Haber | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/newsletter` | `—` | users:read | `/api/admin/newsletter` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/planlananlar` | `admin/os/AdminOsPageShell` | news:read | `/api/admin/social/scheduled-shares` | CMS menüsü › Planlananlar | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/posts` | `—` | news:read | — | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/quick` | `—` | news:create | — | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/submissions` | `—` | news:read | `/api/admin/submissions` | CMS menüsü › Okur Haberleri | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |

## Medya Stüdyosu

| Rota | Ekran (bileşen) | Yetki | Arka uç | Menü sahibi (önce) | Sorun (önce) | Durum |
|---|---|---|---|---|---|---|
| `/admin/ai-studyo` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/ai-studio` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/ai/video` | `—` | social:view | `/api/admin/ai-video-script` | Menüde yok (sayfa içi bağlantı) | Eski «AI video senaryosu» aracı; menüde yoktu, sahipsizdi. Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/etkinlik-studyosu` | `admin/os/AdminOsPageShell` | alan izni (yönetici oturumu) | `/api/admin/list-studio`, `/api/admin/social/reels/news` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Üretim akışı (sekme değil, «Yeni içerik» ile açılır) |
| `/admin/karakter-studyosu` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/characters`, `/api/admin/social/reels/voices`, `/api/admin/social/reels/preview` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/kart-studyosu` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/social/reels/news` | Stüdyo yan menüsü | P0: hassas haberde konu dışı şablon (Tarım takvimi vb.) seçilip önizlenebiliyordu; sunucuda da engel yoktu. İkinci yan menü + ikinci üst çubuk (stüdyo kabuğu). | Tek sahip |
| `/admin/kaydedilen-reels` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/social/reels/library` | CMS menüsü › Kaydedilen Reels | Aynı liste iki adreste: burada ve Reels Stüdyosu › Kaydedilenler. İkinci yan menü + ikinci üst çubuk (stüdyo kabuğu). | ÇİFT — `/admin/media-studio/reels?mode=library` ile aynı liste |
| `/admin/liste-studyosu` | `admin/os/AdminOsPageShell` | alan izni (yönetici oturumu) | `/api/admin/list-studio`, `/api/admin/social/reels/news` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Üretim akışı (sekme değil, «Yeni içerik» ile açılır) |
| `/admin/media-studio` | `media-studio/ImportScreen` | video:read | — | Stüdyo yan menüsü | İkinci yan menü + ikinci üst çubuk (stüdyo kabuğu). | Tek sahip |
| `/admin/media-studio/failed` | `media-studio/FailedScreen` | video:read | — | Stüdyo yan menüsü | İkinci yan menü + ikinci üst çubuk (stüdyo kabuğu). | Tek sahip |
| `/admin/media-studio/jobs` | `media-studio/JobsScreen` | video:read | — | Stüdyo yan menüsü | İkinci yan menü + ikinci üst çubuk (stüdyo kabuğu). | Tek sahip |
| `/admin/media-studio/library` | `media-studio/LibraryScreen` | video:read | — | Stüdyo yan menüsü | İkinci yan menü + ikinci üst çubuk (stüdyo kabuğu). | Tek sahip |
| `/admin/media-studio/reels` | `admin/social/ReelsStudio` | alan izni (yönetici oturumu) | `/api/reels/music`, `/api/admin/news`, `/api/admin/social/reels/custom-templates`, `/api/admin/social/reels/presets` | Stüdyo yan menüsü | İkinci yan menü + ikinci üst çubuk (stüdyo kabuğu). | Üretim akışı (sekme değil, «Yeni içerik» ile açılır) |
| `/admin/media-studio/reels/ayarlar` | `admin/social/ReelsStudioSettings` | social:view | `/api/admin/social/reels/voices`, `/api/admin/social/reels/personas` | CMS menüsü › Seslendirme Stüdyosu | İkinci yan menü + ikinci üst çubuk (stüdyo kabuğu). | Tek sahip |
| `/admin/media-studio/settings` | `media-studio/SettingsScreen` | video:read | — | Stüdyo yan menüsü | İkinci yan menü + ikinci üst çubuk (stüdyo kabuğu). | Tek sahip |
| `/admin/media-studio/workspaces/[id]` | `media-studio/WorkspaceScreen` | video:read | — | Stüdyo yan menüsü | İkinci yan menü + ikinci üst çubuk (stüdyo kabuğu). | Tek sahip |
| `/admin/reklam-studyosu` | `admin/os/AdminOsPageShell` | alan izni (yönetici oturumu) | `/api/admin/ad-studio`, `/api/reels/music` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Üretim akışı (sekme değil, «Yeni içerik» ile açılır) |
| `/admin/social/reels` | `admin/os/AdminOsPageShell` | alan izni (yönetici oturumu) | `/api/reels/music`, `/api/admin/news`, `/api/admin/social/reels/custom-templates`, `/api/admin/social/reels/presets` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/media-studio/reels (Medya Stüdyosu)` |
| `/admin/teknoloji-studyosu` | `admin/os/AdminOsPageShell` | alan izni (yönetici oturumu) | `/api/admin/list-studio`, `/api/admin/social/reels/news` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Üretim akışı (sekme değil, «Yeni içerik» ile açılır) |
| `/admin/video` | `admin/video/VideoCenter` | social:view / video:read | `/api/admin/social/story-projects`, `/api/admin/social/reels/news` | CMS menüsü › Projeler ve Üretim | İkinci yan menü + ikinci üst çubuk (stüdyo kabuğu). | Tek sahip |
| `/admin/videos` | `—` | video:read | — | Stüdyo yan menüsü | İkinci yan menü + ikinci üst çubuk (stüdyo kabuğu). | Tek sahip |
| `/admin/videos/queue` | `—` | video:read | — | Stüdyo yan menüsü | İkinci yan menü + ikinci üst çubuk (stüdyo kabuğu). | Tek sahip |

## Sosyal Medya

| Rota | Ekran (bileşen) | Yetki | Arka uç | Menü sahibi (önce) | Sorun (önce) | Durum |
|---|---|---|---|---|---|---|
| `/admin/hesap-merkezi` | `admin/social/SocialPlatformPanel` | social:view | `/api/admin/account-center`, `/api/admin/social-platform-stats`, `/api/admin/meta-webhook-register`, `/api/admin/social-platform-assign-city` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/smm` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/newsroom-agents` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/smm/queue` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/os-ops` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/social` | `admin/SocialAutomationDesk` | social:view | `/api/admin/social/category-rules`, `/api/admin/social/auto-share`, `/api/admin/social/force-reshare`, `/api/cron/social` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/otomasyonlar` |
| `/admin/social/accounts` | `admin/social/accounts/SocialAccountsWorkspace` | social:view | `/api/social/me`, `/api/social/accounts`, `/api/social/rules` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/hesaplar` |
| `/admin/social/agent` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/social/agent`, `/api/admin/social/agent/backfill` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/otomasyonlar` |
| `/admin/social/analytics` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/social/account-metrics`, `/api/admin/social/analytics` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/analiz` |
| `/admin/social/automation` | `admin/os/AdminOsPageShell` | social:view | `/api/social/rules`, `/api/social/accounts`, `/api/admin/social/automation/rules`, `/api/admin/social/automation/jobs` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/otomasyonlar` |
| `/admin/social/calendar` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/social/scheduled-shares` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/takvim` |
| `/admin/social/comments` | `admin/os/AdminOsPageShell` | social:view | `/api/social/accounts`, `/api/admin/social/comments`, `/api/admin/social/inbox/comments` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/yorumlar` |
| `/admin/social/gorsel` | `admin/social/SocialAdminNav` | social:view | `/api/admin/news` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/kart-studyosu (Medya Stüdyosu › Şablonlar)` |
| `/admin/social/health` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/social/health` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/saglik` |
| `/admin/social/history` | `admin/os/AdminOsPageShell` | social:view | `/api/social/history`, `/api/social/accounts` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/paylasimlar` |
| `/admin/social/inbox` | `admin/os/AdminOsPageShell` | social:view | `/api/social/accounts`, `/api/admin/social/inbox/conversations`, `/api/admin/social/inbox/settings` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/gelen-kutusu` |
| `/admin/social/network` | `admin/os/AdminOsPageShell` | social:view | — | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/ag` |
| `/admin/social/overview` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/social/publish-records`, `/api/admin/social/overview-stats`, `/api/admin/social/health`, `/api/social/accounts` | CMS menüsü › Eski Sosyal Ekranlar | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal` |
| `/admin/social/places` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/social/places` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/ag` |
| `/admin/social/settings` | `admin/os/AdminOsPageShell` | social:view | — | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/ayarlar` |
| `/admin/social/shares` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/social/publish-records`, `/api/social/me`, `/api/social/news`, `/api/social/accounts` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/olustur` |
| `/admin/social/sound` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/social/reels/branding`, `/api/admin/social/reels/preview` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/media-studio/reels/ayarlar (Medya Stüdyosu › Ayarlar)` |
| `/admin/social/studio` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/social/story-projects`, `/api/admin/characters`, `/api/admin/social/reels/voices`, `/api/admin/social/reels/preview` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/olustur` |
| `/admin/social/team` | `admin/os/AdminOsPageShell` | social:view | — | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/ekip` |
| `/admin/social/uncertain` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/social/publish-records` | Menüde yok (sayfa içi bağlantı) | Belirsiz yayın kuyruğuna yalnız eski kabuktan ulaşılıyordu; V3 göstergeleri buraya atıp bağlamı düşürüyordu. Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/paylasimlar?durum=belirsiz` |
| `/admin/social/workspace` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/social/workspaces` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/ekip` |
| `/admin/social/workspace/accept` | `admin/os/AdminOsPageShell` | social:view | `/api/admin/social/workspaces/invitations/accept` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | ESKİ — karşılığı: `/admin/sosyal/ekip` |
| `/admin/sosyal/[[...path]]` | `admin/sosyal/StudioRouter` | social:view (sayfa içi) | — | Sosyal V3 yan menüsü | Kendi yan menüsü + kendi üst çubuğu; alan değiştirince tam ekran kırmızı yükleyici (05:35). Üçüncü kabuk: kendi yan menüsü ve üst çubuğu. | Tek sahip |

## AI Yönetimi

| Rota | Ekran (bileşen) | Yetki | Arka uç | Menü sahibi (önce) | Sorun (önce) | Durum |
|---|---|---|---|---|---|---|
| `/admin/ai-agents` | `admin/os/AdminOsPageShell` | agents:manage | `/api/admin/newsroom-agents` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/ai-editors` | `—` | ai:use | `/api/admin/ai-editors` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/ai-editors/[id]` | `—` | ai:use | `/api/admin/ai-editors`, `/api/admin/editorial-memory/coverage` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/ai-instructions` | `admin/os/AdminOsPageShell` | ai:instructions | `/api/admin/instructions` | CMS menüsü › Talimatlar ve Hafıza | «Varsayılanları yükle» (seed) sayfanın ana düğmesiydi; okunamayan veri «0 set» görünüyordu. Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/ai-learning` | `admin/os/AdminOsPageShell` | ai:configure | `/api/admin/proposals` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/ai-logs` | `admin/os/AdminOsPageShell` | logs:view / ai:configure | `/api/admin/os-ops` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/ai-memory` | `admin/os/AdminOsPageShell` | ai:configure | `/api/admin/os-ops` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/ai-models` | `admin/os/AdminOsPageShell` | ai:models / ai:configure | `/api/admin/os-ops` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/ai-org` | `admin/os/AdminOsPageShell` | agents:manage | `/api/admin/newsroom-agents` | CMS menüsü › AI Ekip | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/ai-performance` | `admin/os/AdminOsPageShell` | ai:use | `/api/admin/os-ops` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/ai-tasks` | `admin/os/AdminOsPageShell` | ai:use | `/api/admin/agent-tasks` | CMS menüsü › AI Görevler | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/ai-usage` | `admin/os/AdminOsPageShell` | ai:use | `/api/admin/ai-usage` | CMS menüsü › AI Maliyet | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/crawler` | `admin/os/AdminOsPageShell` | news:read | `/api/admin/crawler/dashboard` | CMS menüsü › Crawler ve Kaynaklar | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/crawler/ai-cost` | `admin/os/AdminOsPageShell` | news:read | `/api/admin/crawler/ai-dispatch` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/crawler/ai-dispatch` | `admin/os/AdminOsPageShell` | news:read | `/api/admin/crawler/ai-dispatch` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/crawler/ai-drafts` | `admin/os/AdminOsPageShell` | news:read | `/api/admin/crawler/ai-drafts` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/crawler/clusters` | `admin/os/AdminOsPageShell` | news:read | `/api/admin/crawler/clusters`, `/api/admin/crawler/clusters/bulk` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/crawler/clusters/[id]` | `admin/os/AdminOsPageShell` | news:read | `/api/admin/crawler/clusters` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/crawler/discover` | `admin/os/AdminOsPageShell` | news:read | `/api/admin/crawler/discover`, `/api/admin/crawler/sources` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/crawler/failures` | `admin/os/AdminOsPageShell` | news:read | `/api/admin/crawler/failures` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/crawler/health` | `admin/os/AdminOsPageShell` | news:read | `/api/admin/crawler/health` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/crawler/pre-ai` | `—` | news:read | — | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/crawler/queue` | `admin/os/AdminOsPageShell` | news:read | `/api/admin/crawler/queue`, `/api/admin/crawler/queue/bulk` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/crawler/raw-articles` | `admin/os/AdminOsPageShell` | news:read | `/api/admin/crawler/articles`, `/api/admin/crawler/articles/ai-publish`, `/api/admin/crawler/articles/bulk`, `/api/admin/crawler/editorial/open` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/crawler/sources` | `admin/crawler/SourceAddWizard` | news:read | `/api/admin/crawler/sources`, `/api/admin/crawler/test`, `/api/admin/crawler/discover`, `/api/admin/crawler/sources/settings` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/feed-quality` | `admin/os/AdminOsPageShell` | algorithm:view | `/api/admin/feed-quality` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |

## Yayıncı ve İl Ağı

| Rota | Ekran (bileşen) | Yetki | Arka uç | Menü sahibi (önce) | Sorun (önce) | Durum |
|---|---|---|---|---|---|---|
| `/admin/canonical-drafts/rights` | `admin/os/AdminOsPageShell` | news:edit | `/api/admin/canonical-news`, `/api/admin/canonical-news/rights-bulk`, `/api/admin/canonical-news/rights-queue`, `/api/admin/canonical-news/rights-queue/finalize-cohort` | CMS menüsü › Yayın Hakları | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/ekip` | `admin/os/AdminOsPageShell` | yalnız süper yönetici, users:assign_role | `/api/admin/staff/assignments` | CMS menüsü › İl Ekipleri | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/locations` | `admin/os/AdminOsPageShell` | locations:manage | `/api/admin/city-ops` | CMS menüsü › 81 İl ve Lokasyon | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/publishers` | `admin/os/AdminOsPageShell` | system:settings | `/api/admin/publishers`, `/api/admin/publishers/bootstrap` | CMS menüsü › Yayıncılar | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/publishers/[id]` | `admin/os/AdminOsPageShell` | system:settings | `/api/admin/publishers`, `/api/admin/publishers/claims` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/roles` | `admin/os/AdminOsPageShell` | roles:manage | `/api/admin/os-ops` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/users` | `admin/staff/StaffAccessEditor` | yalnız süper yönetici, users:read | `/api/admin/staff/assignments` | CMS menüsü › Kullanıcılar ve Roller | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |

## Sistem Yönetimi

| Rota | Ekran (bileşen) | Yetki | Arka uç | Menü sahibi (önce) | Sorun (önce) | Durum |
|---|---|---|---|---|---|---|
| `/admin/ads` | `—` | seo:edit | `/api/admin/ads` | CMS menüsü › Reklam Alanları | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/api-management` | `—` | system:api_keys | — | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/api-merkezi` | `admin/apiMerkezi/ApiMerkezi` | system:api_keys | — | CMS menüsü › API Merkezi | Tek API yetkilisi; değişmedi. Bayrak kapalıyken sekme «API Yönetimi» adıyla görünür. Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/api-merkezi/[section]` | `admin/apiMerkezi/ApiMerkezi` | system:api_keys | — | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/audit-logs` | `admin/os/AdminOsPageShell` | logs:view | `/api/admin/os-ops` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/categories` | `admin/os/AdminOsPageShell` | news:read | — | CMS menüsü › Kategoriler | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/cron` | `admin/QueueItemEditor` | cron:read | `/api/admin/cron/runs`, `/api/admin/newsroom/flush-pending`, `/api/admin/newsroom/process-now`, `/api/admin/queue` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/feed-algorithm` | `admin/os/AdminOsPageShell` | algorithm:view | `/api/admin/feed-algorithm/ops`, `/api/admin/proposals` | CMS menüsü › Algoritma | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/global-layout` | `admin/os/AdminOsPageShell` | pages:manage | `/api/admin/page-layouts` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/page-controls` | `admin/os/AdminOsPageShell` | pages:manage | `/api/admin/page-layouts` | CMS menüsü › Sayfa ve Dizilim | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/seo` | `—` | seo:read | `/api/admin/ai-assist` | Menüde yok (sayfa içi bağlantı) | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/settings` | `admin/os/AdminOsPageShell` | system:settings | `/api/admin/site-settings`, `/api/admin/migrate/fix-timestamps`, `/api/admin/migrate/backfill-published-at` | CMS menüsü › Global Ayarlar | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/system-health` | `admin/os/AdminOsPageShell` | system:settings | `/api/admin/os-ops` | CMS menüsü › Sağlık ve Loglar | Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
| `/admin/v1c2a-native-validation` | `video/V1C2ANativeValidationClient` | alan izni (yönetici oturumu) | `/api/health` | Menüde yok (sayfa içi bağlantı) | Geliştirici doğrulama sayfası; menüde yer almaz (bilinçli). Yaklaşık 40 bağlantılı düz yan menü; her sayfa kendi üst çubuğunu çiziyordu. | Tek sahip |
