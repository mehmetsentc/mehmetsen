# Instagram Unified Login Geçiş Planı

Kontrol tarihi: 14 Ara 2026.

## Resmî durum

- Unified Login (https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login.md): yeni entegrasyonlar için **önerilen**; müşteri Instagram veya Facebook ile girer; **Business Integration System User** token'ı verilir (müşterinin business portföyüne ait); Facebook Sayfası gerekmez; yeni Instagram API özellikleri yalnız bu kuruluma gelir.
- Instagram Login (https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login.md): **kullanımdan kaldırılmış değil, bitiş tarihi yok** (changelog'da 2026 sonu kayıt yok). Kapsamlar `instagram_business_*`; uzun ömürlü token 60 gün, 24 saatten sonra yenilenebilir.
- Önceki raporda "legacy" ifadesi paneldeki sekmeden geliyordu; resmî belgede kapanış tarihi **yok**. Risk: yeni özellikler (ör. Nisan 2026 `instagram_manage_engagement`) eski kuruluma gelmeyebilir.

## Mimari karar

1. Mevcut 60 Instagram Login bağlantısı **olduğu gibi** kalır; toplu yeniden yetkilendirme, token iptali yok.
2. Yeni bağlantı yöntemi `instagram_unified` (Faz 06) ayrı OAuth akışı olarak eklenir; `connectionMethod` hesap bazında tutulur (bugün zaten var).
3. Yetenek hesabı bağlantı yöntemine göre (`requiredPermissionsFor` zaten yönteme göre).
4. Hesap kartında isteğe bağlı "Yeni girişe geç" (yeniden bağla) — aynı `externalId` olduğundan kayıt, kurallar, defter korunur.
5. Geçiş durumu hesap bazında izlenir (`migratedToUnifiedAt`).

## Bu fazda

Prototip yazılmadı: Unified Login System User token'ı Tech Provider/Advanced Access olmadan rolsüz hesapla denenemez ve staging ortamı yok. Faz 06'da test hesabıyla.
