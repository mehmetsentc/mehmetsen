# Gerçek OAuth Testleri — Faz 04B

**Durum: NOT TESTED (üç platform).** Engel: onaylı test hesabı yok, inceleyici erişimi canlıda değil. Taklit platform sonuçları gerçek sayılmaz. Mevcut 65 hesapla deneme yapılmadı.

## Gerekli test hesapları (proje sahibi açar)

| | Facebook Sayfası | Instagram | Threads |
|---|---|---|---|
| Tür | Yeni, sıradan Sayfa | Profesyonel (İşletme ya da İçerik Üretici) | Herkese açık profil |
| Öneri ad | "NaHaber Social Studio Test" | Aynı | Aynı (Instagram hesabından açılır) |
| Kim yönetir | Proje sahibinin kendi Facebook hesabı | Proje sahibi | Proje sahibi |
| Meta uygulama rolü | Gerekmez; yönetici zaten rol sahibi | Instagram Tester daveti + kabul | Threads Tester daveti + kabul |
| İzinler | pages_show_list, pages_read_engagement, pages_manage_posts | instagram_business_basic, instagram_business_content_publish | threads_basic, threads_content_publish |
| Görünürlük | Herkese açık, takipçisiz | Herkese açık, takipçisiz | Herkese açık, takipçisiz |
| Alan | Yalnız inceleme alanı | Aynı | Aynı |
| Gönderi | Metin, tek görsel | JPEG | Metin, tek görsel |

Kurallar: sahte kişi profili açılmaz. Sayfa ve profil adında "Test" geçer. Müşteri ya da haber hesabı kullanılmaz. Facebook'ta test kullanıcısı oluşturma belgede geçici olarak kapalı; gerçek kişi üzerinden Sayfa bu engele takılmaz. Instagram ve Threads için Meta'nın test kullanıcısı sistemi belgelerde bulunamadı.

Not: mevcut FB Login yapılandırması `business_management` iznini de istiyor. Yedi iznin içinde değil; başvuru kaydında görünmemesi için yapılandırmadan çıkarılıp çıkarılmayacağı testte değerlendirilecek (ayar değişikliği, onay ister).

## Denenecekler

| Adım | Facebook | Instagram | Threads |
|---|---|---|---|
| Resmî giriş ekranı | Login for Business, yapılandırma kimliğiyle | Instagram Login (bugünkü yol) | Threads OAuth |
| Verilen izinlerin platformdan okunması | ✔ | ✔ | ✔ |
| Hesap keşfi ve seçimi | Sayfa listesi | Hesap türü profesyonel mi | Profil |
| Anahtar şifreli kayıt, alan sahipliği | ✔ | ✔ | ✔ |
| Anahtar sağlığı | ✔ | ✔ | ✔ |
| Listede olmayan hesabın reddi | ✔ | ✔ | ✔ |

## Instagram Unified Login

Panel hem "Unified login" hem "Instagram login" kurulumunu gösteriyor. Mevcut 60 hesabın yolu değiştirilmedi, toplu yeniden yetkilendirme yok. Yedi izin bugünkü Instagram login yoluna ait. Ayrıntı: [INSTAGRAM_UNIFIED_LOGIN_PLAN](INSTAGRAM_UNIFIED_LOGIN_PLAN.md).
