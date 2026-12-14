# Faz 00.1 — Kritik Bakım Raporu

## Faz bilgileri

| | |
|---|---|
| Faz | 00.1 — Kritik bakım (kullanıcı onayıyla Faz 00 sonrasına eklendi, 14 Ara 2026) |
| Başlangıç durumu | Graph API v21.0 (sona erme 21 Oca 2027), eski BYO Facebook OAuth state zayıf, cron sırrı URL'de kabul ediliyor |
| Son durum | Üç düzeltme lokalde yapıldı ve testlendi; **canlıya alınmadı** |
| Branch | `claude/nahaber-social-studio-32cc1c` (worktree) |
| Commit SHA | Yerel commit (push yok) — `git log` |
| Deployment URL | Yok |
| Production değişikliği | **Hayır** |

## Tamamlanan işlemler

### 1. Meta Graph API v21.0 → v25.0
- Resmî Graph API changelog (sürüm tablosu, 14 Ara 2026 okundu): v21.0 → 21 Oca 2027'de sona eriyor; v25.0 (18 Şub 2026) → 29 Tem 2028'e kadar; en güncel sürüm v27.0 (4 Kas 2026, bitiş tarihi TBD).
- **v25.0 seçildi:** belgelenmiş bitiş tarihi olan en uzun ömürlü sürüm; v26/v27'nin "tüm sürümlere uygulanan" protokol değişiklikleri zaten v25 için de geçerli. Karar: DECISIONS D-007.
- v22–v27 Graph, Instagram Platform ve Messenger changelog'larında kodun çağırdığı uçlar için kırıcı değişiklik bulunmadı. Kodda kaldırılan şeylerin kullanılmadığı tarandı: `impressions`/`plays`/`clips_replays_count` IG metrikleri, `page_*_impressions_unique`, `total_video_*`, `metadata=1`, `pretty`/`debug`/`date_format`, kök `?ids=`, Handover Protocol, kaldırılan Message Tag'leri (`CONFIRMED_EVENT_UPDATE` vb.), eski IG scope adları, `enable_fb_login`. **Hiçbiri kullanılmıyor.** IG etkileşim kodu zaten `views,shares,saved` kullanıyor.
- `meta-webhook-register` içindeki ikinci sabit sürüm kaldırıldı; artık `graphConfig.ts` tek kaynak. Bunu koruyan test eklendi (depo taranır, `graphConfig.ts` dışında sabit Graph sürümü bulunursa test kırılır).
- Not: v25 changelog'una göre Meta webhook **mTLS** istemci sertifikası CA'sı değişti (31 Mar 2026). NaHaber webhook'u mTLS değil HMAC imza doğrulaması kullanıyor → etkilenmiyor.

### 2. Eski BYO ("Onyeditivi") Facebook OAuth state güçlendirildi
Önce: state = şifreli `siteId:uid:zaman`; tarayıcıya bağlı değil, 30 dk boyunca tekrar kullanılabilir, callback yalnız state'e güveniyordu.
Şimdi (`src/lib/social/legacyFacebookAppOAuthState.ts`), yeni hesap bağlama akışıyla aynı model:
- 32 bayt rastgele state + 32 bayt bağlama çerezi (`__Host-nh_fbapp_oauth`, HttpOnly, SameSite=Lax); Firestore yalnız hash'leri saklar.
- 10 dk geçerli, **tek kullanımlık** (transaksiyonda önce yakılır).
- Callback imzalı `cms_session` çerezinin kullanıcısının, başlatan kullanıcıyla aynı olmasını ister ve o kullanıcının **güncel** `system:settings` yetkisini yeniden kontrol eder.
- Belge `platform: 'facebook_app_legacy'` taşır → yeni sosyal bağlama akışı bu state'i kabul etmez (ve tersi).
- Çerez her sonuçta temizlenir.

### 3. Cron sırrı yalnız başlıkta
- `isNewsroomAuthorized` artık `?secret=` / `?cron_secret=` kabul etmiyor; Bearer ve `x-vercel-cron-auth-token` sabit zamanlı (`timingSafeEqual`) karşılaştırılıyor.
- **Önce doğrulandı:** Coolify'daki 9 zamanlı görevin tamamı (antalya-eczane, canakkale-eczane, crawler-tick, events-sync, iskur-antalya, iskur-canakkale, news-mirror-reconcile, reel-jobs-sweep, social-automation) sırrı `Authorization: Bearer` başlığıyla gönderiyor. Depoda ve `scripts/worker/*`'da sorgu parametresiyle çağıran kod yok.
- Etkilenen rotalar: `isNewsroomAuthorized` kullanan 66 rota (ör. `/api/cron/social`, `/api/social/test`, newsroom cron'ları). Rota açıklamaları güncellendi.

### 4. Ek bulgu — depoda açık sır
`push_football_fix3.command` (git'te takipli, GitHub'a gönderilmiş) içinde 64 haneli bir cron sırrı açık yazılıydı. Çalışma kopyasında `CRON_SECRET_DEGERI` ile değiştirildi. **Git geçmişinde hâlâ duruyor.** Bu değerin hâlâ geçerli olup olmadığı doğrulanmadı (üretim env değerleri okunmaz). Öneri: sırrı döndürmek (rotation) — production secret değişikliği olduğu için **kullanıcı onayı gerekir**.

## Değiştirilen dosyalar

| Dosya | Neden |
|---|---|
| `src/lib/social/graphConfig.ts` | v25.0, gerekçe yorumu |
| `src/app/api/admin/meta-webhook-register/route.ts` | Sabit v21.0 yerine `FACEBOOK_GRAPH_BASE` |
| `src/lib/social/legacyFacebookAppOAuthState.ts` (yeni) | Güçlü state |
| `src/lib/social/facebookOAuth.ts` | Zayıf state fonksiyonları kaldırıldı |
| `src/app/api/admin/social/facebook-app/oauth/route.ts` | Yeni state + bağlama çerezi |
| `src/app/api/admin/social/facebook-app/callback/route.ts` | Tüketim, oturum eşleşmesi, yetki yeniden kontrolü, çerez temizliği |
| `src/lib/newsroomAuth.ts` | Sorgu sırrı kaldırıldı, `secretsEqual` |
| `src/app/api/cron/social/route.ts`, `src/app/api/social/test/route.ts` | Yorum (auth açıklaması) |
| 6 test dosyası | Beklenen URL'ler v25.0 |
| `src/lib/social/criticalMaintenance.p001.test.ts` (yeni) | 18 regresyon testi |
| `push_football_fix3.command` | Açık sır maskelendi |

## Tarayıcı üzerinden yapılan işlemler

| Sayfa | İşlem | Sonuç |
|---|---|---|
| Coolify › NaHaber/production › Scheduled Tasks | 9 görevin komutu okundu (sır değerleri maskeli okundu, hiçbir şey kaydedilmedi/değiştirilmedi) | Hepsi Bearer başlığı |
| developers.facebook.com changelog (Graph, Instagram Platform, Messenger) | Okuma | Sürüm tablosu ve kırıcı değişiklik listesi |

Ayar değişikliği yok.

## Platform izinleri

Değişiklik yok (bkz. META_APPROVAL_STATUS.md).

## Veritabanı

Migration yok. Yeni Firestore belge türü: `socialOAuthStates` içinde `platform: 'facebook_app_legacy'` (mevcut koleksiyon, istemci kuralları zaten `deny`). Veri kaybı riski yok. Geri dönüş: commit'in geri alınması yeterli.

## Test sonuçları

| Komut | Sonuç |
|---|---|
| `vitest run` (sosyal + accountCenter + cron süiti, geçici config) | **55 dosya: 53 geçti, 2 yüklenemedi; 597/597 test geçti** (Faz 00: 579 → +18 yeni). Yüklenemeyen 2 dosya Faz 00'daki ile aynı (ortamda `@anthropic-ai/sdk`, `@napi-rs/canvas` yok). |
| `tsc --noEmit` | 54 hata — Faz 00 taban çizgisiyle **aynı**, yeni hata yok. |
| Build | NOT TESTED (ortamda eksik paketler) |
| Tarayıcı (lokal OAuth akışı) | NOT TESTED — gerçek Facebook App kimlik bilgisi ve üretim env'i kullanılmadan uçtan uca çalıştırılamaz |
| Gerçek Graph API çağrısı v25.0 ile | NOT TESTED — yalnız canlıya alındıktan sonra salt okunur (bağlantı kontrolü/etkileşim okuma) doğrulanabilir |

Tüm testler mock/fake ile; gerçek API testi yok.

## Güvenlik

- Çözülen: S2 (eski BYO OAuth state), S3 (`isNewsroomAuthorized` sorgu sırrı + timing-safe), K1 (Graph sürüm sonu).
- Yeni tespit: S11 — depoda/geçmişte açık cron sırrı (rotation önerisi).
- Kalan: `/api/cron/football-sync` ve `/api/cron/on-this-day` kendi `?secret=` kontrollerine sahip (Coolify'da görev olarak yok; dış çağıran olabilir — doğrulanmadı). `/api/events/sync` ve `/api/revalidate/home` yorumları sorgu sırrından bahsediyor (incelenmedi). S1, S4–S10 sonraki fazlarda.

## Mevcut hesapların durumu

Faz öncesi/sonrası 65 hesap. Canlıya alınmadığı için bağlantı veya token etkisi yok.
Canlıya alındığında: mevcut tokenlar sürümden bağımsızdır (sürüm değişikliği token geçersizleştirmez); eski BYO akışını o an yarıda olan bir kullanıcı varsa yeniden başlatması gerekir.

## Maliyet

Yok.

## Engeller

- Canlıya alma kullanıcı onayı gerektirir.
- Sır rotasyonu kullanıcı onayı gerektirir.

## Kabul kriterleri

| Kriter | Sonuç |
|---|---|
| Güncel Graph sürümü resmî kaynaktan doğrulandı | PASS |
| Kod tek Graph sürüm kaynağı kullanıyor, test ile korunuyor | PASS |
| Kaldırılan alan/metrik/parametre kullanımı yok | PASS (kod taraması) |
| Eski BYO state tarayıcıya bağlı, tek kullanımlık, 10 dk, oturum + yetki kontrollü | PASS (birim testleri) |
| Cron sırrı URL'de kabul edilmiyor, timing-safe | PASS (birim testleri) |
| Coolify cron'ları değişiklikten etkilenmiyor | PASS (9/9 görev Bearer kullanıyor — panel incelemesi) |
| Sosyal testlerde yeni hata yok | PASS |
| tsc'de yeni hata yok | PASS |
| v25.0 ile canlı Graph çağrısı | NOT TESTED (deploy sonrası) |
| Lokal tarayıcıda BYO OAuth akışı | NOT TESTED |
| Production'a dokunulmadı | PASS |

## Nihai durum

**READY WITH LIMITATIONS** — kod hazır ve testli; canlı doğrulama deploy onayına bağlı.

## Canlıya alma için öneri (onay gerekir)

- Etki: Facebook/Instagram çağrıları v25.0'a geçer; eski BYO Facebook OAuth yeni state'i kullanır; `?secret=` ile cron çağrısı 401 alır.
- Risk: düşük-orta (Graph sürüm değişikliği tüm FB/IG çağrılarını etkiler; changelog'da kırıcı değişiklik yok).
- Doğrulama: deploy sonrası `/admin/social/automation` tick sonucu, bir hesabın "bağlantıyı kontrol et" (salt okunur GET), etkileşim okuma sonuçları. **Paylaşım yapılmaz.**
- Geri dönüş: commit'i geri al + yeniden deploy (`META_GRAPH_API_VERSION` tek satır).
- Son tarih: 21 Oca 2027'den önce canlıda olmalı.

## Sonraki faz önerisi

Faz 01 — Profesyonel admin paneli ve navigasyon (NEXT_TASK.md). Otomatik başlatılmadı.
