# Faz 00.4 — Meta Public Access Readiness · Rapor

**Tarih:** 14 Ara 2026 · **Nihai durum:** ⚠️ **READY WITH LIMITATIONS**

İnceleme ve hazırlık tamamlandı. Public erişime giden yolu kapatan engeller ve bunları kimin kaldıracağı belirlendi. Başvuru gönderilmedi, ayar değiştirilmedi.

## 1. Executive Summary

- **Advanced Access yok.** Meta uygulamasında 4 kullanım durumu var. Toplam 40'tan fazla izin "Ready for testing" durumunda, ama hiçbiri onaylı (Advanced) değil. Bu yüzden bugün tester olmayan hiçbir kullanıcı hesap bağlayamaz.
- **App Review'ın ön koşulu Tech Provider beyanı.** Panel bunu açıkça yazıyor. Beyan **geri alınamaz**; karar proje sahibinin.
- **Başvuruyu bloklayan teknik eksikler:**
  - Deauthorize ve veri silme callback'leri yok (FB, IG, Threads; ne panelde ne kodda).
  - Facebook Login for Business'ta configuration yok.
  - `instagram_content_publish` izni eklenmemiş.
- **İlk başvuru paketine hazır 7 çekirdek izin** (test çağrısı tamam): IG basic/publish, Pages list/posts/engagement, Threads basic/publish. EN+TR gerekçe metinleri hazırlandı.
- **WhatsApp kullanım durumu mevcut uygulamaya eklenebilir.** Eklenmedi.

## 2. Faz

00.4 — Meta Public Access Readiness.

## 3. Başlangıç durumu

- Direktifteki referanslar:
  - 62 tester.
  - App Review yok, Advanced yok, Tech Provider yok.
  - Callback'ler eksik.
- Faz 00.3 tamam, canlı sürüm `d5f4220`.

## 4. Tamamlanan işler

1. **Pano:** Required actions 0; rate limit %2; Tech Provider çağrısı görüldü.
2. **Kullanım durumları:** Dördünün Özelleştir ekranlarında izinler tek tek okundu (durum + API çağrı sayısı).
3. **Test sayfası:** İzin başına App Review test ön koşulu okundu.
4. **Ayar ekranları:** Instagram API setup (legacy uyarısı, business login ayarları, webhook), Threads Settings, FB Login for Business Settings ve Configurations, App settings Basic, App roles.
5. **Tech Provider penceresi:** Okundu, "Go back" ile kapatıldı.
6. **WhatsApp:** "Add use cases" listesinde eklenebilirlik kontrol edildi, eklenmedi.
7. **Kod karşılaştırması:** Scope'lar, `config_id` desteği, callback adresleri, silme endpoint'lerinin varlığı.
8. **Belgeler (7 yeni):**
   - META_PERMISSION_MATRIX
   - META_PUBLIC_ACCESS_PLAN
   - META_APP_REVIEW_PACK
   - TECH_PROVIDER_STATUS
   - OAUTH_PUBLIC_FLOW
   - DATA_DELETION_COMPLIANCE
   - WHATSAPP_ONBOARDING
9. **Güncellenen belgeler:** KNOWN_ISSUES (K30–K34), META_APPROVAL_STATUS, MASTER_PLAN, CHANGELOG, NEXT_TASK.

## 5. Değiştirilen dosyalar

Yalnız `docs/social-studio/` altındaki belgeler. Uygulama kodu değişmedi.

## 6. Branch ve commit

`claude/nahaber-social-studio-32cc1c`, lokal commit (SHA §29'un altındaki not). Canlıya gönderilmedi.

## 7. Tarayıcı işlemleri

Tümü developers.facebook.com üzerinde, salt okunur:

- **Gezilen sayfalar:** Pano, Use cases, Customize ×4, Instagram API setup, Business login settings penceresi, Threads Settings, Test, FB Login for Business Settings ve Configurations, App settings Basic, App roles, Add product, Add use cases penceresi.
- **Pencereler:** Açılan pencereler Cancel, Go back veya Escape ile kapatıldı.
- **Eylemler menüsü:** Bir izinde açılıp kapatıldı.
- **Kaydedilmeyenler:** Hiçbir "Kaydet", "Save", "Ekle", "Uygulama İncelemesine Ekle" veya "Yes, I'm a Tech Provider" düğmesine basılmadı.
- **Sır güvenliği:** Sırlar ve token'lar maskelendi. Uygulamanın iletişim e-postası belgelere yazılmadı.

## 8. Meta Developer değişiklikleri

**Yok.**

## 9–10. TikTok / X

Bu fazın kapsamında değil, değişiklik yok.

## 11. App Review durumları

- Başvuru yok.
- İlk paket taslağı: `META_APP_REVIEW_PACK.md`.
- Gönderim için iki ön koşul: Tech Provider beyanı ve callback'ler.

## 12. Permission matrisi

`META_PERMISSION_MATRIX.md`.

**Özet:**

- 0 Advanced.
- 7 izin başvuruya hazır.
- 12 izinde test çağrısı eksik (0/1).
- Eklenmemiş ama ihtiyaç olan izinler: `instagram_content_publish`, `instagram_manage_insights`, `read_insights`, `threads_manage_mentions`, `threads_delete`.

## 13. API testleri

Bu fazda API çağrısı yapılmadı. Panelin çağrı sayaçları ve test ilerleme verisi kullanıldı.

## 14–18. Build / TypeScript / Unit / Integration / E2E

**NOT TESTED.** Kod değişmedi.

## 19. Güvenlik kontrolleri

- **Strict Mode ve Enforce HTTPS** açık (FB Login).
- **Callback adresleri** kodla birebir eşleşiyor (FB, IG, Threads).
- **Eksik:** Silme ve deauthorize callback'leri. Ayrıca `SOCIAL_META_WEBHOOK_VERIFY_TOKEN` tanımsız (00.3'ten devam).

## 20. Tenant isolation

Kapsam dışı (Faz 02). Reviewer workspace bu temele bağlı.

## 21. Mevcut hesaplar

- **Rol listesi:** 1 yönetici, 60 Instagram tester, 1 Threads tester. Direktifteki "62 tester" ile tutarlı. Hiçbiri değiştirilmedi.
- **Hesap envanteri:** 65 hesap, 00.3 doğrulamasından beri değişmedi.

## 22. Deployment durumu

Değişmedi. Canlı sürüm `d5f4220`.

## 23. Ekran görüntüleri

Kanıt olarak metin alındı. Yeni görüntü Git'e eklenmedi; içlerinde iletişim e-postası ve profil görselleri vardı.

## 24. Yeni maliyetler

Yok.

## 25. Bilinen eksikler

K30–K34 (KNOWN_ISSUES).

## 26. Kullanıcı müdahalesi gerektirenler

1. **Tech Provider beyanı (geri alınamaz).**
   - Ne zaman yapılacağına karar verilmeli. Öneri: callback'ler canlıya alındıktan sonra.
   - Düğmeye proje sahibi basar.
2. **Ayar değişikliği onayı (Faz 04'te).**
   - `instagram_content_publish` iznini eklemek.
   - FB Login for Business configuration'ı oluşturmak ve `SOCIAL_FB_LOGIN_CONFIG_ID` tanımlamak.
   - Callback URL'lerini panele yazmak.
3. **Reviewer için test hesapları.** Oluşturmak onay gerektirir.
4. **WhatsApp kullanım durumunu ekleme kararı** (Faz 08).

## 27. Rollback planı

Gerek yok. Değişiklik yalnız belgelerde.

## 28. Kabul kriterleri

| Kriter | Sonuç |
|---|---|
| Kullanım durumlarının izinleri tek tek incelendi | PASS |
| Ready for testing / Advanced / App Review ayrımı yapıldı | PASS |
| Tech Provider gereksinimi doğrulandı | PASS (gerekli; beyan yok) |
| Access Verification | NOT TESTED (beyan öncesi ekran görünmüyor) |
| Data Use Checkup | NOT TESTED (beyan sonrası açılır) |
| Privacy, Terms, silme sayfası canlı | PASS (3 adres 200) |
| Deauthorize ve silme callback'leri | FAIL (tanımsız; Faz 04) |
| Webhook | PASS (IG ve Messenger tanımlı); verify token eksik |
| FB Login for Business config ve redirect kod karşılaştırması | PASS (redirect eşleşiyor); config yok (K32) |
| WhatsApp eklenebilirliği | PASS (eklenebilir; eklenmedi) |
| İzin matrisi kalıcı belge | PASS |
| App Review paketi (EN+TR) | PASS (taslak; kayıt ve callback eksik) |
| Hiçbir ayar, beyan veya başvuru değişmedi | PASS |

## 29. Sonraki faz önerisi

Direktif §24 sıralamasında bir değişiklik öneriyorum: **Faz 04A — Meta compliance endpoint'leri**, Faz 01'den önce yapılsın. Kapsam:

1. Deauthorize, data deletion ve Threads uninstall/delete endpoint'leri (imza doğrulamalı, testli).
2. Bu endpoint'lerin canlıya alınması (onay).
3. Panel ayarları (onay): callback URL'leri, `instagram_content_publish`, FB Login configuration.
4. Eksik test çağrıları (salt okunur).

**Gerekçe:** App Review haftalar sürüyor ve Tech Provider beyanından sonra bu endpoint'ler soruluyor. Bu iş Faz 01'deki arayüz çalışmasından bağımsız. Ekran kayıtları ve gönderim ise Faz 01 ve Faz 02 sonrasına kalır.

Alternatif: plandaki sırayla Faz 01'e geçmek.
