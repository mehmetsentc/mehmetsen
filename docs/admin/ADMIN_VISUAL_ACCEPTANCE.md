# NaHaber Yönetim Paneli — Görsel Kabul Belgesi

> **Güncel aday `8f8fc6b`.** Son test, derleme ve tarama sayıları: [`ADMIN_FINAL_REPORT.md`](ADMIN_FINAL_REPORT.md). Yayın kapısı: [`ADMIN_RELEASE_GATE.md`](ADMIN_RELEASE_GATE.md). Aşağıdaki «Ölçümler» ve «Çalıştırılan denetimler» bölümleri 23 Aralık'taki ilk adaya aittir.
>
> **24 Aralık'ta kapanan maddeler:** 03 (liste artık kalınan sayfaya döner), 06 (Bülten ve Skor müzik deposunu kullanır), 07'nin Bülten / Skor kapağı, «45 tarayıcı onay penceresi» (hepsi ortak pencerede, hiçbir onay kaldırılmadı). **Hâlâ açık:** tek proje kaydı, gelen kutusunda ekip ataması ve «çözüldü» (ikisi de veri değişikliği ister), 10 eski sosyal ekran.

**Hüküm — üç ayrı değerlendirme (23 Aralık 2026):**

| Değerlendirme | Sonuç |
|---|---|
| Gerçek tarayıcı testi | **PASS (fikstür verisiyle)** — 120 rotanın 120'si tek kabukta açıldı; canlı veri ve gerçek hesapla TEST EDİLMEDİ |
| Üretim derlemesi | **PASS** — `next build` çıkış 0, 450 sayfa, 120 yönetim rotası. Sahte ortam değerleriyle, bu makinede alındı; sunucuda (Coolify) TEST EDİLMEDİ |
| İnsan görsel kabulü | **BEKLİYOR** — GO yetkisi ürün sahibindedir |

Aday, ürün sahibinin görsel incelemesine hazırdır. Bu belge canlıya alma onayı değildir. Tamamlanmayan maddeler aşağıda gerekçesiyle yazılıdır.

## Yetki ve durum

| Madde | Değer |
|---|---|
| Çalışma kopyası | `~/nahaber/.claude/worktrees/let-us-event-web-sitesi-fd89a5` |
| Dal | `claude/nahaber-admin-ui-ux-8b7892` |
| Taban sürüm | `7cb8ea059af2cddaaae4c41898db3fabde961029` (canlı dalın ucu) |
| Aday sürüm | Yerel dalda commit'li; kesin numara, test ve derleme sonucu `ADMIN_FINAL_REPORT.md` içinde |
| Push / yayın | Yapılmadı |
| Canlı `/api/health` | 23 Ara 2026 16:41 UTC: `ok`, sürüm `7cb8ea0` (değişmedi) |
| Eşzamanlı iş | Diğer çalışma kopyalarına ve ana kopyaya dokunulmadı |
| Veritabanı, şema, bayrak, ortam değişkeni | Değişmedi |
| Yapay zekâ çağrısı, ücretli servis, finansal kayıt | Yok — finansal fark 0 |
| Sosyal hesap, gerçek paylaşım, yorum | Yok |

## Görseller (`docs/admin/gorsel/`)

| Ekran | Önce | Sonra |
|---|---|---|
| Operasyon | `once-01-operasyon-1440.jpg` | `sonra-01-operasyon-1440.jpg` |
| Haber Masası | `once-02-haber-masasi-1440.jpg` | `sonra-02-haber-masasi-1440.jpg`, `sonra-15-koyu-tema-haber-1440.jpg` |
| Medya Stüdyosu | `once-03-medya-studyosu-1440.jpg` | `sonra-03-medya-studyosu-1440.jpg`, `sonra-18-kurgu-kaynak-haber-1440.jpg`, `sonra-20-projelerim-1440.jpg` |
| Görev Merkezi | — | `sonra-19-gorev-merkezi-1440.jpg` |
| Sosyal Medya | `once-04-sosyal-medya-1440.jpg` | `sonra-04-sosyal-medya-1440.jpg` |
| AI Talimatlar | `once-05-ai-talimatlar-1440.jpg` | `sonra-05-ai-talimatlar-1440.jpg` |
| Haber kartları (hassas haber) | `once-06-haber-kartlari-1440.jpg` | `sonra-06-haber-karti-hassas-1440.jpg` |
| Sistem | `once-07-sistem-ayarlar-1440.jpg` | — (kabuk aynı; ayrı görüntü alınmadı) |
| Telefon | `once-08-sosyal-telefon-375.jpg` | `sonra-08-telefon-medya-375.jpg`, `sonra-16-telefon-menu-375.jpg`, `sonra-17-telefon-belirsiz-375.jpg` |
| Sonucu belirsiz yayınlar | — (eski ekrandaydı) | `sonra-09-sosyal-belirsiz-1440.jpg` |
| Dar menü + ipucu | — | `sonra-10-dar-menu-ipucu-1440.jpg` |
| Komut paleti | — | `sonra-11-komut-paleti-1440.jpg` |
| 1280 / 1920 | — | `sonra-12-sosyal-hesaplar-1280.jpg`, `sonra-13-sosyal-hesaplar-1920.jpg` |
| Koyu tema | — | `sonra-14-koyu-tema-sosyal-1440.jpg` |

Görseller fikstür verisiyle alındı; içindeki hesaplar, haberler ve sayılar sahtedir.

## Ölçümler (fikstür, 23 Ara 2026)

| Ölçü | Sonuç |
|---|---|
| Yan menü | 232 px açık, 68 px dar; 7 öğe; dar kipte her öğede erişilebilir ad ve ipucu |
| Üst çubuk | 56 px, tek |
| Sekme satırı | Tek; taşan sekmeler tek «Diğer» menüsünde; iç içe menü 0 |
| Belge kayması | Yok — yalnız içerik alanı kayar (1280, 1440, 1920) |
| Yatay taşma | 120 rotada yok (1440); seçili ekranlarda yok (1280, 1920, 375) |
| 120 rota taraması | 120 / 120: bir yan menü, bir üst çubuk, bir ana bölge; 404 yok, «Bu ekran açılamadı» yok. Üç rota geliştirme sunucusunun kendini yeniden başlatmasına denk geldi, yinelenince geçti |
| Panel içi bağlantılar | Taranan ilk 114 rotadaki 113 farklı `/admin` bağlantısının hepsi var olan bir rotaya gidiyor |
| Tam ekran çalışan yer | Video düzenleyici (`/admin/video?e=…`): yan menü yerine «Geri dön» çubuğu; değişiklik öncesinde de böyleydi |
| 7 alan geçişinde kabuk | Yan menü ve üst çubuk düğümü korunuyor; tam yenileme 0 |
| Tema düğmesi | Üst çubukta tek |
| Komut paleti | «gorev» yazınca Görev Merkezi bulunuyor, Enter ile açılıyor (Türkçe harf duyarsız arama) |

## Yedi alan — önce / sonra

| Alan | Önce | Sonra | Kalan |
|---|---|---|---|
| Operasyon Merkezi | CMS menüsünde 4 bağlantı; okunamayan sayı «0» | 5 sekme; sayılar süzülmüş listeye gider; okunamayan «—»; ilerlemeyen iş uyarısı | İl sayacı tanımı canlı veriyle doğrulanmadı |
| Haber Masası | Düz menü; süzgeç yenilemede kaybolur | 8 sekme; süzgeçler adreste; arşivde gerçek tarih süzgeci; masaüstünde tek haber incelemesi | — (sayfa hafızası 24 Aralık'ta eklendi) |
| Medya Stüdyosu | İkinci menü ve üst çubuk; kaynak haber bağlantıları 404 | Tek menü; haber bağlamı editör ↔ şablon ↔ kart arasında taşınır; diğer stüdyoların projeleri tek yerden açılır | Beş proje koleksiyonu ayrı |
| Sosyal Medya | Üçüncü kabuk; her ekranda hesap yeniden seçilir | Tek kabuk; hesap yedi ekranda korunur; belirsiz yayın platformdan doğrulanır | 13 eski ekran yenisine yönlenir; eksiği olan 10'u duruyor |
| AI Yönetimi | «Varsayılanları yükle» ana düğme; en yeni sürüm «aktif» diye gösterilir | Tehlikeli işlem ayrı; etkin sürüm doğru; sürüm farkı; süzülebilir görevler | Gerçek yapay zekâ ile deneme (ücretli) |
| Yayıncı ve İl Ağı | Düz menüde dağınık | 6 sekme | Okunamayan kayıt «0» yazılmaz; sahiplik ve hak kayıtlarına dokunulmadı |
| Sistem Yönetimi | Düz menüde dağınık | 8 sekme; API Merkezi sayıları listeye gider | Canlı sağlayıcı sayılarıyla denenmedi |

## Denetim raporu bulguları — her madde için kabul sonucu

**PASS** = fikstürde ya da testle doğrulandı · **KISMİ** = kalan bölümü yazılı · **YAPILMADI** · **TEST EDİLMEDİ** = gerçek veriyle denenmedi.

| No | Başlık (öncelik) | Kök neden | Çözüm | Kanıt | Sonuç |
|---|---|---|---|---|---|
| 01 | Navigasyon ve tek kabuk (P1) | Üç ayrı düzen ağacı; yetki beklenirken tam ekran yükleyici | Tek `AdminShell`, menü tek tanımdan (`adminNav.ts`); iç içe ana bölge kaldırıldı | 120 / 120 rota; 7 alan geçişinde kabuk düğümü korunuyor; `adminNav.test.ts`, `singleMain.test.ts` | PASS |
| 02 | Gösterge panosu ve canlı merkez (P1) | Okunamayan veri «0» yazılıyor, hep boş ve sahte satırlar duruyordu | «—» ve neden; sahte satırlar ve hep boş bileşen kaldırıldı; sayılar süzülmüş listeye gider | «Hatalı AI görevi» → `?status=FAILED` → geri | PASS (fikstür) · AI sayıları son 12 görevden, kuyruk son 100 kayıttan gelir (ekranda yazıyor) |
| 03 | Haber Masası iş akışı (P1) | Süzgeç durumu yalnız bellekteydi; tek haber onayı masaüstünde çıkmaz sokaktı | Arama, il, görünüm adreste; başlığa basınca satır içi ayrıntı (ek veri okumaz); geniş ekranda kategori-konum, zaman, durum ve işlem ayrı sütun; geri dönüşte kaydırma ve seçim geri gelir | `listMemory.test.ts`; tarayıcıda seç → Arşiv → geri | PASS (fikstür) · geri dönüş hafızası yalnız ilk sayfada (sonraki sayfa yeniden okuma isterdi) |
| 04 | Etkinlikler, kaynaklar, arşiv (P1) | Arşiv «Son 90 gün» yazıyor ama sorguda tarih sınırı yoktu | Tarih aralığı sorguya girer, etiket aynı kaynaktan; kaynak tarihi sütunu; etkinlik süzgeçleri adreste, hata durumu | `archiveRange.test.ts`; fikstürde aralık ve adres | PASS (fikstür) · gerçek arşiv kaydıyla TEST EDİLMEDİ |
| 05 | Medya Stüdyosu çalışma alanı (P1) | İkinci menü; editörler birbirinin bağlamını bilmiyordu | Tek menü; «Bu haberle» menüsü aynı haber kimliğiyle Reels, anlatımlı video, haber kartı, paylaşım ve üretim işlerini açar; «Diğer stüdyoların projeleri» | `NewsContextLink.test.ts`; dört stüdyoda tarayıcı | KISMİ — haber bağlamı ortak; tek proje kaydı yok (veri taşıması yasak) |
| 06 | Tek video düzenleyici ve Reels (P1) | Beş düzenleyicide kaynak haber bağlantısı 404 | Bağlantılar düzeltildi; Kurgu ana düzenleyici: medya, metin, altyazı, ses, şablon, önizleme ve dışa aktarma aynı ekranda | `NewsContextLink.test.ts`; tarayıcı | KISMİ — kes-böl ve metinden video ayrı düzenleyici; Bülten ve Skor müzik deposunu kullanamıyor (sunucu yalnız hazır müzikleri kabul ediyor) |
| 07 | Kütüphane ve kaydedilen Reels (P1) | Aynı liste iki adreste | Tek sekme; Projelerim’den erişim; hesap başına son yayın sonucu (başarılı, belirsiz, başarısız) | Birim test, tarama | KISMİ — kapak üretimi yok (yeni iş yükü ister) |
| 08 | Şablonlar ve haber kartları (P0) | Şablon–haber uyumu hiç denetlenmiyordu | Uygunsuz şablon kapalı + neden + güvenli öneri; sunucuda `409 template_unfit`; istisna editör notu ister | `newsCardFit.test.ts`; fikstür | PASS (fikstür) |
| 09 | AI araçları, seslendirme, müzik (P1) | — | AI araçları üretim sunucusunun gerçek durumunu gösterir: hazır, kapalı, açılıyor, bağlantı gerekli, okunamadı | Tarayıcı | PASS (fikstür) · «beta» bilgisi sistemde yok, uydurulmadı; ses örneği ücretli çağrı olduğu için TEST EDİLMEDİ |
| 10 | Görev Merkezi (P1) | İlerlemeyen iş «Sürüyor» görünüyor; görevden habere yol yok | Son ilerleme uyarısı; «Haberi aç», «Hesabı aç»; `?is=` doğrudan satırı açar; habere / projeye göre gruplama | `gorevLinks.test.ts`, `gorevFilter.test.ts`; tarayıcı | PASS (fikstür) |
| 11 | Yayın ve içerik planı (P2) | Haber planı ve sosyal takvim ayrı veri | Sosyal takvimde hesap bağlamı ve yeniden planlama; görünüm, gün ve süzgeçler adreste; Planlananlar takvime bağlanır | Yenileme sonrası aynı görünüm; başarısız plan → yeniden planla | PASS (fikstür) · iki ekran aynı planlı paylaşım kuyruğunu okur, ayrı bir haber planı verisi yoktur (önceki «ayrı veri» notu yanlıştı) |
| 12 | Sosyal Medya operasyon merkezi (P0) | Göstergeler eski kabuğa atıyordu | Göstergeler V3 listelerine gider; hesap bağlamı korunur | Gösterge 2 ↔ liste 2 | PASS (fikstür) · canlıdaki 59 belirsiz ve 3.000 yorum sayısı TEST EDİLMEDİ |
| 13 | Hesap ve izin yönetimi (P0) | Yetenek bilgisi iki ayrı kaynaktan okunuyordu | Bütün yönetim ekranları yayın motorunun kuralından türetir; müşteri paneli aynı | `studioCapabilities.test.ts` | PASS (birim) · gerçek hesapla TEST EDİLMEDİ |
| 14 | Yorumlar ve gelen kutusu (P1) | Hesap her ekranda yeniden seçiliyordu | Seçili hesap iki ekranda korunur; toplu onay ve otomatik cevap ayarları aynı ekranların bölümü oldu | Mesaj → yorum → geri; `?bolum=` | KISMİ — ekip ataması ve «çözüldü» durumu yeni veri alanı ister (şema değişikliği yasak) |
| 15 | Paylaşım sonuçları ve belirsiz yayınlar (P0) | Doğrulama yalnız eski ekrandaydı | V3'te «Platformda doğrula»: platformu yalnız okur, kanıt varsa yerel kaydı kapatır; yeniden gönderme düğmesi yok | 2 denetim, 0 yeniden gönderim | PASS (fikstür) · platform çağrısı canlıda TEST EDİLMEDİ |
| 16 | API Merkezi, güvenlik, kotalar (P1) | Özet sayısı ile liste süzgeci farklı tanımlıydı | Tek tanım (`providerState.ts`); sayılar listeye gider; süzgeçler adreste | `providerState.test.ts`; 12 bölüm tarayıcıda | PASS (fikstür) |
| 17 | AI yönetimi, talimatlar, maliyet (P1) | Tehlikeli işlem ana düğmeydi; en yeni sürüm «aktif» sanılıyordu; okunamayan maliyet $0 | Ayrı bakım bölümü; etkin sürüm doğru seçilir; salt okur sürüm farkı; Türkçe katman ağacı; yapay zekâ çağırmayan birleşik talimat önizlemesi | `instructionVersions.test.ts`; tarayıcı | PASS (fikstür) · gerçek AI ile deneme ücretli olduğu için yapılmadı |
| 18 | Ortak tasarım sistemi (P1) | Her kabuk kendi düzenini kullanıyordu | Tek kabuk, mevcut renk değişkenleri; dokuz ekranda aynı hata / boş / yükleniyor ayrımı | 1280 / 1440 / 1920 / 375, açık ve koyu | KISMİ — eski ekranların tamamı ortak bileşene geçmedi |
| 19 | Öncelikli iş listesi | — | P0 maddeleri: 08, 12, 13, 15 | Bu tablo | P0'ların dördü de fikstürde / birimde kapandı |
| 20 | Kabul kapısı | — | Bu belge + üç harita | — | İnsan kabulü bekliyor |
| A | Hassas haber ve şablon (02:25) | 08 ile aynı | 08 ile aynı | `sonra-06` | PASS (fikstür) |
| B | Çoklu kart metni (02:40) | Metin sabit uzunlukta kesiliyor, «1.200» içindeki nokta cümle sonu sanılıyordu | Metin tam cümleden seçilir; sayı, tarih ve saat bölünmez; sığmayan cümle alınmaz | `newsCardIntegrity.test.ts`, `newsCardText.test.ts` | PASS |
| C | Sosyal göstergeler (04:00) | 12 ile aynı | 12 ile aynı | 12 ile aynı | PASS (fikstür) |
| D | Geçişte bağlam kaybı (05:35) | Yetki sorgusu bütün ekranı söküyordu | Kabuk yerinde, yalnız içerik iskeleti | 7 geçişte tam yenileme 0 | PASS (fikstür) · canlıda TEST EDİLMEDİ |

## Son görev talimatının 13 maddesi

| # | Madde | Sonuç |
|---|---|---|
| 1 | Medya Stüdyosu bütünleşik alan | KISMİ — tek menü ve ortak haber bağlamı var; proje kayıtları ayrı |
| 2 | Editörleri tek proje akışında birleştirme | KISMİ — geçişler bağlandı; tek kayıt için veri taşıması gerekir, bu görevde yasak |
| 3 | Şablon, müzik, ses, önizleme, çıktıya editörden erişim | PASS (Kurgu, Reels) · Bülten / Skor müzik deposu hariç |
| 4 | Sosyal ekranlar aynı bağlamda | PASS — yeniden hesap seçimi 5 → 0 |
| 5 | Haber, etkinlik, arşiv, pano, canlı merkez, görev, AI, API | KISMİ — bkz. 03, 16, 17 |
| 6 | Dolaşma ve yeniden seçim olmasın | PASS — ölçülen akışlarda yeniden seçim 0 |
| 7 | 23 eski sosyal ekran | PASS — 13 yönlendi, 10 korundu, hiçbiri silinmedi |
| 8 | Yetenek bilgisinin ortak kaynağı | PASS (birim) |
| 9 | Belirsiz yayın doğrulaması | PASS (fikstür) — otomatik yeniden gönderim yok |
| 10 | Hassas haberde şablon engeli | PASS (fikstür) |
| 11 | Yarım cümle ve sayı bölünmesi | PASS — kök neden giderildi, regresyon testi var |
| 12 | Ek Firestore okuması | PASS — genelde 0; karşılaştırma iş akışı haritasında |
| 13 | `newsCardSuggest` testi | PASS — test değişmedi, kod düzeltildi |

**`newsCardSuggest` sözleşmesi:** test, istemciden gelen keyfî `imageUrl` değerinin yok sayılmasını ister; bu bir güvenlik sınırıdır. Kod her adresi kabul ediyordu. Artık yalnız haberin kendi görselleri kabul edilir.

## Çalıştırılan denetimler

| Denetim | Sonuç |
|---|---|
| Tip denetimi (`tsc`) | Eksik paketler kurulunca 63 hata 7'ye indi. Kalan 7'si dokunulmayan beş test dosyasında. **Yeni hata 0** |
| Birim testleri (tümü, **ilk aday**; güncel sayı `ADMIN_FINAL_REPORT.md`) | 771 dosya: 6202 test geçti, 53 düştü, 47 atlandı (40 dosya). Paketler kurulunca 200'den fazla ek test çalıştı. **Bu değişiklikten doğan düşen test 0.** Önceki listede olmayan iki düşüş: `ogStoryRender` (tam turda zaman aşımı, tek başına geçiyor) ve `wordAlign` (değişmeyen video altyazı kodu; eksik paket yüzünden daha önce hiç çalışmıyordu) |
| Lint | TEST EDİLMEDİ — depoda ESLint ayarı yok |
| Üretim derlemesi | **PASS** — paketler `npm ci` ile yalnız bu çalışma kopyasına kuruldu (Next 15.5.31). Ortak `node_modules` değişmedi: ana kopyanın kilit dosyasında bu üç paket yok, orada kurmak işe yaramazdı. Derlenen sürüm sunucu olarak çalıştırılıp gezilmedi |
| Tarayıcı | Uygulama içi tarayıcı + fikstür: 120 rota ve iş akışı haritasındaki akışlar |
| İnsan kabulü | BEKLİYOR |

## Değişmediğinin kanıtı

- `git status`: yalnız `src/`, `docs/admin/` altında değişiklik. `firestore.rules`, `firestore.indexes.json`, `.env*`, `vercel.json`, `package.json`, taşıma (migration) betikleri **değişmedi**.
- Bayraklar yalnız okundu: `NEXT_PUBLIC_SOCIAL_STUDIO_V3`, `NEXT_PUBLIC_MEDIA_STUDIO_V2_SHELL_ENABLED`, `NEXT_PUBLIC_API_CENTER_ADMIN_ENABLED`. `CRAWLER_AI_DISPATCH_ENABLED` ve `LEGACY_DIRECT_AI_ENABLED` dosyalarına dokunulmadı.
- Yeni uç nokta, yeni koleksiyon, yeni şema alanı yok. Sunucu tarafındaki ekler: kart uç noktasında `409 template_unfit` ve görsel adresi denetimi, paylaşım geçmişinde istenirse (`?titles=1`) salt okur haber başlığı.
- Yayıncı sahipliği, hak kayıtları, kullanıcı ve rol kayıtları, P17 / P18 kodları, akış (feed) kabuğu değişmedi.

## Ürün sahibinin kararını bekleyenler

1. **Görsel kabul** — aşağıdaki adımlar.
2. **Video altyazı gruplaması** — karar gerekmiyor: bölme kuralı 9 Aralık'ta (`41f843b`) bilerek değişmiş, test eski kalmıştı. Test yeni kurala göre güncellendi, zamanlama denetimleri eklendi; kod değişmedi.
3. **Tek proje kaydı** — beş koleksiyonu birleştirmek veri taşıması ister. Taşımadan ortak liste, her açılışta yaklaşık 400 ek okuma getirir; bu yüzden yapılmadı.
4. **Hassas haberde paylaşım** — şablon engelli; paylaşımın kendisi 25.11.2026 kararı gereği engellenmedi.

## Açık riskler

- Her şey fikstür verisi ve süper yönetici rolüyle görüldü. Gerçek oturum, öbür roller, yavaş ağ ve gerçek veri hacmi denenmedi.
- Kart metni düzeltmesi yayında bütün yeni kartların metnini etkiler: sığmayan cümle artık kesilmez, alınmaz; bazı kartlar daha kısa olabilir.
- Üretim derlemesi gerçek ortam değerleriyle ve sunucuda denenmedi.
- Haber düzenleme ve tek haber onayı uydurma haberle dolu görüldü; gerçek haberle denenmedi.

## İnsan kabul adımları (salt okur)

1. Fikstürü başlat (`ui-os-fixture`), `/admin` aç; yan menüden 7 alanı sırayla gez. Yan menü ve üst çubuk hiç kaybolmamalı.
2. Yan menüyü daralt; simgelerin üzerinde ipucu çıkmalı; sayfa değişince dar kalmalı.
3. ⌘K → «gorev» yaz → Görev Merkezi açılmalı.
4. `/admin/kart-studyosu` → kaza haberini seç: 7 şablon kapalı, neden yazılı, öneri «Vefat / anma» ya da «Manşet». Başlığın sonuna «…» yaz: uyarı çıkmalı.
5. `/admin/sosyal` → «Belirsiz yayın» göstergesi → liste; ekranda yeniden gönderme düğmesi olmamalı.
6. `/admin/ai-instructions` → sayfanın üstünde yükleme düğmesi olmamalı; en altta «Bakım işlemi» iki adımlı olmalı.
7. `/admin/sosyal/gelen-kutusu` → hesap seç → Yorumlar, Paylaşımlar, Takvim: hesap seçili kalmalı.
8. `/admin/video` → bir kurgu aç → üstte «Kaynak haberi aç» yeni sekmede haberi açmalı.
9. Telefon genişliğinde `/admin/menu`: 7 alan listelenmeli.
10. Açık / koyu tema üst çubuktan değişmeli.
11. Onay sonrası aynı adımlar gerçek yönetici oturumuyla, yalnız okuyarak yinelenmeli.

## Geri alma

- Aday yalnız yerel dalda commit'lidir; canlı dal etkilenmez. İnceleme adresi, güncel test karşılaştırması ve kabul listesi: `ADMIN_HUMAN_REVIEW.md`.
