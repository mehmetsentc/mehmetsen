# FAZ 04B.2 — Meta Production Validation & Public Access Completion — Rapor

> Tarih: 16 Ara 2026 · Dal: `claude/nahaber-social-studio-32cc1c`
> **Canlıda:** `584cc84` (16 Ara). Aşağıdaki bölümler A paketinden önce yazıldı; güncel sonuç hemen aşağıda. Beyan ve başvuru gönderilmedi, sonraki faz başlatılmadı.

## Ek: A paketi sonucu (16 Ara 2026, 13:24–13:36)

| Adım | Sonuç |
|---|---|
| Kodun canlıya alınması, `SOCIAL_REVIEWER_ACCESS` açılması | PASS. `SOCIAL_WORKSPACES_ENABLED`, `SOCIAL_WORKSPACE_PUBLISHING`, `SOCIAL_WORKSPACE_ONBOARDING` tanımsız: genel müşteri erişimi kapalı |
| Yönetici yetkisi olmayan test kullanıcısı | PASS. Kurumsal hesapları görmüyor |
| İnceleme alanı | PASS. 14 gün, bitiş 30 Ara 13:24; izin listesinde yalnız Marmara Nahaber; günde 5 |
| Müşteri panelinden ilk gerçek Facebook OAuth | PASS. Çanakkale'nin izni korunarak Marmara eklendi; alana yalnız Marmara bağlandı |
| Metin gönderisi (…21540989) | PASS. Facebook'ta doğru metin, herkese açık |
| Metni düzenleme | PASS. Yeni metin Facebook'ta görüldü |
| Silme | Facebook'ta PASS (içerik açılmıyor, API 100/33). **NaHaber kaydı FAIL:** durum "Yayınlandı" kaldı (K75) |
| Logolu görselli gönderi (…24041540989) | PASS. Sayfada duruyor |
| 65 hesap | PASS. 65/65 kayıt önceki dökümle alan alan aynı; yeni tek kayıt inceleme alanının |

**Güncelleme (Faz 04B.3):** K75 `4fe8927` ile canlıda ve kayıt kapandı ([rapor](PHASE-04B.3.md)). O günkü durum: kodda düzeltildi, canlıda değildi. Düzeltme canlıya alınınca aynı gönderide "Platformdan sil" bir kez daha denenerek kayıt kapatılır.

Sınır: bağlanan Facebook kullanıcısı uygulamada rol sahibi. Bu test, rolü olmayan kullanıcıların bağlanabildiğini **kanıtlamaz**. Ekran kaydı alınmadı, yalnız ekran görüntüleri var.

## Nihai durum: **READY WITH LIMITATIONS**

Kod tarafı tamam. **App Review gönderimi BLOCKED:** ekran kaydı, Instagram ve Threads gerçek testi ve Tech Provider beyanı yok.

| # | Başlık | Durum |
|---|---|---|
| 5 | Gerçek Facebook OAuth | PASS (yeniden bağlama 15 Ara; müşteri panelinden ilk bağlantı 16 Ara) |
| 6 | Gerçek Instagram OAuth | Aynı; ilk bağlantı BLOCKED (boşta hesap yok) |
| 7 | Gerçek Threads OAuth | Aynı; ilk bağlantı BLOCKED (boşta hesap yok) |
| 8 | Gerçek yayın | Facebook müşteri paneli PASS (2 gönderi, 16 Ara); Instagram ve Threads müşteri paneli NOT TESTED |
| 9 | Zamanlanmış yayın | PASS (taklit platform); gerçek NOT TESTED |
| 10 | Reviewer Workspace | PASS (izole ve canlı, 16 Ara) |
| 11 | Tenant isolation | PASS (izole) |
| 12 | Gönderi Yönetim Merkezi | Düzenleme PASS (gerçek); silme kaydı FAIL, kodda düzeltildi (K75) |
| 13 | Medya izolasyonu | PASS (izole); gerçek imza süresi NOT TESTED |
| 14 | Güvenlik kontrolleri | PASS (kod); depo görünürlüğü BLOCKED (onay) |
| 15 | Meta compliance | PASS (kod); yasal metinler BLOCKED (onay) |
| 16 | Data deletion callback | Facebook PASS; Instagram ve Threads yalnız kayıt |
| 17 | Tech Provider | BLOCKED (beyan proje sahibinde) |
| 18 | Yedi izin matrisi | PASS (belge); gönderim BLOCKED |
| 19 | Ekran kayıtları | NOT TESTED (Facebook için artık alınabilir) |
| 20–23 | TikTok, X, WhatsApp, YouTube | İncelendi; değişiklik yok |
| 24 | Build ve TypeScript | PASS |
| 25 | Unit ve integration | PASS (yeni hata 0) |
| 26 | Browser E2E | PASS (Chrome); Safari NOT TESTED |
| 27 | GitHub Actions | PASS |
| 29 | Deployment | PASS (`584cc84`, 16 Ara); K75 düzeltmesi bekliyor |
| 30 | Mevcut 65 hesap | PASS (değişmedi) |

## 1. Executive Summary

Müşteri panelinde App Review'u engelleyebilecek teknik eksikler kapatıldı: yayınlanan Facebook gönderisi artık panelden düzenlenip silinebiliyor, yayınların tamamı tek ekranda izleniyor, her platforma ayrı metin yazılabiliyor.

Test hesabı sorunu netleşti. Facebook için boşta bir Sayfa var (Marmara Nahaber). Instagram ve Threads için yok: uygulamadaki 60 Instagram ve 1 Threads test kullanıcısının tamamı zaten kurumsal kayıtta.

## 2. Başlangıç ve bitiş durumu

| | Başlangıç | Bitiş |
|---|---|---|
| Canlı commit | `32151fe` (direktifteki `783b720` eskiydi) | Aynı |
| Hesap / hazır | 65 / 65 | 65 / 65 |
| Business Verification | Tamam (12 Kas 2026) | Aynı |
| Advanced Access | 0 | 0 |
| Tech Provider | Beyan edilmemiş | Aynı |
| App Review | Gönderilmemiş | Aynı |

## 3. Tamamlanan teknik çalışmalar

- Canlı dal özellik dalına çakışmasız alındı; sonradan eklenen düzeltmeler korunuyor.
- Faz 04B kodu yeniden okundu (inceleyici kapısı, OAuth, yayın defteri, kuyruk, eski uçlar). Yeni açık bulunmadı.
- Platforma özel metin. Metin onay özetine girer; onaydan sonra değişirse onay düşer.
- Görselin en-boy oranı yayından önce denetlenir (Instagram 4:5–1,91:1, Threads en çok 10:1). Ölçüsü okunamayan dosya reddedilmez.
- Yayın saati çalışma alanının saat diliminde yazılır; yaz saatinde var olmayan saat reddedilir.
- Geçersiz anahtarda "Hesabı yeniden bağla" yönlendirmesi.
- Facebook'ta düzenleme ve silme (başlık 12).

Önceden hazır olanlar yeniden yazılmadı: şimdi yayınla, zamanla, iptal, taslak, onay, sıra, güvenli tekrar, çoklu hesap.

## 4. Değiştirilen dosyalar

Yeni: `studio/posts.ts`, `studio/postTypes.ts`, `studio/time.ts`, `providers/platforms.ts` (hepsi `src/lib/social/` altında), `PostCenter.tsx`, `/social-studio/posts` sayfası ve ucu. Değişen: yayın motoru, sağlayıcı kaydı, yayın defteri, medya, çalışma alanı ayarları, içerik ekranları, testler. Tam liste: commit `f9ce8e6`.

## 5–7. Gerçek OAuth

15 Ara'da üç kurumsal hesap canlı panelde resmî ekranla yeniden bağlandı: PASS. İlk kez izin verme ekranı ve müşteri alanından bağlama NOT TESTED. [Ayrıntı](../META_REAL_OAUTH_TESTS.md).

**`business_management`:** yayın için gerektiğine dair belge yok. İşletme portföyüne bağlı Sayfaların listede görünmesi için gerekiyor. Yedi iznin içinde olmadığı için kayıt öncesinde onsuz **ayrı** bir giriş yapılandırması öneriliyor; mevcut yapılandırma değiştirilmez.

## 8. Gerçek yayın sonuçları

Bu fazda gerçek yayın yok. 15 Ara'daki üç gönderi kurumsal panelden yapıldı; müşteri panelinin kanıtı sayılmaz. [Kayıt](../META_REAL_PUBLISH_TESTS.md).

## 9. Zamanlanmış yayın

Zamanlama, iptal, onay düşmesi ve tek gönderim taklit platformla doğrulandı. Haber otomasyonu ile müşteri işleri aynı kuyruk koleksiyonunda, farklı türde: kurumsal işçi müşteri işini almaz, alan uyuşmazlığı işi geçersiz kılar (test var).

## 10. Reviewer Workspace

Beş tarayıcı testi PASS: kapalı başlar, listede olmayan hesap bağlanamaz, yayın izni ayrı, kurum hesabı ve diğer müşteriler görünmez, kapatma hemen etkili. Canlıda kapalı.

## 11. Tenant isolation

Yeni uçlar dâhil: başka alanın gönderisi 404, editör ve izleyici düzenleyemez ya da silemez, sahte gönderi kimliği işe yaramaz (yalnız yayın defterindeki kimlik kullanılır).

## 12. Gönderi Yönetim Merkezi

`/social-studio/posts`: platform, hesap, önizleme, tarih, oluşturan, onaylayan, durum, gönderi kimliği, bağlantı, hata nedeni, yayın geçmişi. Yetenekler Provider Registry'den okunur:

| | Düzenleme | Silme |
|---|---|---|
| Facebook | Metin ve bağlantı gönderisi. Fotoğraflıda yok: belgelenmemiş | Var |
| Instagram | API izin vermiyor | Instagram ile girişte belgelenmemiş |
| Threads | API'de yok | `threads_delete` gerekir, istenmiyor |

Desteklenmeyen işlemde düğme çıkmaz, nedeni yazar. Platformun "tamam" yanıtı yetmez: gönderi geri okunur. Doğrulanamayan silme "silindi" diye gösterilmez. Silinen içerik yeniden gönderilemez.

**Açık nokta:** Meta'nın bir belgesi Sayfa gönderisini silmenin yalnız seçili geliştiricilere açık olduğunu, diğeri herkese açık olduğunu yazıyor. Gerçek gönderiyle denenmeli.

![Gönderi Merkezi](../evidence/phase-04b.2/16-gonderi-merkezi.png)
![Ayrıntı](../evidence/phase-04b.2/17-gonderi-ayrintisi.png)
![Koyu tema](../evidence/phase-04b.2/19-masaustu-koyu-liste.png)
![Mobil](../evidence/phase-04b.2/19-mobil-liste.png)

## 13. Medya izolasyonu

Dosyalar özel; beş dakikalık imzalı bağlantı. Başka alan ve doğrudan istemci erişimi kapalı. Gerçek depoda imza süresinin dolması NOT TESTED.

## 14. Güvenlik kontrolleri

| Konu | Durum |
|---|---|
| Anahtar taraması | Temiz |
| Canlı müşteri paneli | 404 (kapalı) |
| Sahte imzalı silme ve izin kaldırma isteği (canlı) | 400, dört uçta |
| Depo görünürlüğü | **PUBLIC**; [geçiş planı](../PRIVATE_REPOSITORY_MIGRATION.md) hazır |
| K54, S-02, S-03 | Açık, proje sahibinin kararıyla ertelendi. [Plan](../SECRET_ROTATION_PLAN.md) |

## 15–16. Meta compliance ve silme

Belgeli olan yalnız Facebook veri silme: etkin, imza doğrulamalı, tekrarlanabilir, başka alanı etkilemez. Facebook izin kaldırma, Instagram ve Threads için Meta biçim yayımlamıyor; bunlar kaydedilir ve elle incelenir. Threads adresleri panelde hâlâ boş. Yayındaki yasal sayfalar gerçek davranışla tam uyuşmuyor (K69); [taslak](../PRIVACY_TEXT_DRAFT.md) hazır.

## 17. Tech Provider

Panoda kart duruyor: beyan olmadan App Review yok. Meta, **Access Verification'ı 9 Eki 2026'da kaldırdığını duyurdu**. Beyan metinleri hazır, tek düğme kaldı. [Paket](../TECH_PROVIDER_STATUS.md).

## 18. Yedi izin için App Review matrisi

Panel, 16 Ara 2026. Çağrı sayısı uygulamanın toplamıdır; müşteri panelinin kanıtı değildir.

| İzin | Panel durumu | Çağrı | Müşteri panelinde | Kayıtta gösterilecek | Eksik |
|---|---|---|---|---|---|
| instagram_business_basic | Ready for testing | 120,4 b | Var | Giriş, kullanıcı adı, kimlik | Test hesabı, kayıt |
| instagram_business_content_publish | Ready for testing | 75,9 b | Var | Görsel + metin → Instagram | Test hesabı, kayıt |
| pages_show_list | Ready for testing | 97 | Var | Sayfa seçimi | Kayıt |
| pages_read_engagement | Ready for testing | 97 | Var | Sayfa içeriğinin panelde görünmesi | Kayıt |
| pages_manage_posts | Ready for testing | 97 | **Oluşturma, düzenleme, silme** | Üçü de, sonucu Sayfada | Kayıt |
| threads_basic | Ready for testing | 128 | Var | Giriş, yayınlanan gönderi | Test hesabı, kayıt |
| threads_content_publish | Ready for testing | 24 | Var | Metin ve görsel → Threads | Test hesabı, kayıt |

Gerekçeler (EN + TR) ve adımlar: [paket](../META_APP_REVIEW_PACK.md), [inceleyici talimatı](../META_REVIEWER_INSTRUCTIONS.md).

## 19. Ekran kayıtları

Yok. Her izin için ayrı kayıt, en az 1080p, İngilizce altyazı gerekir. Gerçek testten sonra çekilir; taklit platform görüntüsü kullanılmaz. [Çekim planı](../META_APP_REVIEW_VIDEO_PLAN.md).

## 20. TikTok

Sandbox, 2 hedef kullanıcı; üretim uygulaması taslak. Denetimden geçmeden yalnız gizli paylaşım yapılabilir. Yalnız iç kullanım için yapılmış araçlar ve eklenen filigranlar reddediliyor. Sonraki iş: başvuru dosyası.

## 21. X

Tek genel anahtar, yalnız metin, yayın defteri dışında. **Kullandığı giriş yöntemi 31 Mar 2027'de kapanıyor.** Bağlantılı gönderi 0,20 $, bağlantısız 0,015 $. Müşteriye açmak için yeni giriş yöntemi ve harcama sınırı şart.

## 22. WhatsApp

Kod yok. Embedded Signup v4 gerekir. Teslim edilen mesaj başına ücret var; hizmet yanıtları numara başına ayda 1.000'den sonra ücretli. Türkiye fiyatı doğrulanamadı.

## 23. YouTube hazırlık durumu

Bağlı ve yayın yapıyor. Google, 2 Kas 2026'dan beri denetlenmemiş projelerin yüklemelerini gizliye düşürmüyor; gizlilik belirtilmezse gönderi herkese açık oluyor. Kodumuz gizliliği her zaman gönderiyor. Müşteriye açmadan önce: gönderi başına gizlilik, kota takibi, Google uygulama doğrulaması.

**Öneri sırası:** YouTube → X (31 Mart'tan önce) → TikTok başvurusu → WhatsApp.

## 24–27. Derleme ve testler

- Üretim derlemesi PASS. Tip denetimi: 7 eski hata, 0 yeni.
- Sosyal modül 843/843 (14 yeni).
- Tam paket: 5.416 PASS, 55 FAIL, 8 SKIP. Hata sayısı önceki fazla aynı; sosyal modülde düşen tek test (`ogStoryRender`) yalnız tam yükte düşüyor.
- Emülatör kuralları 19/19.
- Tarayıcı (gerçek Chrome, üretim derlemesi): panel 20/20, yayın 16/16, inceleyici 5/5, sürüm geçişi 5/5. Platformlar taklit.
- CI: [koşu 49655134238](https://github.com/mehmetsentc/mehmetsen/actions/runs/49655134238), `f9ce8e6`: dört iş de başarılı (anahtar taraması, testler, tarayıcı, imaj).

| Zorunlu test | Sonuç |
|---|---|
| TypeScript, derleme, birim, entegrasyon, emülatör | PASS |
| Çalışma alanı, medya, işçi, inceleyici izolasyonu | PASS (izole) |
| Çift yayın önleme, zamanlanmış yayın | PASS (taklit platform) |
| Gerçek OAuth | PASS (Facebook ilk bağlantı); Instagram ve Threads yalnız yeniden bağlama |
| Gerçek yayın (müşteri paneli) | Facebook PASS; diğerleri NOT TESTED |
| Anahtar yenileme | PASS (birim); gerçek NOT TESTED |
| Mobil tarayıcı | PASS (Chrome öykünmesi); gerçek cihaz NOT TESTED |
| Safari | NOT TESTED |
| Canlı duman testi hazırlığı | PASS (başlık 29) |

## 28. Branch ve commit SHA

`d867f36` canlı dalın alınması · `f9ce8e6` bu fazın kodu · belgeler: bu raporu ekleyen commit.

## 29. Deployment durumu

Yayınlanmadı. Yayın sonrası duman testi: ana sayfa, haber sayfası ve site haritası 200; `/social-studio` 404; yönetici Hesap Merkezi 65 / 65; sahte imzalı silme isteği 400.

Yayınla iki davranış değişir (Faz 04B'den): personel olmayan kullanıcı yeni kişisel Facebook, Instagram ya da Threads hesabı bağlayamaz; eski paylaşım uçları çalışma alanı hesaplarını kullanamaz.

## 30. Mevcut 65 hesabın durumu

60 Instagram, 1 Facebook, 1 Threads, 2 TikTok, 1 YouTube. Hazır 65, işlem gereken 0, otomasyon açık 0. Yönetici tablosunun parmak izi (ad, kapsam, durum, otomasyon) başta ve sonda aynı: `41d46b26fced7b812a8811dd`. Tabloda görünmeyen alanlar (anahtar bitişi, yayın geçmişi) ayrı karşılaştırılmadı; bu fazda canlıya hiç yazılmadı.

Yan bulgu: bazı Instagram hesaplarının adı panelde eski (ör. `adana_nahaber_com`, Meta'da `adana.nahaber`). Yayını etkilemez (K73).

## 31. Yeni maliyetler

0.

## 32. Kalan riskler

1. Facebook'ta düzenleme ve silmenin gerçek davranışı bilinmiyor.
2. Instagram ve Threads test hesabı yok; yedi iznin dördü buna bağlı.
3. Depo herkese açık; iki mobil anahtar işlemi ertelendi.
4. Yayındaki yasal metinler eksik.
5. X bağlantısı 31 Mar 2027'de duracak.

## 33. Kullanıcı müdahalesi gereken işlemler

**A paketi: Facebook gerçek testi — ✅ yapıldı (16 Ara, sonuç en üstte)**

| # | İşlem | Kim |
|---|---|---|
| 1 | Kodu canlıya almak, müşteri bayrakları kapalı | Claude |
| 2 | Yalnız inceleme alanını açan sunucu ayarı ve yeniden başlatma | Claude |
| 3 | CMS yetkisi olmayan bir NaHaber test kullanıcısı; şifresini siz belirlersiniz | Proje sahibi |
| 4 | Marmara Nahaber Sayfasını (20 takipçi, panelde kayıtlı değil) inceleme alanına bağlamak | Birlikte |
| 5 | Bu Sayfada herkese açık 2 gönderi: (a) "Marmara'dan güncel haberler bu sayfada." yayınla, sonuna "Takipte kalın." ekleyerek düzenle, sonra sil; (b) aynı metin ve NaHaber logolu görsel, sayfada kalır | Claude |

**B paketi: sırası gelince**

| # | İşlem | Ne zaman |
|---|---|---|
| 6 | Instagram ve Threads için 65 hesabın dışında birer hesap | Hesap bulununca |
| 7 | `business_management` içermeyen ayrı Facebook giriş yapılandırması | Kayıttan önce |
| 8 | Threads callback adresleri ve yasal metinler | Başvurudan önce |
| 9 | Depoyu özele almak | Bağımsız, önerilir |
| 10 | Tech Provider beyanı (geri alınamaz) | A başarılı olunca; düğmeye proje sahibi basar |
| 11 | App Review gönderimi | En son, ayrı onay |

## 34. Rollback planı

1. İnceleyici sorunu: yönetici ekranından kapat; hemen etkili.
2. Özellik sorunu: `SOCIAL_REVIEWER_ACCESS` kaldırılır, yeniden başlatılır.
3. Site sorunu: Coolify'da `32151fe` sürümüne dönülür. Veri taşıma yok, yeni alanlar isteğe bağlı.
4. Canlı dalda geri alma yeni commit ile yapılır; force push yok.

## 35. Sonraki faz önerisi

A paketi yapıldı. K75 düzeltmesi canlıya alınınca üç Facebook izninin kaydı hazırlanabilir. Yeni platform işi başlatılmadı.
