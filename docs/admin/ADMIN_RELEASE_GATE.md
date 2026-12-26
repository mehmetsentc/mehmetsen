# NaHaber Yönetim Paneli — Yayın Kapısı

**Aday:** `8f8fc6b` · **Dal:** `claude/nahaber-admin-ui-ux-8b7892` (yalnız yerel, push yok) · **Canlı:** `7cb8ea0`

**Durum: `READY FOR PRODUCT OWNER RELEASE AUTHORIZATION`**

> **26 Aralık 2026 güncellemesi.** Bu belge `8f8fc6b` adayı için yazıldı; o aday 24 Aralık'ta canlıya alındı. Ardından `69f8011` (hesap ayarları kendi sekmesinde) ve `a136b06` (son dakika akışı) da canlıya çıktı ve yalnız okuyarak denetlendi.
> 26 Aralık'ta hazırlanan yeni aday yalnız yereldedir: «Yeni hesap ekle» ve Facebook sayfa seçimi «Hesaplarım» ekranında, tarayıcının «Geri» tuşunda kaydedilmemiş ayar sorusu, okunamayan taslak sayısının «0» gösterilmemesi. Yalnız site derlemesi ister. Geri alma: o an canlıda olan sürüm (hazırlanırken `d9187dc`).

Bu belge yayın onayı değildir. GO kararı ürün sahibinindir.

## Kapı maddeleri

| Madde | Sonuç | Kanıt |
|---|---|---|
| Tam test takımı | PASS — 777 dosya; adayın bozduğu test 0. Kalan 50 düşüş canlı sürümde de var, 4 kararsız test tek başına geçti | `kanit/2026-12-23/test/` |
| Tip denetimi | PASS — 7 hata, canlıdakiyle aynı (hepsi test dosyalarında) | `tsc-aday5.txt` |
| Üretim derlemesi ve derlenen sürümün çalışması | PASS — bu makinede, sahte ortam değerleriyle; sunucuda (Coolify) denenmedi | `build-aday5.txt`, `kapi-aday5.txt` |
| Yetki, rol, il ve kategori kapsamı testleri | PASS — 741 / 741 | `guvenlik-aday5.txt` |
| P17 regresyonu | PASS — 129 / 130; düşen `p17_14a` canlıda da düşüyor | `p17-aday5.txt` |
| Sosyal yeniden gönderim güvenliği | PASS — 46 / 46; belirsiz elle yayından sonra bekleyen otomasyon ikinci kez göndermez | `src/lib/social/automation/automation.e2e.test.ts` |
| Tarayıcıda uçtan uca denemeler | PASS — 28 / 28 senaryo, yavaş ağ 6 / 6 (fikstür verisi) | `test/uctan-uca-aday5.txt` |
| Ekran taraması | PASS — 192 adres, altı genişlik (1152 ölçüm) ve karşı tema (384 ölçüm): altı görsel kusur ölçütünün hepsi 0 | `tarama/` |
| Gerçek yönetici oturumu | **NOT TESTED** — güvenli bir deneme ortamı yok; fikstür bunun yerine geçmez | — |
| Süper yönetici dışındaki roller tarayıcıda | **NOT TESTED** (birim testte var) | — |
| Canlı platform çağrısı, ücretli ses / yapay zekâ / video | **NOT TESTED** (bu görevde yasak) | — |
| İnsan kabulü | Ürün sahibinde | — |

## Yayın sırası

1. Ürün sahibinin açık onayı.
2. Canlı dalın hâlâ `7cb8ea0` olduğu denetlenir. İlerlediyse aday üstüne alınır, testler yinelenir.
3. Aday canlı dala tek push ile gider; Coolify siteyi derler. Silinen haber düzeltmesi Railway'deki `crawler-tick` servisinde çalışır; 24 Aralık'taki push onu derlemedi, elle derlenir.
4. **`reel-worker` push ile derlenmez, elle derlenir.** Derlenmezse Bülten ve Skor'da seçilen müzik deposu şarkısı yerine sessizce hazır «Modern» müzik kullanılır; başka bir akış bozulmaz.
5. `/api/health` sürümü ve yedi alan, gerçek oturumda yalnız okuyarak denetlenir.

Veritabanı taşıması, ortam değişkeni, özellik bayrağı ya da yeni paket gerekmez.

## Geri alma

- Coolify'da `7cb8ea0` yeniden yayınlanır ya da birleştirme geri alınıp canlı dala gönderilir. `reel-worker` ve `crawler-tick` önceki sürümleri olan `89114f0`'a döndürülür.
- Veri geri alması gerekmez. Silinen haber düzeltmesi mevcut JSON alanına iki değer yazar; eski sürüm bunları yok sayar.

## Bilinen riskler

| Risk | Etki | Önlem |
|---|---|---|
| Ana çalışma kopyasında bu göreve ait olmayan, commit edilmemiş değişiklikler var (`src/app/admin/layout.tsx` ve haber toplama deposu dosyaları) | O iş birleştirilirken çakışabilir | Dokunulmadı; o işin sahibi canlı sürüm üstüne almalı |
| Kart metni yarım cümle kesmez | Bazı kartlar daha kısa olur | İlk gün birkaç karta bakılır |
| Silinen haber engeli 20 saat ve yalnız aynı kaynak içindir | Aynı RSS başlığını kullanan gerçekten yeni bir haber, silmeden sonraki 20 saatte eklenmeyebilir | Pencere bilerek dar; başlık benzerliği kullanılmaz, başka kaynaklar etkilenmez |
| Tam yenilemede açık temada kısa koyu iskelet | Görsel | Site geneli davranış, canlıda da var |
