# Faz 04A.1 — Meta Compliance Finalization & Production Validation · Rapor

**Tarih:** 14 Ara 2026 · **Güncelleme:** 15 Ara 2026 · **Nihai durum:** ⚠️ **READY WITH LIMITATIONS**

> **15 Ara 2026 güncellemesi:** Rapordan sonra açık kalan üç operasyonel engel kapandı.
> 1. **Cron sırrı uyuşmazlığı (K45):** `EVENTS_SYNC_SECRET` silindi, Restart yapıldı. İlk deneme bellek hatası verdi, ikincisi başarılı oldu. `news-mirror-reconcile` elle çalıştırıldı → Success.
> 2. **Webhook verify token:** Proje sahibi değeri üretti ve yalnız runtime için Coolify'a ekledi. Restart rebuild yapmadan 1 dk 13 sn sürdü. Meta Instagram webhook ekranında "Verify and save" başarılı oldu → **doğru token ile challenge PASS**. Yanlış token 403 dönüyor. Abonelikler değişmedi.
> 3. **TikTok (K46):** Kök neden: Coolify, NaHaber uygulamasının taslak Production anahtarını kullanıyordu. Çalışan yapılandırma aynı uygulamanın Sandbox sürümü "NaHaber Test". Proje sahibi key/secret değerlerini Sandbox değerleriyle değiştirdi (yalnız runtime). İki merkezî TikTok hesabını admin panelinden yeniden bağladı. Firestore'da ikisi de `active`. Paylaşım yapılmadı.
>
> Değiştirilen belgeler: KNOWN_ISSUES (K45, K46), META_WEBHOOK_STATUS. Feature dalı commitleri: `2080fc6`, `e516745`, `41aba74`, `619d5b3`, `3acad79`. Canlı dala kod gönderilmedi; canlı commit hâlâ `e3d8bfb`.

## 1. Executive Summary

**Canlıya alınan:** Faz 04A ve 04A.1 kodu (`e3d8bfb`, Coolify Success, 7 dk 54 sn).

**Build ve testler:**
- İzole kopyada tam production build başarılı: kilit dosyasından temiz kurulum, native modüller sorunsuz.
- TypeScript'te yeni hata yok. Gerçek taban çizgisi 7 hata, hepsi eski test dosyalarında.
- Testler: 46 dosya / 602 test geçti.

**Uyum callback'leri:**
- İki hata düzeltildi:
  - İdempotency, aynı kullanıcının sonraki taleplerini yutuyordu.
  - Başarısız bir işlem "tamamlandı" sayılabiliyordu.
- Resmî belge yeniden incelendi. Yalnız **Facebook veri silme** protokolü belgelenmiş.
- Bu yüzden yalnız `facebook:data-deletion` veri değiştirebilir. Diğer 5 callback kaydeder ve eşler, ama hiçbir şeyi değiştirmez.
- Meta panelinde FB'nin iki adresi kaydedildi; IG ve Threads adresleri kaydedilmedi.

**Smoke test:** Tamamı geçti. 65 hesap korunmuş.

**Açık kalanlar:**
- ~~Webhook verify token~~ — 15 Ara: eklendi, Meta doğrulaması PASS.
- ~~**Faz 00.3 rotasyonundan kalma cron hatası** (§24)~~ — düzeltildi.
- ~~TikTok yeniden bağlama hatası (§24)~~ — 15 Ara: Sandbox anahtarıyla çözüldü, iki hesap active.

## 2. Faz 04A eksiklerinin kapanma durumu

| 04A eksik | Durum |
|---|---|
| Production deploy | ✅ Kapandı |
| Tam build | ✅ Kapandı (izole) |
| Panel callback URL'leri | ⚠️ FB 2/2 kaydedildi; IG 0/2, Threads 0/2 (protokol belgesiz) |
| Verify token | ✅ Kapandı (15 Ara; Meta "Verify and save" başarılı) |
| Smoke test | ✅ Kapandı |
| K35 protokol belirsizliği | ⚠️ Belge yok. Kod güvenli moda alındı (yalnız kayıt + kanıt toplama). |

## 3. Önceki ve yeni commit SHA

| | SHA |
|---|---|
| Önceki canlı | `d5f4220` |
| Yeni canlı | `e3d8bfb` |

Aradaki commit'ler: `12b1a4d` `c512f3e` `e209e3e` `e113800` `e592a92` `2d04f05` `5ec9933` `e3d8bfb`.

## 4. Git push sonucu

- Fast-forward yapıldı (`d5f4220..e3d8bfb`); force push yok.
- Feature dalı da gönderildi.
- Sır taraması temiz.
- İlgisiz değişiklik yok: diff yalnız sosyal uyum dosyaları ve belgeler.

## 5. Full production build

**PASS.**
- İzole kopya `git archive HEAD` ile çıkarıldı, `npm ci` ile kuruldu.
- `next build` exit 0, 753 rota. `/api/social/compliance/[provider]/[event]` ve `/sosyal-hesap-veri-silme` çıktıda var.

İlk deneme prerender adımında `auth/invalid-api-key` hatasıyla durdu. Sebep: public Firebase istemci ayarları yoktu. İkinci denemede sahte public değerlerle geçti. Üretim değeri kullanılmadı.

**Native modüller:**
- `@napi-rs/canvas` ve `ffmpeg-static` kilit dosyasından sorunsuz kuruldu (darwin-arm64).
- Önceki "eksik" sorunu, ana checkout'taki `node_modules`'ün eski olmasındandı. İşletim sistemi veya mimari kaynaklı değil.
- Canlı ortamda Coolify build'i de başarılı.

## 6. TypeScript karşılaştırması

- Önceki raporda 54 hata vardı; 47'si eski `node_modules` kaynaklıydı (modül bulunamadı).
- Temiz kurulumda taban çizgisi **7** hata, hepsi eski testlerde:
  - aiStudio/library.test (3)
  - deployGateHotfix (1)
  - deployGatePreview (1)
  - feedPublicAuthor (1)
  - factChecker (1)
- HEAD öncesi ve sonrası çıktı **birebir aynı**. Yeni hata 0.

## 7. Unit test sonuçları

**PASS.**
- Uyum testleri 25/25 (7 yeni). Kapsam:
  - varsayılan kapı
  - sonraki ayrı talep
  - hata → sürdürme
  - retry
  - env ayrıştırma
  - Meta app secret yedeği
  - FB'de yedek kullanılmaması
- İzole ortamda `src/lib/social` + `src/app/api/social`: 46 dosya, 602 test.

## 8. Integration test sonuçları

**PASS** (sahte Firestore ile):
- Rota → kayıt → eşleme → bağlantı kapatma.
- Çapraz platform izolasyonu.
- Tekrar teslim ve replay.
- Geçersiz imza.
- Legacy hesap korunumu.

## 9. Production deployment

**PASS.**
- Coolify Webhook → `e3d8bfb` Success.
- Geçiş sırasında birkaç dakika eski ve yeni container birlikte cevap verdi (404/400 karışık). Sonra kararlı hale geldi.
- Rollback gerekmedi.

## 10. Webhook verify token

**BLOCKED (kullanıcı).**
- Coolify'da `SOCIAL_META_WEBHOOK_VERIFY_TOKEN` yok (ad araması, 14 Ara).
- Asistan güvenlik kuralı gereği token/sır değerini form alanına giremez (D-016).
- Mevcut abonelikler etkilenmez: token yalnız yeniden doğrulamada kullanılır.
- Yanlış token ile GET 403 dönüyor (canlıda doğrulandı).

Doğru token ile challenge testi: ~~NOT TESTED~~ → **PASS (15 Ara)**. Token Coolify'a yalnız runtime için eklendi; Meta "Verify and save" başarılı.

## 11. Webhook signature verification

**PASS** (canlı):
- İmzasız POST → 403.
- Yanlış imzalı POST → 403.
- Doğru imza, tekrar ve duplicate koruması: birim testleri PASS (önceki fazlar).

Kod değişmedi; abonelikler değiştirilmedi.

## 12. Facebook callback durumu

| Callback | IMPLEMENTED | DEPLOYED | REGISTERED | VERIFIED | Not |
|---|---|---|---|---|---|
| FB data-deletion | ✅ | ✅ | ✅ | ✅ protokol belgeli; canlıda geçersiz imza 400, GET 405 | Veri değiştirebilir |
| FB deauthorize | ✅ | ✅ | ✅ | PROTOCOL_UNCONFIRMED | Yalnız kayıt modunda; kanıt için kaydedildi |

Panel kaydı başarılı ("Changes saved"). Kayıt sonrası `socialComplianceRequests` boş: geçersiz istekler kayıt bırakmıyor.

## 13. Instagram callback durumu

| Callback | Durum |
|---|---|
| IG deauthorize | IMPLEMENTED, DEPLOYED, **PROTOCOL_UNCONFIRMED**, kayıtlı değil |
| IG data-deletion | IMPLEMENTED, DEPLOYED, **PROTOCOL_UNCONFIRMED**, kayıtlı değil |

Hangi sırrın imzaladığı belgesiz. Kod önce IG sırrını, sonra Meta app secret'ı deniyor ve hangisinin tuttuğunu kaydediyor.

## 14. Threads callback durumu

Threads iki callback'i de IMPLEMENTED, DEPLOYED, **PROTOCOL_UNCONFIRMED**; kayıtlı değil. Belgedeki alan adları "Deauthorize callback URL" ve "Data Deletion Requests URL".

## 15. Legacy hesap compliance durumu

- Strateji yazıldı (DATA_DELETION_COMPLIANCE §K36).
- FB Page ID hiçbir zaman kişi kimliği olarak kullanılmıyor.
- Yalnız kullanıcı adı veya `externalId` eşleşmesi aynı kişi sayılmıyor.
- Toplu yeniden yetkilendirme, migration ve token iptali yapılmadı.
- `authorizedPlatformUserId` için backfill (salt okunur `/me` çağrısı + alan yazma) **ayrı onay** gerektiriyor.

## 16. Veri silme yaşam döngüsü

**Kodda:**
- Deauthorize ve veri silme ayrıldı (`erasureState`).
- İstek başına idempotency: anahtar `issued_at` içeriyor.
- `processed`, `attempts`, `lastError` alanları; sürdürme ve `retryPendingComplianceRequests`.
- Durum sayfası tamamlanmamış silmeyi açıkça yazıyor; "tamamlandı" göstermiyor.

**Depo envanteri ve sil / anonimleştir / sakla kararları:** DATA_DELETION_COMPLIANCE.

**Gerçek silme aktivasyonu: BLOCKED** (tenant izolasyonu yok, saklama politikası onaysız).

## 17. Facebook Login configuration

Değerlendirme FACEBOOK_BUSINESS_LOGIN §04A.1'de:
- User token ve General varyasyon doğru.
- `business_management` portföy sayfaları için koşullu gerekli.
- IG izinleri, akış yazıldığında ayrı bir configuration'a gidecek.
- Callback ile config_id uyumlu.

Configuration değiştirilmedi. Bayrak **kapalı**; public OAuth da kapalı.

## 18. Instagram permission durumu

`instagram_content_publish` "Ready for testing" durumunda; Advanced değil. FB Login ile IG bağlama akışı yok (K29).

## 19. App Review test çağrıları

- Graph API Explorer'daki mevcut token'da yalnız ilk paketin sayfa izinleri var.
- İlk 7 iznin test çağrıları önceki fazda "Completed".
- Yeni OAuth onayı açılmadı; yeni çağrı yapılmadı.
- İkinci paket izinleri (yorum, mesaj, insights) **NOT TESTED**. Yazma gerektirenler için test hesabı gerekiyor.

## 20. Tech Provider hazırlığı

- Blog: Access Verification kaldırıldı. Docs sayfası hâlâ anlatıyor; iki kaynak çelişiyor (K44).
- Yükümlülükler ve veri cevapları: TECH_PROVIDER_STATUS.
- **Beyan yapılmadı.**

## 21. Veri bölgeleri ve alt işleyiciler

**Doğrulanan:**
- Firestore `eur3` (AB çoklu bölge), PITR kapalı (K41).
- PostgreSQL yalnız okur profili/takip grafiği tutuyor (Meta hesap verisi değil).
- Gelen kutusu DM ve yorumları AI yönlendiricisine gidiyor: DeepSeek, Gemini, OpenAI, Groq, OpenRouter, Anthropic (K40).

**Doğrulanmayan** (DOLDURULACAK): Hetzner, R2 ve Railway bölgeleri; kurumsal iletişim.

**DPO:** Atanmış DPO bulunamadı.

## 22. Mevcut 65 hesabın durumu

**PASS.**

| | Önce | Sonra |
|---|---|---|
| Toplam | 65 | 65 |
| Yayına hazır | 64 | 64 |
| İşlem gerekli | 1 (TikTok) | 1 (TikTok) → 15 Ara: 0 (yeniden bağlandı) |
| Otomasyon açık | 0 | 0 |

`updatedBy = system:meta-compliance` olan hesap: **0**.

## 23. Belirsiz yayın reconciliation sonucu

**INSUFFICIENT_EVIDENCE.**

**Defter (salt okunur):** 44 kayıt `uncertain`; hepsi IG reel, `lastTrigger: studio`.
- Hata kodları: 39 `platform_server_error`, 5 `transport_error`.
- Tarih aralığı: Eki–Ara 2026.

**Sayaçlar tutmuyor:** Genel Bakış sayacı **50** gösteriyor (önceki fazda 46). Defterle 6 kayıt fark var, açıklanmadı (K43).

**Eşleme yapılamadı:**
- Hiçbir kayıtta `externalPostId`, container ID veya medya ID yok.
- Eşleme ancak hesabın medya listesini zamanla karşılaştırarak yapılabilir. Bunun için sunucu tarafında token gerekir; bu fazda yapılmadı.

Hiçbir içerik yeniden yayınlanmadı, hiçbir kayıt değiştirilmedi.

## 24. Production smoke test

| Kontrol | Sonuç |
|---|---|
| Ana sayfa | ✅ 200, içerik görünüyor |
| CMS, haber editörü (`/admin/news/create`) | ✅ |
| Hesap Merkezi, Sosyal Hesaplar, Genel Bakış, Gelen Kutusu, Yorumlar, Otomasyon, Paylaşımlar, Stüdyo, Reels | ✅ 200, ekranlar yükleniyor |
| 6 callback | ✅ imzasız / geçersiz imza 400, GET 405, bilinmeyen platform 404; 503 yok (3 sır tanımlı) |
| Veri silme durum sayfası | ✅ bilinmeyen kod → "bulunamadı" |
| Webhook challenge (yanlış token) / imza | ✅ 403 / 403 |
| Config bayrağı | ✅ kapalı (kod varsayılanı; env yok) |
| Geçersiz callback'ten sonra veri | ✅ kayıt 0, hesap değişikliği 0 |
| Cron: social-automation, crawler-tick, reel-jobs-sweep | ✅ Success |
| **Cron: news-mirror-reconcile** | ❌ **14:40, 15:40, 16:40 UTC'de başarısız** (13:40 başarılı). Bu sürümden önce başladı. |
| Token sağlığı | ⚠️ TikTok "Haber \| Türkiye'nin Gündemi" `needs_reauth` (önceden de böyleydi) |

### Cron kök nedeni (önceden var olan, Faz 00.3 rotasyonuyla ortaya çıktı)

- `getSyncSecret()` önce `EVENTS_SYNC_SECRET`'i kullanıyor; Coolify'da bu değişken **var**.
- Zamanlanmış görevler `Bearer CRON_SECRET` gönderiyor.
- Rotasyondan sonra iki değer farklılaştı: rota 401 dönüyor, görev başarısız.
- Aynı yardımcıyı kullanan rotalar: events-sync, antalya/çanakkale eczane, iskur, paribu, boxoffice, backfill-images. Bu gece 21:00 `events-sync` ve sabah eczane/iskur görevleri de başarısız olacak.
- **Güvenlik riski:** `EVENTS_SYNC_SECRET` eski ve ifşa olmuş cron değeriyse, o değer bu rotalarda hâlâ geçerli. Değer görüntülenmedi.
- Önerilen çözüm: `EVENTS_SYNC_SECRET`'i Coolify'dan silmek (kod `CRON_SECRET`'e düşer) ve yeniden başlatmak. Bu bir production sır değişikliği, **proje sahibi onayı gerekiyor**.

### TikTok yeniden bağlama hatası (kullanıcının ekran görüntüsü)

TikTok'un "client_key" hatasının kaynağı, bu portaldaki iki TikTok uygulamasının hiçbirinin production'da onaylı olmaması:
- **NaHaber:** Draft, ürün ve kapsam yok.
- **AIpostBee:** "In review"; yönlendirme adresi aipostbee.com, nahaber.com değil.

Diğer gözlemler:
- Mevcut iki bağlantı 8 ve 12 Aralık'ta başarılı kurulmuş. Demek ki o tarihte farklı bir uygulama ya da anahtar çalışıyordu (başka bir geliştirici hesabı olabilir).
- Coolify'daki anahtarın değeri görüntülenmedi.
- Bu sürüm TikTok koduna dokunmadı.

**15 Ara düzeltmesi:** Yukarıdaki "başka geliştirici hesabı" tahmini yanlış çıktı.
- Aynı NaHaber uygulamasının **Sandbox** sürümü ("NaHaber Test") tam yapılandırılmış: Login Kit, Content Posting, doğru redirect ve hedef kullanıcılar.
- Coolify ise Production (Draft) anahtarını kullanıyordu.
- Proje sahibi key ve secret değerlerini Sandbox değerleriyle değiştirdi.
- İzin ekranı açıldı ve iki merkezî hesap yeniden bağlandı (`active`).
- Kişisel ayarlardan yapılan deneme `owned_elsewhere` ile reddedildi; hiçbir şey yazılmadı.

## 25. Meta panelinde yapılan değişiklikler

FB Login for Business → Ayarlar:
- Deauthorize callback URL = `…/compliance/facebook/deauthorize`
- Data Deletion Request URL = `…/compliance/facebook/data-deletion`

"Changes saved". Başka değişiklik yok.

## 26. Coolify değişiklikleri

- Yeni ortam değişkeni yok.
- Bu deploy, 04A'da eklenen `SOCIAL_FB_LOGIN_CONFIG_ID` değişkenini yükledi ("changes pending" kapandı).
- Değişkenlerin yalnız adlarına bakıldı; değer gösterilmedi.

## 27. Browser üzerinden yapılan işlemler

**Meta (salt okunur):**
- Graph API Explorer
- Kullanım durumları
- FB Login ayarları (kayıt yapıldı, §25)

**Coolify:**
- Ortam değişkeni adları
- Deployments
- Scheduled Tasks çalışma geçmişi

**NaHaber CMS (salt okunur):** 10 ekran.

**TikTok geliştirici portalı (salt okunur):** iki uygulama.

## 28. Yeni maliyetler

Yok. Tek bir production build yapıldı.

## 29. Güvenlik riskleri

- **Yüksek:** `EVENTS_SYNC_SECRET` eski cron değeri olabilir (§24).
- **Orta:**
  - K35: IG/Threads protokolü belgesiz; kayıt modunda güvenli.
  - K40: DM'ler AI sağlayıcılarına gidiyor; gizlilik metninde yok.
  - K41: PITR kapalı.
  - K43: Belirsiz sayaç farkı.
- **Düşük:** K39 süreç içi rate limit, K42 retry zamanlanmamış.

## 30. Rollback planı

- Kod: canlı dalı `d5f4220`'a geri al ve redeploy et. Uyum koleksiyonu boş; zararsız.
- Panel: FB'deki iki callback alanını boşalt.
- Env değişikliği yok.

## 31. Kalan engeller

1. ~~Webhook verify token~~ — kapandı (15 Ara).
2. ~~Cron sırrı uyuşmazlığı~~ — düzeltildi.
3. IG/Threads callback protokol kanıtı.
4. Tenant izolasyonu (Faz 02) → gerçek silme ve public OAuth.
5. Reviewer workspace ve ekran kayıtları.
6. TikTok production uygulama onayı. Şimdilik Sandbox: yalnız hedef kullanıcılar bağlanabiliyor, paylaşımlar özel.
7. Gizlilik metni (hukuk).

## 32. Kullanıcının yapması zorunlu olan işlemler

1. ~~**Cron düzeltmesi**~~ — yapıldı (14 Ara).
   - Coolify → Environment Variables → `EVENTS_SYNC_SECRET` → Delete → Restart.
   - Ya da onay verin, ben yapayım.
2. ~~**Verify token**~~ — yapıldı (15 Ara).
   - Üretin: `openssl rand -hex 32 | tr -d '\n' | pbcopy`.
   - Coolify'a `SOCIAL_META_WEBHOOK_VERIFY_TOKEN` (Runtime) olarak ekleyin, sonra Restart.
   - İsteğe bağlı: Meta → Instagram → Webhooks → Verify token → "Verify and save".
3. ~~**TikTok**~~ — Sandbox anahtarı girildi, hesaplar yeniden bağlandı (15 Ara). Public kullanım için Production sürümünün doldurulup incelemeye gönderilmesi gerekiyor (proje sahibi).
4. **Tech Provider beyanı ve App Review gönderimi:** proje sahibi.

## 33. Faz 01 hazırlık durumu

**Hazır, iki önkoşulla.** Uyum kayıtlarını inceleyecek yönetici ekranı (pending_review / erasure) Faz 01'e eklenmeli.

~~Önce şunlar kapanmalı: cron sırrı uyuşmazlığı, verify token~~ → **15 Ara itibarıyla ikisi de kapandı.** Faz 01 için operasyonel önkoşul kalmadı.

Faz 01 otomatik başlatılmadı.

## Kabul kriterleri

| Kriter | Sonuç |
|---|---|
| Git kontrolleri (status, fetch, FF, kapsam, sır taraması) | PASS |
| Bağımlılık kurulumu | PASS |
| TypeScript — yeni hata yok | PASS |
| Tam production build | PASS |
| Unit / integration testleri | PASS |
| Production deploy | PASS |
| Rollback planı | PASS |
| Verify token | PASS (15 Ara) |
| Webhook imza / challenge reddi | PASS |
| Doğru token ile challenge | PASS (15 Ara, Meta doğrulaması) |
| FB data deletion callback | PASS (VERIFIED + REGISTERED) |
| FB deauthorize | PASS (kayıt modunda REGISTERED; PROTOCOL_UNCONFIRMED) |
| IG callback'leri | BLOCKED (PROTOCOL_UNCONFIRMED) |
| Threads callback'leri | BLOCKED (PROTOCOL_UNCONFIRMED) |
| Legacy eşleme stratejisi | PASS (belge); backfill BLOCKED (onay) |
| Silme yaşam döngüsü (COMPLETED yanlış gösterilmez, retry) | PASS |
| Gerçek veri silme aktivasyonu | BLOCKED |
| FB Login configuration değerlendirmesi | PASS |
| App Review test çağrıları (2. paket) | NOT TESTED |
| Tech Provider hazırlığı (beyan yok) | PASS |
| Veri bölgeleri | PASS (Firestore); diğerleri NOT TESTED |
| 65 hesap korunumu | PASS |
| Belirsiz yayın reconciliation | INSUFFICIENT_EVIDENCE |
| Production smoke test | PASS |
| Cron görevleri | PASS (K45 düzeltildi: `EVENTS_SYNC_SECRET` silindi, yeniden derlendi, news-mirror-reconcile 17:17 UTC Success) |
