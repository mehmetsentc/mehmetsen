# Faz 00.3 — Production Stabilization · Rapor

**Tarih:** 14 Ara 2026 · **Nihai durum:** ⚠️ **READY WITH LIMITATIONS** (rotasyon sonrası güncellendi: S11 kapandı; kalan sınırlama webhook verify token)

## 0. Güncelleme — CRON_SECRET rotasyonu uygulandı (14 Ara 2026, 17:13–17:25)

Proje sahibi onayladı ("Evet, rotasyonu uygula").

1. **Değişken envanteri:** Kod `CRON_SECRET` ve `NEWSROOM_CRON_SECRET` adlarını okuyor. Coolify'da yalnız `CRON_SECRET` tanımlı (ad düzeyinde kontrol).
2. **Yeni değer:** Kullanıcı kendi terminalinde ürettirdi (`openssl rand -hex 32 | pbcopy`). Değer ekrana, sohbete veya loglara yazılmadı.
3. **Girişler:**
   - Coolify `CRON_SECRET` değerini kullanıcı kendisi girdi ve kaydetti. Asistan forma sır girmez.
   - `.env.local` dosyasını da kullanıcı güncelledi. Asistan yalnız uzunluğu (64) ve değişiklik saatini kontrol etti.
4. **Redeploy:** Asistan Coolify Redeploy başlattı; aynı commit `d5f4220`, Manual, **Success**, 07 dk 32 sn.
5. **Doğrulama:**
   - Redeploy sonrası ilk `social-automation` turu (14:25 UTC / 17:25 TR) Coolify'da **Success**. Görev, sırrı konteynerdeki `process.env.CRON_SECRET` değerinden okur; Success = API yeni sırrı kabul ediyor.
   - Otomasyon panelinde 17:25 turu: token kontrolü 0 başarısız, etkileşim okuma 6 gönderi.
6. **Sonuç:** **S11 kapandı.** Git geçmişindeki eski değer artık geçersiz.
7. **Doğrulanmayanlar:**
   - Eski değerle 401 testi yapılmadı. Asistan production `.env.local` değerini kullanmaz ve eski değer artık hiçbir yerde tutulmuyor; tek değişken değiştiği için mantıksal olarak geçersiz.
   - Yerel `.env.local` değerinin sunucuyla eşleştiği test edilmedi. Kullanıcı `ai_api_health.command` çalıştırırsa 4. adımın 200 dönmesi bunu doğrular.

## 1. Executive Summary

Faz 00, 00.1 ve 00.2'nin tamamı, proje sahibinin onayıyla ("Evet, şimdi canlıya al") tek seferde canlıya alındı. Canlı dal fast-forward ile `8b77afd`'den `d5f4220`'ye geçti ve Coolify derlemesi başarılı oldu.

Deploy sonrası salt okunur doğrulamada altı kontrolün beşi PASS çıktı. Kuyruk sıralaması kısmen doğrulandı (bkz. §28). Sonuçlar:

- Güvenlik düzeltmeleri canlıda çalışıyor.
- Graph v25.0 ile token kontrolü ve etkileşim okuma hatasız.
- Belirsiz sayaç doğru.
- Zamanlanmış görevler 401 almıyor.

**Sınırlamalar:**

- **CRON_SECRET rotasyonu ilk aşamada uygulanmadı (sonradan onayla uygulandı, §0).** 14 Ara direktifi bunun "önceki Faz 00.3 talimatında" yetkilendirildiğini söylüyor. Ancak o talimatın metni bu oturuma hiç ulaşmadı. Secret değeri değiştirmek, birden fazla tüketiciyi aynı anda etkileyen bir production işlemi. Bu yüzden plan hazırlandı ve son adım onaya bırakıldı (§26).
- **`SOCIAL_META_WEBHOOK_VERIFY_TOKEN` hâlâ tanımsız.**

## 2. Faz

00.3 — Production Stabilization.

Kapsam yazılı talimattan değil, eldeki bilgiden çıkarıldı:

- 00/00.1/00.2 paketinin yayına alınması
- Canlı doğrulama
- Rotasyon hazırlığı
- 14 Ara direktifinin belgelere işlenmesi

## 3. Başlangıç durumu

- **Canlı:** `8b77afd` (Graph v21.0, GET ile yayın açığı var, düz metin legacy token yazımı).
- **Feature dalı:** 5 commit ileride, çakışma yok.

## 4. Tamamlanan işler

1. **Ön koşul:** Coolify'da `GMAIL_TOKEN_ENCRYPTION_KEY` değişkeninin var olduğu yalnız ad olarak doğrulandı; değer okunmadı. `SECRET_ENCRYPTION_KEY` tanımlı değil. Kod bu durumda yedek anahtarı kullanır, yani legacy token kaydı 503 vermez.
2. **Yayın:** `git push origin HEAD:claude/nahabber-project-architecture-NZhLO` (fast-forward `8b77afd..d5f4220`). Coolify webhook derlemesi Success, 06 dk 49 sn.
3. **Canlı doğrulama:** §13 ve §18.
4. **CRON_SECRET tüketici envanteri ve rotasyon planı:** §26.
5. **Belgeler:**
   - Yeni: `MASTER_DIRECTIVE.md` (14 Ara direktifi).
   - `CLAUDE.md` sonuna özet eklendi; eski kurallar silinmedi.
   - Güncellenen: MASTER_PLAN (00.3/00.4 satırları), NEXT_TASK, CHANGELOG.

## 5. Değiştirilen dosyalar

Hepsi belge:

- `CLAUDE.md`
- `docs/social-studio/MASTER_DIRECTIVE.md` (yeni)
- `docs/social-studio/MASTER_PLAN.md`
- `docs/social-studio/NEXT_TASK.md`
- `docs/social-studio/CHANGELOG.md`
- `docs/social-studio/reports/PHASE-00.3.md` (yeni)

Uygulama kodu değişmedi.

## 6. Branch ve commit

- **Canlıya giden:** `d5f4220` (kod `1fc35ab` + `1744ccc`).
- **Bu raporun commit'i:** feature dalı `claude/nahaber-social-studio-32cc1c`, yalnız lokal. Belge değişikliği için ayrıca canlı derleme tetiklenmedi.

## 7. Tarayıcı işlemleri

Tümü salt okunur:

- **Coolify** (proje NaHaber → production):
  - Environment Variables: yalnız ad kontrolü.
  - Deployments geçmişi.
  - Scheduled Tasks: `social-automation` komutu ve çalışma geçmişi. Komuttaki sır `process.env` üzerinden geliyor, metinde açık sır yok.
  - Görev ekranında "You have changes that haven't been saved yet" uyarısı çıktı. Hiçbir şey kaydedilmedi.
- **nahaber.com/admin** (süper admin oturumu): `/admin/social/overview`, `/admin/social/automation`, `/admin/smm/queue`.
- Hiçbir paylaşım, form gönderimi veya ayar değişikliği yapılmadı. Sekme kapatıldı.

## 8–10. Meta / TikTok / X Developer değişiklikleri

Yok.

## 11. App Review durumları

Değişmedi. Başvuru yok. Ayrıntı Faz 00.4'te.

## 12. Permission matrisi

Bu fazda yapılmadı; Faz 00.4'te `META_PERMISSION_MATRIX.md` olarak oluşturulacak.

## 13. API testleri (canlı, kimliksiz istek)

| İstek | Beklenen | Sonuç |
|---|---|---|
| `GET /` | 200 | 200 ✅ |
| `GET /api/health` | 200 | 200 ✅ |
| `GET /api/cron/social?secret=x` | 401 (`?secret=` kabul edilmez) | 401 ✅ |
| `GET /api/admin/social/test-facebook?newsId=x` | 405 (GET kaldırıldı, S12) | 405 ✅ (yeni kodun canlıda olduğunun kanıtı) |
| `GET /api/social/webhooks/meta?hub.mode=subscribe&hub.verify_token=x…` | 403 | 403 ✅. Not: verify token tanımsız olduğundan doğru token da 403 alır (§25). |

## 14. Build sonucu

Coolify production derlemesi `d5f4220` **Success** (06 dk 49 sn). Lokal `next build` bu fazda çalıştırılmadı (NOT TESTED). Kod 00.2'den beri değişmedi.

## 15. TypeScript

Bu fazda kod değişmedi; yeniden çalıştırılmadı. 00.2 sonucu: 54 hata, baseline ile aynı, dokunulan dosyalarda hata yok.

## 16. Unit test

Kod değişmediği için yeniden çalıştırılmadı. 00.2 sonucu:

- Hedefli yeniden çalıştırma: 36/36.
- Yeni p002 testleri: 13/13.
- Sosyal suite: yalnız bilinen bağımlılık eksikliği yüzünden yüklenemeyen 2 dosya kaldı.

## 17. Integration test

NOT TESTED (ayrı integration suite yok).

## 18. Browser / canlı doğrulama

| # | Kontrol | Sonuç |
|---|---|---|
| 1 | Coolify canlı commit = `d5f4220` | ✅ PASS |
| 2 | Otomasyon turu v25 ile hatasız | ✅ PASS. 17:00 turu: 14,5 sn; token kontrolü: süresi dolmuş 0, başarısız 0; etkileşim okuma: 6 güncellendi, 0 okunamadı. |
| 3 | Genel Bakış belirsiz sayacı = masa | ✅ PASS. "BELİRSİZ SONUÇ 46" ve uyarı bandı görünüyor (önceden 0'dı). |
| 4 | SMM kuyruğu yeniden eskiye sıralı | ✅ PASS (sıra). Liste 24.11 → 21.11 azalan; 100 kayıt. Gözlem: `smmQueue` koleksiyonuna 24.11'den sonra kayıt düşmüyor. Yayınlar artık `socialPublishRecords` defterinde. Bu bir hata değil ama ekran güncel yayınları göstermiyor; Faz 01/12'de ele alınmalı. |
| 5 | Hesap başına "Bağlantıyı kontrol et" | NOT TESTED (elle tıklanmadı). Aynı v25 token doğrulaması otomasyon turunda 65 hesap için hatasız geçti (#2). |
| 6 | Coolify zamanlanmış görevleri 401 almıyor | ✅ PASS (sık çalışan görevler). `social-automation` deploy sonrası 13:55 ve 14:00 UTC Success; `reel-jobs-sweep` (5 dk) son durumu Success; `crawler-tick` çalışıyordu. Günlük görevlerin (eczane, iskur, events) son çalışması deploy öncesine ait; yeni kodla ilk çalışmaları yarın sabah görülecek. |

## 19. Güvenlik kontrolleri

| Kontrol | Durum |
|---|---|
| S12 (GET ile yayın) | Canlıda kapalı (405) |
| `?secret=` kabulü | Canlıda kapalı (401) |
| S4 (legacy token düz metin) | Yazma yolu canlıda şifreli. Mevcut düz metin alan, bir sonraki kayıtta şifreliye taşınır. Toplu migration yapılmadı; onay gerektirir. |
| S11 (eski CRON_SECRET git geçmişinde) | **Açık.** Rotasyon bekliyor (§26). |
| Raporda ve loglarda sır | Gösterilmedi. Coolify değerleri okunmadı; komut çıktıları maskelendi. |

## 20. Tenant isolation

Bu fazda kapsam dışı (Faz 02).

## 21. Mevcut hesaplar

| Kalem | Değer |
|---|---|
| Görünen hesap | 65 |
| Yayına hazır | 64 |
| İşlem gerekli | 1 (TikTok "Haber \| Türkiye'nin Gündemi", yeniden bağlanmalı) |
| Açık kural | 0 |
| Son 24 saat yayın | 14 |
| Belirsiz | 46 |

Deploy hiçbir hesabın bağlantısını bozmadı.

## 22. Deployment durumu

- Production: `d5f4220`, Coolify, Success.
- Railway `crawler-tick` ve reel-worker bu yayından etkilenmedi; ayrı ve sabit commit'te çalışıyorlar.

## 23. Ekran görüntüleri

Bu fazda yeni görüntü eklenmedi. Kanıtlar metin olarak alındı (§13, §18).

## 24. Yeni maliyetler

Yok.

## 25. Bilinen eksikler

1. ~~**S11:** CRON_SECRET rotasyonu~~ — 17:25 itibarıyla uygulandı (bkz. §0).
2. **Meta webhook doğrulama tokenı tanımsız:** Abonelik yenilenirse veya Meta yeniden doğrularsa başarısız olur. Mevcut olay teslimini etkilemez.
3. **`SECRET_ENCRYPTION_KEY` yok:** Şifreleme `GMAIL_TOKEN_ENCRYPTION_KEY` ile yapılıyor. Çalışıyor, ama ileride anahtar ayrımı önerilir; ayrı onay gerekir.
4. **`smmQueue` ekranı eski veri gösteriyor:** 24.11 sonrası kayıt yok (§18 #4).
5. **Graph v21.0 kapanışı (21 Oca 2027):** Artık risk değil, canlı v25.0.

## 26. Kullanıcı müdahalesi gerektirenler — CRON_SECRET rotasyon planı (hazır, uygulanmadı)

**Neden uygulanmadı:** Direktif, rotasyonun "önceki Faz 00.3 talimatında" yetkilendirildiğini söylüyor. O talimatın metni bu oturumda yok; kapsamı, zamanlaması ve hangi ortamları kapsadığı bilinmiyor. Yanlış uygulanırsa haber çekimi, sosyal otomasyon ve legacy token yenileme aynı anda 401'e düşer.

**Tüketici envanteri** (repo taraması + Coolify):

| Tüketici | Sırrı nereden okur | Rotasyonda yapılacak |
|---|---|---|
| Coolify NaHaber uygulaması (API doğrulaması) | ortam değişkeni `CRON_SECRET` | Değeri değiştir → yeniden başlat/deploy |
| Coolify 9 zamanlanmış görev | `process.env.CRON_SECRET` (aynı konteyner) | Otomatik; ek iş yok |
| `scripts/newsroom-shared.mjs`, `ingest-news*.mjs`, `sync-*.mjs` (lokal) | `.env.local` → `NEWSROOM_CRON_SECRET` veya `CRON_SECRET` | Lokal `.env.local` güncellenir (kullanıcı) |
| `refresh_fb_token.command`, `ai_api_health.command` | ortam / `.env.local` | Aynı |
| Railway `crawler-tick`, `reel-worker` | Kodda kullanım yok | Değişiklik yok (ad düzeyinde teyit önerilir) |
| Eski Vercel projesi | Canlıyı servis etmiyor | Varsa eski değer zararsız; temizlik ayrı karar |

**Adımlar** (onay sonrası ~10 dk, kesinti yaklaşık bir deploy süresi):

1. Rastgele 64 hex değer üretilir. Değer sohbete ve rapora yazılmaz.
2. Coolify → Environment Variables → `CRON_SECRET` güncellenir. Ayrı bir `NEWSROOM_CRON_SECRET` varsa o da güncellenir.
3. Coolify Redeploy yapılır (aynı commit).
4. Doğrulama:
   - Bir sonraki `social-automation` turu Success.
   - Eski değerle `/api/ai/status` çağrısı 401 döner.
5. Kullanıcı `.env.local` içindeki değeri günceller. Ajan production `.env.local` değerine dokunmaz (CLAUDE.md).
6. **Geri dönüş:** eski değer Coolify'a geri yazılır ve redeploy edilir.

**Diğer kullanıcı işleri:**

- 46 belirsiz IG kaydının elle kontrolü
- TikTok hesabının yeniden bağlanması
- Railway `crawler-tick` güncellemesi
- Hetzner 2FA
- K18 kararı

## 27. Rollback planı

Coolify → Rollback ile `8b77afd` görüntüsüne dönülür veya `git revert 1fc35ab 1744ccc` + push yapılır.

**Dikkat:** Deploy sonrası legacy token kaydedildiyse düz metin alan silinmiş olur ve eski kod `*Enc` alanını okuyamaz. Rollback sonrası token yeniden kaydedilmelidir.

## 28. Kabul kriterleri

| Kriter | Sonuç |
|---|---|
| 00/00.1/00.2 canlıda, derleme başarılı | PASS |
| Canlıda GET ile yayın kapalı | PASS |
| `?secret=` reddediliyor | PASS |
| Graph v25 ile token/etkileşim turu hatasız | PASS |
| Belirsiz sayacı tutarlı (46) | PASS |
| Kuyruk sıralaması | PASS (veri güncelliği ayrı eksik) |
| Zamanlanmış görevler 401 almıyor | PASS |
| Hesap başına bağlantı kontrolü düğmesi | NOT TESTED |
| CRON_SECRET rotasyonu | PASS (onaylı uygulandı; yeni sırla zamanlanmış görev Success) |
| Webhook verify token | BLOCKED (ortam değişkeni, onay) |
| Gerçek hesapta paylaşım yapılmadı | PASS |
| Direktif CLAUDE.md ve belgelere işlendi | PASS |

## 29. Sonraki faz önerisi

**Faz 00.4 — Meta Public Access Readiness** (kapsam: [NEXT_TASK.md](../NEXT_TASK.md)). Ayrı onayla başlar.

Önerim: rotasyon onayı gelirse 00.4'ün başında, ayrı ve kısa bir adım olarak uygulanmalı.
