# App Review Ekran Kaydı Planı — Faz 04B

> Facebook metinlerinin güncel hali: [META_APP_REVIEW_SUBMISSION_FB](META_APP_REVIEW_SUBMISSION_FB.md) (Faz 04B.3).

**Kayıt yok.** Yalnız gerçek testler başarılı olunca çekilir; taklit ekran kullanılmaz.

Kurallar ([Meta kılavuzu](https://developers.facebook.com/docs/app-review/submission-guide)): 1080p ya da üstü, ses yok, fare ile kullanım, her iznin verildiği an görünür. Arayüz Türkçe olduğu için **İngilizce altyazı** zorunlu.

Görünmemesi gerekenler: şifre, kod, anahtar, çerez, geliştirici araçları, özel mesaj, başka sekme, gerçek kişi bilgisi. Şifre yazılırken kayıt kesilir.

## Ortak adımlar

| # | Ekran | İngilizce altyazı |
|---|---|---|
| 1 | Giriş sayfası | The user signs in to NaHaber Social Studio. |
| 2 | Çalışma alanı | This workspace contains only test accounts. |
| 3 | Hesap Merkezi | "Hesap Merkezi" = Account Center. |
| 4 | "Hesap bağla" → platform | The user starts the official Meta login. |
| 5 | Meta izin ekranı | The user reviews and grants the requested permissions. |
| 6 | Bağlanan hesap | The connected account, its status and granted permissions. |
| 7 | İçerik Oluştur | The user writes a post and selects an image and the account. |
| 8 | Yayın Kuyruğu → "Şimdi yayınla" | The user confirms publishing. |
| 9 | Sonuç satırı | NaHaber reads the post back and shows that it is live. |
| 10 | "Gönderiyi aç" | The same post on the platform. |

## Platform farkları

| Kayıt | Kapsadığı izinler | Ek adım |
|---|---|---|
| Facebook | pages_show_list, pages_read_engagement, pages_manage_posts | 5'ten sonra Sayfa seçimi; 7–10 önce metin, sonra görsel |
| Instagram | instagram_business_basic, instagram_business_content_publish | 6'da kullanıcı adı ve hesap kimliği |
| Threads | threads_basic, threads_content_publish | 10'da gönderi Threads uygulamasında |

Facebook kaydında düzenleme ve silme istenip istenmediği başvurudan önce teyit edilecek (K71).
