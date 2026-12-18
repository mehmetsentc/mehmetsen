# Bilinen Sorunlar

> Faz 00 (14 Ara 2026). Güvenlik riskleri ayrıca [SECURITY.md](SECURITY.md) içinde.

| # | Sorun | Kanıt | Öncelik |
|---|---|---|---|
| K1 | ~~Meta Graph API `v21.0` (21 Oca 2027'de sona eriyor)~~ → **v25.0 (Faz 00.1, lokal)**. Canlıya alınması 21 Oca 2027'den önce şart. | `src/lib/social/graphConfig.ts` | **Yüksek — deploy onayı bekliyor** |
| K2 | İki paralel yayın sistemi: eski Onyeditivi (env + `config/*` tokenları, `/api/cron/social`, haber belgesindeki bayraklar) ve hesap bazlı yeni sistem (defter + `smmQueue`). `legacyLock` ile köprülü. | Backend denetimi | Yüksek |
| K3 | `/admin/smm/queue` "Paylaşım Kuyruğu" ekranı son kaydı 24.11 gösteriyor (toplam 100'de kesik). **Kök neden:** `services/newsroomOs/smmQueueService.ts:27` sıralamasız `limit(150)` okuyup bellekte sıralıyor → belge kimliği sırasına göre eski alt küme. | Canlı ekranlar | ✅ Çözüldü (Faz 00.2, lokal) — sunucuda `orderBy(createdAt desc)` |
| K4 | Kuyrukta eski hata: `ENOENT /var/task/src/lib/reels/assets/audio/broadcast/outro-soft.wav` (Vercel dönemi, 22–23 Kas). Hetzner'da tekrarlanıp tekrarlanmadığı doğrulanmadı. | `/admin/smm/queue` | Düşük |
| K5 | TikTok "Haber \| Türkiye'nin Gündemi" hesabı yeniden bağlanmalı. | `/admin/social/overview` | Orta (kullanıcı işlemi) |
| K6 | 60 IG hesabının çoğunda "Yorum/beğeni izni eksik" ve "kontrol edilmedi". | `/admin/social/accounts` | Orta |
| K7 | Gelen kutusu boş: hesaplar mesaj izni vermemiş / webhook aboneliği yok. | `/admin/social/inbox` | Orta |
| K8 | Navigasyon dağınık: 3 ayrı menü, Reels/Post Kartı/Video Stüdyosu/il haritası/manuel paylaşım ikişer kez; bazı stüdyolar yalnız sosyal sekmeden erişilebilir. | UI denetimi | Faz 01 |
| K9 | "Hesap Merkezi" adı sosyal hesaplarla karışıyor (aslında site içi hesaplar). | UI denetimi | Faz 01 |
| K10 | Hesap Merkezi ve `SocialPlatformPanel` koyu temayı desteklemiyor (sabit slate/white sınıfları). | UI denetimi | Faz 01 |
| K11 | Hesap listesi tüm hesapları tek seferde çekiyor; sunucu tarafı sayfalama yok. | `SocialAccountsWorkspace.tsx` | Faz 03 |
| K12 | Overview ilk yüklemede 3 sn'den uzun "Yükleniyor…" kalıyor (8 sn içinde doldu). | Canlı | Düşük |
| K13 | ~~Menüde sosyal öğeler `social:view` ile görünüyor, sunucu `system:settings` istiyor~~ → **Faz 01'de düzeltildi:** sekme başına yetki `src/lib/admin/socialStudioNav.ts` içinde sunucu korumasıyla eşlendi (editör yönetici-sayfalarını görmez; test: socialStudioNav.test.ts). | UI denetimi | Kapandı (Faz 01) |
| K14 | `/api/health` `version` alanı canlı commit'i göstermiyor: elle girilmiş sabit değer okunuyordu. | ✅ Canlıda, doğrulandı (16 Ara) | Düşük |
| K15 | Tüm otomasyon/token/etkileşim/gelen kutusu işi tek 5 dk tick'te, tick başına 3 yayın → ölçek sınırı. | `automation/worker.ts` | Faz 17 |
| K16 | Yetim bileşenler: `StoryVideoStudio.tsx`, `ReelsStudioPanel.tsx`. | UI denetimi | Düşük |
| K17 | **Belirsiz sayacı tutarsız:** Genel Bakış "Belirsiz sonuç 0", Paylaşım Masası aynı anda 46 belirsiz Instagram kaydı (3–14 Ara, "platform sunucu hatası") listeliyor. İki ekran farklı kaynak okuyor. | cms-01, cms-03 Kök neden: Genel Bakış `/api/social/history` örneğinden (en çok 20 hesap × 30 kayıt) sayıyordu. | ✅ Çözüldü (Faz 00.2, lokal) — masa ile aynı kaynak (`/api/admin/social/publish-records`); yetki yoksa "—" |
| K18 | Eski yol otomasyonları AÇIK (Otomatik Post — yalnız Çanakkale, Otomatik Hikâye, Yayında anlık) ama Otomasyon/Genel Bakış "0 kural" gösteriyor → kullanıcı otomasyon kapalı sanabilir. | cms-03, cms-09 | Yüksek |
| K19 | Otomasyon ekranı: "Çalışanın son değerlendirmesi 24/11 23:10" — bir alt süreç 20 gündür değerlendirme yazmıyor (tick çalışıyor). | cms-20 | Orta |
| K20 | Meta webhook verify token eksik/kısa (CMS uyarısı); 61 hesapta DM aboneliği kapalı, 63 hesapta mesaj izni yok, 62 hesapta yorum izni yok. | cms-19 | Orta |
| K21 | Meta webhook yalnız `entry.messaging` işliyor; `entry.changes` (yorum, mention) yok sayılıyor (`inbox/store.ts:448-450`). Yorumlar yalnız 7 günlük polling. | CODE_AUDIT §16–18 | Orta |
| K22 | os-ops'tan eklenen kuyruk kayıtları `kind` alanı olmadan yazılıyor (`smmQueueService.ts:41-55`); worker yalnız `account_automation | scheduled_share` alıyor → hiç işlenmiyor. | CODE_AUDIT §25 | Orta |
| K23 | Token yenileme açlığı: süresi dolmuş hesaplar durum filtresiz `limit(10)` ile okunuyor (`tokenRefresh.ts:65`); 10+ kalıcı kopuk hesap varsa yeni dolanlar işaretlenmez. | CODE_AUDIT §8 | Orta |
| K24 | X paylaşımı yayın defteri dışında ve varsayılan açık; mükerrer koruma transaksiyonsuz `twitterTweetId` kontrolü (`publishOneSocial.ts:623-628`). | CODE_AUDIT §12 | Orta |
| K25 | Sayfa yerleşimi tutarsız: Kuyruk (SocialAdminNav yok), Post Kartı (üst bar yok), Reels (menü daralmış). | cms-05, cms-11, cms-12 | Faz 01 |
| K26 | Reels sayfası ağır: 6937 DOM düğümü, 553 buton. | Canlı ölçüm | Düşük |
| K27 | Threads Uninstall/Delete callback URL'leri boş; Meta Data Deletion signed-request callback kodda yok. | Meta paneli + kod | Yüksek (App Review ön koşulu) |
| K28 | TikTok canlıda Sandbox ("NaHaber Test", 2 hedef kullanıcı) ile çalışıyor; Production uygulaması taslak, ürün/kapsam yok, incelemeye gönderilmemiş. | TikTok portalı | Faz 09 |
| K29 | Sayfaya bağlı Instagram (`facebook_login`) için yeni bağlantı yolu yok (`flows.ts:83`); bir seçim oturumu tek Facebook sayfası bağlıyor (`connectSessions.ts:183`). | CODE_AUDIT §9 | Düşük |
| K30 | Meta panelinde Deauthorize / Data Deletion (FB ve IG) ve Threads Uninstall / Delete callback alanları boş; kodda `signed_request` endpoint'i yok. **Faz 04A:** kod hazır (`e592a92`); canlıya alma ve panel kaydı bekliyor. | Faz 00.4, DATA_DELETION_COMPLIANCE | Yüksek (App Review engeli) |
| K31 | `instagram_content_publish` IG kullanım durumuna eklenmemiş; kod FB Login ile bağlanan IG hesabı için bu izni zorunlu sayıyor (`accounts/types.ts:221`). **Faz 04A:** izin eklendi (Ready for testing); FB Login ile IG akışı yok (K29). | Faz 00.4, META_PERMISSION_MATRIX | Orta |
| K32 | Facebook Login for Business'ta configuration yok; `SOCIAL_FB_LOGIN_CONFIG_ID` tanımsız, klasik scope akışı kullanılıyor. **Faz 04A:** configuration `2143064796394645` oluşturuldu, env eklendi; bayrak `SOCIAL_FB_LOGIN_USE_CONFIG` kapalı. | Faz 00.4, OAUTH_PUBLIC_FLOW | Orta |
| K33 | Instagram Login kurulumu panelde "legacy" olarak işaretli; yeni özellikler yalnız Unified login'de. **Faz 04A:** resmî belgede kapanış tarihi yok; plan INSTAGRAM_UNIFIED_LOGIN_PLAN. | Faz 00.4 | Orta (Faz 06) |
| K34 | IG webhook alanları v26.0/v27.0 sürümünde işaretli, kod Graph v25.0 kullanıyor; güncel sürüm tablosu yeniden kontrol edilmeli. **Faz 04A:** v25.0 29 Tem 2028'e kadar geçerli; risk düşük. | Faz 00.4 | Düşük |
| K35 | Instagram ve Threads uyum callback'lerinin imza sırrı ve `user_id` anlamı resmî belgede yok; IG/Threads app secret varsayıldı. İlk gerçek çağrı logla doğrulanmalı. | Faz 04A | Orta |
| K36 | `authorizedPlatformUserId` yalnız Faz 04A sonrası bağlantılarda var; önceki FB sayfaları uyum callback'inde otomatik eşleşmez (güvenli taraf, elle inceleme). | Faz 04A | Orta |
| K37 | Uyum talebinde kalan kayıtların (DM, yorum, defter) silinmesi/anonimleştirilmesi otomatik değil; `completed` yazan yönetici aracı yok. | Faz 04A | Orta |
| K38 | Gizlilik politikası Social Studio'yu tam kapsamıyor (YouTube, AI işleme, saklama süreleri, alt işleyiciler, GDPR). Taslak: DATA_RETENTION_POLICY_DRAFT. | Faz 04A | Orta (App Review) |
| K39 | Uyum rotası hız sınırı süreç içi (tek container'da yeterli; ölçeklenirse paylaşımlı sınır gerekir). | Faz 04A | Düşük |

## Ortam (geliştirme) sorunları

- Ana checkout `node_modules` içinde `@napi-rs/canvas`, `@anthropic-ai/sdk`, `ffmpeg-static` kurulu değil (package.json'da var) → tsc'de 46 TS2307 hatası ve 2 test dosyasının yüklenememesi. Kod hatası değil; `npm ci` ana checkout'ta yapılmalı (kullanıcının commit edilmemiş değişikliklerine dokunmadan).
- CLAUDE.md'deki `.tmpv/vitest.src.mts` bu worktree'de yok.
- Kod dışı TS hataları (önceden var): `aiStudio/library.test.ts` (3), `finops/deployGate*.finops.test.ts` (2), `reels/directorLlm.ts` (1, modül eksikliğine bağlı), `seo/feedPublicAuthor.seo3c2.test.ts` (1), `newsroom/factChecker.test.ts` (1).

## Faz 04A.1 güncellemesi (14 Ara 2026)

- K35: Belge tekrar incelendi — IG/Threads ve **FB deauthorize** protokolü belgesiz. Kod bu callback'lerde yalnız kayıt + eşleme yapıyor (`SOCIAL_COMPLIANCE_ENFORCE`); IG/Threads için Meta app secret yedeği ve `signedWith` kanıtı eklendi.
- K36: Strateji DATA_DELETION_COMPLIANCE §K36. Backfill (salt okunur `/me` + alan yazma) ayrı onay ister.
- K37: Yaşam döngüsü eklendi (processed/attempts/retry, erasureState). Gerçek silme hâlâ BLOCKED (Faz 02).

| No | Sorun | Kaynak | Önem |
|---|---|---|---|
| K40 | ~~Gelen kutusu DM/yorum metinleri yanıt taslağı için AI sağlayıcılarına gidiyor~~ → **Faz 01'de sunucu tarafında sınırlandı** (`src/lib/social/inbox/aiPolicy.ts`): DM varsayılan kapalı (`SOCIAL_INBOX_AI_DM=1` ile açılır); arka plan işçisi yorumları göndermez (`SOCIAL_INBOX_AI_COMMENTS=off\|manual\|all`, varsayılan manual); yalnız izinli sağlayıcı (`SOCIAL_INBOX_AI_PROVIDERS`, varsayılan gemini, router `allowedProviders`); e-posta/telefon/TC/IBAN/kart/bağlantı/@kullanıcı maskelenir. Haber AI'si etkilenmez. Kalan: gizlilik metni ve DPA'da açıklama (hukuk). | Faz 04A.1 | Düşük (kalan: hukuk metni) |
| K41 | Firestore PITR kapalı, sürüm saklama 1 saat. Faz 01: yedek planı yazıldı ([FIRESTORE_BACKUP_PLAN.md](FIRESTORE_BACKUP_PLAN.md)); 15 Ara: kısa süre açıldı, maliyet nedeniyle geri alındı. Kapalı; 1 saatten eski hatalı yazma geri alınamaz. | Faz 04A.1 | Orta (onay bekliyor) |
| K42 | `retryPendingComplianceRequests` zamanlanmış göreve bağlı değil (tekrar teslimde sürdürülüyor). | Faz 04A.1 | Düşük |
| K43 | Belirsiz yayın sayaçları farklıydı (44/46/50). Faz 01: **tek sayaç** — `/api/admin/social/publish-records` artık `total` (belirsiz + kirası dolmuş `publishing`) döndürüyor; Genel Bakış, Paylaşım Masası paneli, mobil ana sayfa ve Sistem Sağlığı aynı sayıyı gösterir. Eski panel listesi 50 ile sınırlı olduğundan sayaç 50'de takılıyordu. 44↔46 farkının kirası dolmuş 2 `publishing` kaydı olması muhtemel, kayıt bazında doğrulanmadı. Kayıtlarda container/medya kimliği yok → hâlâ INSUFFICIENT_EVIDENCE (yeniden yayın kararı operatörde). | Faz 04A.1 | Düşük (sayaç tutarlı) |
| K44 | Tech Provider resmî belgeleri çelişkili (blog: Access Verification kaldırıldı; docs sayfası hâlâ anlatıyor). | Faz 04A.1 | Düşük |

## Faz 04A.1 ekleri (14 Ara 2026)

### K45 — Cron sırrı uyuşmazlığı (Yüksek)

- `getSyncSecret()` önce `EVENTS_SYNC_SECRET`'i okuyor. Coolify'daki görevler ise `Bearer CRON_SECRET` gönderiyor.
- CRON_SECRET rotasyonundan sonra bu iki değer farklı.
- Sonuç: news-mirror-reconcile 14:40, 15:40 ve 16:40 UTC'de başarısız oldu.
- Aynı yardımcıyı kullanan rotalar da etkileniyor: events-sync, eczane, iskur, paribu, boxoffice, backfill-images.
- `EVENTS_SYNC_SECRET` eski cron değeriyse hâlâ geçerli bir sır demektir.
- **Uygulandı (14 Ara 2026, proje sahibi onayıyla):** `EVENTS_SYNC_SECRET` Coolify'dan silindi ve uygulama yeniden derlendi. Rotalar artık `CRON_SECRET` kullanıyor. İlk yeniden derleme sunucu belleği yetmediği için başarısız oldu (`cannot allocate memory`); ikinci deneme başarılı. news-mirror-reconcile 17:17 UTC'de elle çalıştırıldı: Success.
- **Yeni risk:** Sunucu belleği, site çalışırken derleme yapmaya yetmeyebilir; bundan sonraki deploy'lar da aynı hatayla düşebilir.

### K46 — TikTok yeniden bağlama "client_key" hatası (Orta)

**Durum (15 Ara 2026): Uygulandı.**

- Proje sahibi Coolify'daki `SOCIAL_TIKTOK_CLIENT_KEY` ve `SOCIAL_TIKTOK_CLIENT_SECRET` değerlerini Sandbox ("NaHaber Test") değerleriyle değiştirdi. İkisi de yalnız runtime'da.
- Restart başarılı.
- Bağlantı sihirbazındaki kimlik `sbaw…` ile başlıyor.
- "TikTok'da giriş yap" artık hata yerine "NaHaber (Sandbox) erişim istiyor" izin ekranını açıyor.
- **Kapandı (15 Ara 2026):**
  - Proje sahibi iki merkezî TikTok hesabını admin panelinden yeniden bağladı: "Haber | Türkiye'nin Gündemi" ve "MAGAZİN TİVİ" (eski adı "influencerI Haber").
  - Firestore'da ikisi de `active`, `statusReason` boş.
  - İzinler: user.info.basic, video.publish, video.upload. Token süresi doğrulandı.
  - Sahiplik değişmedi (central).
  - Kişisel ayarlardan yapılan deneme `owned_elsewhere` ile reddedildi ve hiçbir şey yazılmadı (beklenen davranış).
  - Sandbox sınırları sürüyor: yalnız hedef kullanıcılar bağlanabilir, paylaşımlar özel. Public kullanım için Production sürümü yapılandırılıp incelemeye gönderilmeli; son gönderim proje sahibinde.

- Geliştirici portalındaki iki uygulamanın hiçbiri nahaber.com için onaylı değil:
  - NaHaber: Draft
  - AIpostBee: In review, yönlendirme adresi aipostbee.com
- Mevcut bağlantılar 8 ve 12 Aralık'ta kurulmuştu.
- **Kök neden (14 Ara 2026):** Coolify, NaHaber uygulamasının production anahtarını (`awqi…`) gönderiyor. Bu sürüm taslak halinde; ürünü, kapsamı ve yönlendirme adresi yok.
- Çalışan yapılandırma aynı uygulamanın **Sandbox "NaHaber Test"** sürümünde:
  - Login Kit ve Content Posting API ekli.
  - Kapsamlar: user.info.basic, video.publish, video.upload.
  - Yönlendirme: `https://www.nahaber.com/api/admin/social/oauth/tiktok/callback`.
  - Hedef kullanıcılar: nahabercom, magazin.tivi.
- Büyük olasılıkla 13 Aralık'taki Coolify taşımasında production anahtarı girildi.
- **Çözüm:** Coolify'daki `SOCIAL_TIKTOK_CLIENT_KEY` ve `SOCIAL_TIKTOK_CLIENT_SECRET` değerleri Sandbox anahtarlarıyla değiştirilmeli. Sır değeri olduğu için proje sahibi girer.
- Sandbox sınırları:
  - Yalnız hedef kullanıcılar bağlanabilir.
  - Gönderiler yalnız özel (SELF_ONLY) görünür.
  - Herkese açık kullanım için production sürümünün incelemeye gönderilmesi gerekir.

## Faz 02 ekleri (15 Ara 2026)

| # | Sorun | Kaynak | Önem |
|---|---|---|---|
| K47 | Workspace migration Apply yapılmadı. Ön koşullar: onay, doğrulanmış yedek (K41). 6 hesabın sahipliği 15 Ara'da teyit edildi (D-024). Çalışma alanı çalışma anında `ownership`'ten türetildiği için işlev eksik değil. | Faz 02 | Düşük |
| K48 | ✅ Teyit edildi (D-024).  Kurumsal işaretli ama adında NaHaber markası olmayan 6 hesap var (Radyo Pegai Biga, TELEVOLE, Astroloji Tivi, Onyedi Tivi (Threads), 2 TikTok). Sahiplik teyidi bekliyor. | Faz 02 dry run | Orta |
| K49 | ✅ Çözüldü (Faz 03): `/social-studio`; canlıda bayrak kapalı.  Müşteri ve reviewer kullanıcıları `/admin` arayüzüne CMS rolü olmadan giremez. CMS'siz Social Studio girişi Faz 03'te. | Faz 02 | Orta (dış erişim için engel) |
| K50 | ✅ Çözüldü (Faz 03): izole tarayıcı testi, editör dahil. Gerçek Safari hâlâ NOT TESTED.  Rol bazlı tarayıcı E2E ve Faz 01'den kalan editör rolü testi yapılmadı (izole emülatör ortamı yok). | Faz 02 | Orta |
| K51 | ⚠️ Kısmen (Faz 03): yeni müşteri medyası izole; eski stüdyo medyası için göç planı var, uygulanmadı.  Stüdyo medyası ve projelerinde sahip öneki ya da `workspaceId` yok. Müşteri alanına medya üretimi açılmadan önce gerekli. | Faz 02 | Düşük (bugün yalnız NaHaber) |
| K52 | ✅ Ölçüldü: 19,04 GiB.  Firestore toplam veri boyutu ölçülmedi. Yedek maliyeti boyut aralığıyla verildi. | Faz 02 | Düşük |
| K53 | `videoEditor.ssr.test.ts`: beklediği metin ("Ne üretmek istiyorsunuz?") kaynakta yok. Önceden bozuk test, sosyal kodla ilgisiz. | Faz 02 test koşusu | Düşük |

## Faz 03 ekleri (15 Ara 2026)

| # | Sorun | Etki / sonraki adım | Önem |
|---|---|---|---|
| K54 | ⚠️ Kısmen (Faz 03.1): depo tarandı, anahtar dosyaları çıkarıldı, kalıcı tarama eklendi. Açık: depo hâlâ PUBLIC; iki mobil anahtar (S-02, S-03) proje sahibinin işlemini bekliyor. | [Envanter](SECRET_EXPOSURE_INVENTORY.md) | **Yüksek** |
| K55 | ✅ Kod tamam (Faz 03.1), bayrak kapalı. Gerçek platformda NOT TESTED. | [Mimari](CUSTOMER_PUBLISHING_ARCHITECTURE.md) | Orta |
| K56 | `firestore.rules` ve 3 dizin yayınlanmadı. | `sort=recent` dizinsiz çalışmaz; arayüz kullanmıyor | Düşük |
| K57 | Aynı tarayıcıda 10 dk içinde kullanıcı değiştirilirse OAuth bağlantısı akışı başlatan kişiye yazılır. | Belgelendi (OAUTH_SECURITY_MATRIX) | Düşük |
| K58 | Yönetici Hesap Merkezi ana listesi 65 hesabın tamamını okur. | Sayfalama müşteri ve alan listelerinde; ana liste sonraki iş | Düşük |
| K59 | Gerçek Safari testi ve gerçek GCS imza süresi testi yapılmadı. | Elle test | Düşük |
| K60 | Tam test paketinde sosyal kodla ilgisiz eski hatalar var; canlı commit'te de aynıları düşüyor. | Faz 03 raporu §23 | Düşük |
| K61 | ✅ Düzeltildi, canlıda (`783b720`): sayfa bir kez kendiliğinden yenilenir, 10 dk içinde tekrarlamaz (`src/lib/staleBuild.ts`). İlk kayıt: Yayın geçişinde eski sürümü açık kalan sekme, silinmiş JS dosyasını isteyip hata ekranı gösterebiliyor (`ChunkLoadError`). Sayfa yenilenince düzelir; "Tekrar dene" düğmesi sayfayı yenilemez. | Öneri: bu hatada bir kez otomatik yenileme | Orta |
| K62 | ✅ Canlıda (`584cc84`): ölçü yüklemede okunur, belgelenmiş en-boy sınırı yayından önce denetlenir. | — | Düşük |
| K63 | Müşteri yayınında kaydırmalı gönderi, Facebook/Threads videosu ve takvim görünümü yok. | Faz 11 | Orta |
| K64 | ✅ İncelendi (Faz 04B): gönderi kimliği varsa doğrudan okunur; yoksa son 25 gönderide metin ve zaman eşleşmesi aranır. Tek eşleşme yoksa UNCERTAIN kalır, yeniden gönderilmez. Facebook'ta belirsiz kalan gönderinin yayınlanmadığı kanıtlanamaz; elle denetim gerekir. | Platform sınırı | Düşük |
| K65 | ✅ Kapandı (Faz 04B): ikisi de depodan derliyor, uygulamalar kurulu. İlk kayıt: Coolify ve Railway GitHub uygulamalarının depo yetkisi doğrulanmadı (GitHub yeniden giriş istedi). | Depo özele alınmadan önce | Orta |
| K66 | Depoda ESLint yapılandırması yok; lint çalışmıyor. | Ayrı iş | Düşük |
| K67 | `ogStoryRender` ve `aiPublish` eşzamanlılık testi tam yük altında düşebiliyor, tek başına geçiyor. | Test | Düşük |
| K68 | ✅ Kodda düzeltildi (Faz 04B), canlıda değil. Neden: yorum okuma `youtube.force-ssl` ister, hesapta yalnız `youtube.readonly` var; yetenek yanlışlıkla "verildi" görünüyordu. Artık çağrı yapılmaz, eksik izin gösterilir, sayılar okunur. İlk kayıt: YouTube etkileşim okuması 403 `insufficientPermissions` dönüyor; yayını etkilemez. | Hesap izinleri incelenmeli | Düşük |

## Faz 04B ekleri (15 Ara 2026)

| # | Sorun | Etki / sonraki adım | Önem |
|---|---|---|---|
| K69 | Yayındaki yasal sayfalar gerçek davranışla tam uyuşmuyor. | ✅ Yayında (16 Ara). Hukukçu incelemesi yapılmadı | **Yüksek** |
| K70 | Meta incelemede kendi test hesaplarını kullanabilir; izin listesi bunları reddeder. | Talimat önceden bağlı hesapları kullandırır; Meta isterse kimlik listeye eklenir | Orta |
| K71 | ✅ Canlıda (`584cc84`): metin ve bağlantı gönderisi düzenlenir, gönderi silinir. Gerçek Sayfada ikisi de çalıştı (16 Ara); kayıt sorunu K75. | — | Orta |
| K72 | Facebook test kullanıcısı oluşturma belgede "geçici olarak kapalı", panelde düğme açık. Instagram ve Threads için test kullanıcısı sistemi bulunamadı. | Test hesaplarını proje sahibi açar | Orta |
| K73 | Adı değişen bazı Instagram hesapları panelde eski kullanıcı adıyla görünüyor (ör. `adana_nahaber_com`). Yayın kimlikle yapıldığı için etkilenmez. | Bağlantı kontrolü adı güncellesin | Düşük |
| K74 | X bağlantısı OAuth 1.0a kullanıyor; 31 Mar 2027'de kapanıyor. | OAuth 2.0 geçişi | Orta |
| K75 | ✅ Canlıda (`4fe8927`): silinen gönderinin kaydı "Silindi" oldu, yeniden yayın yok. Erişim kaybı silinme sayılmaz. | Kapandı | — |
| K76 | Müşteri girişi `business_management` istemediği için yalnız işletme portföyüne bağlı Sayfalar listelenmeyebilir. Neden: Graph API v17 kuralı. Sayfada doğrudan rolü olan kişi etkilenmez. | App Review başvurusunda yok; sınır inceleyiciye yazıldı. Gerçek denemesi yapılmadı | Orta |
| K77 | Meta uygulamasında simge yüklü değil; veri koruma görevlisi alanı boş. | ✅ Simge yüklendi. Görevli alanı proje sahibinin kararıyla boş | Orta |
| K78 | Kullanım koşulları işletme müşterisiyle çelişiyor. | ✅ Yayında (16 Ara) | Orta |
| K79 | Hesap silme ekranı tüm verilerin silindiğini söylüyor; gerçekte yalnız profil ve giriş silinir, bağlı sosyal hesaplar ve diğer kayıtlar kalır. | Metin canlıda düzeldi. Silme davranışı ayrı iş; kurumsal hesaplara dokunmamalı | Orta |
| K80 | Sürüm geçişi web sunucusunda süren Reels paylaşımını yarıda bırakır; kaydı "yayınlanıyor" kalır. | Çözüm dalda hazır, canlıda değil ([ayrıntı](APP_REVIEW_MONITORING.md)). O güne kadar yayından önce paylaşım durdurulur | Orta |
| K81 | Yasal sayfalar Cloudflare'de uzun süre eski kalıyor. | Neden: 6 saatlik Cloudflare kuralı site başlığını yok sayıyor. Dört adresi kapsam dışı bırakan ifade hazır, onay bekliyor | Düşük |
| K82 | Meta inceleyici erişimi en çok 30 gün; form bir yıl geçerlilik istiyor. | Denetim tarihi 10 Ocak 2027; yenileme adımları [burada](APP_REVIEW_MONITORING.md) | Orta |
