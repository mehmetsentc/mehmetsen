# Faz 01 — Social Studio Admin UI · Rapor

> **Tarih:** 15 Ara 2026
> **Dal:** `claude/nahaber-social-studio-32cc1c`. Özellik dalı gönderildi: `b1c18c4` ve sonrası.
> **Canlı:** `e3d8bfb` (değişmedi; yayın onay bekliyor, bkz. §9).
> **Genel sonuç:** **READY WITH LIMITATIONS**. Kod, build, TS ve testler hazır. Production yayını ve canlı tarayıcı E2E testi, canlı dala gönderim onaylandıktan sonra yapılacak.

## 1. Özet

- **K40 kapandı (kod).** Gelen kutusundaki DM ve yorum metinlerinin AI'ya gönderilmesi artık sunucu tarafında güvenli varsayılanlarla sınırlı:
  - DM'ler varsayılan olarak gönderilmez.
  - Arka plan işçisi yorum göndermez.
  - Yalnız izinli sağlayıcı kullanılır (gemini).
  - Kişisel veriler maskelenir.
  - Haber AI'si etkilenmez.
- **Gezinme tek kaynaktan.** 14 bölüm, sekme başına yetki; K13 kapandı. Sol menü ve sayfa sekmeleri aynı tanımdan üretiliyor. Mobilde bölüm seçici var.
- **Yeni ekranlar:**
  - Yayın Takvimi (gerçek planlı paylaşımlar)
  - Yayın Geçmişi
  - Belirsiz Yayınlar
  - Ekip ve Yetkiler
  - Ayarlar
  - Analiz (Faz 15 notu; sahte metrik yok)
  - Sistem Sağlığı ve Uyum (gerçek veri)
- **Genel Bakış operasyon panosu oldu:**
  - tüm hesapların 24 saat / 7 gün yayın özeti
  - platform dağılımı
  - sistem uyarıları
  - eksik izinler
  - son işlemler
- **K43:** tüm belirsiz yayın sayaçları tek sayıdan (`total`) besleniyor.
- **Hesap Merkezi'ne eklenenler:** Tablo/Kart görünümü; marka, il, bölge ve platforma göre gruplama; "Yetenekler" sekmesi (§5'teki ayrık durumlar).
- **Reels şablon galerisi:** 380 şablon artık grup başına 6 gösteriliyor ("Tümünü göster" ile açılıyor). Önceki ölçüm: 553 buton ve 6.904 DOM düğümü.

## 2. Alt görev durumu

| Alt görev | Durum | Not |
|---|---|---|
| K40 AI veri aktarımı | PASS (unit) | 54 test; canlı davranış yayın sonrası |
| 01.1 Kabuk ve gezinme | PASS (kod + test) / canlı tarayıcı NOT TESTED | 4 gezinme testi: ölü bağlantı yok, eski URL'ler çözülüyor, editör yönetici sekmelerini görmüyor |
| 01.2 Operasyon panosu | PASS (kod) / canlı NOT TESTED | Yeni API `/api/admin/social/overview-stats` |
| 01.3 Hesap Merkezi | READY WITH LIMITATIONS | Site Hesapları ve Mesajlar (`/admin/hesap-merkezi`) aynı bölümde ayrı sekme. Bileşen düzeyinde birleştirme Faz 03'e (Universal Account Center) bırakıldı |
| 01.4 Yayın | PASS (kod) | Takvim, Kuyruk, Geçmiş, Belirsiz ve Paylaşım Masası tek bölümde. Yeni yayın motoru yok. Desteklenmeyen planlama etkin gösterilmiyor |
| 01.5 İletişim | PASS (kod) | Gelen Kutusu ve Etkileşim Merkezi üstünde platform başına yetenek özeti; hesap bazlı göstergeler zaten vardı |
| 01.6 Kreatif ve marka | READY WITH LIMITATIONS | Reels galerisi sadeleşti. Diğer kreatif ekranlar bölüm sekmelerine bağlandı, içleri değişmedi |
| 01.7 Sağlık ve Uyum | PASS (kod) / canlı NOT TESTED | Gerçek veri silme otomatik değil (tenant izolasyonu yok) |
| 01.8 QA ve yayın | PARTIAL | Build, TS ve testler PASS. Production yayını ve canlı tarayıcı E2E: BLOCKED (canlı dala gönderim onayı) |

## 3. Eski ve yeni gezinme

- **Eski:**
  - Sol menüde "Sosyal Medya" altında karışık öğeler vardı.
  - Sayfa üstünde 14 sekmelik tek satır vardı (ekran görüntüsü: `evidence/phase-01/before/01-overview.jpg`).
  - Paylaşım Masası, Kuyruk, Post Kartı, Hesap Merkezi ve İl SMM sayfalarında sekme satırı yoktu. Kuyrukta ve İl SMM'de ayrıca yinelenen üst bağlantılar vardı.
- **Yeni:** sol menüde 14 bölüm var. Bunlar: Genel Bakış, Hesap Merkezi, İçerik Stüdyosu, Yayın Takvimi, Yayın Kuyruğu, Gelen Kutusu, Etkileşim Merkezi, Analiz ve Raporlar, AI ve Otomasyon, Kreatif Stüdyo, İl ve Marka Ağı, Ekip ve Yetkiler, Sistem Sağlığı ve Uyum, Ayarlar.
  - Sayfa içinde yalnız açık bölümün sekmeleri görünür.
  - Dar ekranda bölüm seçici çıkar.
  - Tek kaynak: `src/lib/admin/socialStudioNav.ts`.
  - Tüm eski URL'ler değişmeden çalışıyor (testle doğrulandı).

## 4. Ekran görüntüleri

- **Önce** (canlı, 15 Ara): `docs/social-studio/evidence/phase-01/before/01-overview.jpg`, `02-accounts.jpg`, `03-smm-queue.jpg`, `04-reels.jpg`.
- **Sonra:** NOT TESTED. Yeni sürüm yayınlanınca alınacak. Lokal sunucu, `.env.local` üretim bilgileri kullanılmadan veri gösteremiyor.

## 5. Gerçek veri kaynakları

| Ekran | Kaynak |
|---|---|
| Genel Bakış | `/api/social/accounts`, `/rules`, `/history`; `/api/admin/social/overview-stats` (socialPublishRecords, alan maskesi, limit 3000); `/api/admin/social/publish-records` total; `/api/admin/social/health` |
| Sistem Sağlığı | socialAccounts (platform/durum sayımı), worker heartbeat, publish ledger sayımı, socialComplianceRequests (son 200, kimlik/karma döndürülmez), env yalnız "tanımlı mı" |
| Yayın Takvimi | `/api/admin/social/scheduled-shares` |
| Ekip ve Yetkiler | `ROLE_PERMISSIONS` (kod) |
| Yetenekler sekmesi | hesabın `grantedPermissions` + mevcut inbox/engagement izin haritaları |

## 6. Desteklenmeyen / gösterilmeyen

- Sosyal analiz metrikleri (Faz 15). `instagram_business_manage_insights` Advanced Access almadı; sayı gösterilmiyor.
- Müşteri çalışma alanı ve ekip daveti (Faz 02).
- Platform ortam/onay sütunları API ile okunamıyor. Belgeden geliyor ve ekranda kaynakları yazıyor.

## 7. K40 sonucu

- `src/lib/social/inbox/aiPolicy.ts`:
  - `SOCIAL_INBOX_AI_DM` (varsayılan kapalı)
  - `SOCIAL_INBOX_AI_COMMENTS=off|manual|all` (varsayılan manual)
  - `SOCIAL_INBOX_AI_PROVIDERS` (varsayılan gemini)
  - maskeleme: e-posta, telefon, TC, IBAN, kart, bağlantı, @kullanıcı
- `runAI` `allowedProviders`: zincir filtrelenir; izinli sağlayıcı yoksa çağrı yapılmaz ve şablon cevaba düşülür.
- Testler: aiPolicy 6, ai 7, allowedProviders 3 → PASS.
- Haber AI'si (parametresiz çağrılar) değişmedi; test PASS.
- Kalan: gizlilik metninde ve DPA'da açıklama (hukuk).

## 8. K41 Firestore yedek planı

[FIRESTORE_BACKUP_PLAN.md](../FIRESTORE_BACKUP_PLAN.md): PITR (7 gün), günlük ve haftalık yedek, geri yükleme provası. Ücretli olduğu için uygulanmadı; proje sahibinin onayını bekliyor.

## 9. K43 sayaç tutarsızlığı

- **Sorun:** Panel listesi 50 ile sınırlı olduğundan sayaç 50'de takılıyordu. Canlıda Genel Bakış "50" gösteriyordu.
- **Çözüm:** API artık `total` döndürüyor (belirsiz + kirası dolmuş `publishing`; alan maskeli sayım). Dört ekran bu sayıyı kullanıyor.
- **44↔46 farkı:** muhtemel neden kirası dolmuş 2 `publishing` kaydı; kayıt bazında doğrulanmadı.
- **Sonuç:** Sayaç tutarlı: PASS (kod). Kayıtların platformda gerçekten yayınlanıp yayınlanmadığı hâlâ INSUFFICIENT_EVIDENCE.

## 10. Değişen dosyalar

47 dosya, +2278/−179 (`e3d8bfb..b1c18c4`, yalnız `src/`). Hepsi admin/sosyal kapsamında; haber, yayın motoru ve crawler dosyalarına dokunulmadı. Başlıcaları:

- **Yeni:** `src/lib/admin/socialStudioNav.ts`, `src/lib/social/inbox/aiPolicy.ts`, `src/lib/social/health/{platformStatus,report,publishStats}.ts`, `src/lib/social/accounts/{capabilityMatrix,accountGrouping}.ts`, `src/app/api/admin/social/{health,overview-stats}/route.ts`, `src/app/admin/social/{calendar,history,uncertain,analytics,team,settings,health}/page.tsx`, `SocialStudioHub.tsx`, `CommunicationCapabilitySummary.tsx`, `accounts/CapabilityTab.tsx`
- **Değişen:** `CMSSidebar.tsx`, `SocialAdminNav.tsx`, `overview/page.tsx`, `SocialAccountsWorkspace.tsx`, `AccountDetailPanel.tsx`, `ReelsStudio.tsx` (galeri), `UncertainPublishPanel.tsx`, `MobileHome.tsx` (sayaç), `publish-records/route.ts`, `publishLedger.ts` (`countOpenUncertain`), `inbox/ai.ts`, `ai/router/{aiRouter,types}.ts`, sayfa başlıkları (Paylaşım Masası, Kuyruk, Post Kartı, Hesap Merkezi, İl SMM)

## 11. Commit'ler

`efc9916` K40 · `013d74b` 01.1 · `23c70b9` 01.2 · `dc27769` 01.3 · `0ff1080` 01.4–01.6 · `b1c18c4` belgeler.

## 12. Testler

| Kontrol | Sonuç |
|---|---|
| Full production build (`next build`, temiz `git archive` kopyası) | **PASS** (exit 0, 100 sn; prerender sırasında Firestore kimlik uyarıları beklenen durum, sahte env) |
| TypeScript | **PASS**: 7 hata = taban (yeni hata yok) |
| Sosyal + AI router + admin + reels testleri | 1051 PASS / **5 FAIL**. Beşi de canlı commit `e3d8bfb`'de aynı şekilde başarısız (reels12 ×2, reelJobHandlers.wiring, templatePresets, wordAlign); yeni değil |
| Yeni testler | socialStudioNav 4, platformStatus 4, publishStats 1, capabilityMatrix 4, accountGrouping 4, aiPolicy 6, allowedProviders 3, ai (K40) 4 → PASS |
| Tarayıcı E2E (masaüstü / tablet / mobil, açık / koyu) | **NOT TESTED** (yayın bekliyor) |
| Yetki testi (canlı, editör rolüyle) | NOT TESTED; birim testi PASS |
| Eski URL'ler | PASS (birim); canlı NOT TESTED |
| Production smoke | NOT TESTED |

## 13. Production yayını

- Koşullar (§9):
  - build PASS
  - yeni TS hatası yok
  - güvenlik testleri PASS
  - hesaplara yazma yok
  - haber sistemi dokunulmadı
  - Public OAuth kapalı (`SOCIAL_PUBLIC_ACCESS` değişmedi)
  - geri alma planı hazır (§15)
- Canlı dala fast-forward gönderim (`e3d8bfb → b1c18c4`) bu oturumda araç izni tarafından durduruldu. Proje sahibinin onayıyla yapılacak. **Durum: BLOCKED (onay).**

## 14. Hesapların korunması ve maliyet

- 65 hesap: yazma yapan bir değişiklik yok. Yeni API'ler salt okunur.
- Token, sır ve OAuth ayarlarına dokunulmadı.
- **Yeni maliyet:** yok. Yeni API'ler isteğe bağlı okunur, yoklama yapmaz. Firestore okumaları alan maskeli ve sınırlı: overview-stats en fazla 2×3000, health ≈ 65 + 200 doküman.

## 15. Geri alma

Coolify → Deployments → önceki `e3d8bfb` dağıtımına "Redeploy". Ya da `git revert` ile yeni commit ve push. Force push yok. Veri değişikliği olmadığı için veri geri alma gerekmez.

## 16. Bilinen eksikler

1. Canlı tarayıcı E2E ve "sonra" ekran görüntüleri (yayın sonrası).
2. Hesap Merkezi'nin "Site Hesapları" ile bileşen düzeyinde birleşmesi → Faz 03.
3. Kreatif ekranların iç sadeleşmesi (Reels galerisi dışında) yapılmadı.
4. K40 hukuk metni, K41 yedek onayı.
5. Platform ortam/onay durumları belgeden geliyor (API yok).

## 17. Faz 02 hazırlığı

Gezinmede "Ekip ve Yetkiler" ve tenant bağımlı alanlar ayrıldı; Sistem Sağlığı veri silmenin tenant izolasyonuna bağlı olduğunu gösteriyor. Faz 02 başlamadı ve otomatik başlatılmayacak.

## Kabul

| Kriter | Durum |
|---|---|
| Build | PASS |
| Yeni TS hatası yok | PASS |
| K40 güvenlik testleri | PASS |
| 65 hesap korunuyor | PASS (yazma yok) |
| Haber/yayın sistemi korunuyor | PASS (dosya kapsamı) |
| Eski URL'ler | PASS (birim) |
| Yetkilendirme | PASS (birim) |
| Public OAuth kapalı | PASS |
| Geri alma planı | PASS |
| Production yayını | BLOCKED (onay) |
| Tarayıcı E2E | NOT TESTED |

**Sonuç: READY WITH LIMITATIONS.**
