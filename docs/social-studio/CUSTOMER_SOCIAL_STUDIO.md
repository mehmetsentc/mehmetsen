# Müşteri Social Studio — Faz 03

Adres: `/social-studio`. CMS'ten bağımsız kabuk; aynı NaHaber girişi, aynı depo, aynı sosyal servisler. **Canlıda kapalı** (`SOCIAL_WORKSPACES_ENABLED` yok → sayfalar 404, oturumlu API 404).

## Akış

Giriş → yetkili alanların listesi → alan seçimi (tek alan varsa doğrudan) → Genel Bakış → Hesap Merkezi → platformun resmî girişi → hesap seçimi → yetenekler → role göre modüller.

## Menü

| Bölüm | Durum | Görünmesi için izin |
|---|---|---|
| Genel Bakış | Çalışıyor | `workspace:view` |
| Hesap Merkezi | Çalışıyor | `accounts:view` |
| İçerik Oluştur | Çalışıyor (taslak) | `content:draft` |
| Yayın Takvimi | "Yakında" (Faz 12) | `content:schedule` / `content:publish` |
| Yayın Kuyruğu | Çalışıyor (onay + deneme) | `workspace:view` |
| Gelen Kutusu | "Yakında" (Faz 13) | `inbox:read` |
| Etkileşim Merkezi | "Yakında" (Faz 14) | `comments:read` |
| Analiz ve Raporlar | "Yakında" (Faz 15) | `analytics:view` |
| Kreatif Stüdyo | Yalnız özel medya deposu | `media:view` |
| Markalar | Çalışıyor | `brands:view` |
| Ekip ve Yetkiler | Çalışıyor | `members:view` |
| Ayarlar | Çalışıyor | `workspace:settings` / `workspace:manage` / `audit:view` |

Haber yönetimi, il ajanları, CMS ayarları, sırlar ve süper admin ekranları yoktur.

## Sınır: müşteri içeriği platforma yayınlanmaz

Müşteri içeriği hazırlanır, onaylanır ve **test alanlarında** denenir. Deneme, hedefleri ve kuralları denetler; platforma istek göndermez ve "platforma gönderilmedi" yazar. Gerçek yayın Faz 11'de mevcut yayın motoruna bağlanacak. App Review ekran kaydı bu yüzden henüz yapılamaz.

## Giriş düzeltmesi

Giriş sonrası `?next=` adresi kayboluyor ve kullanıcı ana sayfaya düşüyordu: iki yönlendirici aynı kaydı ayrı ayrı tüketiyordu. Düzeltildi; tüm site girişleri için geçerli. Aynı yardımcıda `/\\site.com` biçimli dış yönlendirme de kapatıldı.

Ekran görüntüleri: [evidence/phase-03](evidence/phase-03).
