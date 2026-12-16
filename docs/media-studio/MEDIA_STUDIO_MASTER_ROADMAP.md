# Medya Stüdyosu — ana yol haritası

Önerilen sıra brief'teki on fazla aynıdır; bir ekleme var: **önce 00.5 Veri Güvenliği Onarımı**. Kayıt kaybı varken yeni kabuk kurmak kullanıcı emeğini riske atar.

## Her faz için ortak kurallar

- Ayrı dal, ayrı onay. Canlıya alma ve Neon/Firestore veri dönüşümü ayrıca onaylanır.
- **Meta App Review sürerken canlı değişiklik yapılmaz** (16 Aralık kararınız). Geliştirme ve yerel test yapılabilir.
- Yeni arayüz bayrak arkasında başlar. Geri alma: bayrağı kapat, önceki sürüm çalışmaya devam eder.
- Canlıya almadan önce süren üretim ve paylaşımların bitmesi beklenir.
- Kabulde gerçek ekran kanıtı, mevcut testler ve tip denetimi istenir.

## 00.5 Veri Güvenliği Onarımı (eklendi)

- **Kapsam:** B1, B2, U1–U5: sürüm denetimi, başarısız kaydın korunması, çıkış uyarısı, boş taslak engeli.
- **Değişecek:** `KurguEditor`, `AdStudio`, `ListStudio`, `editStore`, `adStore`, `listStore`, `KurguHome`.
- **Risk:** eski açık sekmelerin sürüm bilgisi göndermemesi. Sürüm yoksa uyar, reddetme.
- **Bağımlılık:** yok.
- **Kabul:** iki pencere, ağ kesintisi, hemen kapatma ve çift tıklama denemelerinde kayıp ve mükerrer kayıt 0.
- **Geri alma:** commit geri alınır; eklenen sürüm alanı zararsızdır.
- **Durum (16 Aralık 2026):** kod hazır ve yerelde denendi; commit edilmedi, canlıda değil. Üç düzenleyici `lib/drafts` ortak kaydını kullanıyor. Yalıtılmış ortamda gerçek tarayıcıyla 73 kontrol, art arda üç turda geçti. Görüntüler: [çakışma](evidence/yerel-005-cakisma-uyarisi.png), [kayıt hatası](evidence/yerel-005-kayit-hatasi.png).
- **Kapsam dışı kalan:** haberden hikâye projesi ve medya kesme akışı bu korumaya bağlanmadı. Mevcut boş kayıtlar silinmedi.

## PHASE 01 Studio Shell ve gezinme

- **Kapsam:** tek kabuk, sol menü, "+ Yeni İçerik", tema, başlıklar.
- **Değişecek:** `CMSSidebar` (yalnız medya grubu), `AdminSectionTabs` (medya sekmeleri), `KurguHome`, yeni kabuk bileşeni. `socialStudioNav` ve `/social-studio` değişmez.
- **Risk:** alışkanlık kaybı, eski bağlantılar, paralel dallarla çakışma.
- **Bağımlılık:** 00.5; medya dallarının sırası.
- **Kabul:** route haritasındaki her eski adres açılır; üst çubuk sayfalar arasında 0 px kayar; içerik türüne en çok iki adım; 390, 1280, 1440, 1920 px ve üç tema.
- **Geri alma:** bayrak kapatılır.

## PHASE 02 Genel Bakış ve oluşturma merkezi

- **Kapsam:** devam eden işler, 14 tür, kaynak seçimi, sade hata dili.
- **Değişecek:** `KurguHome`, `VideoCenter`, AI hata çevirisi.
- **Risk:** fazla Firestore okuması.
- **Bağımlılık:** 01.
- **Kabul:** her tür doğru mevcut sistemi açar; kaynak seçilmeden kayıt yazılmaz; ham sağlayıcı hatası görünmez.
- **Geri alma:** bayrak; eski ana sayfa kalır.

## PHASE 03 Projeler ve Medya Kütüphanesi

- **Kapsam:** katalog, süzgeçler, çöp kutusu, kütüphane birleşimi, hak bilgisi; B3, B5, B6.
- **Değişecek:** proje depoları (yazarken kataloğa ekleme), `ProjectLibrary`, `video_library_*`.
- **Risk:** kataloğun kaynakla ayrışması, maliyet, şema değişikliği.
- **Bağımlılık:** 01; şema ve ilk doldurma için ayrı onay.
- **Kabul:** altı proje koleksiyonunun sayısı katalogla eşit; hakkı bilinmeyen dosya paylaşılamaz; hiçbir mevcut kayıt silinmez.
- **Geri alma:** katalog okuması kapatılır; kaynak veri değişmediği için kayıp olmaz.

## PHASE 04 Profesyonel editör

- **Kapsam:** parçalar, sürükleme, altyazı, ses dalgası, üst video, önizleme eşliği.
- **Değişecek:** `src/lib/edit/*`, `KurguEditor` (parçalara bölünerek).
- **Risk:** Liste ve Reklam aynı motoru kullanır; bozulabilir.
- **Bağımlılık:** 00.5, 03; performans denemesi.
- **Kabul:** eski projeler aynı çıktıyı verir (örnek karşılaştırması); Liste, Etkinlik ve Reklam testleri geçer; 180 sn'lik örnek sınır içinde üretilir.
- **Geri alma:** `tracks` okunmaz; eski alanlar korunur.

## PHASE 05 Quick Studio ve şablonlar

- **Kapsam:** tek akış, öneriler, tek şablon seçici, Pro'ya aktarma, etkisiz Etkinlik filigran ayarının kaldırılması (B8).
- **Değişecek:** `ReelsStudio`, `VideoEditor`, şablon seçiciler, dönüştürücü.
- **Risk:** şablon efektinin Kurgu'da karşılığı olmaması.
- **Bağımlılık:** 04.
- **Kabul:** seçilen örnek şablonlar Pro'da açılır; aktarılmayan etki listelenir; özel stüdyo marka kuralları değişmez.
- **Geri alma:** "Pro'da aç" gizlenir.

## PHASE 06 AI Araçları

- **Kapsam:** G1–G10: tavan, dolar tahmini, onay, bekçi, deneme sayacı, yönetici ekranı, rıza.
- **Değişecek:** `AiStudio`, `aiStudio/store`, yeni AI yönetim sayfası, işçi dosya listesi.
- **Risk:** gerçek ücret; açık GPU.
- **Bağımlılık:** tavan tutarı ve sınırlı test bütçesi için onayınız.
- **Kabul:** tavan dolunca iş başlamaz; panel kapalıyken de boş GPU kapanır; üretici API'si bakiye göndermez.
- **Geri alma:** GPU üretimi kapatma anahtarıyla durur; diğer araçlar çalışır.

## PHASE 07 Marka Merkezi

- **Kapsam:** marka alanları, 81 il, izinli şablonlar, içerik türü kuralları.
- **Değişecek:** `WorkspaceBrand`, `cityBranding`, üretim motorlarının marka çözümleyicisi.
- **Risk:** yanlış logo.
- **Bağımlılık:** 03; `SOCIAL_WORKSPACES_ENABLED` kararı; il logoları.
- **Kabul:** marka boşken çıktı bugünküyle aynı; özel stüdyolarda NaHaber logosu çıkmaz.
- **Geri alma:** çözümleyici eski ayara döner.

## PHASE 08 Sosyal yayın

- **Kapsam:** ortak paylaşım işlevi, editoryal onay, zamanlama, B4; Reklam ve AI çıktısı.
- **Değişecek:** `publishToTarget` çevresi, `scheduledShares`, stüdyo paylaş panelleri.
- **Risk:** mükerrer gönderi; Meta inceleme akışı.
- **Bağımlılık:** **Meta kararı gelmeden başlamaz**; 03, 07.
- **Kabul:** taklit platformda belirsiz yayın tekrar gitmez; onaysız içerik yayınlanamaz; gerçek deneme ayrı onayla.
- **Geri alma:** stüdyolar eski paylaş yoluna döner; defter değişmez.

## PHASE 09 Performans, maliyet, güvenlik

- **Kapsam:** üretimin site sürecinden ayrılması, kuyruk onarımı (B7), dosya saklama, ayrı izinler, kullanılmayan kod.
- **Değişecek:** iş kuyrukları, izin tablosu, depolama temizliği.
- **Risk:** haberde kullanılan dosyanın silinmesi.
- **Bağımlılık:** 03, 06; silme için ayrı onay.
- **Kabul:** yayın sırasında üretim yarım kalmaz; silme önce yalnız rapor verir; kullanılan dosya silinmez.
- **Geri alma:** iş sahibi ayarı eski değerine döner; temizlik kapatılır.

B5 güvenlik bulgusu beklemeden, 00.5 ile birlikte de düzeltilebilir.

## PHASE 10 Kullanıcı testi ve geçiş

- **Kapsam:** muhabir, editör ve il sorumlusuyla görev testi; kademeli açılış; eski ekranların emekliliği.
- **Değişecek:** bayraklar, yardım metinleri, eski adres yönlendirmeleri.
- **Risk:** eski iş akışına bağlı kullanıcı.
- **Bağımlılık:** 01–09.
- **Kabul:** en az 5 kullanıcı, 4 temel görev, en az %80 yardımsız tamamlama; kritik hata 0.
- **Geri alma:** kullanıcı eski görünüme bayrakla döner; eski ekranlar en az 30 gün kalır.

## PHASE 01 öncesi kararlar

1. 00.5'in önce yapılması.
2. Medyaya dokunan paralel dalların sırası (ayrıntı: MEDIA_STUDIO_MASTER_AUDIT.md).
3. Canlıya almanın Meta kararını beklemesi.
