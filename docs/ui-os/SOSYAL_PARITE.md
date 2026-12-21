# Sosyal ekranlar — Eski (`/admin/social/*`) ↔ Yeni Social Studio V3 (`/admin/sosyal`) işlev paritesi

- **Tarih:** 21 Ara 2026
- **Yöntem:** Yalnız kod okuma (statik). Sunucu çalıştırılmadı, canlıda denenmedi. **Canlı durum: NOT TESTED.**
- **Kapsam:** `src/app/admin/social/**` (eski) ve `src/app/admin/sosyal/[[...path]]` + `src/components/admin/sosyal/**` (V3). Yönlendirme: `src/components/admin/sosyal/nav.ts`, `StudioRouter.tsx`.
- V3 bayrağı: `NEXT_PUBLIC_SOCIAL_STUDIO_V3 === '1'` (`nav.ts:11`). Kapalıysa V3 yalnızca `/admin/social/overview` bağlantısı gösterir (`StudioRouter.tsx:31-37`).

## Durum anlamları

| Durum | Anlamı |
|---|---|
| VAR | V3'te aynı uç ya da aynı bileşenle tam karşılık var |
| KISMİ | V3'te var ama eksik (Not sütununda ne eksik olduğu yazıyor) |
| YOK | Yalnız eski ekranda var; V3'te karşılığı da doğrudan bağlantısı da yok |
| V3 BAĞLANTI | V3 bu işlevi kendisi yapmıyor, eski ekrana bağlantı veriyor |

## Özet sayım (76 işlev satırı)

| Durum | Sayı |
|---|---|
| VAR | 27 |
| KISMİ | 12 |
| YOK | 15 |
| V3 BAĞLANTI | 22 |

## Eski ekranlara erişim

- V3 kabuğunun alt kısmında «Eski ekranlar» bağlantısı var: `/admin/social/overview` (`SocialShell.tsx:128`). CMS menüsündeki «Eski Sosyal Ekranlar» öğesi de aynı adrese gidiyor (`CMSSidebar.tsx:310`). Eski ekranların sekme menüsü (`SocialAdminNav` → `src/lib/admin/socialStudioNav.ts:68-171`) bütün eski adresleri listeliyor. Yani hiçbir eski ekran **erişilemez durumda değil**.
- **V3'ün doğrudan bağlantı vermediği eski adresler** (yalnız «Eski ekranlar» → eski sekme menüsü yoluyla açılıyor):
  `/admin/social/agent`, `/admin/social/analytics`, `/admin/social/automation`, `/admin/social/calendar`, `/admin/social/comments`, `/admin/social/gorsel`, `/admin/social/history`, `/admin/social/reels`, `/admin/social/settings`, `/admin/social/shares`, `/admin/social/studio`, `/admin/social/team`, `/admin/social/workspace`, `/admin/social/workspace/accept` (davet bağlantısıyla açılıyor; menü bağlantısı gerekmiyor).
  Bunlardan automation, calendar, comments, history, team ve workspace'in işlevleri V3'te gömülü olarak var (aşağıdaki tabloya bakın).
- **V3'ün doğrudan bağlantı verdiği eski adresler:** `/admin/social/overview` (SocialShell.tsx:128), `/admin/social/uncertain` (Management.tsx:63, 69), `/admin/social/network` (Management.tsx:293), `/admin/social/health` (Management.tsx:404), `/admin/social/accounts` (Management.tsx:476; AccountWorkspace.tsx:240 `?hesap=`), `/admin/social/inbox` (Management.tsx:478), `/admin/social/sound` (Management.tsx:479), `/admin/social/places` (Management.tsx:480), `/admin/social` (Management.tsx:482), `/admin/media-studio/reels/ayarlar` (Management.tsx:481), `/admin/users` ve `/admin/ekip` (Management.tsx:437-438).

## Parite tablosu

Dosya yolları: `M` = `src/components/admin/sosyal/screens/Management.tsx`; diğer V3 ekranları `src/components/admin/sosyal/screens/` altında.

| Eski ekran (route) | İşlev | Uç (API) | V3 karşılığı (ekran/dosya:satır) | Durum | Not |
|---|---|---|---|---|---|
| `/admin/social/overview` | Özet sayaçlar (hesap, kural, son kayıt) | `GET /api/social/accounts`, `/api/social/rules`, `/api/social/history` | Genel Bakış — M:34-62 (`/api/admin/social/studio/accounts` data.tsx:111, `health` M:36, `scheduled-shares` M:37) | KISMİ | V3 kural sayısı ve son yayın kayıtlarını göstermiyor; mesaj/yorum/plan sayaçları eklenmiş |
| `/admin/social/overview` | Gün/hafta yayın başarı istatistiği | `GET /api/admin/social/overview-stats` | — | YOK | V3 bu ucu çağırmıyor |
| `/admin/social/overview` | Belirsiz yayın sayısı | `GET /api/admin/social/publish-records` (`total`) | M:63 (sayı `health` raporundan) | VAR | Sayı farklı uçtan okunuyor; tıklanınca eski Belirsiz ekranı açılıyor |
| `/admin/social/overview` | Sistem uyarıları | `GET /api/admin/social/health` | M:36, M:67-77 «Dikkat isteyenler» | VAR | |
| `/admin/social/accounts` | Hesap listesi, arama, süzgeç, gruplama | `GET /api/social/accounts`, `/api/social/me` | Hesaplarım — AccountsScreen.tsx:85-233 (`studio/accounts`, `/api/social/me` :92) | VAR | V3'te gruplama yerine il/bölge/marka/kategori/durum süzgeçleri ve kart/liste görünümü var |
| `/admin/social/accounts` | Yeni hesap bağlama (OAuth) | `POST /api/social/accounts/connect` (SocialAccountsManager.tsx:285) | Ayarlar → M:476 | V3 BAĞLANTI | V3'te «hesap bağla» düğmesi yok |
| `/admin/social/accounts` | Facebook sayfası seçme | `GET/POST /api/social/facebook-pages` | M:476 | V3 BAĞLANTI | |
| `/admin/social/accounts` | Yeniden bağlama (+etkileşim / gelen kutusu izni) | `POST /api/social/accounts/[id]/reconnect` (accountActions.ts:31) | Hesap Ayarları sekmesi — AccountWorkspace.tsx:240 | V3 BAĞLANTI | Bağlantı eski paneli `?hesap=` ile açıyor (SocialAccountsWorkspace.tsx:203 bu parametreyi okuyor) |
| `/admin/social/accounts` | Bağlantıyı denetle | `POST /api/social/accounts/[id]/check` | AccountWorkspace.tsx:240 | V3 BAĞLANTI | |
| `/admin/social/accounts` | Duraklat / etkinleştir | `PATCH /api/social/accounts/[id]` `{action}` | AccountWorkspace.tsx:240 | V3 BAĞLANTI | |
| `/admin/social/accounts` | Bağlantıyı kes | `DELETE /api/social/accounts/[id]` | AccountWorkspace.tsx:240 | V3 BAĞLANTI | Son onay gerektiren işlem; eski akışta kalıyor |
| `/admin/social/accounts` | Kopuk hesabı listeden sil | `DELETE /api/social/accounts/[id]?remove=1` | AccountWorkspace.tsx:240 | V3 BAĞLANTI | |
| `/admin/social/accounts` | Yayın kapsamını düzenleme (il, kategori, biçim) | `PATCH /api/social/accounts/[id]` (PublishScopeEditor.tsx:182) | AccountWorkspace.tsx:240; biçimler salt okunur :206 | V3 BAĞLANTI | |
| `/admin/social/accounts` | Platform izinleri (capability) görünümü | `GET /api/admin/social/health` (CapabilityTab.tsx) | AccountWorkspace.tsx:213-228; Platform İzinleri M:184-250 | VAR | Kayıtlı izin bilgisinden okunuyor |
| `/admin/social/accounts` | Hesabın yayın geçmişi | `GET /api/social/history?accountId=` (AccountDetailPanel.tsx:548) | Paylaşımlar sekmesi — PostsView.tsx:56 (`/api/admin/social/studio/posts`) | KISMİ | Uç `requireAccountManager` + `centralAccountExists` istiyor (studio/posts/route.ts:23), ama sekme `social:view` ile açılıyor (nav.ts:58). Merkez yöneticisi olmayan kullanıcıda veri gelmeyebilir — NOT TESTED |
| `/admin/social/agent` | Vekil Editör ayarlarını okuma/kaydetme | `GET/PUT /api/admin/social/agent` | — | YOK | V3'te bağlantı da yok |
| `/admin/social/agent` | Geçmiş verileri doldurma | `POST /api/admin/social/agent/backfill` | — | YOK | |
| `/admin/social/analytics` | Dönemsel rapor (7/14/30 gün) | `GET /api/admin/social/analytics` | Analizler — AnalyticsView.tsx:35, :49 | VAR | Hesap sekmesinde de var (AccountWorkspace.tsx:87) |
| `/admin/social/analytics` | Excel için CSV indirme | istemci (SocialReportPanel.tsx:67) | — | YOK | |
| `/admin/social/analytics` | PDF olarak kaydetme / yazdırma | istemci (SocialReportPanel.tsx:75-94) | — | YOK | |
| `/admin/social/analytics` | Hesap ölçüm raporu | `GET /api/admin/social/account-metrics` | — | YOK | |
| `/admin/social/analytics` | Hesabı şimdi ölçme | `POST /api/admin/social/account-metrics` (AccountReports.tsx:118) | — | YOK | |
| `/admin/social/automation` | Kural listeleme / oluşturma / düzenleme / silme | `GET/POST /api/social/rules`, `PATCH/DELETE /api/social/rules/[id]` | Otomasyonlar M:489-495; hesap sekmesi AccountWorkspace.tsx:88, :186-193 | VAR | Aynı `AutomationRulesPanel` bileşeni kullanılıyor |
| `/admin/social/automation` | Kural önizleme | `POST /api/social/rules/preview` | M:494 (aynı panel) | VAR | |
| `/admin/social/automation` | Eski yoldan devralma (handoff) | `POST /api/admin/social/automation/handoff` | M:494 (aynı panel) | VAR | |
| `/admin/social/automation` | İş kuyruğu, Threads kimliği, haber uygunluk izni | `/api/admin/social/automation/jobs`, `/threads-identity`, `POST /api/social/eligibility` | M:494 (aynı panel) | VAR | |
| `/admin/social/calendar` | Planlı paylaşımları listeleme | `GET /api/admin/social/scheduled-shares` | Yayın Takvimi — CalendarView.tsx:42 | VAR | |
| `/admin/social/calendar` | Bekleyen planın saatini değiştirme | `PATCH scheduled-shares {dueAt}` | CalendarView.tsx:264, :305 | VAR | |
| `/admin/social/calendar` | Planı iptal etme | `PATCH scheduled-shares {cancel}` | CalendarView.tsx:314 | VAR | |
| `/admin/social/calendar` | Başarısız / iptal / atlanmış planı yeniden planlama | `PATCH scheduled-shares {dueAt}` (ScheduledShares.tsx:144-161) | CalendarView.tsx:254 | KISMİ | V3'te yalnız `queued` durumundaki plan düzenlenebiliyor (`editable = status === 'queued'`) |
| `/admin/social/calendar` (ve paylaşım akışı) | Yeni plan oluşturma | `POST scheduled-shares` (ManualShareFlow.tsx:383) | İçerik Oluştur — ComposeScreen.tsx:247 | VAR | Aynı `ManualShareFlow` bileşeni |
| `/admin/social/comments` | Site yorum moderasyon listesi (durum süzgeci, son işlemler) | `GET /api/admin/social/comments?status=` | Yorumlar — CommentsView.tsx:59 (`/api/admin/social/studio/comments`) | KISMİ | Liste başka uçtan geliyor, site durumu satırda gösteriliyor (:34-36); site durumuna göre süzgeç ve «son işlemler» yok |
| `/admin/social/comments` | Sitede onaylama / reddetme (toplu) | `POST /api/admin/social/comments {ids, action}` | CommentsView.tsx:188-193 | KISMİ | V3'te yalnız tek yorum (`ids: [c.id]`); toplu seçim yok |
| `/admin/social/comments` | Platformda gizleme / gösterme | `POST /api/admin/social/inbox/comments {hide/unhide}` | CommentsView.tsx:182 | VAR | Platformdaki gönderi yorumları için de: PostsView.tsx:251 |
| `/admin/social/comments` | Yorumu cevaplama | `POST /api/admin/social/inbox/comments {reply}` | CommentsView.tsx:247-249 (ReplyBox) | VAR | |
| `/admin/social/comments` | AI cevap taslağı üretme | `POST ... {action:'draft'}` (ReplyComposer.tsx:60) | ReplyBox.tsx:58 yalnız var olan taslağı gösteriyor | YOK | V3'te «taslak üret» isteği yok |
| `/admin/social/comments` | Belirsiz cevabı kapatma | `POST ... {action:'ack_uncertain'}` | ReplyBox.tsx:85 | VAR | |
| `/admin/social/inbox` | Konuşma listesi ve ayrıntı | `GET /api/admin/social/inbox/conversations` | Gelen Kutusu — InboxView.tsx:72, :80 | VAR | |
| `/admin/social/inbox` | Tamamlandı / yeniden aç | `POST conversations {done/reopen}` | InboxView.tsx:89-91 | VAR | V3'te ek olarak «Arşivle» var (InboxView.tsx:205-207) |
| `/admin/social/inbox` | DM cevaplama | `POST conversations {reply}` | InboxView.tsx:236-237 (ReplyBox) | VAR | |
| `/admin/social/inbox` | AI cevap taslağı üretme | `POST conversations {action:'draft'}` | — | YOK | |
| `/admin/social/inbox` | Belirsiz cevabı kapatma | `POST conversations {ack_uncertain}` | ReplyBox.tsx:85 | VAR | |
| `/admin/social/inbox` | Otomatik cevap / AI taslak ayarları | `GET/POST /api/admin/social/inbox/settings` | Ayarlar → M:478 | V3 BAĞLANTI | |
| `/admin/social/inbox`, `/comments` | İletişim izin özeti | `GET /api/social/accounts` (CommunicationCapabilitySummary) | Platform İzinleri M:184-250; hesap ayarları AccountWorkspace.tsx:213 | VAR | |
| `/admin/social/gorsel` | Haber kartı oluşturma (şablon, oran) | `POST /api/admin/news/[id]/cards {render}` | ComposeScreen.tsx:247 → ManualShareFlow.tsx:165, :376 | KISMİ | V3'te kart yalnız paylaşım akışında oluşuyor; ayrı şablon galerisi ve önizleme ekranı yok |
| `/admin/social/gorsel` | Kartı indirme | istemci | — | YOK | |
| `/admin/social/gorsel` | Kartı hesaba paylaşma | `POST /api/admin/news/[id]/cards {share}` | ManualShareFlow.tsx:177 (ComposeScreen.tsx:247) | VAR | |
| `/admin/social/health` | Sağlık ve uyum raporu | `GET /api/admin/social/health` | Sistem Sağlığı M:332-404 | KISMİ | İşçi sayaçları (health/page.tsx:163-168) ve uyum/veri silme bildirimleri yalnız eski ekranda; V3 bağlantı veriyor (M:404) |
| `/admin/social/history` | Yayın geçmişi (tümü, hesaba göre) | `GET /api/social/history` | Paylaşımlar — StudioRouter.tsx:141 (aynı `ShareHistory`); hesap seçilince PostsView | VAR | |
| `/admin/social/network` | İl ağı haritası, il ekipleri | `GET /api/social/accounts` (useSocialNetwork) | İl ve Marka Ağı M:261-310 | KISMİ | Harita ve il ekipleri yok; bağlantı M:293 |
| `/admin/social/places` | Konum etiketlerini listeleme / eşleme | `GET/POST /api/admin/social/places` | Ayarlar → M:480 | V3 BAĞLANTI | |
| `/admin/social/reels` | Reels üretimi (render, şablon, ses, müzik, persona, özet) | `/api/admin/social/reels/*` (render, presets, voices, music, personas, digest, custom-templates, tts-usage) | yalnız ayarlar bağlantısı M:481 | YOK | V3 menüsünde Reels / Media Studio üretim ekranına bağlantı yok |
| `/admin/social/reels` | Reel / video hikâye paylaşımı | `POST /api/admin/social/reels/share`, `/reels/digest/share` | ComposeScreen.tsx:169, :247 (ManualShareFlow.tsx:102) | KISMİ | Haber seçerek paylaşım var; hazır özet (digest) paylaşımı (ReelsStudio.tsx:1693) yok |
| `/admin/social/reels` | Medya kullanım onayı | `POST /api/admin/social/reels/media-approval` (ReelsStudio.tsx:878) | — | YOK | |
| `/admin/social/settings` | Ayar merkezi (bağlantılar) | — (SocialStudioHub) | Ayarlar M:470-486 | KISMİ | V3 listesinde «Global Ayarlar» (`/admin/settings`, settings/page.tsx:22) yok |
| `/admin/social/shares` | Hesaba tek tek paylaşım (yayıncı akışı) | `POST /api/social/share` (ShareComposer.tsx:124), `GET /api/social/news` | İçerik Oluştur — ComposeScreen.tsx:49, :247 | KISMİ | V3 farklı uç kullanıyor (ManualShareFlow → `reels/share`, `force-reshare`, `scheduled-shares`); `/api/social/share` kullanılmıyor. Yayıncı (social:view) rolünde davranışı NOT TESTED |
| `/admin/social/shares` | Mobil Reels kütüphanesi | `GET /api/admin/social/reels/library` (MobileShares.tsx:27) | — | YOK | |
| `/admin/social/shares` | Belirsiz yayın paneli | `/api/admin/social/publish-records` | M:63, M:69 | V3 BAĞLANTI | |
| `/admin/social/sound` | İl ses / renk profili okuma, kaydetme, önizleme | `GET/POST /api/admin/social/reels/branding`, `/reels/preview` | Ayarlar → M:479 | V3 BAĞLANTI | |
| `/admin/social/studio` | Video Stüdyosu projeleri (hikâye, karakter) | `/api/admin/social/story-projects`, `/api/admin/characters` | — | YOK | |
| `/admin/social/team` | Rol × izin tablosu, kullanıcı/il ekibi bağlantıları | statik `ROLE_PERMISSIONS` | Ekip ve Yetkiler M:428-462 | VAR | Aynı `SocialStudioHub` |
| `/admin/social/uncertain` | Belirsiz yayın kayıtlarını listeleme | `GET /api/admin/social/publish-records` | yalnız sayı M:63; bağlantı M:63, M:69 | V3 BAĞLANTI | |
| `/admin/social/uncertain` | Platformda denetleme | `POST /api/admin/social/publish-records/[id]/check` | M:69 | V3 BAĞLANTI | |
| `/admin/social/uncertain` | Denetim sonrası onaylı yeniden yayımlama | `POST /api/admin/social/publish-records/[id]/republish` | M:69 | V3 BAĞLANTI | Otomatik yeniden gönderim yok; onay eski ekranda |
| `/admin/social/workspace` | Çalışma alanı oluşturma, üye, davet, marka, ayar | `/api/admin/social/workspaces/*` | Ekip → «Müşteri çalışma alanları» M:464 | VAR | Aynı `WorkspaceCenter` |
| `/admin/social/workspace` | İnceleyici (App Review) erişimi | `GET/POST /api/admin/social/reviewer` | M:464 (WorkspaceCenter.tsx:113) | VAR | |
| `/admin/social/workspace/accept` | Daveti kabul etme | `POST /api/admin/social/workspaces/invitations/accept` | — | YOK | Davet bağlantısıyla açılıyor; V3'te karşılığı yok, gerekmeyebilir |
| `/admin/social` (Paylaşım Masası) | Haber listesi ve post/story yayın durumu | Firestore `news` (page.tsx:372-390) | ComposeScreen.tsx:49 (`/api/social/news`) | KISMİ | V3 son haberleri ve uygunluğu gösteriyor; haber başına platform yayın durumu sütunları yok |
| `/admin/social` | Manuel paylaşım: hedef seçme, sonuç, başarısızı yeniden deneme | `POST /api/admin/social/force-reshare` (page.tsx:868) | ComposeScreen.tsx:247 → ManualShareFlow.tsx:193, :214-231 | VAR | |
| `/admin/social` | Otomatik paylaşım anahtarı | `PUT /api/admin/social/auto-share` (page.tsx:705) | Ayarlar → M:482 | V3 BAĞLANTI | |
| `/admin/social` | Kategori kuralları | `PUT /api/admin/social/category-rules` (page.tsx:743) | M:482 | V3 BAĞLANTI | |
| `/admin/social` | Cron'u elle çalıştırma | `POST /api/cron/social` (page.tsx:964) | M:482 | V3 BAĞLANTI | |
| `/admin/social` | Token kaydetme | `POST /api/admin/social/token` (page.tsx:997) | M:482 | V3 BAĞLANTI | |
| `/admin/social` | Kendi Facebook uygulaması (kaydet, sil, OAuth) | `/api/admin/social/facebook-app`, `/facebook-app/oauth` (page.tsx:1025-1168) | M:482 | V3 BAĞLANTI | |
| `/admin/social` | Tanılama | `POST /api/admin/social/diagnose` (page.tsx:1195) | M:482 | V3 BAĞLANTI | |
| `/admin/social` | Haber odası ajan masası | `/api/admin/newsroom-agents` (SocialAutomationDesk.tsx:54) | M:482 | V3 BAĞLANTI | |

### İlgili diğer ekranlar (sayıma dahil değil)

| Ekran | V3'te bağlantı | Not |
|---|---|---|
| `/admin/hesap-merkezi` (Site Hesapları ve Mesajlar) | Yok | Yalnız eski sekme menüsünde (socialStudioNav.ts:76, superAdminOnly) |
| `/admin/smm` (İl SMM Ajanları) | Yok | socialStudioNav.ts:148 |
| `/admin/smm/queue` (Eski Yol Kuyruğu) | Yok | socialStudioNav.ts:101 |
| `/admin/media-studio/reels` (üretim) | Yok | Yalnız `/admin/media-studio/reels/ayarlar` bağlantısı var (M:481) |
| `/admin/users`, `/admin/ekip` | Var | M:437-438 |

## Kapanması gereken boşluklar (önem sırasıyla)

1. **Hesap bağlantı işlemleri V3'te yok.** Yeni hesap bağlama, Facebook sayfası seçme, yeniden bağlama (ek izinlerle), bağlantı denetimi, duraklatma, bağlantıyı kesme, kopuk hesabı silme ve yayın kapsamı düzenleme yalnız eski `/admin/social/accounts` ekranında (V3 bağlantısı: AccountWorkspace.tsx:240, M:476). Bu, «Meta'da tester olmadan bağlanma» hedefinin ana ekranı.
2. **Belirsiz yayın denetimi V3'te yok.** Kayıt listesi, platformda denetleme ve onaylı yeniden yayımlama yalnız `/admin/social/uncertain` ekranında; V3 yalnız sayıyı gösterip bağlantı veriyor (M:63, M:69).
3. **Paylaşımlar sekmesinde yetki uyumsuzluğu var.** Hesap sekmesi `social:view` ile açılıyor (nav.ts:58), ama `/api/admin/social/studio/posts` merkez yönetici ve merkez hesabı istiyor (route.ts:23). Yayıncılar burada hata ya da boş liste görebilir. Eski `/api/social/history?accountId` yolu V3'te hesap sekmesinde kullanılmıyor. NOT TESTED.
4. **Takvimde başarısız, iptal edilmiş ya da atlanmış plan yeniden planlanamıyor.** V3'te yalnız `queued` durumundaki plan düzenlenebiliyor (CalendarView.tsx:254); eski ekranda «Yeniden planla» var (ScheduledShares.tsx:144-161).
5. **AI cevap taslağı üretimi ve gelen kutusu otomatik cevap ayarları yok.** V3 `action:'draft'` isteği göndermiyor; `inbox/settings` yalnız eski ekranda (bağlantı M:478).
6. **Analiz dışa aktarımı ve hesap ölçümü yok.** CSV, PDF ve `account-metrics` (rapor + «şimdi ölç») V3'te yok, bağlantı da verilmiyor.
7. **Yorumlarda toplu onay/ret yok** (CommentsView.tsx:190 tek kimlikle çalışıyor). Site durumuna göre süzgeç de yok.
8. **İçerik üretim ekranlarına V3'ten yol yok.** Vekil Editör (`agent`), Video Stüdyosu (`studio`), Reels üretimi ve medya onayı, Post Kartı indirme, mobil Reels kütüphanesi. Bunlara yalnız «Eski ekranlar» yoluyla ulaşılıyor.
9. **Genel Bakış'ta yayın başarı istatistiği yok** (`overview-stats`).
10. **Sistem Sağlığı ve İl Ağı kısmi.** İşçi sayaçları, uyum bildirimleri ve harita eski ekranda; bağlantı veriliyor (M:404, M:293).
11. **Paylaşım Masası gelişmiş ayarları yalnız bağlantıyla açılıyor** (otomatik paylaşım, kategori kuralları, cron, token, Facebook uygulaması, tanılama, ajan masası; M:482). Bunlar düşük öncelikli: kalıcı olarak eski ekranda kalabilir.
12. **Ayarlar listesinde eksik bağlantılar var.** «Global Ayarlar» (`/admin/settings`), `/admin/hesap-merkezi` ve `/admin/smm*` için V3'te bağlantı yok.
