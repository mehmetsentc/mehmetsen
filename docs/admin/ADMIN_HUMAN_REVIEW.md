# Yönetim paneli adayı — insan görsel incelemesi

> **Not:** Bu belge `1bea225` adayı için yazıldı ve o günün kaydı olarak duruyor. Güncel aday, test, derleme ve ekran kanıtı: [`ADMIN_FINAL_REPORT.md`](ADMIN_FINAL_REPORT.md). Bölüm 7 (belirsiz yayın davranışı) hâlâ geçerlidir.

**Durum: CANDIDATE READY FOR HUMAN VISUAL REVIEW — DEPLOY BLOCKED**

Son güncelleme: 23.12.2026. Bu belge bir yayın onayı değildir. Yayın kararı ürün sahibinindir.

## 1. Aday

| | |
|---|---|
| Dal | `claude/nahaber-admin-ui-ux-8b7892` (yalnız bu bilgisayarda; uzak depoda yok) |
| Taban (canlı) | `7cb8ea0` |
| Aday kodu | `1bea225` — `src` ağacı `2a52f46`. Üzerindeki commit yalnız belgedir |
| Çalışma kopyası | `/Users/user/nahaber/.claude/worktrees/let-us-event-web-sitesi-fd89a5` |

## 2. Yerel inceleme

**Adres:** http://localhost:3456/admin

```bash
cd /Users/user/nahaber/.claude/worktrees/let-us-event-web-sitesi-fd89a5 && bash scripts/dev/ui-os-fixture-dev.sh 3456
```

- Giriş istemez; «Fikstür Yönetici» ile açılır. Bütün veriler uydurmadır, gerçek hesaba ya da veritabanına bağlanmaz.
- Bir ekran ilk açılışta birkaç saniye derlenir. Kayıt almadan önce ekranları bir kez gezin.
- Durdurmak için terminalde `Ctrl+C`.
- Sol alttaki yuvarlak «N» düğmesi geliştirme aracıdır, canlıda yoktur.

### Derlenen sürüm neden giriş sayfasında kalır

Uydurma veri modu yalnız geliştirme sunucusunda açılır; derlenen sürümde bilerek yoktur. Bu kapı gevşetilmedi. Bu yüzden:

- Ekranların **görünümü** geliştirme sunucusunda incelenir.
- Derlenen sürümde yalnız açılış, giriş kapısı ve yetkisiz isteklerin reddi sınandı (bölüm 5).
- Derlenen sürümün yönetim ekranları gerçek oturumla **TEST EDİLMEDİ**.

## 3. Görsel kabul listesi

Her satır için: Kabul / Düzeltme gerekli.

| # | Ekran | Adres | Bakılacak |
|---|---|---|---|
| 1 | Operasyon | `/admin` | Yan menü ve üst çubuk sabit; göstergeler ilgili listeye gider |
| 2 | Haber Masası | `/admin/news` | Süzgeç adreste kalır; geri gelince kaybolmaz |
| 3 | Onay Bekleyenler | `/admin/approvals` | Haber listesinin «Onay bekleyen» sekmesine gider |
| 4 | Medya Stüdyosu | `/admin/video` | Yeni içerik, süren üretimler, son projeler |
| 5 | Kart Stüdyosu | `/admin/kart-studyosu` | Kaza haberinde uygunsuz şablon kapalı, neden yazılı |
| 6 | Görev Merkezi | `/admin/gorev-merkezi` | Süren, hatalı ve sessiz kalan işler ayrışır |
| 7 | Sosyal Medya | `/admin/sosyal` | Göstergeler V3 listelerine gider |
| 8 | Belirsiz yayınlar | `/admin/sosyal/paylasimlar?durum=belirsiz` | Yeniden gönder düğmesi **olmamalı**; üç sonuç metinde yazılı |
| 9 | Gelen Kutusu → Yorumlar → Takvim | `/admin/sosyal/gelen-kutusu` | Seçilen hesap ekranlar arasında korunur |
| 10 | İçerik Oluştur | `/admin/sosyal/olustur` | Son onay adımı duruyor |
| 11 | AI Yönetimi | `/admin/crawler`, `/admin/ai-instructions` | Bakım işlemi sayfanın sonunda, iki adımlı |
| 12 | Yayıncı ve İl Ağı | `/admin/publishers` | Aynı kabuk |
| 13 | Sistem | `/admin/settings` | Aynı kabuk |
| 14 | API Merkezi | `/admin/api-merkezi/genel-bakis` | «Anahtarsız 2» → 2 kayıt, «Sorunlu 2» → 2 kayıt; 12 bölüm açılır |
| 15 | Telefon | `/admin/menu` (dar pencere) | Yedi alan listelenir, yatay kayma yok |
| 16 | Tema ve arama | her ekran | Açık / koyu; ⌘K ile «gorev» |

Uydurma veride boş görünecekler: arşiv, finans ve hava kutuları, Gmail durumu.

## 4. Gerçek oturum gerektirenler — TEST EDİLMEDİ

Yerelde yapılamaz: üretim anahtarları bilerek kullanılmadı. Hepsi yalnız okuma ile yapılmalıdır.

| Kontrol | Gerekli yetki | Tıklanmayacaklar |
|---|---|---|
| Yedi alan ve göstergeler gerçek sayılarla | Yönetici | — |
| Haber düzenleme ve onay ekranının dolu hâli | Editör (`news:read`) | Kaydet, Onayla, Yayımla |
| Sosyal hesap listesi, takvim, gelen kutusu | Merkez yönetici | Paylaş, Yanıtla, Gizle, Yeniden bağla |
| Belirsiz yayın listesi | Merkez yönetici | **«Platformda doğrula»** — salt okur değildir, yerel kaydı değiştirir (bölüm 7) |
| API Merkezi sayıları | Süper yönetici | Sağlayıcı testi, anahtar işlemleri |
| İl / kategori kapsamlı editör ve öbür roller | O role ait hesap | Bütün yazma düğmeleri |

## 5. Üretim derlemesi

`1bea225` commit'inden çıkarılan temiz kopyada, kilit dosyasındaki paketlerle (Next 15.5.31) alındı.

| Kontrol | Sonuç |
|---|---|
| `next build` | **PASS** — çıkış 0, 450 sayfa, 120 yönetim rotası |
| Uydurma verinin derlemeye sızması | **PASS** — 0 dosya |
| Derlenen sürümün açılması (`next start`, 3457) | **PASS** — `/api/health` çalışıyor |
| 11 yönetim adresi | **PASS** — sunucu 200 döner; olmayan sayfa 404 |
| Oturumsuz yönetim adresi (`/admin/sosyal`, tarayıcı) | **PASS** — `/giris` sayfasına yönlenir |
| Oturumsuz 8 API isteği (belirsiz yayın doğrulama ve yeniden gönderme dahil) | **PASS** — 7'si 401; API Merkezi 404 (bu derlemede kapalı) |
| Yönetim ekranları, derlenen sürümde, oturumla | **TEST EDİLMEDİ** |
| Gerçek ortam değerleriyle ya da Coolify'da derleme | **TEST EDİLMEDİ** |

Derlenen sürüm sınamadan sonra kapatıldı. Açılan sayfa Cloudflare ziyaret ölçümüne istek göndermeyi denedi; tarayıcı engelledi. Geliştirme sunucusunda bu ölçüm hiç yüklenmez; inceleme için 3456 kullanılmalıdır.

## 6. Açık testler — eşit ortam karşılaştırması

Taban (`7cb8ea0`) ve ilk aday (`077006d`) iki temiz kopyaya çıkarıldı; ikisine de aynı kilit dosyasından aynı paketler kondu (Next 15.5.31). İkisi de aynı komutla, art arda denetlendi.

| | Taban | Aday |
|---|---|---|
| Tip hatası | 7 | 7 — birebir aynı |
| Geçen test | 6089 | 6201 |
| Düşen test | 55 | 54 |
| Ortak düşen | 53 | 53 |

- **Yalnız adayda düşen 1:** `ogStoryRender` kart çizimi, süre aşımı. Tek başına çalışınca iki kopyada da geçiyor.
- **Yalnız tabanda düşen 2:** `newsCardSuggest` — taban, kart görseli olarak `http://` adresini kabul ediyordu; aday düzeltti. `feedCardVideo` — zamana bağlı sayı karşılaştırması, kararsız.
- **Adaydan doğan düşüş: 0.** Önceki raporda yazan 53 sayısı da aynı listedir; fark `ogStoryRender` süre aşımıdır.
- `077006d` sonrasındaki kod değişikliği (ekran metni, yeni test, yerel uydurma veri) için ilgili testler ve tip denetimi yinelendi; tam test turu yinelenmedi.

| Sınıf | Adet | Ne demek |
|---|---|---|
| Kaynak metni arayan test | 28 | Dosyada belirli bir yazıyı arıyor; yazı sonradan değişmiş. Çoğu akış ve okuyucu ekranı. Ekranın bozuk olduğunu tek başına göstermez |
| Davranış / değer farkı | 17 | Kod beklenenden farklı sonuç veriyor. **İncelenmesi gereken grup** |
| Süre aşımı / istek bağlamı yok | 7 | Haber hattı ve akış servisi. **Doğrulandı:** yerelde Google kimliği olmadığı için ilk bağlantı ~30 sn bekliyor; süre sınırı uzatılınca dört P17 dosyası iki kopyada da 15 / 15 geçiyor |
| Ağır çizim, tam turda süre aşımı | 2 | `ogStoryRender`; tek başına geçiyor |

Davranış grubunda öncelik önerisi (hiçbiri bu görevde değişmedi, nedenleri araştırılmadı):

1. `urlMemory` TEST 7 — silinen haber yeni adresle yeniden Ham Haberler'e girebiliyor.
2. Okuyucu kapanışı, 7 test (3 dosya) — geri dönüş geçmişi beklenenden farklı.
3. `cityHostArticle` (2) — şehir sitesi haber sayfasının görüntüsü kayıtlı örnekle tutmuyor.
4. `wordAlign` — altyazı grubu: test «Bir iki / üç.», kod «Bir / iki üç.». Bölme kuralı 9 Aralık'ta (`41f843b`) bilerek değişmiş; test kurala göre güncellendi. **Kapandı.**
5. `feedSupplement`, `feedUx`, `articleSitemap.memo`, `aiPublish`, `p17_14a`, `phase4e` — ayar ya da eşik farkı.

**7 tip hatası** yalnız beş test dosyasında: `aiStudio/library` (3), `deployGateHotfix` (1), `deployGatePreview` (1), `feedPublicAuthor` (1), `factChecker` (1). Derlemeyi etkilemiyor.

## 7. «Platformda doğrula» — okuma ve yazma ayrı ayrı

Önceki belgelerdeki «yalnız okur» ifadesi eksikti. Platform için doğru, yerel kayıt için doğru değil. Ekran metni ve bu belge düzeltildi.

**Dış platform — yalnız okuma.** Meta'ya yalnız `GET` gider: hazırlanan videonun durumu ve hesabın son 25 gönderisi. Gönderim, silme ya da düzenleme yok.

**Yerel kayıt — sonuca göre yazma:**

| Sonuç | Yayın kaydı | Etkileşim kuyruğu | İşlem günlüğü | Sonra yeniden paylaşılabilir mi |
|---|---|---|---|---|
| Platformda bulundu | `succeeded` + gönderi kimliği | 1 satır | 1 satır | Hayır, kilitli |
| Yayınlanmadığı kanıtlandı | `failed` | — | 1 satır | **Evet, kilit açılır** |
| Kanıt yok | Değişmez | — | 1 satır | Hayır, kilitli |
| Yetkisiz, eski ya da geçersiz istek | Değişmez | — | — | Değişmez |

**Yetki.** Merkez yönetici ve aynı köken şart. Oturumsuz istek 401; kapsamlı editör, yetkisiz rol ve yabancı köken 403 alır; platforma istek gitmez, kayda yazılmaz.

**Tekrar güvenliği.** Kayıt, ekranda görülen deneme kimliğiyle eşleşmeli. İkinci istek 409 alır. Aynı anda gelen iki istekten yalnız biri kaydı kapatır.

Kanıt: `src/app/api/admin/social/publish-records/[id]/check/route.test.ts` — 10 test. Bellek içi veritabanı ve taklit platform yanıtıyla; gerçek hesapla sınanmadı.

**Bilinmesi gereken sınır.** «Yayınlanmadı» kanıtlanınca kilit açılır. Bu uç gönderim yapmaz; ama aynı haber, hesap ve biçim için **hâlâ sırada bekleyen** bir otomasyon ya da planlı iş varsa, o iş kendi zamanında paylaşabilir. Belirsiz kalmış işin kendisi yeniden sıraya girmez. Bu, adaydan önce de böyleydi.

## 8. Bilerek yapılmayanlar

- **Medya Stüdyosu'nun beş proje koleksiyonu birleştirilmedi.** Veri taşıması yapılmadı. Her açılışta yaklaşık 400 ek Firestore okuması getirecek ortak liste uygulanmadı.
- Yayın, push, veritabanı taşıması, bayrak değişikliği, gerçek paylaşım, ücretli çağrı ve finansal işlem yok. Yerel başlatma betiğindeki API Merkezi ayarı yalnız o yerel süreci etkiler.

## 9. Geri alma

Aday yalnız yerel daldadır; canlı dal `7cb8ea0` üzerinde durur ve etkilenmez.
