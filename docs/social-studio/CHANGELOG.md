# Social Studio — Değişiklik Günlüğü

## Yayında değil — TikTok müşteri yayını (dal: `claude/tiktok-yayinci-paylasimi`)

- Müşteri çalışma alanlarından TikTok'a video gönderilebilir. `SOCIAL_TIKTOK_CUSTOMER_PUBLISHING` ile açılır; varsayılan kapalıdır ve kapalıyken panel bugünkü gibi davranır.
- Gizlilik, yorum / Duet / Stitch, ticari içerik ve müzik onayı her içerikte, her hesap için elle seçilir; hiçbirinin varsayılanı yoktur. Seçimler onay özetine girer.
- Yayın kimliği yüklemeden önce deftere yazılır. Yanıt kaybolursa ya da işleme sürerse sonuç belirsiz kalır, yeniden gönderilmez.
- TikTok'suz içeriğin onay özeti değişmedi: verilmiş onaylar ve sıradaki işler geçerlidir. Haber akışındaki TikTok penceresi değişmedi. Migration yok.
- Gerçek TikTok hesabıyla deneme: NOT TESTED. Panel ekranı: HUMAN RETEST.

## Yayında değil — Yeni gönderilerin ilk okuması

- Okuma sırası canlıda yetmedi: yeni gönderiler, aynı anda vadesi gelen eski yenilemelerin gerisinde kalıyordu. Yeni şerit artık vadeye değil yayın saatine bakar ve hiç okunmamış gönderiyi önce alır. Platform isteği artmaz.

## 16 Ara 2026 — `207267c` — Analiz ve Raporlar

- Analiz sayfası gerçek rapor oldu: 7 / 14 / 30 gün, platform ve şehir süzgeci, hesap tablosu, en çok etkileşim alan gönderiler, gün tablosu, CSV. Yalnız kurum hesapları; okunmamış sayı «—».
- Etkileşim okuma sırası: günlük kapasite (~1.700 okuma) talebin altında kaldığı için yeni gönderiler yaklaşık 2 gün okunmuyordu. Okumaların yarısı artık yeni gönderilere ayrılır; takvim seyreltildi (günde 1 → 3 günde 1 → 14 günde 1 → 60 günde 1). Platform isteği sayısı artmaz.
- «PDF olarak kaydet»: süzgeçteki raporun tamamı A4 düzeninde, tarayıcının yazdırma penceresinden kaydedilir (ek kütüphane ve sunucu işi yok). Paylaşım yapılmayan bağlı hesaplar ayrıca yazılır.

## Yayında değil (Faz 04C.1)
## Yayında değil (K80)

- Reels ve video hikâye paylaşımı, platform kimliğini ve "gönderiliyor" işaretini yayından önce deftere yazar.
- Sunucu kapanırken yeni yayın çağrısı başlatılmaz.
- Belirsiz video kaydı panelden "Platformda denetle" ile netleştirilir (salt okuma).

## 16 Ara 2026 — `d1d3a71`

- İnceleyici erişiminin süresi panelden güncellenir (en çok 30 gün).

## 16 Ara 2026 — `6ca58ed` (Faz 04C.1)

- Yasal sayfalar gerçek davranışla eşlendi; veri silme ve koşullar sayfası girişsiz açılır.
- `/api/health` canlı commit'i gösterir (K14).
- Hesap bağlama penceresinde iç faz adları görünmez.

## 16 Ara 2026 — `314af73`

- Yayın sırasında sunucu yenilenince yarıda kalan toplu AI yazımı kaldığı yerden sürer.

## 16 Ara 2026 — `5529245`

- Bağımlılık güncellemesi: next 15.5.31, sharp 0.35.6.

## 16 Ara 2026 — `4fe8927` (Faz 04B.3)

- Silinen Facebook gönderisi "Silindi" olarak kapanır; erişim kaybı silinme sayılmaz (K75).
- Müşteri Facebook girişi yalnız üç yayın izni ister. Kurumsal giriş değişmedi.

## 16 Ara 2026 — `584cc84` (Faz 04B ve 04B.2), yalnız `SOCIAL_REVIEWER_ACCESS` açık

Faz 04B.2:

- Gönderi Merkezi: süzgeç, ayrıntı, yayın geçmişi.
- Facebook gönderisini düzenleme ve silme; sonuç geri okunarak doğrulanır (K71).
- Platforma özel metin, görsel oranı denetimi (K62), çalışma alanı saat dilimi.

Faz 04B:

- Meta inceleyici erişimi: süper yönetici ekranı, izin listesi, süre, günlük sınır, kapatma anahtarı.
- Güvenlik: eski `/api/social/*` uçları çalışma alanı hesaplarını kullanamaz.
- Personel olmayan kullanıcı yeni kişisel Facebook, Instagram, Threads bağlantısı başlatamaz (yeniden bağlama çalışır).
- Düzeltme: YouTube yorum izni eksikse "eksik" görünür, gereksiz 403 çağrısı yapılmaz (K68).
- App Review gerekçeleri gerçek özelliklere göre düzeltildi.

## 15 Ara 2026 — `783b720` (Faz 03.1 + K61)

- K61: yayın geçişinde eski sürümü açık kalan sayfa bir kez kendiliğinden yenilenir (tüm site).
- Faz 03.1 — müşteri yayın geçidi (Facebook, Instagram, Threads): onay, zamanlama, iptal, belirsizi denetleme. `SOCIAL_WORKSPACE_PUBLISHING` kapalı.
- Faz 03.1 — anahtar dosyaları depodan çıkarıldı; commit kancası ve CI taraması.
- Faz 03.1 — CI: sabitlenmiş eylemler, tarayıcı testleri, imaj içerik ve açılış denetimi, bağımlılık dökümü.
- Düzeltme: yayın açıkken test alanı şeridi "hiçbir platforma gönderilmez" demiyor.

## 2026-12-15 — Faz 03 (Universal Account Center & Customer Social Studio) — canlıda `6df4750`, bayraklar kapalı

- `/social-studio` müşteri paneli ve alan yetkili API; Evrensel Hesap Merkezi; 7 platformluk kayıt.
- OAuth: Google PKCE, uygulama kimliği eşleşmesi, dönüşte ve kayıt anında yetki denetimi.
- Hesap listesi imleçli sayfalama; Genel Bakış tek sorgu + önbellek.
- Müşteri medya deposu (özel, 5 dk bağlantı).
- Göç manifesti: şifreli, devam edebilen, çakışmaya duyarlı geri alma; emülatör provası.
- Sunucu dışı derleme hattı (canlıya bağlı değil).
- Düzeltme: giriş sonrası `next` adresi kaybolmuyor; ters eğik çizgili dış yönlendirme kapalı.

## 2026-12-15 — Faz 02 (Multi-Tenant Foundation) — canlıda `a0fc0141`, bayraklar kapalı

- Workspace modeli, 8 rol / 31 izin, merkezi koruma, 13 API ucu, `/admin/social/workspace` ve davet kabul sayfası.
- Mevcut yollarda izolasyon: hesap erişimi, liste, OAuth, işçi, planlı paylaşım, webhook ve gelen kutusu, yorumlar, AI taslak, uyum, platform istatistiği.
- Migration aracı (inventory / dry-run / validate / apply / verify / rollback). Canlı dry run: 65/65 kanıtla `ws_nahaber`, karantina 0, teyit 6.
- Testler: 51 yeni test (24 çapraz kiracı senaryosu dahil), sentetik yük testi.
- Bayraklar `SOCIAL_WORKSPACES_ENABLED` ve `SOCIAL_WORKSPACE_ONBOARDING` varsayılan kapalı.

## 2026-12-15 — Faz 01 (Admin UI)

- K40: gelen kutusu AI aktarımı sunucu tarafında sınırlandı (DM kapalı, yorum yalnız editör, gemini, maskeleme).
- Tek kaynaklı gezinme (14 bölüm, sekme başına yetki, K13).
- Yeni: Yayın Takvimi, Yayın Geçmişi, Belirsiz Yayınlar, Ekip, Ayarlar, Analiz notu, Sistem Sağlığı ve Uyum.
- Genel Bakış operasyon panosu; K43 tek sayaç.
- Hesap Merkezi: Tablo/Kart, gruplama, Yetenekler sekmesi.
- Reels şablon galerisi sadeleşti.
- Canlı `e3d8bfb` → `c9ecbf8` (ilk derleme OOM, yeniden derleme başarılı).

## 2026-12-14 — Faz 04A.1 (finalization + production)

- Canlı `d5f4220` → `e3d8bfb` (fast-forward; Coolify Success).
- Uyum callback'leri:
  - İstek başına idempotency (`issued_at`).
  - Yarım kalan işlem sürdürülüyor; retry yardımcısı eklendi.
  - Silme durumu (`erasureState`) ayrı tutuluyor.
  - `SOCIAL_COMPLIANCE_ENFORCE` kapısı (varsayılan: yalnız FB data-deletion).
  - IG/Threads için Meta app secret yedeği.
- Meta FB Login ayarlarına deauthorize ve data-deletion URL'leri kaydedildi.
- Bulgu: cron sırrı uyuşmazlığı (K45), TikTok uygulaması onaysız (K46).

## 2026-12-14 — Faz 04A (Meta compliance)
- Kod (`e592a92`): `/api/social/compliance/{facebook|instagram|threads}/{deauthorize|data-deletion}`, `signed_request` doğrulama, idempotent `socialComplianceRequests`, hesap eşleme + platform kaynaklı bağlantı kesme, onay kodlu durum sayfası, `authorizedPlatformUserId` kaydı, `SOCIAL_FB_LOGIN_USE_CONFIG` bayrağı. 16 yeni test.
- Meta paneli: FB Login for Business configuration `2143064796394645` oluşturuldu; `instagram_content_publish` IG kullanım durumuna eklendi.
- Coolify: `SOCIAL_FB_LOGIN_CONFIG_ID` eklendi.
- Belgeler: META_COMPLIANCE_IMPLEMENTATION, META_CALLBACK_INVENTORY, META_WEBHOOK_STATUS, FACEBOOK_BUSINESS_LOGIN, INSTAGRAM_UNIFIED_LOGIN_PLAN, REVIEWER_WORKSPACE_PLAN, DATA_RETENTION_POLICY_DRAFT; KNOWN_ISSUES K35–K39.

## 2026-12-14 — Faz 00.4 (Meta Public Access Readiness, salt okunur)
- Meta panelinde 4 kullanım durumu, FB Login for Business, Instagram/Threads ayarları, Test, roller, Tech Provider ve WhatsApp ekleme ekranı incelendi; hiçbir ayar değişmedi, beyan/başvuru yok.
- Yeni: META_PERMISSION_MATRIX, META_PUBLIC_ACCESS_PLAN, META_APP_REVIEW_PACK (EN+TR taslak), TECH_PROVIDER_STATUS, OAUTH_PUBLIC_FLOW, DATA_DELETION_COMPLIANCE, WHATSAPP_ONBOARDING.
- KNOWN_ISSUES K30–K34.

## 2026-12-14 — Faz 00.3 (Production Stabilization)
- Faz 00 + 00.1 + 00.2 canlıya alındı: canlı dal `8b77afd → d5f4220` (fast-forward), Coolify derlemesi Success (6 dk 49 sn).
- Canlı doğrulama (salt okunur): test-facebook GET 405; `?secret=` 401; otomasyon turu v25 ile hatasız (token kontrolü 0 hata, etkileşim okuma 6/0); Genel Bakış belirsiz sayacı 46 = masa; Coolify zamanlanmış görevleri Success.
- 14 Ara direktifi eklendi: `MASTER_DIRECTIVE.md`, CLAUDE.md sonuna özet; MASTER_PLAN'a 00.3 / 00.4.
- CRON_SECRET rotasyonu (S11) onayla uygulandı: Coolify değeri kullanıcı tarafından değiştirildi, redeploy `d5f4220` Success, yeni sırla `social-automation` Success.

## 2026-12-14 — Faz 00.2 (Acil güvenlik, lokal)
- S12: `isNewsroomAuthorized` görüntüleme izni (`ai:use`) artık yalnız `allowViewerRead` ile açıkça izin veren GET rotalarında geçer (`ai/status`, `ai/logs`, `ai/queue`); `test-facebook` GET kaldırıldı.
- S4: eski Onyeditivi tokenları şifreli yazılır (`facebookPageTokenEnc`, `instagramTokenEnc`), düz metin alanlar silinir; anahtar yoksa 503. `update-token` sabit zamanlı sır + denetim kaydı.
- S15: sosyal rotalarda CRON_SECRET karşılaştırması `secretsEqual`.
- K3: SMM kuyruğu sunucuda `createdAt` azalan sıralı. K17: Genel Bakış belirsiz sayacı masa ile aynı kaynaktan.
- 13 yeni regresyon testi (`securityHotfix.p002.test.ts`). Canlıya alınmadı.

## 2026-12-14 — Faz 00 genişletilmiş denetim (2. tur)
- Yeni: ADMIN_REDESIGN (modül denetimi, navigasyon, 10 wireframe), CODE_AUDIT (25 başlık, satır numaralı), COMPETITOR_ANALYSIS (8 ürün), research/PLATFORM_API_SUPPORT (resmî kaynaklar).
- PLATFORM_CAPABILITIES altı durumlu, kod/platform ayrı sütunlu yeniden yazıldı; META_APPROVAL_STATUS izin başına değerlendirme; ARCHITECTURE mimari geliştirme planı.
- KNOWN_ISSUES K17–K29, SECURITY S12–S15; 24 yeni kanıt görüntüsü.
- Uygulama kodunda, veritabanında, platform ayarlarında değişiklik yok.

## 2026-12-14 — Faz 00.1 (Kritik bakım, lokal)
- Meta Graph API v21.0 → v25.0; sürüm tek kaynak (`graphConfig.ts`), `meta-webhook-register` içindeki sabit sürüm kaldırıldı.
- Eski BYO Facebook OAuth state: bağlama çerezi, tek kullanım, 10 dk, cms_session + güncel yetki kontrolü.
- `isNewsroomAuthorized`: `?secret=`/`?cron_secret=` kabulü kaldırıldı, sabit zamanlı karşılaştırma.
- `push_football_fix3.command` içindeki açık sır maskelendi (geçmişte duruyor → rotasyon önerisi).
- 18 yeni regresyon testi (`criticalMaintenance.p001.test.ts`).
- Canlıya alınmadı.

## 2026-12-14 — Faz 00 (Sistem denetimi)
- `docs/social-studio/` belge seti oluşturuldu (MASTER_PLAN, CURRENT_STATE, ARCHITECTURE, PLATFORM_CAPABILITIES, META_APPROVAL_STATUS, SECURITY, API_COSTS, KNOWN_ISSUES, DECISIONS, CHANGELOG, NEXT_TASK).
- `reports/PHASE-00.md` denetim raporu.
- `evidence/phase-00/` altında Overview ekran görüntüsü.
- Uygulama kodunda, veritabanında, platform ayarlarında değişiklik **yok**.
