# NaHaber Yönetim Paneli — Nihai Rapor

**Tarih:** 24 Aralık 2026 · **Aday:** `8f8fc6b` · **Canlı:** `7cb8ea0` (değişmedi) · **Durum:** `READY FOR PRODUCT OWNER RELEASE AUTHORIZATION`

> **26 Aralık 2026 güncellemesi.** Bu belge `8f8fc6b` adayı için yazıldı; o aday 24 Aralık'ta canlıya alındı. Ardından `69f8011` (hesap ayarları kendi sekmesinde) ve `a136b06` (son dakika akışı) da canlıya çıktı ve yalnız okuyarak denetlendi.
> 26 Aralık'ta hazırlanan yeni aday yalnız yereldedir: «Yeni hesap ekle» ve Facebook sayfa seçimi «Hesaplarım» ekranında, tarayıcının «Geri» tuşunda kaydedilmemiş ayar sorusu, okunamayan taslak sayısının «0» gösterilmemesi. Yalnız site derlemesi ister. Geri alma: o an canlıda olan sürüm (hazırlanırken `d9187dc`).

Ekranlar tarayıcı otomasyonuyla ve uydurma (fikstür) veriyle incelendi. Bu **insan kabulü ya da gerçek oturum denemesi değildir.**

## 1. Neler tamamlandı?

Yedi alan tek yan menü, tek üst çubuk ve tek sekme satırında çalışıyor. 120 yönetim rotasının tamamı açılıyor.

| Alan | Sonuç | Açık kalan |
|---|---|---|
| Operasyon | Tamam (fikstür) | İl sayacı canlı veriyle doğrulanmadı |
| Haber Masası | Tamam (fikstür) | — |
| Medya Stüdyosu | Kısmi | Beş proje koleksiyonu ayrı; tek kayıt veri taşıması ister |
| Sosyal Medya | Kısmi | 10 eski ekran duruyor; ekip ataması ve «çözüldü» yeni veri alanı ister |
| AI Yönetimi | Tamam (fikstür) | Gerçek yapay zekâ ile denenmedi (ücretli) |
| Yayıncı ve İl Ağı | Tamam (fikstür) | — |
| Sistem ve API Merkezi | Tamam (fikstür) | Canlı sağlayıcı sayılarıyla denenmedi |

Bu turda eklenenler (`d200ebb` sonrası):

- **Bülten ve Skor videosu** müzik deposundaki müzikleri ve Instagram kapağını kullanabiliyor.
- **Haber listesi** kalınan sayfaya, **sosyal hesaplar** açılan satır sayısına döner. Projelerim, Şablonlar, Kaydedilen Reels ve Medya Kütüphanesi arama ve süzgeçleri korur.
- Yönetimdeki yaklaşık 45 **tarayıcı onay penceresi** ortak, klavyeyle kullanılabilir pencereye taşındı. Hiçbir onay kaldırılmadı.
- **Sosyal ekranlar 55, 100 ve 250 uydurma hesapla** 1440 ve 390 genişlikte denendi: süzme, arama, geri dönüş ve taşma.

## 2. Hangi gerçek sorunlar düzeltildi?

1. **Silinen haber geri gelebiliyordu** (`urlMemory` TEST 7). Editörün sildiği haber, aynı kaynaktan aynı RSS başlığıyla yeni adresle gelirse artık 20 saat boyunca eklenmez. Yalnız aynı kaynağa ve yalnız silinmiş habere bakar; benzer başlık engellenmez. Şema değişmedi.
2. **Okuma hatası «kayıt yok» ya da «0» görünüyordu** (20'den fazla ekran). Artık «—» ya da «okunamadı» yazar.
3. **Tek dokunuşla toplu yazan düğmeler** iki adımlı bakım bölümüne alındı.
4. **Algoritma ayarları okunmadan kaydedilebiliyordu**; varsayılanlar canlı ayarın üzerine yazılabilirdi.
5. **Hassas habere uygunsuz kart şablonu** sunucuda da engellenir (409).
6. **Beş düzenleyicide kaynak haber bağlantısı 404 veriyordu.**
7. **Aynı Reels kitaplığı iki farklı görünümde açılıyordu**; eski adres artık tek ekrana gider.
8. Koyu temada okunmayan alanlar, telefonda üst üste binen yazılar, ekran dışında kalan düğmeler.

## 3. Hangi işlevler hâlâ eksik?

| Eksik | Neden | Gereken |
|---|---|---|
| Beş proje türü için tek proje kaydı | Taşımadan ortak liste her açılışta yaklaşık 400 ek okuma ister | Veri taşıması onayı |
| Gelen kutusunda ekip ataması ve «çözüldü» | Bu bilgiyi tutacak alan yok | Yeni veri alanı onayı |
| 10 eski sosyal ekran | Yenisi hepsini karşılamıyor: hesap bağlama ve kaldırma, zorla yeniden paylaşım, onaylı yeniden gönderim, davet kabulü | Ayrı iş; ekranlar çalışıyor, silinmedi |

On ekranın tek tek nedeni: `src/lib/admin/socialLegacyMap.ts`.

**Denenmedi (NOT TESTED):** gerçek yönetici oturumu, süper yönetici dışındaki roller tarayıcıda, gerçek veri hacmi, gerçek platform çağrısı, ücretli ses / yapay zekâ / video üretimi. Güvenli bir deneme ortamı olmadığı için oturum güvenliği gevşetilmedi.

## 4. Son aday

`8f8fc6b`, dal `claude/nahaber-admin-ui-ux-8b7892`. Yalnız yerelde; push yok. Kendisinden sonraki commit'ler yalnız belgedir.

## 5. Test ve derleme

| Denetim | Canlı sürüm `7cb8ea0` | Aday |
|---|---|---|
| Test dosyası | 756 | 777 |
| Geçen / düşen / atlanan | 6090 / 54 / 47 | 6238 / 54 / 47; dört kararsız test tek başına yinelenince 6242 / 50 / 47 |
| Adayın bozduğu test | — | **0** |
| Tip hatası | 7 | 7 (aynıları; test dosyalarında) |
| Üretim derlemesi | — | Geçti (çıkış 0). Derlenen sürüm başlatıldı: girişsiz `/admin` giriş sayfasına gider, denenen 14 yönetim ucu 401 / 403 döner |
| Güvenlik, yetki, kapsam | — | 741 / 741 |
| P17 | — | 129 / 130; düşen `p17_14a` (Evrensel) canlıda da düşüyor |
| Tarayıcıda uçtan uca | — | 28 / 28 senaryo (fikstür verisi) |

**Değiştirilen P18 testi:** ilk tam turda gerçek bir fark çıktı. P18 yayın testi kaynak kodda `window.confirm` arıyordu, onay ise ortak pencereye taşınmıştı. Ürün kuralı değişmedi: insan onayı olmadan yayın isteği gitmez. Yeni test daha sıkıdır; onayın beklenmesini ve «hayır»da isteğin gitmemesini sırayla denetler. Onay adımı silinince düştüğü denendi.

### Düşen testlerin ayrımı

| Tür | Testler |
|---|---|
| **Kararsız** (tam turda süre aşımı, tek başına 30 / 30) | `topicFacts`, `cityLandingCanonical.seo1b`, `ogStoryRender`, `generatePreviews` |
| **Eski beklenti** — kaynak kodda artık olmayan metni arıyor | P18 akış testlerinin çoğu, `costFreeze`, `reels12`, `videoEditor.ssr` |
| **Ortam** — yerelde Google kimliği ya da istek ortamı yok | P17 hattı (süre uzatılınca geçer), `funnelDiagnostic`, `editorialHumanReviewGate` |
| **Eski görüntü ya da zamanlama beklentisi** | `cityHostArticle`, `phase4e`, `articleSitemap.memo`, `p17_14a` |

Kararsız dördü dışındaki düşüşlerin hepsi canlı sürümde de düşüyor; geçsin diye değiştirilmedi.

Tabanda düşüp adayda geçenler: `urlMemory` TEST 7 (kod düzeltildi), `newsCardSuggest` (kod düzeltildi), `wordAlign`.

**`wordAlign` için ayrım:** *uygulama davranışı* bu görevde değişmedi; altyazı bölme kuralı 9 Aralık'ta (`41f843b`) bilerek değişmişti. *Test beklentisi* o kurala göre güncellendi ve zamanlama denetimleri eklendi.

## 6. Ekran taraması

192 adres altı genişlikte (1920, 1440, 1280, 768, 390, 375) son kodla baştan tarandı. Karşı tema ayrıca tarandı: 1440 koyu, 390 açık.

| Bulgu (adres sayısı) | Önce, 1440 + 390 | Sonra, 1440 + 390 | Sonra, altı genişlik | Sonra, karşı tema |
|---|---|---|---|---|
| Ölçüm sayısı | 384 | 384 | 1152 | 384 |
| Açılmayan ekran | 0 | 0 | 0 | 0 |
| Yatay taşma | 0 | 0 | 0 | 0 |
| Kesilen düğme ya da metin | 4 | 0 | 0 | 0 |
| Üst üste binen yazı | 8 | 0 | 0 | 0 |
| Okunmayacak kadar soluk yazı | 7 | 0 | 0 | 0 |
| Koyu temada açık kalan alan | 4 | 0 | 0 | 0 |
| «undefined», «NaN» gibi bozuk metin | 0 | 0 | 0 | 0 |

İlk turda ölçümlerin bir bölümü geçersizdi: yerel geliştirme sunucusu yavaşlayınca 108 ölçüm grubunda sayfa açılmamış ya da görüntü yüklenirken alınmıştı. Bunlar sayılmadı; sayfa tam dolana kadar beklenerek yeniden ölçüldü. Tablo yalnız tam yüklenmiş ölçümleri içerir.

**Ekran okuyucu adı olmayan düğme ve bağlantı:** canlıda 6 tür, adayda 0. (Betiğin gösterdiği iki küçük resim öğesi bilerek ekran okuyucudan ve klavye sırasından gizlidir; yanındaki başlık aynı yere gider.)

Ölçülen haller: dolu liste, uzun metin, okuma hatası (yanıtı olmayan uçlar bilerek 503 döner) ve kalabalık hesap. Yavaş ağ: altı alana menüden geçiş (600 ms gecikme) 6 / 6; menü yerinde kaldı, boş ekran olmadı, içerik 4–7 saniyede doldu. Bu geliştirme sunucusunun süresidir, canlı hız ölçümü değildir.

## 7. Canlıya geçiş engeli var mı?

Aday tarafında bilinen bir teknik engel yok. Kalan tek adım ürün sahibinin yayın onayıdır. Gerçek yönetici oturumu denenmediği için yayından hemen sonra yalnız okuyarak denetim gerekir. Yayın sırası ve riskler: [`ADMIN_RELEASE_GATE.md`](ADMIN_RELEASE_GATE.md).

- `reel-worker` push ile derlenmez, elle derlenmelidir.
- `crawler-tick` de elle derlenmelidir: 24 Aralık'taki push onu derlemedi.
- Ana çalışma kopyasında bu göreve ait olmayan, commit edilmemiş değişiklikler var; dokunulmadı.

## 8. Finansal fark

**0.** Ücretli yapay zekâ, ses ya da video çağrısı, yeni servis ve finansal kayıt yok. Şema, taşıma, bayrak, ortam değişkeni ve bağımlılık dosyaları değişmedi. Gerçek paylaşım, yorum, mesaj ya da hesap işlemi yapılmadı.

## 9. Geri alma

Site için Coolify'da `7cb8ea0` yeniden yayınlanır. `reel-worker` ve `crawler-tick` bu adaydan önce `89114f0` sürümündeydi; geri alma onlarda bu sürümedir. Veri geri alması gerekmez.

## 10. Kanıtlar

`kanit/2026-12-23/` klasörü (depoya girmez) ve `ADMIN_FINAL_EVIDENCE.zip`.

| Dosya | İçerik | Kaynak commit |
|---|---|---|
| `onceki-sonraki.pdf` | 192 ekranın önce / sonra karşılaştırması | önce `7cb8ea0`, sonra `8f8fc6b` |
| `ADMIN_BEFORE_AFTER.html` | Aynı karşılaştırma, aranabilir; görüntüleri zip içindedir | aynı |
| `video/masaustu.mp4`, `video/telefon.mp4` | Kullanım kayıtları | `8f8fc6b` |
| `video/butun-ekranlar-once-sonra.mp4` | Bütün ekranlar yan yana | önce `7cb8ea0`, sonra `8f8fc6b` |
| `tarama/`, `test/`, `betik/` | Ham ölçümler, test çıktıları, betikler | dosya adında |

Görsel kabul: [`ADMIN_VISUAL_ACCEPTANCE.md`](ADMIN_VISUAL_ACCEPTANCE.md) · İş akışları: [`ADMIN_WORKFLOW_MAP.md`](ADMIN_WORKFLOW_MAP.md)
