# Bilinen Sorunlar

> Faz 00 (14 Ara 2026). Güvenlik riskleri ayrıca [SECURITY.md](SECURITY.md) içinde.

| # | Sorun | Kanıt | Öncelik |
|---|---|---|---|
| K1 | **Meta Graph API `v21.0`** kullanılıyor; kod yorumuna göre 21 Oca 2027'de sona eriyor (≈5 hafta). Sürüm ayrıca `meta-webhook-register` içinde sabit. Güncel sürüm resmî changelog'dan doğrulanmalı. | `src/lib/social/graphConfig.ts` | **Yüksek** |
| K2 | İki paralel yayın sistemi: eski Onyeditivi (env + `config/*` tokenları, `/api/cron/social`, haber belgesindeki bayraklar) ve hesap bazlı yeni sistem (defter + `smmQueue`). `legacyLock` ile köprülü. | Backend denetimi | Yüksek |
| K3 | `/admin/smm/queue` "Paylaşım Kuyruğu" ekranı son kaydı 24.11 gösteriyor; Overview "son 24 saat 14 yayın" diyor. Ekran farklı bir kaynağı (Newsroom OS `smm-queue`) gösteriyor olabilir → kullanıcı yanıltıcı. | Canlı ekranlar | Orta |
| K4 | Kuyrukta eski hata: `ENOENT /var/task/src/lib/reels/assets/audio/broadcast/outro-soft.wav` (Vercel dönemi, 22–23 Kas). Hetzner'da tekrarlanıp tekrarlanmadığı doğrulanmadı. | `/admin/smm/queue` | Düşük |
| K5 | TikTok "Haber \| Türkiye'nin Gündemi" hesabı yeniden bağlanmalı. | `/admin/social/overview` | Orta (kullanıcı işlemi) |
| K6 | 60 IG hesabının çoğunda "Yorum/beğeni izni eksik" ve "kontrol edilmedi". | `/admin/social/accounts` | Orta |
| K7 | Gelen kutusu boş: hesaplar mesaj izni vermemiş / webhook aboneliği yok. | `/admin/social/inbox` | Orta |
| K8 | Navigasyon dağınık: 3 ayrı menü, Reels/Post Kartı/Video Stüdyosu/il haritası/manuel paylaşım ikişer kez; bazı stüdyolar yalnız sosyal sekmeden erişilebilir. | UI denetimi | Faz 01 |
| K9 | "Hesap Merkezi" adı sosyal hesaplarla karışıyor (aslında site içi hesaplar). | UI denetimi | Faz 01 |
| K10 | Hesap Merkezi ve `SocialPlatformPanel` koyu temayı desteklemiyor (sabit slate/white sınıfları). | UI denetimi | Faz 01 |
| K11 | Hesap listesi tüm hesapları tek seferde çekiyor; sunucu tarafı sayfalama yok. | `SocialAccountsWorkspace.tsx` | Faz 03 |
| K12 | Overview ilk yüklemede 3 sn'den uzun "Yükleniyor…" kalıyor (8 sn içinde doldu). | Canlı | Düşük |
| K13 | Menüde sosyal öğeler `social:view` ile görünüyor, sunucu `system:settings` istiyor → editörler reddedilen sayfalar görebilir (managing_editor için belirsiz). | UI denetimi | Faz 01/02 |
| K14 | `/api/health` `version` alanı canlı commit'i göstermiyor (`3c88434`). | curl | Düşük |
| K15 | Tüm otomasyon/token/etkileşim/gelen kutusu işi tek 5 dk tick'te, tick başına 3 yayın → ölçek sınırı. | `automation/worker.ts` | Faz 17 |
| K16 | Yetim bileşenler: `StoryVideoStudio.tsx`, `ReelsStudioPanel.tsx`. | UI denetimi | Düşük |

## Ortam (geliştirme) sorunları

- Ana checkout `node_modules` içinde `@napi-rs/canvas`, `@anthropic-ai/sdk`, `ffmpeg-static` kurulu değil (package.json'da var) → tsc'de 46 TS2307 hatası ve 2 test dosyasının yüklenememesi. Kod hatası değil; `npm ci` ana checkout'ta yapılmalı (kullanıcının commit edilmemiş değişikliklerine dokunmadan).
- CLAUDE.md'deki `.tmpv/vitest.src.mts` bu worktree'de yok.
- Kod dışı TS hataları (önceden var): `aiStudio/library.test.ts` (3), `finops/deployGate*.finops.test.ts` (2), `reels/directorLlm.ts` (1, modül eksikliğine bağlı), `seo/feedPublicAuthor.seo3c2.test.ts` (1), `newsroom/factChecker.test.ts` (1).
