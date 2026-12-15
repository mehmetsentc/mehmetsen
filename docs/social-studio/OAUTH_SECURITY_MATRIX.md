# OAuth güvenlik matrisi — Faz 03

| # | Tehdit | Kontrol | Kanıt |
|---|---|---|---|
| 1 | CSRF / sahte dönüş | 32 bayt `state` (yalnız hash saklanır) + `__Host-` HttpOnly bağlama çerezi | studio.test, secretsAndState.test |
| 2 | Tekrar kullanım | Tek kullanımlık, transaction; 10 dk süre | studio.test |
| 3 | Kod yakalama | Google'da PKCE (S256); doğrulayıcı şifreli kayıtta, tüketilince silinir | studio.test |
| 4 | Uygulama karışması | `state` uygulama kimliğini taşır; dönüşte farklıysa `app_mismatch` | studio.test |
| 5 | Dönüş adresi oynaması | Sabit callback + sabit panel listesi | studio.test |
| 6 | Alan oynaması | Alan `state` kaydından; istemci gövdesi yok sayılır | studio.test, E2E 6, 10 |
| 7 | Dönüşte yetki kaybı | Üyelik ve `accounts:connect` dönüşte ve kayıt transaction'ında yeniden okunur | studio.test, E2E 9 |
| 8 | Platform isteği sürerken üyelik kaldırma | Kayıt transaction'ı reddeder | studio.test |
| 9 | Askıya alınmış / süresi dolmuş alan | Dönüşte reddedilir | studio.test |
| 10 | Hesap kaçırma | `owned_elsewhere`; taşınmaz | studio.test, E2E 8 |
| 11 | Sayfa seçim oturumunun çalınması | Kullanıcı + alan + çerez bağlı, 10 dk, tek kullanım | studio.test |
| 12 | Eksik izin | Verilen izinler platformdan okunur; eksikse yetenek kapanır | mevcut testler |
| 13 | Anahtar sızıntısı | AES-256-GCM; yanıt, adres, depo, günlük ve denetim taranır | E2E 19 |

## PKCE neden yalnız Google'da

Meta'nın Facebook, Instagram ve Threads sunucu akışlarında PKCE desteği resmî belgede doğrulanmadı; desteklendiği kanıtlanmadan gönderilmez. TikTok web akışında mevcut uygulama değiştirilmedi.

## Bilinen sınır

`state` 10 dakika geçerlidir. Aynı tarayıcıda bu sürede başka bir NaHaber kullanıcısına geçilirse bağlantı, akışı **başlatan** kullanıcı ve alana yazılır. CMS oturumu varsa eşleşmesi zorunludur; müşteride sunucu oturum çerezi yoktur.
