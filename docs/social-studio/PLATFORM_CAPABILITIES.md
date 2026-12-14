# Platform Yetenekleri

> Kaynak: kod (`src/lib/social/accounts/capabilities.ts` ve platform istemcileri), 14 Ara 2026. "Platform izin veriyor" ile "NaHaber'de uygulanmış" ayrı tutulur. Resmî belgelerle güncel doğrulama her platform fazında (05–10) yapılacak; bu tablo **kod gerçeğidir**, platform onayı değildir.

Kod içi yetenek modeli: biçimler `post | story | reel | video_story`; `publishPermissionState` = `verified | missing | unverified | legacy` (yalnız platformun bildirdiği izinlerden türetilir). Mevcut model, master plandaki `CAN_*` kavramlarının bir alt kümesidir; Faz 03'te genişletilecek.

| Yetenek | Facebook | Instagram | Threads | YouTube | TikTok | X | WhatsApp |
|---|---|---|---|---|---|---|---|
| Metin | — (yok) | — | ✅ | — | — | ✅ (global anahtar) | ❌ |
| Görsel | ✅ | ✅ | ✅ | — | — | — | ❌ |
| Video / Reels | ✅ reel | ✅ reels (otomasyonda kapalı) | ✅ | ✅ Shorts | ✅ Direct Post (onaylı) | — | ❌ |
| Carousel | ❌ | ✅ (otomasyonda kapalı) | ❌ | — | — | — | ❌ |
| Story | ✅ foto + video | ✅ | — | — | — | — | ❌ |
| Yorum okuma | ✅ (polling) | ✅ | ✅ | ✅ | — | — | ❌ |
| Yorum cevap / gizle | ✅ | ✅ | ✅ cevap | ✅ | — | — | ❌ |
| DM okuma / gönderme | ✅ Messenger (webhook) | ✅ (webhook) | — | — | — | — | ❌ |
| Analitik | ✅ temel sayılar | ✅ insights | ✅ insights | ✅ istatistik | — | — | ❌ |
| Zamanlama | ✅ (NaHaber kuyruğu, platform zamanlaması değil) | ✅ | ✅ | ✅ | ✅ | — | ❌ |
| Token yenileme | uzun ömürlü sayfa tokenı | ✅ IG Login | ✅ | refresh token | refresh token | — | — |
| Platformda revoke | ❌ | ❌ | ❌ | ❌ | ✅ | — | — |

Açıklamalar:
- ✅ = kodda uygulanmış; canlıda her hesap için izin durumu ayrıca gerekir (ör. 60 IG hesabının çoğunda yorum izni eksik).
- Overview ekranı kullanıcıya dürüstçe "Reels/video, kaydırmalı otomatik gönderi ve TikTok: henüz doğrulanmış yayın bağdaştırıcısı yok" diyor.
- Graph API: canlıda `v21.0` (21 Oca 2027'de sona erer); lokal dalda `v25.0` (Faz 00.1, 29 Tem 2028'e kadar). Threads `v1.0`.
