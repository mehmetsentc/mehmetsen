# Faz 00 — Tam Sistem Denetimi ve Social Studio Ana Planı

## 1. Faz bilgileri

| | |
|---|---|
| Faz | 00 — Full System Audit & Social Studio Master Plan (genişletilmiş ikinci tur) |
| Tarih | 14 Ara 2026 |
| Dal / commit | `claude/nahaber-social-studio-32cc1c`, taban `1744ccc` (Faz 00.1 dahil, canlıda değil) |
| Tür | Salt okunur denetim + belge. Uygulama kodu, veritabanı, platform ayarı, hesap bağlantısı değiştirilmedi |
| Production deploy | Yok |

## 2. Tamamlanan işler

- **A. Ortam:** depo/dal/SHA, sürümler, veri katmanları, sunucu mimarisi, tarayıcı ve MCP bağlantıları → CURRENT_STATE §7.
- **B. CMS modülleri:** 16 modül + 2 ek sayfa canlıda tek tek incelendi, 21 ekran görüntüsü → [ADMIN_REDESIGN.md](../ADMIN_REDESIGN.md) §1. 65 hesap doğrulandı.
- **C. Kod denetimi:** 25 başlık, dosya + satır numaralı → [CODE_AUDIT.md](../CODE_AUDIT.md). En kritik bulgu (S12) kendim de kodda doğruladım.
- **D. Meta:** uygulama, mod, BV, Tech Provider, App Review geçmişi, izin başına erişim ve çağrı sayıları, FB Login redirect, IG webhook, Threads ayarları, Privacy/Terms/Deletion URL'leri, roller → [META_APPROVAL_STATUS.md](../META_APPROVAL_STATUS.md).
- **E. TikTok ve X:** iki portal salt okunur incelendi; resmî belgeler araştırması → CURRENT_STATE §8, [research/PLATFORM_API_SUPPORT.md](../research/PLATFORM_API_SUPPORT.md).
- **F. Rakip analizi:** 8 ürün, yalnız herkese açık kaynaklar → [COMPETITOR_ANALYSIS.md](../COMPETITOR_ANALYSIS.md).
- **G. Admin yeniden yapılandırma:** birleştir/koru/geliştir/tekrar analizi, yeni navigasyon, 10 wireframe → [ADMIN_REDESIGN.md](../ADMIN_REDESIGN.md) §2–4.
- **H. Yetenek matrisi:** 6 platform, kod ve platform ayrı sütun → [PLATFORM_CAPABILITIES.md](../PLATFORM_CAPABILITIES.md).
- **I. Mimari plan:** 19 başlık, her biri için "yeniden yazma gerekli mi / neden" → [ARCHITECTURE.md](../ARCHITECTURE.md) "Mimari geliştirme planı".
- **J. Belgeler:** MASTER_PLAN, CURRENT_STATE, ARCHITECTURE, PLATFORM_CAPABILITIES, META_APPROVAL_STATUS, KNOWN_ISSUES (K17–K29 eklendi), SECURITY (S12–S15 eklendi), NEXT_TASK, CHANGELOG ve bu rapor güncellendi.

## 3. Değişen dosyalar (yalnız `docs/social-studio/`)

Yeni: `ADMIN_REDESIGN.md`, `CODE_AUDIT.md`, `COMPETITOR_ANALYSIS.md`, `research/PLATFORM_API_SUPPORT.md`, `evidence/phase-00/cms-01…cms-21`, `dev-01…dev-03`.
Güncellenen: `CURRENT_STATE.md`, `ARCHITECTURE.md`, `PLATFORM_CAPABILITIES.md`, `META_APPROVAL_STATUS.md`, `KNOWN_ISSUES.md`, `SECURITY.md`, `MASTER_PLAN.md`, `NEXT_TASK.md`, `CHANGELOG.md`, `reports/PHASE-00.md`.
`src/` altında değişiklik yok.

## 4. Tarayıcı işlemleri

Tümü Claude in Chrome ile, kullanıcının mevcut oturumlarında, salt okunur:
- `www.nahaber.com/admin/*` — 18 sayfa açıldı, okundu, ekran görüntüsü alındı. Hiçbir kayıt/ayar butonuna basılmadı, onay penceresi tetiklenmedi.
- `developers.facebook.com` — NaHaber uygulamasının pano, ayarlar, kullanım durumları, izinler, App Review, roller sayfaları.
- `developers.tiktok.com` — uygulama listesi, NaHaber (Production taslağı + Sandbox), AIpostBee sayfaları. Sandbox görünümüne geçildi, hiçbir şey kaydedilmedi ("Apply changes" kullanılmadı).
- `console.x.com` — pano ve OnyediTivi uygulama anahtar sayfası. Kredi satın alınmadı, otomatik yükleme açılmadı, anahtar oluşturulmadı/yenilenmedi.
- Sırlar (client secret, consumer key, tokenlar) okunmadı ve yazılmadı; sayfa metinleri çekilirken e-posta ve uzun anahtar desenleri maskelendi.

## 5. Platform izinleri (özet)

| Platform | Durum |
|---|---|
| Meta (FB/IG/Threads/Messenger) | BV ✅, Live ✅, App Review hiç gönderilmemiş, tüm izinler Standard ("Ready for testing"), Tech Provider değil, 62 tester |
| WhatsApp | Kullanım durumu yok |
| TikTok | Production taslak; canlı bağlantılar Sandbox ile (2 hedef kullanıcı) |
| X | Kullandıkça öde, Development uygulaması, tek hesap tokenı |

## 6. Veritabanı

Okuma/yazma yapılmadı. Şema bilgisi koddan: [CODE_AUDIT.md](../CODE_AUDIT.md) §1. Migration yok.

## 7. Test sonuçları

| Test | Sonuç |
|---|---|
| Bu turda otomatik test | **NOT TESTED** — yalnız belge değişikliği; kod değişmedi |
| Faz 00.1 (önceki tur, aynı commit tabanı) | vitest sosyal + cron: 597/597 geçti (2 dosya bağımlılık eksikliğinden yüklenemedi); tsc 54 hata = taban, yeni hata yok |
| Canlı webhook GET doğrulaması | 403 (verify token env eksik — K20) |
| Privacy / Terms / Deletion URL | HTTP 200 (üçü de) |

## 8. Güvenlik

Yeni tespitler (SECURITY.md):
- **S12 (yüksek):** `author`/`video_editor` rolünün `ai:use` izniyle GET üzerinden gerçek Facebook paylaşımı ve yayın döngüsü tetiklenebiliyor (`newsroomAuth.ts:51-54`, `test-facebook/route.ts:45-47`). Kodda doğrulandı, canlıda denenmedi.
- S4 genişledi: `/api/admin/social/token` da düz metin yazıyor; `update-token` timing-safe değil ve denetimsiz.
- S13 denetim kaydı boşlukları, S14 AAD yok, S15 `===` sır karşılaştırmaları ve çerez temizliği.
- S11 (sızmış cron sırrı) rotasyonu hâlâ kullanıcı onayı bekliyor.
Raporlarda ve ekran görüntülerinde sır, token, kişisel mesaj içeriği yok.

## 9. Hesap durumu

65 hesap (IG 60, TikTok 2, FB 1, Threads 1, YouTube 1); 64 hazır, 1 yeniden bağlanmalı (TikTok "Haber | Türkiye'nin Gündemi"). Hiçbir hesabın bağlantısı kesilmedi, hiçbir hesapta paylaşım yapılmadı.

## 10. Maliyet

Bu fazda ücretli işlem yok. Gözlenen: X kredisi ≈ $9,98 (30 günde 0 ücretli gönderi). TTS kotaları Reels ekranında (Standard 2,9 M, WaveNet 2,84 M, Chirp3HD 55 bin karakter kalan). AI token kullanımı ölçülmüyor.

## 11. Engeller

1. Meta App Review hiç gönderilmemiş → dış müşteriler bağlanamaz (tester zorunluluğu).
2. Data Deletion callback ve Threads Uninstall/Delete callback yok → App Review ön koşulu.
3. Webhook verify token env eksik → DM/yorum webhook'ları çalışmıyor.
4. TikTok Production uygulaması boş/taslak; audit yok.
5. Data Use Checkup durumu panelde bulunamadı (UNKNOWN).
6. Faz 00.1 ve Graph sürüm yükseltmesi canlıda değil (son tarih 21 Oca 2027).

## 12. Kabul kriterleri

| Kriter | Durum |
|---|---|
| A. Ortam bilgileri (sırsız) | PASS |
| B. 16 CMS modülü incelendi + ekran görüntüsü | PASS |
| B. 65 hesap doğrulandı, bağlantı kesilmedi | PASS |
| C. Kod denetimi, dosya + satır numarası | PASS |
| D. Meta: mod, BV, Tech Provider, App Review, izinler, Standard/Advanced, redirect, webhook, Privacy/Deletion/Terms | PASS |
| D. Data Use Checkup | NOT TESTED (panelde bulunamadı) |
| D. Ayar değişikliği yapılmadı | PASS |
| E. TikTok: durum, ürünler, kapsamlar, redirect, review | PASS |
| E. X: durum, erişim, OAuth anahtar türleri, kredi | PASS |
| E. X: callback URL / User authentication settings ayrıntısı | NOT TESTED (Settings sekmesi açılmadı) |
| E. Resmî belgelerle doğrulama, doğrulanamayan UNKNOWN | PASS |
| F. 8 rakip, uydurma yok, erişilemeyenler belirtilmiş | PASS |
| G. Birleştirme planı + 10 wireframe | PASS |
| H. 6 platform yetenek matrisi, kod/platform ayrı | PASS |
| I. Mimari plan, yeniden yazma gerekçeleri | PASS |
| J. Belgeler ve rapor | PASS |
| Production'da değişiklik yok, commit yalnız lokal | PASS |

## 13. Son durum

**READY WITH LIMITATIONS** — denetim tamam; Data Use Checkup ve X callback ayarı doğrulanamadı. S12 acil güvenlik düzeltmesi gerektiriyor.

## 14. Sonraki faz önerisi

Önce **Faz 00.2 — Acil güvenlik düzeltmesi** (küçük, lokal): yayın yapan rotalarda GET'i kaldırmak ve `ai:use` iznini yayın için kabul etmemek (S12); `update-token`/`token` düz metin yazımını kapatmak (S4); kalan `===` sır karşılaştırmaları (S15); Paylaşım Kuyruğu sıralı sorgu (K3); belirsiz sayacının tek kaynaktan okunması (K17). Ardından Faz 01 (admin paneli ve navigasyon, ADMIN_REDESIGN.md planı). Ayrıntı: [NEXT_TASK.md](../NEXT_TASK.md).
