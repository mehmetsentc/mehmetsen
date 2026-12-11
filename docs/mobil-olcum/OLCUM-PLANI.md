# Mobil ölçüm planı — yakınlaşma, navbar boşluğu, tema (6 Ara 2026)

Amaç: Canlı sitede (`c36397a`) gerçek cihazda üç açık sorunu **ölçerek** ayırmak.
Kod değişikliği yok, deploy yok. Ölçüm aracı hiçbir yere veri göndermez.

## Ne ölçülüyor, neyi ayırıyor

| Soru | Ölçüm | Yorum |
|---|---|---|
| Odaklanınca sayfa büyüyor mu? | `vv=` ilk değer (visualViewport.scale) | `focus+700` satırında > 1.000 ise **yakınlaşma** var |
| Klavye kapanınca büyüme kalıyor mu? | `blur+900` satırında `vv` scale | > 1.000 ise **geri dönmüyor** (IosFocusZoomGuard çalışmıyor) |
| Sağ taraf kesilmesi yakınlaşma mı, taşma mı? | `cw/sw=`, `taşan=`, `scrollX=` | scale 1.000 iken `sw > cw` ise **taşma**; `taşan=` taşan öğeyi adlandırır |
| Guard devreye giriyor mu? | `vp=` | odakta `maximum-scale=1`, sonra tekrar `5` olmalı |
| Alan 16px mi? | `font=` | 16px altı alan yakınlaşma sebebi olabilir |
| Header/hikâye boşluğu | `hdr=` alt kenarı ile `first=` üst kenarı | ilk açılış ile Feed V2'den dönüş (`route`) satırları karşılaştırılır |
| Navbar konumu | `nav=` | ilk açılış ve dönüşte aynı olmalı |
| Tema tutarlılığı | `tema=tercih/uygulanan/os`, `bodybg=`, `navbg=` | tercih light iken Feed V2'de `dark` görünüyorsa hata |

## Hazırlık (bir kez)

1. Safari'de herhangi bir sayfayı yer imlerine ekle, adını **NH ölçüm** yap.
2. Yer imini düzenle; URL alanına `olcum-yer-imi.txt` içindeki tek satırın tamamını yapıştır (`javascript:` ile başlar).
3. Aynısını iOS Chrome / Android Chrome için de yap (Chrome'da yer imi, adres çubuğuna "NH ölçüm" yazıp öneriden seçilerek çalıştırılır).

Kutu ekranın üstünde yeşil yazıyla çıkar; ilk satırda `sha=c36397a` görünmeli. Görünmüyorsa canlı sürüm değişmiş demektir, not et.

## Senaryolar (her tarayıcıda)

Her senaryodan önce sayfayı yenile ve yer imine yeniden dokun.

- **A — Arama yakınlaşması:** Ana sayfa → yer imi → arama alanına dokun → birkaç harf yaz → klavyeyi "Bitti/aşağı ok" ile kapat. 3 kez tekrarla.
- **B — Alandan alana geçiş:** Birden fazla alanı olan bir form (ör. giriş sayfası) → bir alana dokun → klavye açıkken diğer alana geç → klavyeyi kapat.
- **C — Navbar/boşluk:** Ana sayfayı ilk kez aç → yer imi (start satırı) → alt menüden Feed V2'ye git (`route` satırı) → ana sayfaya geri dön (`route` satırı).
- **D — Tema:** Ayarlardan tema **Açık** seç → ana sayfa → yer imi → Feed V2'ye git. Sonra **Sistem** seçip telefonu koyu moda alarak tekrarla.

Her senaryo sonunda **Kopyala**ya bas ve satırları bana yapıştır. Ayrıca kesilme/boşluk anında bir ekran görüntüsü çok yardımcı olur.

## Cihaz bilgisi (her ölçümle yaz)

- Cihaz modeli ve iOS/Android sürümü (`ua=` satırı da verir)
- Tarayıcı: Safari / iOS Chrome / Android Chrome / ana ekran uygulaması (PWA)
- Ayarlar → Erişilebilirlik → Ekran ve Metin Boyutu'nda büyük metin açık mı, Safari sayfa yakınlaştırması %100 mü

Not: Ana ekran uygulamasında (PWA) yer imi çalışmaz; PWA ölçümü gerekirse Mac'te Safari Web Denetçisi ile yapılır (iPhone: Ayarlar → Safari → Gelişmiş → Web Denetçisi).

## Veri ve maliyet notu

- Araç veri göndermez; yalnız `/api/health` okur.
- Siteyi gezmek gerçek analytics'e (GA, Cloudflare Web Analytics) birkaç sayfa görüntülemesi ekler. Etkileşim verisini kirletmemek için: **haber detayına girme, beğeni/yorum/takip yapma, Feed V2'de uzun kaydırma yapma.** Telemetriyi kapatan bir anahtar kodda bulunmadı.

## Sonuçtan sonra

Ölçümler gelince sorunu tek cümleyle sınıflandırırım (yakınlaşma / taşma / tema / yerleşim) ve en küçük düzeltmeyi lokalde öneririm. Deploy ancak senin onayınla.
