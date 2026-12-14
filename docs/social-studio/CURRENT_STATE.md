# NaHaber Social Studio — Mevcut Durum

> Son güncelleme: 14 Ara 2026 (Faz 00 denetimi). Kaynak: kod incelemesi (`8b77afd`), canlı CMS (salt okunur, süper admin oturumu), Meta / TikTok / X geliştirici panelleri (salt okunur).
> Ayrıntılı kanıt ve test çıktıları: [reports/PHASE-00.md](reports/PHASE-00.md), [reports/PHASE-00.1.md](reports/PHASE-00.1.md).
>
> **Faz 00.1 (lokal, canlıda değil):** Graph API v25.0, güçlendirilmiş BYO Facebook OAuth state, cron sırrı yalnız başlıkta.

## 1. Altyapı (doğrulanmış)

| Bileşen | Durum | Kanıt |
|---|---|---|
| Canlı site | `www.nahaber.com`, 13 Ara 2026'dan beri **Hetzner + Coolify** (Cloudflare önde). Vercel projesi duruyor ama canlıyı sunmuyor. | Proje hafızası; `/api/health` `env: production`, `region: local` |
| `/api/health` `version` | `3c88434` gösteriyor — **güvenilmez** (Coolify'da sürüm değişkeni güncellenmiyor). Canlı commit Coolify Deployments'tan okunmalı. | 14 Ara 12:43 UTC curl |
| Zamanlı görevler | Coolify "Scheduled Tasks": 9 görev (antalya-eczane, canakkale-eczane, crawler-tick, events-sync, iskur-antalya, iskur-canakkale, news-mirror-reconcile, reel-jobs-sweep, social-automation */5). Hepsi yerel `fetch('http://127.0.0.1:3000/api/…')` + `Authorization: Bearer CRON_SECRET`. Sosyal otomasyon tick'i **çalışıyor**: son çalışma 14/12 15:45, 6,2 sn. | Coolify paneli, `/admin/social/automation` |
| Workers | Railway `nahaber-workers`: `crawler-tick` (sabit commit), `reel-worker` (yalnız reels render, paylaşım yapmaz). | Proje hafızası, `scripts/worker/*` |
| Veri | Sosyal veriler **Firestore** (Admin SDK; istemci kuralları `deny`). Postgres (Neon/drizzle) yalnız site içi sosyal grafiği tutar. | `firestore.rules`, `src/db/schema/socialGraph.ts` |
| Kuyruk | Firestore `smmQueue` + `socialPublishRecords` defteri. Redis/BullMQ **yok**. | `src/lib/social/automation/jobs.ts`, `accounts/publishLedger.ts` |

## 2. Sosyal hesaplar (canlı, 14 Ara 2026)

**Toplam 65 hesap** (görev tanımındaki "yaklaşık 65" doğrulandı).

| Kırılım | Değer |
|---|---|
| Instagram | 60 |
| TikTok | 2 |
| Facebook | 1 |
| Threads | 1 |
| YouTube | 1 |
| Sahiplik: Merkez / İl ekibi / Kişisel / Yayıncı | 20 / 45 / 0 / 0 |
| Kapsam: Genel / Bölge / İl / Kategori | 6 / 9 / 41 / 9 |
| Yayına hazır | 64 |
| İşlem gerekli | 1 — "Haber \| Türkiye'nin Gündemi" (TikTok, Merkez) **yeniden bağlanmalı** |
| Açık otomasyon kuralı | 0 |
| Son 24 saat yayın | 14 |
| Belirsiz sonuç | 0 |
| IG hesaplarının çoğunda | "Yorum/beğeni izni eksik" ve "kontrol edilmedi" (bağlantı kontrolü yapılmamış) |

## 3. Platform yetenekleri (kodda)

| Platform | Bağlantı | Yayın | Okuma / etkileşim | Not |
|---|---|---|---|---|
| Facebook Sayfa | FB Login for Business (+ eski BYO app akışı) | Fotoğraf gönderi, fotoğraf hikâye, reel, video hikâye | Tepki/yorum/paylaşım sayısı, yorum cevap/gizle, Messenger DM | Çoklu fotoğraf / düz video yok |
| Instagram | FB Login (sayfaya bağlı) **ve** Instagram Login | Tek görsel, carousel, story, reels, video story | Insights (views/shares/saved), yorum, DM | Overview ekranı: reels/carousel otomasyonu için "doğrulanmış bağdaştırıcı yok", etkin gösterilmiyor |
| Threads | Threads OAuth | Metin, görsel, video | Insights, cevap | Carousel yok |
| YouTube | Google OAuth | Shorts / video yükleme | İstatistik, yorum | Yalnız refresh token saklanır |
| TikTok | TikTok OAuth | Direct Post (video), editör onayı + gönderi başına gizlilik | — | Bağlantı kesince platformda revoke edilir |
| X | Tek global OAuth 1.0a env anahtarı (hesap modeli dışında) | Tweet | — | Defter/kilit dışında → mükerrer paylaşım riski |
| WhatsApp, LinkedIn, Pinterest | **Yok** | — | — | |

## 4. Admin arayüzü

- Sosyal menü üç ayrı navigasyonla sunuluyor: sol menü "Sosyal Medya" grubu (12 öğe), sosyal sayfalardaki `SocialAdminNav` sekme satırı (13 öğe), mobil alt menü.
- Tekrarlar: Reels (2 rota), Post Kartı (2 uygulama), Video Stüdyosu (2), il haritası (`/admin/social/network` ve `/admin/smm`), manuel paylaşım (`/admin/social` eski masa ve `/admin/social/shares`).
- "Hesap Merkezi" (`/admin/hesap-merkezi`) **sosyal medya değil**, NaHaber'in kendi uygulama içi hesaplarıdır; içinde Meta istatistik/webhook sekmesi de var.
- "Paylaşım Kuyruğu" (`/admin/smm/queue`) son kaydı 24.11 — güncel yayınlar `socialPublishRecords` üzerinden; ekranın hangi kaynağı gösterdiği kullanıcıyı yanıltıyor (bkz. KNOWN_ISSUES).
- Tasarım: özel Tailwind token sistemi (`src/styles/tokens/admin.css`), açık/koyu/OLED tema, `lucide-react` ikonları. Hesap Merkezi ve `SocialPlatformPanel` koyu temayı desteklemiyor.
- Hesap listesi tüm hesapları tek çağrıda çekip istemcide sayfalıyor (65'te sorun yok, binlerce hesapta sorun).

## 5. Meta durumu (özet — ayrıntı META_APPROVAL_STATUS.md)

- **Business Verification: Doğrulandı** (KSD Organizasyon, ilk doğrulama 12 Kas 2026).
- Uygulama **NaHaber** (App ID `1854667422370044`): Mode **Live**, Business tipi, "Facebook Login for Business".
- İzinlerin tamamı "**Ready for testing**" (Standard Access) — Advanced Access / App Review yok.
- Panoda "**Teknoloji Sağlayıcısı olun**" çağrısı duruyor → NaHaber henüz Tech Provider değil.
- **Tester zorunluluğunun gerçek nedeni:** izinlerin Advanced Access'i yok; Standard Access yalnız uygulamada rolü olan kullanıcılar için çalışır. Business Verification tek başına yetmez; App Review + (diğer işletmelerin verisi için) Tech Provider gerekir.

## 6. Çalışmayan / doğrulanmayan

- Gelen Kutusu: "Mesaj yok" — hesapların mesaj izni ve webhook aboneliği yapılmamış.
- Yorumlar: onay bekleyen 0.
- Otomasyon: tüm kurallar kapalı (0 açık).
- Referans ürün incelemesi (Hootsuite, Buffer vb.) bu fazda **yapılmadı** → Faz 01'e taşındı.
