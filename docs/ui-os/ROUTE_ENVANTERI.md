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
