# Faz 04A — Meta Compliance, Business Login ve Public Access Temeli · Rapor

**Tarih:** 14 Ara 2026
**Durum:** Kod, test ve panel hazırlığı tamam. **Güncelleme (04A.1):** canlıda `e3d8bfb` (Coolify Success). FB callback'leri panelde kayıtlı. Ayrıntı: [PHASE-04A.1.md](PHASE-04A.1.md).
**Nihai durum (şimdilik):** ⚠️ **READY WITH LIMITATIONS**

Bu rapor canlıya alma ve smoke test sonrasında güncellenecek. §6, §29 ve §31'deki bekleyen satırlar o zaman dolacak.

## 1. Executive Summary

- **Callback'ler:**
  - Meta deauthorize ve veri silme callback'leri yazıldı (Facebook, Instagram, Threads).
  - Ürün başına ayrı imza sırrıyla çalışıyorlar ve idempotent.
  - Hesap eşleme dar ve kesin: platform + OAuth yöntemi + aynı kimlik. Legacy hesaplar hiç eşleşmiyor.
  - 16 yeni test geçti; sosyal katmanın 293 testi geçiyor.
- **Meta paneli:**
  - Facebook Login for Business configuration oluşturuldu (`2143064796394645`).
  - `instagram_content_publish` Instagram kullanım durumuna eklendi.
- **Coolify:** Configuration ID eklendi. Giriş akışı bayrakla korunuyor ve bayrak kapalı.
- **Resmî belge farkları:**
  - Access Verification, Ekim 2026'da kaldırıldı.
  - Instagram Login için resmî kapanış tarihi yok.
  - Graph v25.0, 29 Temmuz 2028'e kadar geçerli.
  - Instagram ve Threads callback protokolleri belgelenmemiş.
- **Bekleyenler:**
  - Canlıya alma (push onayı).
  - Callback URL'lerinin panele yazılması (canlıdan sonra).
  - Webhook verify token (gizli değer; proje sahibi girecek).
  - Eksik test çağrıları (üretim token'ı gerektiriyor).

## 2. Başlangıç ve son durum

| Konu | Başlangıç | Şimdi |
|---|---|---|
| Uyum callback'leri | Kodda ve panelde yok | Kodda var, testli. Canlı ve panel bekliyor. |
| FB Login configuration | 0 | 1 (`2143064796394645`); bayrak kapalı |
| instagram_content_publish | Eklenmemiş | Eklendi, "Ready for testing" (Advanced değil) |
| `SOCIAL_FB_LOGIN_CONFIG_ID` | Yok | Coolify'da var |
| Webhook verify token | Yok | Yok (proje sahibi işi) |
| Advanced Access | 0 | 0 |

**Envanter düzeltmesi:** Rollerde 1 yönetici, 60 Instagram tester ve 1 Threads tester var. Toplam **61 tester ve 1 yönetici** (62 rol). "62 tester" ifadesi yanlıştı.

**Faz 00.3 kontrolü:**
- Cron rotasyonu tamamlandı. Eski değer artık geçersiz, yeni değerle görevler başarılı.
- Production build başarılı (`d5f4220`).
- Graph v25.0 ve güvenlik düzeltmeleri canlıda.
- Verify token hâlâ eksik. Neden: değer gizli ve asistan forma sır girmiyor.
- 46 belirsiz Instagram gönderisi bu fazda yeniden incelenmedi; kullanıcı işi olarak açık.
- 04A ile çakışan açık bir güvenlik sorunu yok.

## 3. Tamamlanan geliştirmeler

1. `signedRequest.ts`: HMAC-SHA256 doğrulama; algoritma, replay penceresi ve büyük kimlik kontrolü.
2. `model.ts`:
   - Ürün ve sır eşlemesi.
   - Eşleme alanları.
   - Durum metinleri.
   - Rastgele onay kodu.
3. `store.ts`:
   - Idempotent kayıt; kimlik ve kod hash'li tutuluyor.
   - Kesin eşleme.
   - Platform kaynaklı bağlantı kesme: token silinir, hesap `disabled` olur, kurallar kapanır, kuyruk iptal edilir, audit yazılır.
4. Rota: `POST /api/social/compliance/{facebook|instagram|threads}/{deauthorize|data-deletion}`. Rate limit, 400/404/503 yanıtları ve Meta'nın beklediği yanıt biçimi var.
5. `/sosyal-hesap-veri-silme?code=` durum gösterimi ve platform talepleri açıklaması.
6. Bağlantıda `authorizedPlatformUserId` kaydı (FB, IG, Threads).
7. `SOCIAL_FB_LOGIN_USE_CONFIG` bayrağı ve iki test.

## 4. Değiştirilen dosyalar

**Yeni:**
- `src/lib/social/compliance/{signedRequest,model,store,compliance.test}.ts`
- `src/app/api/social/compliance/[provider]/[event]/route.ts`

**Değişen:**
- `connect/{connectionStore,facebookLogin,instagramLogin,flows,oauthConfig,connectFlows.test}.ts`
- `accounts/audit.ts`
- `firebase/collections.ts`
- `(main)/sosyal-hesap-veri-silme/page.tsx`

**Belgeler:** `docs/social-studio/*`

## 5. Branch ve commit

`claude/nahaber-social-studio-32cc1c`:
- `e592a92`: kod.
- Belge commit'i bu raporla birlikte.

## 6. Production deployment

**Bekliyor.**
- Canlı dalı (`d5f4220`) ileri sarma push'u, ortamın izin denetimince onaya bırakıldı.
- Coolify webhook'u build'i başlatacak. Build başarısız olursa eski container çalışmaya devam eder.
- Yerel tam `next build` worktree'de yapılamadı: native modüller (`@napi-rs/canvas`, `ffmpeg-static`) kurulu değil. Build kapısı Coolify build'i.

## 7–8. Facebook deauthorization ve veri silme

- Kod: tamam.
- Eşleme yalnız `authorizedPlatformUserId` ile. Sayfa kimliği kişi kimliğiyle karışmıyor; testli.
- Mevcut Facebook hesabı (1, legacy) etkilenmez.
- Resmî deauth sayfası 404 veriyor. Biçim, veri silme callback'iyle aynı kabul edildi.
- Panel: bekliyor.

## 9–10. Instagram deauthorization ve veri silme

- Kod: tamam.
- Eşleme `authorizedPlatformUserId` ve `externalId` ile.
- İmza sırrı ve `user_id` anlamı resmî belgede yok (K35). Instagram app secret varsayıldı.
- Panel: bekliyor.

## 11. Threads uninstall ve delete

- Kod: tamam, Threads app secret ile.
- Belgedeki alan adları "Deauthorize" ve "Data Deletion Requests"; protokol belgelenmemiş.
- Panel: bekliyor.

## 12. Webhook security

Mevcut kod yeterli:
- GET challenge sabit zamanlı karşılaştırılıyor.
- POST'ta ham gövde HMAC'i doğrulanıyor (FB ve IG sırrı).
- Geçersiz imzaya 403.
- Gövde hash'iyle tekrar teslim engelleniyor; mesaj kimliğiyle idempotent.
- Payload loglanmıyor.

Abonelikler değiştirilmedi. Threads webhook ürünü eklenmemiş. Ayrıntı: META_WEBHOOK_STATUS.

## 13. Verify token durumu

**BLOCKED (kullanıcı işi).** Komut ve yer: NEXT_TASK. Değer rapora ve Git'e yazılmayacak.

## 14–15. FB Login configuration ve Configuration ID

- Configuration:
  - Ad: NaHaber Social Studio Connect.
  - User access token, General varyasyon.
  - İzinler: pages_show_list, pages_read_engagement, pages_manage_posts, business_management.
- `SOCIAL_FB_LOGIN_CONFIG_ID` Coolify'a eklendi. Kod ID biçimini doğruluyor.
- `config_id` yalnız `SOCIAL_FB_LOGIN_USE_CONFIG=1` ile kullanılıyor; bayrak açılmadı.
- System-user token tercihi Faz 05'te değerlendirilecek (FACEBOOK_BUSINESS_LOGIN).

## 16. instagram_content_publish

- Eklendi; durumu "Ready for testing", 0 çağrı. **Advanced Access onayı değil**, başvuru yapılmadı.
- `instagram_business_content_publish` ayrı bir izin; akışlar ayrı tutuldu.
- Kod bu izni yalnız FB Login ile bağlanan IG hesabı için istiyor; o akış henüz yok (K29). Yayın yeteneği izin yoksa aktif gösterilmiyor (`requiredPermissionsFor`).

## 17. Unified Login stratejisi

- Instagram Login korunuyor (kapanış tarihi yok).
- Unified Login, Faz 06'da ayrı bir bağlantı yöntemi olarak eklenecek; hesap bazında isteğe bağlı geçiş.
- Prototip yapılmadı. Sebepler: staging yok; system-user token rolsüz denenemiyor.
- Ayrıntı: INSTAGRAM_UNIFIED_LOGIN_PLAN.

## 18. Tech Provider hazırlığı

- Beyanın yapılacağı ekran ve düğme belgelendi.
- Yükümlülükler ve veri soruları için EN+TR taslak cevaplar hazırlandı. Bilinmeyenler [DOLDURULACAK] olarak işaretli: Firestore bölgesi, AI alt işleyicileri, DPO.
- Access Verification artık yok.
- **Beyan yapılmadı.**

## 19–20. App Review readiness ve 7 çekirdek izin

- Yedi izin de **SCREEN_RECORDING_REQUIRED** ve REVIEWER_WORKSPACE_REQUIRED durumunda.
- Tanım, test çağrısı, çalışan akış ve verilmiş OAuth izni: tamam.
- `instagram_content_publish`: TEST_CALL_REQUIRED ve IMPLEMENTATION_REQUIRED.
- Ayrıntı: META_APP_REVIEW_PACK.

## 21. Eksik test çağrıları

**NOT TESTED.**
- Salt okunur çağrılar için üretim hesaplarının şifreli token'larını çözmek gerekiyor. Kural: ".env.local üretim bilgisi kullanılmaz", token gösterilmez. Bu yüzden yapılmadı.
- Öneri: Proje sahibi Graph API Explorer'da yönetici hesabıyla okuma çağrılarını yapar (izin başına 1, ≤30 gün; kayıt 2 güne kadar gecikir). Liste NEXT_TASK'ta.
- Yazma gerektiren izinler (yorum ve mesaj yönetimi) için ayrı test hesabı gerekiyor.

## 22. Reviewer workspace güvenliği

Tasarım ve kabul testleri: REVIEWER_WORKSPACE_PLAN. Production'da reviewer açılmadı (Faz 02).

## 23. Privacy ve veri saklama

- Gizlilik metninde eksikler var (K38). Taslak: DATA_RETENTION_POLICY_DRAFT. Yayına alınmadı; hukuki onay gerekiyor.
- Veri silme sayfasına yalnız gerçekte çalışan davranışı anlatan bir paragraf eklendi. Bu, bağlayıcı yeni bir metin değil, işleyiş açıklaması.

## 24. Mevcut 65 hesap

- Bu fazda hiçbir hesap, token veya tester değişmedi.
- Callback'ler legacy hesapları eşleştirmiyor.
- Eski bağlantılarda `authorizedPlatformUserId` yok, yani otomatik eşleşme yok (K36).

## 25. Build ve TypeScript

- tsc: değişen dosyalarda **0 hata**.
- Depoda önceden var olan 54 hata (eksik native modüller, eski testler); yeni hata yok.
- Tam build: NOT TESTED yerelde (§6).

## 26. Unit testleri

**PASS:**
- `compliance.test.ts` 16/16.
- `src/lib/social/{accounts,inbox,compliance}` 20 dosya, 293/293.

## 27. Integration testleri

**PASS** (fake Firestore ile):
- Rota, kayıt, eşleme.
- Çapraz platform izolasyonu.
- Tekrar teslim ve replay.
- Geçersiz imza.

## 28. E2E

**NOT TESTED.** Gerçek Meta callback'i ancak panel kaydından sonra ve gerçek bir yetki kaldırma ile gelir; üretim hesabında yapılmayacak.

## 29. Production smoke test

**Bekliyor** (deploy sonrası). Plan:
1. Ana sayfa, CMS, sosyal sayfalar.
2. Callback'e imzasız POST → 400 beklenir.
3. GET → 405 beklenir.
4. 65 hesap sayısı karşılaştırması.
5. Cron görevleri.

## 30. Tarayıcı işlemleri

- **Meta:**
  - Configurations → Create configuration (4 adım + izinler + Create).
  - Instagram kullanım durumu → `instagram_content_publish` "Ekle".
- **Coolify:** Environment Variables → Add (`SOCIAL_FB_LOGIN_CONFIG_ID`).
- Sır değerleri görüntülenmedi; yalnız adlar kontrol edildi.

## 31. Meta panelinde değişenler

1. Configuration `2143064796394645` oluşturuldu.
2. `instagram_content_publish` eklendi.

Callback URL'leri: bekliyor.

## 32. Yeni maliyetler

Yok.

## 33. Güvenlik riskleri

- K35: IG ve Threads imza sırrı belgesiz. Yanlış sır olursa callback 400 döner; hiçbir şey silinmez, güvenli taraf.
- K36, K37, K39.
- Rate limit süreç içi.

## 34. Rollback

- Kod: canlı dalı `d5f4220`'a geri al ve redeploy et. Yeni koleksiyon zararsız.
- Panel: callback alanlarını boşalt. Configuration kullanılmıyor, bayrak kapalı.
- `instagram_content_publish`: kullanım durumundan kaldırılabilir.
- Env: `SOCIAL_FB_LOGIN_CONFIG_ID` silinebilir.

## 35. Kullanıcı müdahalesi

1. **Canlı dala push onayı.**
2. **Webhook verify token:** üret, Coolify'a ekle; Meta webhook formuna aynı değeri girmek isteğe bağlı.
3. **Graph API Explorer test çağrıları** (salt okunur).
4. **Tech Provider beyanı** (geri alınamaz).
5. **Gizlilik metni** hukuki onayı.

## 36. Sonraki faz önerisi

Önce 04A'yı tamamlamak:
1. Deploy.
2. Smoke test.
3. Callback URL'lerini panele yazmak.
4. Verify token.

Sonra Faz 01 (admin panel). App Review gönderimi; Tech Provider beyanı, reviewer workspace (Faz 02) ve ekran kayıtlarından sonra.

## Kabul kriterleri

| Kriter | Sonuç |
|---|---|
| Resmî belge doğrulaması (kaynak + tarih) | PASS |
| FB deauthorize/veri silme kodu | PASS |
| IG deauthorize/veri silme kodu | PASS (protokol belgesiz, K35) |
| Threads uninstall/delete kodu | PASS (protokol belgesiz) |
| İmza, replay, idempotency, izolasyon testleri | PASS |
| Legacy hesap korunumu | PASS |
| Webhook imza doğrulaması | PASS (mevcut) |
| Verify token | BLOCKED (sır; kullanıcı) |
| FB Login configuration | PASS |
| Configuration ID env | PASS |
| instagram_content_publish eklendi | PASS |
| Unified Login stratejisi | PASS (belge) |
| Tech Provider hazırlığı | PASS (beyan yok) |
| Eksik test çağrıları | NOT TESTED |
| Reviewer workspace | PASS (tasarım); production BLOCKED (Faz 02) |
| Privacy değerlendirmesi | PASS (taslak); yayın BLOCKED (hukuki onay) |
| Tam build | PASS (04A.1: izole + Coolify) |
| Production deploy | PASS (04A.1, `e3d8bfb`) |
| Panel callback URL'leri | FB PASS; IG/Threads BLOCKED (protokol belgesiz) — 04A.1 |
| Production smoke test | NOT TESTED |
| 65 hesap korunumu | PASS (değişiklik yok) |
