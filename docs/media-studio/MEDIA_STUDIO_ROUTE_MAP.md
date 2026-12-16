# Medya Stüdyosu — route haritası ve bilgi mimarisi (Görev D)

## Bugünkü gezinme katmanları

1. Kenar çubuğu, Medya Merkezi grubu: Medya Merkezi, Görev Merkezi, Seslendirme Stüdyosu, Reklam Banner Alanları
2. Bölüm sekmeleri (7): Video Üret, Hızlı Reels, Kart/Post, Video Kütüphanesi, Linkten İçe Aktar, Seslendirme Stüdyosu, AI Stüdyo
3. Video Üret iç sekmeleri (4): Ana sayfa, Projeler, Şablonlar, Hızlı Reels
4. Ana sayfa: 10 araç kartı, 5 özel stüdyo, "Eski araçlar"
5. Hızlı Reels'in kendi 6 sekmesi; Linkten İçe Aktar'ın kendi 5 sekmesi

Hızlı Reels'e üç ayrı yerden girilir. Kod kaynakları: `CMSSidebar.tsx`, `AdminSectionTabs.tsx`, `KurguHome.tsx`, `src/media-studio/nav.ts`.

## Bugünkü adreslerin hedefi

| Bugünkü adres | Hedef bölüm | Karar |
|---|---|---|
| `/admin/video` | Genel Bakış | Kanonik giriş olarak kalır |
| `/admin/video?sekme=projeler` | Projelerim | EXTEND: bütün proje türleri |
| `/admin/video?sekme=sablonlar` | Şablonlar | REUSE |
| `/admin/video?sekme=reels` | Reels / Shorts | `/admin/media-studio/reels` ile aynı ekran; adres çalışmaya devam eder |
| `/admin/video?e=` | Profesyonel kurgu | EXTEND |
| `/admin/video?start=news`, `text`, `digest`, `skor` | + Yeni İçerik adımları | REUSE |
| `/admin/video?start=cut`, `upload`, `?eski=1` | Menüden kalkar | Adres çalışır; kullanım ölçülür, sonra yönlendirilir |
| `?news`, `?p`, `?editNewsVideo`, `?olustur=cihaz` | Derin bağlantılar | Korunur; `olustur=cihaz` medya seçilmeden kayıt açmaz |
| `/admin/media-studio/reels` | Reels / Shorts | Kanonik. `/admin/social/reels` zaten buraya çıkar |
| `/admin/media-studio/reels/ayarlar` | AI Araçları → Ses; varsayılanlar → Marka Merkezi | Adres korunur |
| `/admin/videos`, `/admin/videos/queue` | Medya Kütüphanesi | Kanonik kütüphane |
| `/admin/media-studio`, `jobs`, `library`, `failed`, `settings`, `workspaces/[id]` | Medya Kütüphanesi → Linkten ekle | Ekleme penceresine dönüşür; adresler çalışır |
| `/admin/kart-studyosu` | Görsel / Post | Kanonik |
| `/admin/social/gorsel` | Görsel / Post | Aynı API; temaları kanonik ekrana taşınır |
| `/admin/ai-studyo` | AI Araçları | Üretici görünümü |
| (yeni) AI yönetimi | Ayarlar → AI ve GPU | GPU kumandası buraya taşınır |
| `/admin/karakter-studyosu` | AI Araçları → Karakterler | REUSE |
| `/admin/liste-studyosu`, `teknoloji-`, `etkinlik-`, `reklam-studyosu` | + Yeni İçerik türleri | Adresler ve marka kuralları korunur |
| `/admin/gorev-merkezi` | Üretim Merkezi | EXTEND |
| `/admin/planlananlar`, `/admin/social/calendar` | Yayın Takvimi | Zaten aynı bileşen |
| `/admin/ai/video` | AI Araçları → Metin yardımı | Yalnız metin yazdığı adında belli olmalı |

## Önerilen ana bölümler

Sekiz bölüm uygundur, ama hepsi aynı düzeyde olmamalı:

- **Üretim:** Genel Bakış, Projelerim, Medya Kütüphanesi, Şablonlar, AI Araçları
- **Yönetim:** Marka Merkezi, Üretim Merkezi, Yayın Takvimi

Yayın Takvimi ikinci bir takvim değil, mevcut `/admin/planlananlar` ekranına bağlantıdır.

## "+ Yeni İçerik" türleri

| Tür | Açtığı mevcut sistem |
|---|---|
| Haber videosu | Haberlerden video (`storyProjects`) |
| Reels / Shorts | Hızlı Reels |
| Profesyonel kurgu | Kurgu |
| Günün bülteni | Bülten |
| AI video | AI Stüdyo video ve film |
| AI sunucu | AI Stüdyo avatar, spikerli haber |
| Görsel / Post | Kart Stüdyosu |
| Ses ve müzik | Seslendirme, müzik deposu, AI müzik |
| Belgesel | Metinden video, "Belgesel" tarzı |
| Spor | Skor videosu |
| Etkinlik, Teknoloji, Liste, Reklam | İlgili stüdyolar |

14 tür düz liste olmamalı: ilk adımda 4 sık kullanılan tür ve "Tümü", ikinci adımda kaynak seçimi. Kayıt ancak kaynak seçilince yazılır.

## Dokunulmayacak adresler

`/social-studio/**`, `/api/social-studio/**`, OAuth dönüşleri, Meta webhook ve uyum adresleri, yasal sayfalar. Meta App Review sürüyor; inceleyici adımları bu adreslere ve ekrandaki Türkçe adlara bağlıdır.
