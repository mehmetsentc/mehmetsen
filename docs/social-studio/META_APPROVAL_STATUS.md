# Meta Onay Durumu

> 14 Ara 2026, Meta Developer Dashboard ve Business Settings salt okunur incelendi. Hiçbir ayar değiştirilmedi, başvuru gönderilmedi.

## Uygulamalar

| Uygulama | App ID | Mode | Business | Not |
|---|---|---|---|---|
| **NaHaber** (ana) | 1854667422370044 | **Live** | Nahaber.com | Business tipi, "Facebook Login for Business" |
| AIpostBee | 1709626250252440 | In development | Nahaber.com | Kullanımı belirsiz |
| Onyeditivi | 1592166035803644 | In development | Onyedi Tivi | Eski BYO Facebook akışıyla ilişkili olabilir (doğrulanmadı) |

NaHaber uygulamasındaki kullanım durumları: Threads API, Instagram (mesaj ve içerik), Pages (her şey), Messenger.

## Ayrı ayrı durumlar (birbirine karıştırılmamalı)

| Süreç | Durum | Kanıt |
|---|---|---|
| Business Verification | ✅ **Doğrulandı** — KSD Organizasyon San. ve Tic. Ltd. Şti., ilk doğrulama 12 Kas 2026 | Business Settings › Güvenlik Merkezi |
| App Mode | ✅ Live | My Apps listesi |
| App Review / Advanced Access | ❌ **Yok** — izinlerin tamamı "Ready for testing" | Use case › Permissions and features |
| Tech Provider | ❌ **Değil** — panoda "Teknoloji Sağlayıcısı olun" çağrısı duruyor | App Dashboard |
| Access Verification | Doğrulanmadı (Tech Provider adımına bağlı) | — |
| Data Use Checkup, Privacy Policy, Data Deletion URL | **Bu fazda incelenmedi** | — |
| OAuth Redirect URI listesi | **Bu fazda incelenmedi** (Faz 04) | — |
| WhatsApp Embedded Signup | Kullanım durumu yok | — |
| Gerekli işlemler | 0 | Pano |
| Uygulama hız sınırı kullanımı | %0 | Pano |

## Instagram kullanım durumu — izinler (Standard Access, "Ready for testing")

Son 30 gün çağrı sayıları panelden: `instagram_business_basic` ~121,6 bin, `instagram_business_content_publish` ~77 bin, `pages_read_engagement` 86, `pages_show_list` 86, `business_management` 5; `instagram_business_manage_comments`, `instagram_business_manage_messages`, `instagram_business_manage_insights`, `instagram_manage_comments`, `instagram_manage_messages`, `instagram_basic` = 0.

## Tester zorunluluğunun gerçek nedeni

Standard Access izinleri yalnız uygulamada **rolü olan** (admin/developer/tester) kullanıcılar için veri döndürür. NaHaber'in Business Verification'ı tamam olsa da izinler için **Advanced Access alınmamış** (App Review yapılmamış) ve uygulama **Tech Provider** değil. Bu yüzden rolü olmayan dış kullanıcılar hesap bağlayamaz. Çözüm yolu: Tech Provider olma → Access Verification → her izin için App Review (screencast + kullanım açıklaması) → Advanced Access.

## Faz 04'te yapılacaklar

1. Privacy Policy, Data Deletion callback, Terms URL ve Data Use Checkup kontrolü.
2. OAuth redirect URI'lerinin kodla eşleştirilmesi (`/api/social/oauth/*` callback'leri).
3. İzin başına İngilizce kullanım açıklaması + test senaryosu + ekran kaydı taslağı.
4. Tech Provider başvuru gereksinimlerinin çıkarılması (son gönderim kullanıcı onayıyla).
5. Rolü olmayan bağımsız test hesabıyla kabul testi planı.
