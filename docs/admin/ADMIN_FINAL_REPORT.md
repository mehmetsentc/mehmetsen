# NaHaber Yönetim Paneli — Nihai Değerlendirme Raporu

**Tarih:** 23–24 Aralık 2026 · **Durum: aday hazır, yayında değil.** GO yetkisi ürün sahibindedir.

Bu rapordaki görsel inceleme tarayıcı otomasyonu ve yapay zekâ incelemesidir; **insan kabulü değildir.** Bütün ekranlar uydurma (fikstür) veriyle görüldü.

## 1. Aday

| Madde | Değer |
|---|---|
| Kod commit'i | `d200ebb` |
| Dal | `claude/nahaber-admin-ui-ux-8b7892` (yalnız yerel; uzak depoda yok) |
| Başlangıç adayı | `1bea225` |
| Karşılaştırma tabanı | `7cb8ea0` (canlıdaki sürüm) |
| Canlı `/api/health` | `ok`, sürüm `7cb8ea0` — değişmedi |

## 2. Yedi alan

| Alan | Sonuç | Bu turda yapılan | Açık kalan |
|---|---|---|---|
| Operasyon | Tamam (fikstür) | Okunamayan sayı «—»; AI Newsroom'da tek tıkla çalışan işlem iki adımlı oldu | İl sayacı canlı veriyle doğrulanmadı |
| Haber Masası | Tamam (fikstür) | Düzenleme ekranı iki sütun (sayfa boyu 4506 → 2573 px, «Kaydet» hep görünür); onay ekranı metnin **tamamını** gösterir (önceden ilk 2500 karakter) | Liste hafızası yalnız ilk sayfada |
| Medya Stüdyosu | Kısmi | Aynı haber Reels, kart, video, paylaşım ve üretim işleri arasında taşınır | Tek proje kaydı veri taşıması ister (yasak); Bülten ve Skor müzik deposunu kullanamaz; kapak üretimi yok |
| Sosyal Medya | Kısmi | Hesap ekranlar arasında korunur; 23 eski ekrandan 13'ü yönlenir; tablet ve telefonda hesap tablosu düzeldi | 10 eski ekran duruyor (yenisi hepsini karşılamıyor); ekip ataması ve «çözüldü» yeni veri alanı ister |
| AI Yönetimi | Tamam (fikstür) | Durum okunamazken «KAPALI» ya da «0» yazmaz; örnek kayıt yükleme iki adımlı | Gerçek yapay zekâ ile deneme ücretli, yapılmadı |
| Yayıncı ve İl Ağı | Tamam (fikstür) | Tek dokunuşla 25 kaynağı işleyip kayıt oluşturabilen düğme iki adımlı bakım bölümüne taşındı | — |
| Sistem + API Merkezi | Tamam (fikstür) | Algoritma ayarları okunmadan kaydedilemez (varsayılanlar canlı ayarın üzerine yazılabilirdi); SEO puanı eksik veriyle hesaplanmaz | Canlı sağlayıcı sayılarıyla denenmedi |

Denetim raporunun madde madde sonucu: [`ADMIN_VISUAL_ACCEPTANCE.md`](ADMIN_VISUAL_ACCEPTANCE.md).

### Bu turda bulunan ve düzeltilen başlıca sorunlar

1. **Okuma hatası kayıt yokmuş gibi görünüyordu.** 20'den fazla ekranda «0», «kayıt yok» ya da «%100 mükemmel» yazıyordu. Artık «—» ya da «okunamadı» yazar.
2. **Koyu temada okunmayan alanlar** (Hesap Merkezi, rol rozetleri, Vekil Editör kayıtları, haber toplama süzgeçleri).
3. **Telefon ve tablette taşma ve üst üste binme** (Etkinlikler, Planlananlar, Hesaplar, İl SMM, AI Newsroom).
4. **Tek dokunuşla toplu yazan düğmeler** artık önce sorar. En çok 400 haberi hiç sormadan işleyen «Kuyruğu hızlı işle» de bunlardandı. «Tek tuş: En yeni haberleri yayınla» zaten tarayıcı penceresiyle soruyordu; o da aynı bakım bölümüne alındı. Yetki denetimi ve sunucu tarafı değişmedi.
5. **Tam ekran siyah açılış** yönetimde kaldırıldı; kabuk hemen görünür. Halka açık site aynı.
6. **1280 genişlikte ekran dışında kalan «Yenile»** (Kaydedilen Reels).

## 3. Kullanım kolaylığı

| Akış | Önce | Sonra |
|---|---|---|
| Bir hesabın altı sosyal ekranı | 5 kez hesap yeniden seçilir | **0** |
| Belirsiz yayını doğrulama | başka ekran, 3 tık, geri dönüş | aynı ekran, **1 tık** |
| Haberden Kart Stüdyosuna | 4+ tık, haber yeniden aranır | **1 tık**, haber seçili |
| Haberden aynı haberle Reels | haber yeniden seçilir | haber seçili |
| Editörden kaynak habere | 5 ekranda bozuk bağlantı | 1 tık, yeni sekme |

«Önce» sütunu koddan ve ekran görüntüsünden çıkarıldı, ayrıca tıklanarak sayılmadı. 14 akışın tamamı: [`ADMIN_WORKFLOW_MAP.md`](ADMIN_WORKFLOW_MAP.md).

## 4. Test ve derleme

İki temiz kopya, aynı bağımlılıklar, aynı makine, ortam değişkeni yok.

| Denetim | Canlı sürüm `7cb8ea0` | Aday `d200ebb` |
|---|---|---|
| Test dosyası | 756 | 774 |
| Geçen test | 6090 | **6224** (1. tur 6219) |
| Düşen test | 54 | **52** (1. tur 57) |
| Atlanan | 47 | 47 |
| Değişikliğin bozduğu test | — | **0** |
| Tip hatası | 7 | 7 (aynıları, test dosyalarında) |
| Üretim derlemesi | karşılaştırılmadı | **PASS** — 450 sayfa, 120 yönetim rotası (sahte ortam değerleriyle) |

Aday iki kez baştan sona çalıştırıldı, çünkü sonuç turdan tura değişiyor. İlk turda yalnız adayda düşen beş test (`ogStoryRender`, `topicFacts`, `generatePreviews`, `cityLandingCanonical.seo1b`, `originalOverlayService`) süre aşımına uğradı; beş dosya tek başına çalışınca 32 / 32 geçti. İkinci turda bunlardan yalnız `ogStoryRender` düştü. Dördü görsel ya da video çizen ağır testlerdir.

Tabanda düşüp adayda iki turda da geçen iki test gerçek düzeltmedir: `newsCardSuggest` ve `wordAlign`.

**Derlenen sürüm çalıştırıldı:** girişsiz yönetim sayfası `/giris`'e gider; denenen yönetim uçları 401, 403 ya da 405 döner; derlemede uydurma veri izi 0.

**Güvenlik ve yetki:** yetki, sosyal hesap, haber kartı ve kelime hizalama testleri 649 / 649 (51 dosya). P17 hattının dört dosyası yerelde Google kimliği olmadığı için 30 saniye bekleyip süreyi aşıyor; süre sınırı uzatılınca 15 / 15.

**Değiştirilen testler:** `wordAlign` (bölme kuralı 9 Aralık'ta bilerek değişmiş, test eski kalmıştı; zamanlama denetimleri eklendi) ve Reels kitaplığı sözleşmesi (yeni alan eklendi). Hiçbir test silinmedi.

### Kalan düşüşlerin nedeni (canlı sürümde de düşüyorlar)

| Neden | Örnek |
|---|---|
| Kaynak kodda eski metni arıyor | P18 akış testlerinin çoğu, `costFreeze`, `reels12`, `videoEditor.ssr` |
| Yerelde Google kimliği ya da istek ortamı yok | dört P17 dosyası, `funnelDiagnostic`, `editorialHumanReviewGate` |
| Eski görüntü ya da zamanlama beklentisi | `cityHostArticle`, `phase4e`, `articleSitemap.memo`, `p17_14a` |
| **Gerçek ama dar bir açık** | `urlMemory` TEST 7 |

**`urlMemory` riski:** silinen bir haber aynı kaynaktan, aynı RSS başlığıyla ama **yeni adresle** gelirse ve sayfa başlığı RSS başlığından farklıysa yeniden eklenebilir. Adres üzerinden yineleme denetimi sağlam. Görev dışı olduğu için düzeltilmedi.

## 5. Ekran taraması

192 adres (120 rotanın tamamı, artı sekme ve süzgeç durumları) altı genişlikte tarandı: 1280, 1440, 1920, 375, 390, 768. «Önce» yalnız 1440 ve 390'da çekildi; karşılaştırma bu iki genişliktedir.

| Bulgu (adres sayısı) | Önce | Sonra | Sonra, altı genişlik |
|---|---|---|---|
| Ölçüm | 384 | 384 | 1.152 |
| Açılmayan ekran | 1 * | 0 | 0 |
| Yatay taşma | 0 | 0 | 0 |
| Kesilen düğme ya da metin | 3 | 0 | 0 |
| Üst üste binen yazı | 8 | 0 | 0 |
| Okunmayacak kadar soluk yazı | 4 | 0 | 0 |
| Koyu temada açık kalan alan | 2 | 0 | 0 |

\* `/admin/ekip` 60 saniyede yanıt vermedi; makine o sırada yüklüydü, uygulama hatası sayılmaz.

Tarama önce `d444a3d` üzerinde yapıldı. Çıkan son kusurlar düzeltildikten sonra değişen ve yüklenirken çekilmiş ekranlar `d200ebb` ile aynı kodda yeniden tarandı; öbür ekranların görüntüsü ilk taramadandır.

Fikstürde yanıtı olmayan uçlar bilerek 503 döndürür; bu ekranlarda «okunamadı» görünmesi hata durumunun denemesidir, dolu hâlleri görülmedi.

## 6. Güvenlik, veri ve maliyet

| Konu | Durum |
|---|---|
| Üretim yayını, push | Yapılmadı |
| Veritabanı şeması, taşıma, kurallar | Değişmedi |
| Özellik bayrağı, ortam değişkeni, bağımlılık dosyaları | Değişmedi |
| Kullanıcı, rol, yayıncı sahipliği | Değişmedi |
| P17 kapsamı, P18, Crawler AI otomasyonu | Değişmedi |
| Gerçek paylaşım, yorum, mesaj, hesap bağlama | Yapılmadı |
| Ücretli yapay zekâ, ses, video | Çağrılmadı |
| **Finansal fark** | **0** |

Sunucuda değişen davranışlar: hassas habere uygunsuz şablon engeli (409), kart görselinin yalnız haberin kendi görsellerinden seçilmesi, geçmişte istenirse haber başlığı, Reels kitaplığında hesap başına son yayın sonucu. Belirsiz yayın hiçbir yolda otomatik yeniden gönderilmez.

## 7. Test edilmedi

- **Aday, gerçek yönetici oturumuyla.** Canlı sürümde beş ekrana yalnız okuyarak bakıldı; aday orada çalışmıyor.
- Süper yönetici dışındaki roller tarayıcıda (birim testte var).
- Yavaş ağ, gerçek veri hacmi.
- Gerçek platformda «Platformda doğrula», gerçek hesapta izin durumu.
- Ses örneği, yapay zekâ üretimi ve video üretimi (ücretli).

## 8. Kalan riskler

1. Kart metni artık yarım cümle kesmez, sığmayan cümleyi almaz; yayından sonra bazı kartlar daha kısa olabilir.
2. Eski yönetim ekranlarında yaklaşık 45 tarayıcı onay penceresi duruyor. Güvenlik onayı oldukları için kaldırılmadı.
3. **Açık temada koyu geçiş:** sayfa tam yenilenince iskelet, kod yüklenene kadar koyu görünür. Site her adreste koyu başlar; canlıda da böyledir. Halka açık sayfaları da etkileyeceği için değiştirilmedi. Menüden geçişte olmaz.
4. Ana çalışma kopyasında bu göreve ait olmayan, commit edilmemiş bir `src/app/admin/layout.tsx` değişikliği var; birleştirirken çakışabilir.

## 9. Ürün sahibinin kararı gereken noktalar

1. **GO / NO-GO:** adayın canlıya alınması.
2. Yayın sonrasında gerçek oturumda yapılacak salt okur denetimin onayı.
3. İstenirse ayrı iş olarak: tek proje kaydı (veri taşıması) ve gelen kutusunda ekip ataması (yeni veri alanı).

## 10. Kanıtlar

Klasör: `kanit/2026-12-23/` (bu bilgisayarda, depoya girmez)

| Dosya | İçerik |
|---|---|
| `onceki-sonraki.html` | 192 ekranın önce / sonra karşılaştırması, aranabilir |
| `video/masaustu.mp4` | Yedi alanda dolaşma, menüler, «Bu haberle», onay adımları (2 dk 16 sn) |
| `video/telefon.mp4` | Telefonda 18 ekran (2 dk 24 sn) |
| `video/butun-ekranlar-once-sonra.mp4` | 191 ekran yan yana: solda önce, sağda sonra (5 dk 7 sn) |
| `once/`, `sonra/` | Görüntüler, genişliğe göre |
| `canli-once-7cb8ea0/` | Canlıda gerçek oturumla beş ekran (yalnız okuma) |
| `tarama/`, `test/` | Ham ölçümler, test ve derleme çıktıları |
| `betik/` | Tarama ve kayıt betikleri |

Kayıtlardaki koyu «Yükleniyor…» kareleri geliştirme sunucusunun yavaşlığındandır (bkz. bölüm 8, madde 3).
