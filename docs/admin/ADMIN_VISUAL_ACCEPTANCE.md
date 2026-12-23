# NaHaber Yönetim Paneli — Görsel Kabul Belgesi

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
| Aday sürüm | **Yok** — değişiklikler commit edilmedi, çalışma ağacında duruyor |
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
| Haber Masası | Düz menü; süzgeç yenilemede kaybolur | 8 sekme; süzgeçler adreste; arşivde gerçek tarih süzgeci; masaüstünde tek haber incelemesi | Sütun düzeni, geri dönüşte seçim ve kaydırma konumu |
| Medya Stüdyosu | İkinci menü ve üst çubuk; kaynak haber bağlantıları 404 | Tek menü; haber bağlamı editör ↔ şablon ↔ kart arasında taşınır; diğer stüdyoların projeleri tek yerden açılır | Beş proje koleksiyonu ayrı |
| Sosyal Medya | Üçüncü kabuk; her ekranda hesap yeniden seçilir | Tek kabuk; hesap yedi ekranda korunur; belirsiz yayın platformdan doğrulanır | 17 eski ekran duruyor |
| AI Yönetimi | «Varsayılanları yükle» ana düğme; en yeni sürüm «aktif» diye gösterilir | Tehlikeli işlem ayrı; etkin sürüm doğru; sürüm farkı; süzülebilir görevler | Ağaç görünümü, deneme çalıştırma |
| Yayıncı ve İl Ağı | Düz menüde dağınık | 6 sekme | Sayfa içeriklerine dokunulmadı |
| Sistem Yönetimi | Düz menüde dağınık | 8 sekme; API Merkezi sayıları listeye gider | API Merkezi tarayıcıda görülmedi (fikstürde kapalı) |

## Denetim raporu bulguları — her madde için kabul sonucu

**PASS** = fikstürde ya da testle doğrulandı · **KISMİ** = kalan bölümü yazılı · **YAPILMADI** · **TEST EDİLMEDİ** = gerçek veriyle denenmedi.

| No | Başlık (öncelik) | Kök neden | Çözüm | Kanıt | Sonuç |
|---|---|---|---|---|---|
| 01 | Navigasyon ve tek kabuk (P1) | Üç ayrı düzen ağacı; yetki beklenirken tam ekran yükleyici | Tek `AdminShell`, menü tek tanımdan (`adminNav.ts`); iç içe ana bölge kaldırıldı | 120 / 120 rota; 7 alan geçişinde kabuk düğümü korunuyor; `adminNav.test.ts`, `singleMain.test.ts` | PASS |
| 02 | Gösterge panosu ve canlı merkez (P1) | Okunamayan veri «0» yazılıyor, hep boş ve sahte satırlar duruyordu | «—» ve neden; sahte satırlar ve hep boş bileşen kaldırıldı; sayılar süzülmüş listeye gider | «Hatalı AI görevi» → `?status=FAILED` → geri | PASS (fikstür) · AI sayıları son 12 görevden, kuyruk son 100 kayıttan gelir (ekranda yazıyor) |
| 03 | Haber Masası iş akışı (P1) | Süzgeç durumu yalnız bellekteydi; tek haber onayı masaüstünde çıkmaz sokaktı | Arama, il, görünüm adreste; masaüstünde inceleme ekranı | `?q=`, `?category=yerel-haber&il=` korunuyor | KISMİ — ayrı sütunlar, satır içi ayrıntı, geri dönüşte seçim / kaydırma yapılmadı |
| 04 | Etkinlikler, kaynaklar, arşiv (P1) | Arşiv «Son 90 gün» yazıyor ama sorguda tarih sınırı yoktu | Tarih aralığı sorguya girer, etiket aynı kaynaktan; kaynak tarihi sütunu; etkinlik süzgeçleri adreste, hata durumu | `archiveRange.test.ts`; fikstürde aralık ve adres | PASS (fikstür) · gerçek arşiv kaydıyla TEST EDİLMEDİ |
| 05 | Medya Stüdyosu çalışma alanı (P1) | İkinci menü; editörler birbirinin bağlamını bilmiyordu | Tek menü; haber kimliği editör, şablon, Reels ve Kart Stüdyosu arasında taşınır; «Diğer stüdyoların projeleri» | Kurgu → şablon → Reels aynı haberle; kart stüdyosu ön seçimli | KISMİ — tek proje kaydı yok (veri taşıması ister) |
| 06 | Tek video düzenleyici ve Reels (P1) | Beş düzenleyicide kaynak haber bağlantısı 404 | Bağlantılar düzeltildi; Kurgu ana düzenleyici: medya, metin, altyazı, ses, şablon, önizleme ve dışa aktarma aynı ekranda | `NewsContextLink.test.ts`; tarayıcı | KISMİ — kes-böl ve metinden video ayrı düzenleyici; Bülten ve Skor müzik deposunu kullanamıyor (sunucu yalnız hazır müzikleri kabul ediyor) |
| 07 | Kütüphane ve kaydedilen Reels (P1) | Aynı liste iki adreste | Tek sekme; Projelerim'den erişim | Birim test, tarama | KISMİ — kapak üretimi (yeni iş yükü) ve hesap bazında son yayın sonucu yapılmadı |
| 08 | Şablonlar ve haber kartları (P0) | Şablon–haber uyumu hiç denetlenmiyordu | Uygunsuz şablon kapalı + neden + güvenli öneri; sunucuda `409 template_unfit`; istisna editör notu ister | `newsCardFit.test.ts`; fikstür | PASS (fikstür) |
| 09 | AI araçları, seslendirme, müzik (P1) | — | Yerleri tek menüde; içerik değişmedi. AI Stüdyo'nun fikstürdeki çökmesi eksik sahte yanıttandı, düzeltildi | Tarama | YAPILMADI — hazır / beta / kapalı gruplaması; ses örneği denemesi ücretli çağrı ister |
| 10 | Görev Merkezi (P1) | İlerlemeyen iş «Sürüyor» görünüyor; görevden habere yol yok | Son ilerleme uyarısı; «Haberi aç», «Hesabı aç»; `?is=` doğrudan satırı açar | `gorevLinks.test.ts`; tarayıcı | PASS (fikstür) · proje altında gruplama yok |
| 11 | Yayın ve içerik planı (P2) | Haber planı ve sosyal takvim ayrı veri | Sosyal takvimde hesap bağlamı ve yeniden planlama; gün / hafta / ay / liste ve İstanbul saati zaten vardı | Başarısız plan → yeniden planla | KISMİ — haber planı ile ortak takvim yapılmadı |
| 12 | Sosyal Medya operasyon merkezi (P0) | Göstergeler eski kabuğa atıyordu | Göstergeler V3 listelerine gider; hesap bağlamı korunur | Gösterge 2 ↔ liste 2 | PASS (fikstür) · canlıdaki 59 belirsiz ve 3.000 yorum sayısı TEST EDİLMEDİ |
| 13 | Hesap ve izin yönetimi (P0) | Yetenek bilgisi iki ayrı kaynaktan okunuyordu | Bütün yönetim ekranları yayın motorunun kuralından türetir; müşteri paneli aynı | `studioCapabilities.test.ts` | PASS (birim) · gerçek hesapla TEST EDİLMEDİ |
| 14 | Yorumlar ve gelen kutusu (P1) | Hesap her ekranda yeniden seçiliyordu | Seçili hesap iki ekranda korunur | Mesaj → yorum → geri | KISMİ — ekip ataması ve «çözüldü» durumu yeni veri alanı ister |
| 15 | Paylaşım sonuçları ve belirsiz yayınlar (P0) | Doğrulama yalnız eski ekrandaydı | V3'te «Platformda doğrula»: yalnız okur, kanıt varsa kapatır; yeniden gönderme düğmesi yok | 2 denetim, 0 yeniden gönderim | PASS (fikstür) · platform çağrısı canlıda TEST EDİLMEDİ |
| 16 | API Merkezi, güvenlik, kotalar (P1) | Özet sayısı ile liste süzgeci farklı tanımlıydı | Tek tanım (`providerState.ts`); sayılar listeye gider; süzgeçler adreste | `providerState.test.ts` | PASS (birim) · tarayıcıda TEST EDİLMEDİ (fikstürde kapalı) |
| 17 | AI yönetimi, talimatlar, maliyet (P1) | Tehlikeli işlem ana düğmeydi; en yeni sürüm «aktif» sanılıyordu; okunamayan maliyet $0 | Ayrı bakım bölümü; etkin sürüm doğru seçilir; salt okur sürüm farkı; «—» | `instructionVersions.test.ts`; tarayıcı | PASS (fikstür) · ağaç görünümü ve deneme çalıştırma yapılmadı |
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
| 7 | 23 eski sosyal ekran | PASS — 6 yönlendi, 17 korundu, hiçbiri silinmedi |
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
| Birim testleri (tümü) | 771 dosya: 6202 test geçti, 53 düştü, 47 atlandı (40 dosya). Paketler kurulunca 200'den fazla ek test çalıştı. **Bu değişiklikten doğan düşen test 0.** Önceki listede olmayan iki düşüş: `ogStoryRender` (tam turda zaman aşımı, tek başına geçiyor) ve `wordAlign` (değişmeyen video altyazı kodu; eksik paket yüzünden daha önce hiç çalışmıyordu) |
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
2. **Video altyazı gruplaması** — `wordAlign` testi «Bir iki / üç.» bekliyor, kod «Bir / iki üç.» veriyor. Bu görevin dışında; hangisinin doğru olduğu karar ister.
3. **Tek proje kaydı** — beş koleksiyonu birleştirmek veri taşıması ister. Taşımadan ortak liste, her açılışta yaklaşık 400 ek okuma getirir; bu yüzden yapılmadı.
4. **Hassas haberde paylaşım** — şablon engelli; paylaşımın kendisi 25.11.2026 kararı gereği engellenmedi.

## Açık riskler

- Her şey fikstür verisi ve süper yönetici rolüyle görüldü. Gerçek oturum, öbür roller, yavaş ağ ve gerçek veri hacmi denenmedi.
- Kart metni düzeltmesi yayında bütün yeni kartların metnini etkiler: sığmayan cümle artık kesilmez, alınmaz; bazı kartlar daha kısa olabilir.
- Üretim derlemesi gerçek ortam değerleriyle ve sunucuda denenmedi.
- Tek haber onayı ve haber düzenleme ekranlarının dolu hâli görülmedi (fikstürde haber belgesi yok).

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

- Commit yok: `git restore --source=HEAD --staged --worktree .` ardından `git clean -fd src docs/admin` çalışma ağacını `7cb8ea0` durumuna döndürür (silinen dört dosya geri gelir, yeni dosyalar kalkar). Bu komut bu çalışmanın tamamını siler; yalnız vazgeçilirse çalıştırılmalı.
- Commit edilirse tek commit olmalı; `git revert <sha>` yeterlidir. Yeni bayrak, şema ya da veri taşıması olmadığı için veri tarafında geri alınacak bir şey yoktur.
