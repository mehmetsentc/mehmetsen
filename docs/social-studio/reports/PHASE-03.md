# FAZ 03 — Universal Account Center & Customer Social Studio — Rapor

> Tarih: 15 Ara 2026 · Dal: `claude/nahaber-social-studio-32cc1c` · Commit: bu raporu ekleyen commit (`git log -1 -- docs/social-studio/reports/PHASE-03.md`)
> Canlı sürüm: `6df4750` (15 Ara 18:17, proje sahibinin onayıyla). Bayraklar, public OAuth, Firestore kural yayını, migration ve yedekleme kapalı. Faz 04B başlatılmadı.

## Nihai durum: **READY WITH LIMITATIONS**

| # | Başlık | Durum |
|---|---|---|
| 1 | Executive Summary | — |
| 2 | CMS'den bağımsız Social Studio | PASS (izole); canlıda kapalı |
| 3 | Müşteri paneli ekran görüntüleri | PASS |
| 4 | Universal Account Center | PASS |
| 5 | Provider registry | PASS |
| 6 | OAuth güvenliği | PASS (taklit platform); gerçek platform NOT TESTED |
| 7 | Platform capability matrisi | PASS |
| 8 | Workspace isolation | PASS |
| 9 | Firestore Emulator | PASS (19/19) |
| 10 | Rol bazlı browser E2E | PASS (20/20, art arda 4 koşu); gerçek Safari NOT TESTED |
| 11 | Reviewer workspace | PASS (izole); dış erişim BLOCKED (onay) |
| 12 | Legacy hesap korunumu | PASS |
| 13 | Medya izolasyonu | PASS (yeni medya); eski medya BLOCKED (migration) |
| 14 | Sayfalama ve performans | PASS (sentetik) |
| 15 | Firestore okuma maliyeti | PASS (sayım); canlı fatura NOT TESTED |
| 16 | Migration rollback manifest | PASS |
| 17 | İzole migration ve rollback testi | PASS |
| 18 | GitHub Actions build hazırlığı | PASS (imaj gönderimi NOT TESTED) |
| 19 | Coolify bellek çözümü | PASS (hazırlık); geçiş BLOCKED (onay) |
| 20 | Değiştirilen dosyalar | — |
| 21 | Branch ve commit SHA | — |
| 22 | Build ve TypeScript | PASS |
| 23 | Otomatik testler | PASS (yeni kod hatası 0; 54 eski hata) |
| 24 | Production deployment | PASS (`6df4750`, bayraklar kapalı) |
| 25 | 65 hesabın durumu | PASS (65 / 65 hazır, yayın sonrası) |
| 26 | Yeni maliyetler | 0 |
| 27 | Bilinen eksikler | — |
| 28 | FAZ 04B hazırlık durumu | BLOCKED |

## 1. Executive Summary

Müşteri, CMS rolü olmadan `/social-studio` adresinden giriş yapıp kendi çalışma alanını yönetebiliyor: hesap bağlama, hesap ayrıntısı, içerik hazırlama, onay, medya, marka ve ekip. Aynı giriş sistemi ve aynı sosyal servisler kullanılıyor. Hepsi bayrak arkasında; canlıda 404.

En önemli sınır: **müşteri içeriği henüz platforma yayınlanmıyor**, yalnız deneme yapılıyor. Yayın izinleri için App Review kaydı bu yüzden hazırlanamaz.

## 2. CMS'den bağımsız Social Studio
12 bölümlük menü; 4'ü "Yakında" etiketli ve rakam göstermiyor. Yetkiler role göre. Ayrıntı: [CUSTOMER_SOCIAL_STUDIO](../CUSTOMER_SOCIAL_STUDIO.md), [SOCIAL_STUDIO_AUTH](../SOCIAL_STUDIO_AUTH.md).

## 3. Ekran görüntüleri
Sentetik veriyle, gerçek production derlemesinden: [evidence/phase-03](../evidence/phase-03).

![Genel Bakış](../evidence/phase-03/04-genel-bakis.png)
![Hesap Merkezi](../evidence/phase-03/05-hesap-merkezi-tablo.png)
![Hesap bağlama](../evidence/phase-03/08-hesap-bagla.png)
![İnceleyici](../evidence/phase-03/18-inceleyici.png)

## 4. Universal Account Center
Arama, platform / durum / marka süzgeci, tablo ve kart görünümü, ayrıntı, kontrol, yeniden yetkilendirme ve bağlantı kesme. Başka sahibin hesabı taşınmaz. [Belge](../UNIVERSAL_ACCOUNT_CENTER.md).

## 5 ve 7. Provider registry ve yetenek matrisi
7 platform, 15 yetenek; adapter'lar mevcut servisleri çağırır. WhatsApp ve X bağlantısı "Planlı". [Matris](../PROVIDER_REGISTRY.md).

## 6. OAuth güvenliği
13 tehdit ve kontrolü: [OAUTH_SECURITY_MATRIX](../OAUTH_SECURITY_MATRIX.md). Tarayıcıda Threads ve Facebook akışı taklit platformla denendi. Instagram, TikTok ve YouTube müşteri akışı tarayıcıda denenmedi (NOT TESTED). Google'da PKCE eklendi; kurumsal YouTube bağlantısı da aynı kodu kullanır ve canlı Google ile denenmedi.

## 8. Workspace isolation
CMS rolü alan kazandırmaz. 29 uç/yöntem yabancı alanda 404 döner. 168 mevcut sosyal rotanın koruma envanteri: [WORKSPACE_API_INVENTORY](../WORKSPACE_API_INVENTORY.md). Envanter kaynak taramasıdır; her rotanın davranış testi değildir.

## 9. Firestore Emulator
19/19, gerçek istemci SDK ile. Çakışan kural yok. [Rapor](../FIRESTORE_EMULATOR_TEST_REPORT.md).

## 10. Rol bazlı browser E2E
20/20 PASS, art arda 4 koşu. Test beş gerçek kusur buldu; hepsi düzeltildi. [Rapor](../WORKSPACE_BROWSER_E2E_REPORT.md).

## 11. Reviewer workspace
Süreli, CMS rolsüz, yalnız kendi alanı. Canlıda hesap açılmadı. [Plan](../REVIEWER_WORKSPACE_PLAN.md).

## 12. Legacy hesap korunumu
Instagram Login ve Unified Login ayrı yöntem kaydıdır; mevcut 60 hesap dönüştürülmedi. Yönetici adresleri ve callback adresleri aynı.

## 13. Medya izolasyonu
[MEDIA_ISOLATION](../MEDIA_ISOLATION.md). Haber görsellerine dokunulmadı. Gerçek GCS'de imza süresinin dolması NOT TESTED.

## 14–15. Sayfalama ve okuma maliyeti
500 sınırı kalktı; sayfa başına `limit + 1` okuma. Yönetici Hesap Merkezi ana listesi hâlâ 65 hesabın tamamını okur. [Sayfalama](../ACCOUNT_PAGINATION.md), [maliyet](../FIRESTORE_COST_OPTIMIZATION.md).

## 16–17. Manifest ve prova
65 sentetik hesap: yarıda kesme, devam, doğrulama ve geri alma geçti; sonradan değişen 1 kayıt korundu. Yedek değildir. [Belge](../MIGRATION_ROLLBACK_MANIFEST.md), [kontrol listesi](../PRODUCTION_MIGRATION_CHECKLIST.md).

## 18–19. CI ve Coolify belleği
**PASS.** `a84d175`, [koşu 49569636813](https://github.com/mehmetsentc/mehmetsen/actions/runs/49569636813) (15 Ara 2026):
- Test işi 2 dk 49 sn: tip denetimi (yeni 0), sosyal testler, kural emülatörü 19/19.
- İmaj işi 7 dk 29 sn: 434/434 sayfa, ~499 MB imaj, sır dosyası yok, sırsız açılış başarılı, `/social-studio` 404.
- İmaj yer tutucu değerlerle derlendi ve depoya gönderilmedi; canlıya uygun değildir. GHCR gönderimi, digest ve Coolify'ın imajı çekmesi NOT TESTED.

Coolify ayarı değişmedi. [Mimari ve geçiş planı](../CI_BUILD_ARCHITECTURE.md).

## 20–21. Dosyalar, dal ve commit
Yeni: `src/app/social-studio`, `src/app/api/social-studio`, `src/components/social-studio`, `src/lib/social/{providers,studio}`, `migrationManifest.ts`, `tests/social-studio-e2e`, `deploy/ci`, `.github/workflows/social-studio-ci.yml`.

Mevcut sistemi etkileyen değişiklikler (bayraktan bağımsız):
- Giriş ve kayıt sonrası yönlendirme (`returnTo.ts`, `LoginForm`, `RegisterForm`, `useAuthRedirectIfLoggedIn`)
- OAuth `state` kaydı, Google PKCE, kayıt anında yetki denetimi (`accounts/connect/*`, `oauthState.ts`)
- Genel Bakış yayın özeti sorgusu (`publishStats.ts`)

## 22. Build ve TypeScript
Derleme exit 0, 434/434 sayfa, tepe ~5,2 GB. Tip hatası 7; hepsi eski, yeni 0.

## 23. Otomatik testler
Aynı makinede, tam paket, canlı commit (`a0fc0141`) ile karşılaştırma:

| | Geçen | Düşen | Atlanan |
|---|---|---|---|
| Canlı commit | 5236 | 54 | 8 |
| Faz 03 | 5323 | 55 | 8 |
| Faz 03, yalnız `src/lib/social` | 763 | 1 | 0 |

- 54 hata iki sürümde de aynı (çoğu akış ve okuyucu testleri). Faz 02 raporundaki "6 hata" daha dar kapsamlı bir koşuydu.
- Fazladan düşen tek test `ogStoryRender` (görsel üretimi): tam yükte 5 sn sınırını aştı (5,4 sn). Tek başına 3/3 geçti (~1,6 sn); test ettiği koda dokunulmadı. Canlı commit'te de 4,1 sn sürdü.
- Kaybolan test yok.

## 24. Production deployment
Proje sahibinin onayıyla 15 Ara 2026 18:11'de canlı dala ileri sarıldı (`a0fc0141` → `6df4750`). Coolify: Success, ilk denemede, 7 dk 1 sn. Geçişte ana sayfa kesilmedi (10 sn aralıklı ölçüm).

Canlı kontrol:
- PASS: ana sayfa, giriş, yönetici sosyal ekranları, Hesap Merkezi 65 / 65 hazır, Genel Bakış sayıları.
- PASS: `/social-studio` 404; girişsiz API 401; imzasız webhook 403, uyum ucu 400, cron 401.
- PASS: oturum açıkken `?next=` hedefe gidiyor; `/\\example.com` ana sayfaya düşüyor.
- NOT TESTED: canlıda sıfırdan şifreyle giriş; canlı YouTube bağlama (PKCE).
- Bulgu: geçişten hemen sonra eski sürümden kalan bir yönetici sayfası hata ekranı gösterdi, yenilenince düzeldi (K61).

## 25. 65 hesap
Yayından sonra canlı panelde 65 hesap, 65 hazır, 0 işlem gerekli. Hesap kayıtlarına elle yazılmadı.

## 26. Maliyet
Yeni ücretli servis yok.

## 27. Bilinen eksikler
[KNOWN_ISSUES](../KNOWN_ISSUES.md) K54–K60. En önemlileri: K54 (herkese açık depo ve geçmişteki anahtar dosyaları), K55 (gerçek müşteri yayını yok).

## 28. FAZ 04B
**BLOCKED.** Eksikler: müşteri panelinde gerçek yayın, test hesapları, reviewer erişimi, Tech Provider beyanı, ekran kaydı. [Liste](../META_APP_REVIEW_PACK.md).
