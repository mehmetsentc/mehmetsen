# NaHaber yönetim route envanteri (UI-OS-1, 21.12.2026)

Kaynak: koddan salt okunur tarama (`src/app/admin/**/page.tsx` 120 sayfa, `src/app/social-studio/**/page.tsx` 15 sayfa). API sütunları en iyi çaba ile grep'ten çıkarıldı; canlıda tıklanarak doğrulanmadı.

## Kabuklar (shell)

| Kod | Dosya | Ne zaman |
|---|---|---|
| CMS | `src/app/admin/layout.tsx` → `CMSSidebar` + `CMSHeader`/`AdminOsPageShell` + `JobTracker` | Varsayılan `/admin/*` |
| MS-V2 | `StudioWorkspace` (`StudioSidebar` + `StudioHeader`) | `NEXT_PUBLIC_MEDIA_STUDIO_V2_SHELL_ENABLED` ve `studioLocation(path)` eşleşirse |
| MSS | `src/app/admin/media-studio/layout.tsx` → `MediaStudioShell` | `isMediaStudioEnabled()` değilse 404 |
| SOS-V3 | `/admin/sosyal` → `StudioRouter` → `SocialShell` | `NEXT_PUBLIC_SOCIAL_STUDIO_V3=1` ise CMS çerçevesi kalkar |
| CSS | `src/app/social-studio/layout.tsx` → `StudioShell` | `SOCIAL_WORKSPACES_ENABLED` veya inceleyici erişimi |

Bütün `/admin` sayfaları `AdminGuard` (oturum + `canAccessCms`) arkasındadır. Menüdeki `requiredPermissions` yalnız görünürlüktür, güvenlik sınırı değildir; asıl yetki API'lerde.

## Route tablosu

| Route | Kabuk | Ana bileşen | Okuma | Yazma | Not |
|---|---|---|---|---|---|
| /admin | CMS | NewsroomOsDashboard | Firestore sayımları + onSnapshot (3), newsroom-agents, agent-tasks, os-ops | – | |
| /admin/ads | CMS | – | /api/admin/ads | ads CRUD | seo:edit |
| /admin/ai-agents · ai-org | CMS | AdminOsPageShell | newsroom-agents | newsroom-agents POST (ai-org) | agents:manage |
| /admin/ai-editors(/[id]) | CMS | EDITOR_REGISTRY | ai-editors | ai-editors POST/PATCH | |
| /admin/ai-instructions · ai-learning · ai-memory | CMS | AdminOsPageShell | instructions / proposals / os-ops memory | POST | |
| /admin/ai-logs · audit-logs | CMS | AdminOsPageShell | os-ops audit | – | aynı API, iki sayfa |
| /admin/ai-models · ai-performance · ai-usage | CMS | AdminOsPageShell | os-ops / ai-usage | – | ai-models, ai-performance menüde yok |
| /admin/ai-studyo · karakter-studyosu | CMS / MS-V2 | AiStudio / CharacterStudio | ai-studio, characters | POST | |
| /admin/ai-tasks | CMS | AdminOsPageShell | agent-tasks | POST | |
| /admin/ai/news · ai/video | CMS | CMSHeader | – | ai-assist / ai-video-script | ai/video menüde yok |
| /admin/analytics | CMS | – | /api/admin/analytics | – | |
| /admin/api-management | CMS | – | Firestore | Firestore | menüde yok |
| /admin/api-merkezi(/[section]) | CMS | ApiMerkezi | api-center | api-center | sunucu bayrağı API_CENTER_ADMIN_ENABLED |
| /admin/approvals | – | – | – | – | **yönlendirme** → /admin/news?filter=pending |
| /admin/approvals/[id] | CMS | MobileApprovalReview | adminNewsService | approve/reject | |
| /admin/archive | CMS | adminArchiveService | Firestore | – | |
| /admin/authors · editors | CMS | – | Firestore users | Firestore | yalnız mobil menü / komut paleti |
| /admin/canonical-drafts/rights | CMS | AdminOsPageShell | rights-queue, rights, source-overlap | rights, publish, rights-bulk, finalize-cohort | P16 |
| /admin/categories | CMS | sabit DEFAULT_CATEGORIES | – | – | salt okunur |
| /admin/crawler/* (dashboard, ai-cost, ai-dispatch, ai-drafts, clusters(/[id]), discover, failures, health, queue, pre-ai, raw-articles, sources) | CMS | CrawlerSubnav | /api/admin/crawler/* | bulk, sources PATCH/POST, test, ai-publish | pre-ai = queue'nun takma adı |
| /admin/cron | CMS | CrawlerCronPanel | cron/runs | flush-pending, process-now, queue, cron/trigger, queue DELETE | |
| /admin/dashboard | – | – | – | – | **yönlendirme** → /admin |
| /admin/ekip | CMS | StaffAccessEditor | staff/assignments | POST | |
| /admin/etkinlik-studyosu · liste-studyosu · teknoloji-studyosu | CMS / MS-V2 | ListStudio | list-studio | POST/DELETE | |
| /admin/events | CMS | EventDesk (?eski=1 eski ekran) | events/desk | desk/news, desk/voice, events/sync | |
| /admin/feed-algorithm | CMS | AdminOsPageShell | feed-algorithm/ops | PUT ops, proposals | algorithm:manage |
| /admin/feed-quality | CMS | AdminOsPageShell | feed-quality | – | hiçbir yerden bağlantı yok |
| /admin/global-layout · page-controls | CMS | AdminOsPageShell | page-layouts | PUT (page-controls) | |
| /admin/gorev-merkezi | CMS / MS-V2 | GorevMerkezi | gorev-merkezi | – | «Görev Merkezi» = «Üretim Merkezi» |
| /admin/hesap-merkezi | CMS | SocialPlatformPanel | account-center | account-center, webhook-register | super_admin |
| /admin/inbox | CMS | Gmail | gmail/* | gmail/* | «Mail Kutusu» |
| /admin/job-classifieds · newsroom · seo · newsletter · most-read | CMS | – | – | – | yalnız mobil menü / komut paleti |
| /admin/kaydedilen-reels | CMS | ReelLibraryPanel | reels/library | panel | MS «Kaydedilen Reels» ile aynı bileşen |
| /admin/kart-studyosu | CMS / MS-V2 | CardStudio | reels/news | – | |
| /admin/live-center | CMS | – | Firestore onSnapshot | – | |
| /admin/locations | CMS | – | city-ops | PUT city-ops | |
| /admin/media-studio(/jobs, library, failed, settings, workspaces/[id], reels, reels/ayarlar) | MSS | *Screen / ReelsStudio | media-studio, reels/* | media-studio, reels/render… | bayrak kapalıysa 404 |
| /admin/menu | CMS | MobileMenu | – | – | masaüstünde /admin'e yönlenir |
| /admin/news(/create, /[id]/edit) | CMS | AdminNewsEditor, RawArticlesPanel… | adminNewsService (Firestore), share-status, same-story | news PUT/POST, bulk-approve, editorial-review/batch | |
| /admin/planlananlar · social/calendar | CMS (?studyo=1 → MS-V2) | ScheduledShares | scheduled-shares | PATCH | aynı bileşen |
| /admin/posts · quick | – | – | – | – | **yönlendirme** |
| /admin/publishers(/[id]) | CMS | AdminOsPageShell | publishers | bootstrap, claims approve/reject, feature-access | |
| /admin/reklam-studyosu | CMS / MS-V2 | AdStudio | ad-studio | POST/DELETE | |
| /admin/reports | CMS | ReportsTable | Firestore | Firestore | menüde yok |
| /admin/roles | CMS | AdminOsPageShell | os-ops roles | – | |
| /admin/settings | CMS | AdminOsPageShell | site-settings | PUT, migrate/* | system:settings |
| /admin/smm(/queue) | CMS | TurkeySmmMap | newsroom-agents, os-ops | POST | |
| /admin/social/* (26 sayfa: overview, accounts, agent, analytics, automation, calendar, comments, gorsel, health, history, inbox, network, places, reels, settings, shares, sound, studio, team, uncertain, workspace(/accept), kök «Paylaşım Masası») | CMS | components/admin/social/* | /api/social/*, /api/admin/social/* | share, rules, auto-share, publish-records… | V3 açıkken yalnız «Eski Sosyal Ekranlar» ile |
| /admin/sosyal/[[...path]] | SOS-V3 | StudioRouter → *View | /api/admin/social/studio/*, inbox, scheduled-shares, analytics, health | studio/*, inbox, comments, scheduled-shares | social:view + ekran bazlı `need` |
| /admin/submissions | CMS | – | submissions | PATCH | «Okur Haberleri» |
| /admin/system-health | CMS | AdminOsPageShell | os-ops health | – | |
| /admin/users | CMS | StaffAccessEditor | Firestore users | Firestore, staff/assignments | users:assign_role / ban |
| /admin/v1c2a-native-validation | CMS | – | /api/health | – | yalnız iç doğrulama |
| /admin/video | CMS / MS-V2 | VideoCenter | reels/news, story-projects | story-projects | |
| /admin/videos(/queue) | CMS / MS-V2 | VideoLibraryAdminClient / FirestoreVideoQueueClient | videos/library veya Firestore | library POST/PUT | VIDEO_LIBRARY_ENABLED |
| /social-studio/* (15 sayfa) | CSS | Overview, AccountCenter, ContentComposer, PostCenter, Team… | /api/social-studio/workspaces/* | aynı | calendar, inbox, engagement, analytics = «Yakında» yer tutucu |

## Aynı özelliğe birden fazla giriş

| Özellik | Giriş noktaları | Aynı bileşen mi? |
|---|---|---|
| Sosyal medya bütünü | /admin/social/* · /admin/sosyal/* · /social-studio/* | Hayır; ilk ikisi çoğunlukla aynı API, üçüncüsü ayrı veri modeli |
| Hesaplar | social/accounts · sosyal/hesaplar · hesap-merkezi · social-studio/accounts | Hayır |
| Gelen kutusu / yorumlar | social/inbox, social/comments · sosyal/gelen-kutusu, sosyal/yorumlar | Farklı bileşen, aynı API |
| Yayın takvimi | planlananlar = social/calendar = MS «Yayın Takvimi» · sosyal/takvim | İlk üçü aynı (ScheduledShares); V3 ayrı görünüm, aynı API |
| «Ekip ve Yetkiler» | /admin/users · social/team · sosyal/ekip · social-studio/team | 4 farklı ekran, aynı ad |
| Görev / Üretim Merkezi | CMS «Görev Merkezi» · MS «Üretim Merkezi» · JobTracker «Görev Merkezi →» | Aynı sayfa, iki ad |
| Kaydedilen Reels | /admin/kaydedilen-reels · media-studio/reels?mode=library | Aynı ReelLibraryPanel, farklı kabuk |
| Reels stüdyosu | media-studio/reels · social/reels · video?sekme=reels | Aynı ReelsStudio |
| Onaylar | /admin/approvals · /admin/news?filter=pending | Aynı hedef (yönlendirme) |
| Medya navigasyonu | CMSSidebar medya grubu · AdminSectionTabs · STUDIO_SECTIONS · media-studio/routes.ts | 4 ayrı tanım |

## Bayrağa bağlı olası kırık bağlantılar

- `isMediaStudioEnabled()` kapalıysa: CMSSidebar «Seslendirme Stüdyosu», AdminSectionTabs «Hızlı Reels» / «Seslendirme Stüdyosu», MobileMenu «Reels stüdyosu», MobileCreateSheet ve sosyal ayar hub'larındaki bağlantılar 404 verir (STUDIO_SECTIONS doğru kapılı).
- API Merkezi: menü `NEXT_PUBLIC_API_CENTER_ADMIN_ENABLED`, sayfa `API_CENTER_ADMIN_ENABLED` okur; yalnız biri açıksa menü ile sayfa çelişir.

## Hiçbir menüden ulaşılmayan sayfalar

/admin/api-management, /admin/ai-logs, /admin/ai-performance, /admin/ai/video, /admin/feed-quality, /admin/reports, /admin/crawler/pre-ai (takma ad), /admin/videos/queue, /admin/v1c2a-native-validation. Yalnız mobil menü ve komut paletinde olanlar: job-classifieds, newsroom, ai/news, seo, newsletter, most-read, editors, authors, crawler/raw-articles.

---

## UI-OS-1 kapanış: 135 route → 7 çalışma alanı (21.12.2026)

Tek kaynak `src/lib/admin/workspaces.ts`. `src/lib/admin/workspaces.uios1.test.ts` dosya sistemini tarar: 135 sayfanın hepsinin bir çalışma alanına düştüğünü ve her alanın giriş sayfasının var olduğunu doğrular. Tablo aynı tanımdan üretildi.

- **Menüde:** kenar çubuğu, Medya Stüdyosu menüsü, Sosyal kabuk ve mobil menüdeki sabit `href` metinleriyle eşleştirildi. Bu yaklaşık bir tespittir. Dinamik kurulan bağlantılar (örneğin Sosyal V3 alt sayfaları, `?sekme=` bağlantıları) "–" görünebilir.
- **Görsel test:** yerel fikstür ortamında (sahte veri, Firebase'e bağlantı yok) tarayıcıda açılıp incelenen sayfalar. Ayrıntı `UI_OS_1_RAPOR.md` bölüm F'de.
- **Değişmeyenler:** hiçbir route silinmedi ya da taşınmadı. `/social-studio/*` birleştirilmedi. Hiçbir bayrak değeri değiştirilmedi.

### Bu çalışmada yapılan route/menü düzeltmeleri

| Konu | Önce | Sonra |
|---|---|---|
| Ad birliği | "Üretim Merkezi" (Medya Stüdyosu) ve "Görev Merkezi" (CMS) aynı sayfa | Her yerde "Görev Merkezi" (`studioNav`, JobProgress, PickersV2) |
| Yinelenen menü satırları | Medya grubunda Üretimler ve Takvim CMS'teki satırların kopyasıydı | Kaldırıldı. Sayfalar yerinde, CMS satırlarından ulaşılır. |
| Grup adları | 6 grup, farklı adlar | 7 çalışma alanı adı. Grup kimlikleri korunduğu için kullanıcının açık/kapalı tercihi bozulmaz. |
| Reklam Alanları | Medya grubunda | Sistem Yönetimi |
| Kaydedilen Reels | Sosyal / CMS karışık | Medya Stüdyosu |
| 404 veren bağlantılar | `MEDIA_STUDIO_ENABLED` kapalıyken mobil menü, Oluştur sayfası, bölüm sekmeleri ve Sosyal Ayarlar `/admin/media-studio/*` gösteriyordu | `isAdminRouteAvailable()` bu bağlantıları gizliyor. Bayrak değeri değişmedi (`routeAvailability.uios1.test.ts`). |
| API Merkezi | Menü `NEXT_PUBLIC_API_CENTER_ADMIN_ENABLED`, sayfa sunucu `API_CENTER_ADMIN_ENABLED` okuyor | Bayrak değerleri değişmedi. Sayfa kapalıyken artık 404 yerine «API Merkezi bu ortamda kapalı» açıklaması ve geri dönüş bağlantısı gösteriliyor (`FeatureOffNotice`, ekran 31). Canlıdaki iki bayrağın değerleri okunmadı: **canlı uyum BLOCKED** |

### Tam tablo

Durum: DONE = fikstürle dolu veya hedef durumda görsel olarak doğrulandı · PARTIAL = açıldı ve taşma ölçüldü ama dolu durum eksik · NOT TESTED = yalnız çalışma alanı eşlemesi (birim test). Canlı veriyle doğrulama tüm satırlar için **BLOCKED** (canlıya erişim bu görevde yok). Sayılar: DONE 8 · PARTIAL 12 · NOT TESTED 115 (toplam 135).

| # | Route | Çalışma alanı | Kabuk | Bayrak / erişim | Menüde | Durum | Kanıt / not |
|---|---|---|---|---|---|---|---|
| 1 | `/admin` | Operasyon Merkezi | CMS | AdminGuard (+ sayfa içi izin) | evet | PARTIAL | 1440+375 matris: taşma yok; 1440 dolu (15); 375 mobil ana sayfa Firestore'dan doğrudan okur → 'okunamadı' (08) |
| 2 | `/admin/ads` | Sistem Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 3 | `/admin/ai-agents` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 4 | `/admin/ai-editors` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 5 | `/admin/ai-editors/[id]` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 6 | `/admin/ai-instructions` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 7 | `/admin/ai-learning` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 8 | `/admin/ai-logs` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 9 | `/admin/ai-memory` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 10 | `/admin/ai-models` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 11 | `/admin/ai-org` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | PARTIAL | 1440+375 matris: taşma yok; fikstürle açıldı, ekran görüntüsü alınmadı |
| 12 | `/admin/ai-performance` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 13 | `/admin/ai-studyo` | Medya Stüdyosu | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 14 | `/admin/ai-tasks` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | PARTIAL | 1440+375 matris: taşma yok; fikstürle açıldı, ekran görüntüsü alınmadı |
| 15 | `/admin/ai-usage` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | DONE | 1440+375 matris: taşma yok; dolu (27) |
| 16 | `/admin/ai/news` | Haber Masası | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 17 | `/admin/ai/video` | Medya Stüdyosu | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 18 | `/admin/analytics` | Operasyon Merkezi | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 19 | `/admin/api-management` | Sistem Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 20 | `/admin/api-merkezi` | Sistem Yönetimi | CMS | API_CENTER_ADMIN_ENABLED (sayfa) · NEXT_PUBLIC_API_CENTER_ADMIN_ENABLED (menü) | evet | DONE | 1440+375 matris: taşma yok; bayrak kapalıyken 404 yerine açıklama (31); bayrak değeri değişmedi |
| 21 | `/admin/api-merkezi/[section]` | Sistem Yönetimi | CMS | API_CENTER_ADMIN_ENABLED (sayfa) · NEXT_PUBLIC_API_CENTER_ADMIN_ENABLED (menü) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 22 | `/admin/approvals` | Haber Masası | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 23 | `/admin/approvals/[id]` | Haber Masası | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 24 | `/admin/archive` | Haber Masası | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 25 | `/admin/audit-logs` | Sistem Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 26 | `/admin/authors` | Haber Masası | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 27 | `/admin/canonical-drafts/rights` | Yayıncı ve Organizasyon | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 28 | `/admin/categories` | Sistem Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 29 | `/admin/crawler` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | PARTIAL | 1440+375 matris: taşma yok; fikstürle açıldı, ekran görüntüsü alınmadı |
| 30 | `/admin/crawler/ai-cost` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 31 | `/admin/crawler/ai-dispatch` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 32 | `/admin/crawler/ai-drafts` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 33 | `/admin/crawler/clusters` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 34 | `/admin/crawler/clusters/[id]` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 35 | `/admin/crawler/discover` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 36 | `/admin/crawler/failures` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 37 | `/admin/crawler/health` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 38 | `/admin/crawler/pre-ai` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 39 | `/admin/crawler/queue` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 40 | `/admin/crawler/raw-articles` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | DONE | 1440+375 matris: taşma yok; dolu (28) |
| 41 | `/admin/crawler/sources` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 42 | `/admin/cron` | Sistem Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 43 | `/admin/dashboard` | Operasyon Merkezi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 44 | `/admin/editors` | Haber Masası | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 45 | `/admin/ekip` | Yayıncı ve Organizasyon | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 46 | `/admin/etkinlik-studyosu` | Medya Stüdyosu | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 47 | `/admin/events` | Haber Masası | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 48 | `/admin/feed-algorithm` | Sistem Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 49 | `/admin/feed-quality` | Kaynak ve AI Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 50 | `/admin/global-layout` | Sistem Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 51 | `/admin/gorev-merkezi` | Operasyon Merkezi | CMS | AdminGuard (+ sayfa içi izin) | evet | PARTIAL | 1440+375 matris: taşma yok; fikstürle açıldı, ekran görüntüsü alınmadı |
| 52 | `/admin/hesap-merkezi` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 53 | `/admin/inbox` | Haber Masası | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 54 | `/admin/job-classifieds` | Haber Masası | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 55 | `/admin/karakter-studyosu` | Medya Stüdyosu | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 56 | `/admin/kart-studyosu` | Medya Stüdyosu | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 57 | `/admin/kaydedilen-reels` | Medya Stüdyosu | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 58 | `/admin/liste-studyosu` | Medya Stüdyosu | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 59 | `/admin/live-center` | Operasyon Merkezi | CMS | AdminGuard (+ sayfa içi izin) | evet | DONE | 1440+375 matris: taşma yok; dolu (30) |
| 60 | `/admin/locations` | Yayıncı ve Organizasyon | CMS | AdminGuard (+ sayfa içi izin) | evet | PARTIAL | 1440+375 matris: taşma yok; fikstürle açıldı, ekran görüntüsü alınmadı |
| 61 | `/admin/media-studio` | Medya Stüdyosu | MSS / MS-V2 | MEDIA_STUDIO_ENABLED (kapalıysa 404; menü bağlantısı gizlenir) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 62 | `/admin/media-studio/failed` | Medya Stüdyosu | MSS / MS-V2 | MEDIA_STUDIO_ENABLED (kapalıysa 404; menü bağlantısı gizlenir) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 63 | `/admin/media-studio/jobs` | Medya Stüdyosu | MSS / MS-V2 | MEDIA_STUDIO_ENABLED (kapalıysa 404; menü bağlantısı gizlenir) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 64 | `/admin/media-studio/library` | Medya Stüdyosu | MSS / MS-V2 | MEDIA_STUDIO_ENABLED (kapalıysa 404; menü bağlantısı gizlenir) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 65 | `/admin/media-studio/reels` | Medya Stüdyosu | MSS / MS-V2 | MEDIA_STUDIO_ENABLED (kapalıysa 404; menü bağlantısı gizlenir) | evet | DONE | 1440+375 matris: taşma yok; haber seçici dolu (17), 375 (34) |
| 66 | `/admin/media-studio/reels/ayarlar` | Medya Stüdyosu | MSS / MS-V2 | MEDIA_STUDIO_ENABLED (kapalıysa 404; menü bağlantısı gizlenir) | evet | DONE | 1440+375 matris: taşma yok; dolu (16) |
| 67 | `/admin/media-studio/settings` | Medya Stüdyosu | MSS / MS-V2 | MEDIA_STUDIO_ENABLED (kapalıysa 404; menü bağlantısı gizlenir) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 68 | `/admin/media-studio/workspaces/[id]` | Medya Stüdyosu | MSS / MS-V2 | MEDIA_STUDIO_ENABLED (kapalıysa 404; menü bağlantısı gizlenir) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 69 | `/admin/menu` | Operasyon Merkezi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 70 | `/admin/most-read` | Operasyon Merkezi | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 71 | `/admin/news` | Haber Masası | CMS | AdminGuard (+ sayfa içi izin) | evet | PARTIAL | 1440+375 matris: taşma yok; liste Firestore'dan okur, öykünücü çalıştırılmadı → bağlantı yok/hata durumu doğrulandı (01–03, 06, 07, 13), dolu liste NOT TESTED |
| 72 | `/admin/news/[id]/edit` | Haber Masası | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 73 | `/admin/news/create` | Haber Masası | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 74 | `/admin/newsletter` | Haber Masası | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 75 | `/admin/newsroom` | Operasyon Merkezi | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 76 | `/admin/page-controls` | Sistem Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 77 | `/admin/planlananlar` | Haber Masası | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 78 | `/admin/posts` | Haber Masası | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 79 | `/admin/publishers` | Yayıncı ve Organizasyon | CMS | AdminGuard (+ sayfa içi izin) | evet | PARTIAL | 1440+375 matris: taşma yok; fikstürle açıldı, ekran görüntüsü alınmadı |
| 80 | `/admin/publishers/[id]` | Yayıncı ve Organizasyon | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 81 | `/admin/quick` | Haber Masası | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 82 | `/admin/reklam-studyosu` | Medya Stüdyosu | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 83 | `/admin/reports` | Operasyon Merkezi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 84 | `/admin/roles` | Yayıncı ve Organizasyon | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 85 | `/admin/seo` | Sistem Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 86 | `/admin/settings` | Sistem Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | PARTIAL | 1440+375 matris: taşma yok; fikstürle açıldı, ekran görüntüsü alınmadı |
| 87 | `/admin/smm` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 88 | `/admin/smm/queue` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | PARTIAL | 1440+375 matris: taşma yok; fikstürle açıldı, ekran görüntüsü alınmadı |
| 89 | `/admin/social` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 90 | `/admin/social/accounts` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 91 | `/admin/social/agent` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 92 | `/admin/social/analytics` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 93 | `/admin/social/automation` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 94 | `/admin/social/calendar` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 95 | `/admin/social/comments` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 96 | `/admin/social/gorsel` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 97 | `/admin/social/health` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 98 | `/admin/social/history` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 99 | `/admin/social/inbox` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 100 | `/admin/social/network` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 101 | `/admin/social/overview` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 102 | `/admin/social/places` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 103 | `/admin/social/reels` | Medya Stüdyosu | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 104 | `/admin/social/settings` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 105 | `/admin/social/shares` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 106 | `/admin/social/sound` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 107 | `/admin/social/studio` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 108 | `/admin/social/team` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 109 | `/admin/social/uncertain` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 110 | `/admin/social/workspace` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 111 | `/admin/social/workspace/accept` | Sosyal Medya | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 112 | `/admin/sosyal/[[...path]]` | Sosyal Medya | SOS-V3 (bayrak kapalıysa CMS) | NEXT_PUBLIC_SOCIAL_STUDIO_V3 | – | DONE | 14 alt ekranın 14'ü 1440+375 matriste, taşma yok. Dolu görüntü: genel bakış (18), hesaplar (19, 32), gelen kutusu (20), yorumlar (21), paylaşımlar (22), takvim (23), analiz (24a/b, 33), izinler (25), oluştur (26). Otomasyonlar, ağ, ekip, sağlık, ayarlar: matrisle açıldı, görüntü alınmadı |
| 113 | `/admin/submissions` | Haber Masası | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 114 | `/admin/system-health` | Sistem Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | evet | PARTIAL | 1440+375 matris: taşma yok; fikstürle açıldı, ekran görüntüsü alınmadı |
| 115 | `/admin/teknoloji-studyosu` | Medya Stüdyosu | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 116 | `/admin/users` | Yayıncı ve Organizasyon | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 117 | `/admin/v1c2a-native-validation` | Sistem Yönetimi | CMS | AdminGuard (+ sayfa içi izin) | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 118 | `/admin/video` | Medya Stüdyosu | CMS | AdminGuard (+ sayfa içi izin) | evet | DONE | 1440+375 matris: taşma yok; dolu (29) |
| 119 | `/admin/videos` | Medya Stüdyosu | CMS | AdminGuard (+ sayfa içi izin) | evet | PARTIAL | 1440+375 matris: taşma yok; Firestore'a erişilemeyince 'video yok' yerine 'Kuyruk okunamadı' (gerçek düzeltme); dolu liste NOT TESTED |
| 120 | `/admin/videos/queue` | Medya Stüdyosu | CMS | AdminGuard (+ sayfa içi izin) | evet | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 121 | `/social-studio` | Sosyal Medya | CSS | SOCIAL_WORKSPACES_ENABLED / inceleyici | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 122 | `/social-studio/accounts` | Sosyal Medya | CSS | SOCIAL_WORKSPACES_ENABLED / inceleyici | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 123 | `/social-studio/accounts/[accountId]` | Sosyal Medya | CSS | SOCIAL_WORKSPACES_ENABLED / inceleyici | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 124 | `/social-studio/analytics` | Sosyal Medya | CSS | SOCIAL_WORKSPACES_ENABLED / inceleyici | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 125 | `/social-studio/brands` | Sosyal Medya | CSS | SOCIAL_WORKSPACES_ENABLED / inceleyici | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 126 | `/social-studio/calendar` | Sosyal Medya | CSS | SOCIAL_WORKSPACES_ENABLED / inceleyici | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 127 | `/social-studio/create` | Sosyal Medya | CSS | SOCIAL_WORKSPACES_ENABLED / inceleyici | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 128 | `/social-studio/creative` | Sosyal Medya | CSS | SOCIAL_WORKSPACES_ENABLED / inceleyici | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 129 | `/social-studio/engagement` | Sosyal Medya | CSS | SOCIAL_WORKSPACES_ENABLED / inceleyici | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 130 | `/social-studio/inbox` | Sosyal Medya | CSS | SOCIAL_WORKSPACES_ENABLED / inceleyici | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 131 | `/social-studio/invite` | Sosyal Medya | CSS | SOCIAL_WORKSPACES_ENABLED / inceleyici | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 132 | `/social-studio/posts` | Sosyal Medya | CSS | SOCIAL_WORKSPACES_ENABLED / inceleyici | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 133 | `/social-studio/queue` | Sosyal Medya | CSS | SOCIAL_WORKSPACES_ENABLED / inceleyici | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 134 | `/social-studio/settings` | Sosyal Medya | CSS | SOCIAL_WORKSPACES_ENABLED / inceleyici | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
| 135 | `/social-studio/team` | Sosyal Medya | CSS | SOCIAL_WORKSPACES_ENABLED / inceleyici | – | NOT TESTED | çalışma alanı eşlemesi birim testli; görsel/dolu durum denenmedi |
