# NaHaber Social Studio — Mevcut Durum

> Son güncelleme: 14 Ara 2026 (Faz 00 genişletilmiş denetimi, ~16:10–17:30). Kaynak: kod incelemesi (`1744ccc`), canlı CMS (salt okunur, süper admin oturumu), Meta / TikTok / X geliştirici panelleri (salt okunur).
> Ayrıntılı kanıt ve test çıktıları: [reports/PHASE-00.md](reports/PHASE-00.md), [reports/PHASE-00.1.md](reports/PHASE-00.1.md).
>
> **Faz 00.1 (lokal, canlıda değil):** Graph API v25.0, güçlendirilmiş BYO Facebook OAuth state, cron sırrı yalnız başlıkta.

> **Sosyal metin düzeltmesi (15 Ara 2026, canlıda `32151fe`):** binli sayılarda metin bozulması ve Threads özet kaybı. Yalnız bu iki düzeltme; Faz 04B dahil değil. Ayrıntı: [META_REAL_PUBLISH_TESTS.md](META_REAL_PUBLISH_TESTS.md).
>
> **Faz 04B (15 Ara 2026, canlıda değil):** inceleyici erişim kapısı, App Review paketi. Üç mevcut hesapta yeniden bağlama ve birer gerçek yayın yapıldı (kurumsal panelden); Advanced Access 0. Ayrıntı: [reports/PHASE-04B.md](reports/PHASE-04B.md).
>
> **Faz 03.1 (15 Ara 2026, canlıda `783b720`):** müşteri yayın geçidi, depo güvenliği, CI ve imaj denetimleri. Bayraklar kapalı, gerçek yayın yapılmadı. Ayrıntı: [reports/PHASE-03.1.md](reports/PHASE-03.1.md).
>
> **Faz 03 (15 Ara 2026, canlıda `6df4750`, bayraklar kapalı):** müşteri paneli `/social-studio`, Evrensel Hesap Merkezi, platform kaydı, sayfalama, göç manifesti. Müşteri erişimi, public OAuth, kural yayını ve migration yok. Ayrıntı: [reports/PHASE-03.md](reports/PHASE-03.md).
>
> **Faz 02 (15 Ara 2026, canlıda `a0fc0141`, bayraklar kapalı):**
> - Çok kiracılı workspace altyapısı kodda; bayraklar kapalı.
> - Canlı dry run: 65 hesabın 65'i kanıtla NaHaber kurumsal alanına eşleşti; karantina yok; 6 hesap sahip teyidi bekliyor.
> - Migration Apply yapılmadı.
> - Ayrıntı: [reports/PHASE-02.md](reports/PHASE-02.md).
>
> **Faz 01 (15 Ara 2026):** Social Studio arayüzü canlıda (`c9ecbf8`, Coolify). Ayrıntı: [reports/PHASE-01.md](reports/PHASE-01.md).
>
> **Faz 04A.1 (14 Ara 2026):** Canlı `e3d8bfb` (Coolify Success). Yalnız `facebook:data-deletion` veri değiştirir; diğer 5 callback yalnız kayıt modunda. FB panelinde iki callback kayıtlı. Verify token eksik (kullanıcı). Cron sırrı uyuşmazlığı: `EVENTS_SYNC_SECRET` ≠ `CRON_SECRET` → news-mirror-reconcile 401. Ayrıntı: [reports/PHASE-04A.1.md](reports/PHASE-04A.1.md).
>
> **Faz 04A (14 Ara 2026):** Meta uyum callback'leri kodda (`e592a92`); FB Login config `2143064796394645` (bayrak kapalı); `instagram_content_publish` eklendi (Ready for testing). Ayrıntı: [reports/PHASE-04A.md](reports/PHASE-04A.md).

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
| Son 24 saat yayın | 15 (16:10) |
| Belirsiz sonuç | Genel Bakış **0**, ama Paylaşım Masası **46** belirsiz IG kaydı listeliyor (K17) |
| İl Ağı | 43/81 ilde bağlı hesap, 43 yayına hazır, 0 otomasyon, 45 il hesabı |
| IG hesaplarının çoğunda | "Yorum/beğeni izni eksik" ve "kontrol edilmedi" (bağlantı kontrolü yapılmamış) |

## 3. Platform yetenekleri (kodda)

| Platform | Bağlantı | Yayın | Okuma / etkileşim | Not |
|---|---|---|---|---|
| Facebook Sayfa | FB Login for Business (+ eski BYO app akışı) | Fotoğraf gönderi, fotoğraf hikâye, reel, video hikâye | Tepki/yorum/paylaşım sayısı, yorum cevap/gizle, Messenger DM | Çoklu fotoğraf / düz video yok |
| Instagram | Instagram Login (FB Login ile IG yalnız eski kayıtlarda; yeni bağlantı yolu yok) | Tek görsel, carousel, story, reels, video story | Insights (views/shares/saved), yorum, DM | Overview ekranı: reels/carousel otomasyonu için "doğrulanmış bağdaştırıcı yok", etkin gösterilmiyor |
| Threads | Threads OAuth | Metin, görsel, video | Insights, cevap | Carousel yok |
| YouTube | Google OAuth | Shorts / video yükleme | İstatistik, yorum | Yalnız refresh token saklanır. Canlıda `YOUTUBE_PRIVACY_STATUS=public` (16 Ara 2026, proje sahibinin onayıyla): yeni yüklemeler herkese açık istenir; ilk yüklemede sonuç doğrulanmalı |
| TikTok | TikTok OAuth | Direct Post (video), editör onayı + gönderi başına gizlilik | — | Bağlantı kesince platformda revoke edilir |
| X | Tek global OAuth 1.0a env anahtarı (hesap modeli dışında) | Tweet | — | Defter/kilit dışında → mükerrer paylaşım riski |
| WhatsApp, LinkedIn, Pinterest | **Yok** | — | — | |

## 4. Admin arayüzü

- Sosyal menü üç ayrı navigasyonla sunuluyor: sol menü "Sosyal Medya" grubu (13 öğe), sosyal sayfalardaki `SocialAdminNav` sekme satırı (13 öğe), mobil alt menü.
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
- Eski yol otomasyonları (Otomatik Post — Çanakkale, Otomatik Hikâye, Yayında anlık) **açık**; Otomasyon ekranı bunları saymıyor (K18).
- Otomasyon alt süreci son değerlendirme 24/11 (K19). Meta webhook verify token eksik (K20).
- Modül modül denetim: [ADMIN_REDESIGN.md](ADMIN_REDESIGN.md). Kod denetimi: [CODE_AUDIT.md](CODE_AUDIT.md). Rakip analizi: [COMPETITOR_ANALYSIS.md](COMPETITOR_ANALYSIS.md).

## 7. Ortam (Bölüm A)

| Öğe | Değer |
|---|---|
| Depo / dal | `nahaber`, worktree `claude/nahaber-social-studio-32cc1c`, HEAD `1744ccc` (canlı dal `claude/nahabber-project-architecture-NZhLO`) |
| Çerçeve | Next.js ^15 (App Router), React ^19, TypeScript ^5.7, Tailwind ^3.4, Node ≥20 |
| Veri | firebase-admin ^13.10, firebase ^12.14, drizzle-orm ^0.45 + @neondatabase/serverless ^1.1 |
| Test | vitest 3.2.4 (yapılandırma worktree içinde `.tmpv/` ile) |
| Sunucu | Hetzner + Coolify (canlı), Cloudflare önde; Railway `nahaber-workers` (crawler-tick, reel-worker); Vercel projesi duruyor |
| Tarayıcı | Claude in Chrome (kullanıcı oturumu: CMS süper admin, Meta, TikTok, X geliştirici panelleri) |
| MCP bağlantıları | Chrome, Vercel, Railway, Neon, Firebase, Cloudflare, Gmail, Google Drive/Docs/Sheets/Slides, Figma, RunPod; GitHub MCP **bağlanamıyor** (yetki başlığı hatası) |

## 8. TikTok ve X (salt okunur, 14 Ara)

- **TikTok:** KSD Organizasyon altında 2 uygulama. *NaHaber* (7705024628783286292): Production = **Draft** (ürün yok, kapsam yok, hiç gönderilmemiş); **Sandbox "NaHaber Test"**: Login Kit (redirect `…/oauth/tiktok/callback`, kodla aynı) + Content Posting API, hedef kullanıcılar `nahabercom`, `magazin.tivi`. Canlıdaki TikTok bağlantıları bu sandbox ile çalışıyor. *AIpostBee*: In review (Login Kit + Content Posting, user.info.basic / video.publish / video.upload) — NaHaber dışı ürün.
- **X:** Konsolda 2 uygulama: *OnyediTivi* (Development, kullandıkça öde, @OnyediTivi için okuma+yazma OAuth 1.0a tokenı, 7 Ağu 2026) ve *AIpostBee* (Production). Bakiye ≈ $9,98 (5 kredi + 4,98 ücretsiz); son 30 günde 0 ücretli gönderi, 1 istek. Otomatik yükleme **kapalı** (açılmadı).
