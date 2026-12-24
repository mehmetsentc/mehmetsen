# NaHaber Yönetim Paneli — İş Akışı Haritası (önce / sonra)

**Ölçüm ortamı:** yerel fikstür sunucusu (sahte Firebase, sahte süper yönetici, sahte `/api/*` yanıtları), 1440 × 900, 23 Aralık 2026. Gerçek hesap, gerçek yayın, yapay zekâ çağrısı ya da ücretli servis kullanılmadı.

- **Sonra** sütunu tarayıcıda tıklanarak ölçüldü; «(test)» yazanlar yalnız birim testle, «(kod)» yazanlar yalnız koddan doğrulandı.
- **Önce** sütunu `7cb8ea0` sürümünün kodundan ve ekran kaydından çıkarıldı; ayrıca tıklanarak sayılmadı.
- Bu ölçüm otomasyondur, insan kabulü değildir.

## Özet ölçüm

Her hücre: **ekran geçişi / tıklama / zorunlu geri dönüş / yeniden seçim** (haber, hesap ya da süzgeç).

| # | Akış | Önce | Sonra | Sonuç |
|---|---|---|---|---|
| 1 | Herhangi bir ekrandan başka alana | 1 / 2 / 0 / 0, kabuk yeniden kurulur | 1 / **1** / 0 / 0, kabuk yerinde | PASS |
| 2 | Bir hesabın mesaj → yorum → paylaşım → takvim → analiz → otomasyon ekranları | 5 / 5 + 5 seçim / 0 / **5** | 5 / 6 / 0 / **0** | PASS |
| 3 | Aynı hesapla içerik oluşturmaya geçiş | 1 / 1 + seçim / 0 / 1 | 1 / 1 / 0 / **0** | PASS |
| 4 | Belirsiz yayını platformda doğrulama | 1 (eski ekran) / 3 / 1 / 0 | **0** / **1** / **0** / 0 | PASS |
| 5 | Başarısız planı yeniden planlama | 1 / yeniden oluşturma / 1 / 1 | **0** / 3 / 0 / 0 | PASS |
| 6 | Haber kartından Kart Stüdyosuna | 2 / 4+ / 0 / 1 (haber yeniden aranır) | 1 / **1** / 0 / **0** | PASS |
| 7 | Kurgudan aynı haberle şablonlu Reels | 1 / 2 / 0 / 1 | 1 / 2 / 0 / **0** | PASS (bağlantı tarayıcıda, `&newsId=` ile) |
| 8 | Editörden kaynak habere | 5 ekranda 404, 3 ekranda bağlantı yok | yeni sekmede 1 tık, editör açık kalır | PASS |
| 9 | Gösterge «Hatalı AI görevi» → liste → geri | 1 / 1 / 1 / 1 (liste süzülmez) | 1 / 1 / 1 / **0** (`?status=FAILED`) | PASS |
| 10 | Görev bildirimi → görev ayrıntısı | satır elle bulunur | `?is=` ile satır açık gelir | PASS |
| 11 | Görevden habere / hesaba | elle arama | 1 tık | PASS (test) |
| 12 | Etkinlikten Reels'e | 1 / 1 / 0 / 1 | 1 / 1 / 0 / **0** | (kod) |
| 13 | Onay ekranı → masaüstünde tek haber | çıkmaz: «mobil içindir» | inceleme ekranı açılır | PASS (fikstür): dolu inceleme ekranı görüldü; gerçek haberle denenmedi |
| 14 | API Merkezi sayısı → aynı kayıtların listesi | 1 / 1 + süzgeç / 0 / 1 | 1 / 1 / 0 / **0** | PASS (fikstür): «Anahtarsız 2» → 2 kayıt |

### 24 Aralık'ta eklenenler (aday `8f8fc6b`, tarayıcıda denendi)

| # | Akış | Önce | Sonra | Sonuç |
|---|---|---|---|---|
| 15 | Haber listesinde 3. sayfa → başka ekran → geri | 1. sayfa açılır | **3. sayfa**, aynı haberler; süzgeç değişince 1. sayfa | PASS |
| 16 | Sosyal hesaplarda «Daha fazla» → hesap → geri | ilk 60 hesap | açılan sayı korunur (`adet`) | PASS (55, 100 ve 250 uydurma hesap, 1440 ve 390) |
| 17 | Projelerim, Şablonlar, Kaydedilen Reels, Medya Kütüphanesi: ara → başka ekran → geri | arama ve süzgeç silinir | korunur (30 dakika, aynı sekme) | PASS (ilk üçü tarayıcıda; Medya Kütüphanesi aynı yardımcıyı kullanır, ayrıca denenmedi) |
| 18 | Bülten ve Skor videosunda kendi müziğini kullanma | yalnız hazır müzikler | müzik deposu + Instagram kapağı seçimi | PASS (seçim ekranı ve birim test; video üretilmedi) |
| 19 | Onay isteyen işlem | tarayıcı penceresi | ortak pencere: odak «Vazgeç»te, Esc iptal, sayfa değişince iptal, kapanınca odak düğmeye döner | PASS; vazgeçince 0, onaylayınca 1 istek |
| 20 | Kaydedilen Reels'te ara → «Haberi düzenle» → geri | sayfa baştan yüklenir, arama silinir | arama durur | PASS |

Kısalan hiçbir yol onay, yetki ya da platform denetimi kaldırılarak elde edilmedi.

## Belirsiz yayın akışı (ayrıntı)

1. `/admin/sosyal/paylasimlar?durum=belirsiz` → satırda «Platformda doğrula».
2. Dış platform **yalnız okunur** (`POST …/check` → Meta'ya `GET`). Sonuç **yerel kayda yazılır**: bulunursa «yayınlandı», yayınlanmadığı kanıtlanırsa «başarısız» diye kapanır; kanıt yoksa kayıt açık kalır. Her sonuç işlem günlüğüne düşer. Ayrıntı: `ADMIN_HUMAN_REVIEW.md` bölüm 7.
3. Ölçüm: ilk denemede «hâlâ işleniyor olabilir, kayıt açık kaldı»; ikincide «platformda bulundu, kapatıldı» + «Gönderiyi aç». Giden yazma isteği: yalnız 2 adet `/check`. Yeniden gönderme isteği **0**, ekranda yeniden gönderme düğmesi **0**.
4. Reels ve video hikâye (Instagram, Facebook, Threads) dışındaki biçimlerde platformdan okuma desteklenmiyor; satırda neden yazar ve elle karar ekranına gidilir.
5. Yeniden gönderme yalnız eski ekranda, «platformda kontrol ettim» onayıyla yapılabilir.

## Paylaşım geçmişinde haber başlığı — okuma maliyeti

| Seçenek | Açılış başına ek Firestore okuması | Karar |
|---|---|---|
| Her haberi ayrı okumak | en çok 100 | Reddedildi |
| Her açılışta toplu okumak | en çok 100 | Önceki tur böyleydi; kaldırıldı |
| İş kaydındaki başlık → bellek (10 dk) → yalnız başlık alanını toplu okumak | genelde 0; yalnız bilinmeyen haberler | **Seçildi** |
| Başlığı paylaşım kaydına yazmak | 0 | Şema değişikliği ister, yapılmadı |

Başlık yalnız geçmiş ekranı isterse (`?titles=1`) okunur; aynı uç noktayı kullanan diğer dört ekran ek okuma yapmaz.

## Durum ayrımı: yükleniyor / boş / okunamadı / sıfır

Genel Bakış, Canlı Haber Merkezi, Görev Merkezi, Etkinlik Masası, Haber Arşivi, tek haber onayı, AI Talimatlar, AI Maliyet ve AI Görevler ekranlarında okunamayan sayı artık «0» değil «—» ve nedeniyle gösterilir; «Yeniden dene» düğmesi vardır. Aynı ayrım 23 Aralık'ta öbür yönetim ekranlarına da yayıldı (reklam, iş ilanı, hesap merkezi, AI modelleri / kayıtları / başarımı, roller, yazarlar, editörler, kullanıcılar, SEO, okur şikâyetleri, bülten, il ekipleri, sayfa düzeni, algoritma, cron, haber toplama). Bağlantı yokken önbellekten gelen boş liste de artık «kayıt yok» sayılmaz (`src/lib/admin/serverRead.ts`).

## Adreste tutulan süzgeçler

| Ekran | Parametreler |
|---|---|
| Haberler | `filter`, `category`, `sort`, `q`, `il` (yalnız Yerel kategorisinde), `gorunum`; sayfa yeri bellekte (30 dk) |
| Haber Arşivi | `q`, `gun` (7 / 30 / 90; sorguya girer) |
| Etkinlik Masası | `il`, `kategori`, `aralik`, `gorselsiz`, `q`, `sekme` |
| Canlı Haber Merkezi | `tur` |
| Görev Merkezi | mevcut süzgeçler + `is` |
| AI Görevler / Maliyet / Talimatlar | `status` / `aralik` / `set`, `ajan` |
| API Merkezi › Sağlayıcılar, Kotalar | on bir süzgeç + `gorunum`, `saglayici` / `sekme`, `durum` |
| Sosyal ekranlar | `hesap`, `durum`, `bolum`; hesap listesinde `adet` |

## Denenmeyenler

- Süper yönetici dışındaki roller tarayıcıda (birim testte var).
- Oturum içinde rol değişimi, gerçek veri hacmi. (Yavaş ağ 24 Aralık'ta yedi alandan altısına menüden geçişte denendi: kabuk yerinde, boş ekran yok.)
- Haberden video üretip yayına kadar giden uçtan uca yol: üretim ücretli ses / GPU çağrısı, yayın gerçek hesap ister; ikisi de bu görevde yasak.
