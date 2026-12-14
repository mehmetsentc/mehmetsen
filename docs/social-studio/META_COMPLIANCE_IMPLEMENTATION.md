# Meta Uyum Callback'leri — Uygulama

Kontrol tarihi: 14 Ara 2026. Commit `e592a92`.

## Akış

1. `POST /api/social/compliance/{facebook|instagram|threads}/{deauthorize|data-deletion}`, form alanı `signed_request` (JSON gövde de kabul edilir).
2. Hız sınırı: IP başına 60/dk (`checkRateLimit`, süreç içi).
3. `verifySignedRequest`: iki parça base64url; HMAC-SHA256 kodlanmış payload üzerinden, **o ürünün** app secret'ıyla; `timingSafeEqual`; `algorithm` yalnız `HMAC-SHA256`; `user_id` string, 2^53 üstü kimlikler metinden okunur; `issued_at` varsa 24 saatten eski veya 10 dk'dan ileri ise ret (replay penceresi). Sır yoksa 503, geçersizse 400; hiçbir şey kaydedilmez.
4. `handleVerifiedCallback`: `socialComplianceRequests/{sha256(provider|event|userId)}` — aynı talep tekrar gelirse yeni işlem yapılmaz, `deliveries` artar (idempotency). Kayıtta ham kullanıcı kimliği yok (`userIdHash`), onay kodu yalnız hash olarak.
5. Eşleme (`findMatchingAccounts`): platform + OAuth bağlantı yöntemi + aynı app-scoped kimlik.
   - facebook → `facebook_login` hesaplarında yalnız `authorizedPlatformUserId` (sayfa kimliği kişi kimliğiyle karıştırılmaz)
   - instagram → `instagram_login` hesaplarında `authorizedPlatformUserId` veya `externalId`
   - threads → `threads_oauth` hesaplarında `externalId` veya `authorizedPlatformUserId`
   - **legacy (Onyeditivi) hiçbir zaman eşleşmez.**
6. Eşleşen her hesap: şifreli token silinir, profil alanları temizlenir, `status: disabled`, otomasyon kuralları kapanır, kuyruktaki işler `platform_deauthorized` koduyla iptal, audit `social.account.platform_revoke`.
7. Durum: `no_matching_account` / `connection_revoked` / `pending_review`. `completed` yalnız kalan kayıtlar gerçekten silindiğinde (elle) yazılır.
8. Yanıt: veri silmede `{ url: https://www.nahaber.com/sosyal-hesap-veri-silme?code=…, confirmation_code }`; deauthorize'da `{ ok: true }`.
9. Onay kodu: 100 bit rastgelelik, 20 karakter; kimlikten türetilmez. Durum sayfası koda göre yalnız durum ve tarih gösterir.

## Yetkilendiren kimliği kaydı

Yeni bağlantılarda `authorizedPlatformUserId` yazılır: FB `/me?fields=id` (sayfa seçiminde, best effort), IG token exchange `user_id`, Threads `user_id`. **Bu alandan önce bağlanmış FB sayfaları ve IG Login hesapları otomatik eşleşmez** (bilerek güvenli taraf) — ilgili talep `no_matching_account` olur ve kayıt elle incelenir. IG için `externalId` eşleşmesi ayrıca dener.

## Gerçek silme neden otomatik değil

Faz 02 tenant izolasyonu yok; yayın defteri ve audit kayıtları hesap kimliğine bağlı. Kalan kayıtların silinmesi/anonimleştirilmesi `DATA_RETENTION_POLICY_DRAFT.md` kararından ve Faz 02'den sonra iş kuyruğuna bağlanacak. Bugün token ve profil verisi siliniyor; durum sayfası bunu doğru anlatıyor.

## Testler

`src/lib/social/compliance/compliance.test.ts` — 16 test: geçerli imza, başka ürünün sırrı (çapraz platform), değiştirilmiş payload, algoritma, bozuk girdi, eksik sır, eski/ileri tarih, büyük kimlik, onay kodu biçimi, IG eşleme ve izolasyon (başka müşteri, legacy, aynı sayıda Threads kimliği), Threads izolasyonu, FB sayfa kimliği karışmaması, tekrar teslim idempotency, rota yanıt biçimleri (200/400/404/503).

## Faz 04A.1 (14 Ara 2026)

**Canlı:** `e3d8bfb`.

**Değişiklikler:**
- İdempotency anahtarı `provider|event|user|issued_at`.
- Durum alanları: `processed`, `attempts`, `lastError`, `erasureState`.
- Yarım kalan işlem tekrar teslimde sürdürülüyor; ayrıca `retryPendingComplianceRequests` var (henüz cron'a bağlı değil, K42).
- `SOCIAL_COMPLIANCE_ENFORCE`: varsayılan yalnız `facebook:data-deletion`. Diğer callback'ler kaydeder ve eşler, veri değiştirmez (`pending_review`).
- IG/Threads imzası önce ürün sırrıyla, olmazsa Meta app secret ile doğrulanıyor. Kullanılan sır `signedWith` alanına yazılıyor.

**Canlı smoke test:** 6 rota, imzasız/geçersiz istekte 400 ve GET'te 405 döndü. Kayıt sayısı 0.
