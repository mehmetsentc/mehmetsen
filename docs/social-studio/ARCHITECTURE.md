# Social Studio — Mimari (mevcut + hedef)

## Mevcut mimari (Faz 00'da belgelendi)

```
CMS (Next.js, Hetzner/Coolify)
 ├─ /admin/social/*      → /api/social/* (requireActor, hesap bazlı yetki)
 │                       → /api/admin/social/* (requireAccountManager: system:settings + kapsamsız)
 ├─ Haber yayını         → automation/events.ts → smmQueue işi (deterministik id) → after() ile başlatılır
 └─ Coolify cron */5     → /api/cron/social-automation → runAutomationTick
                             ├─ en fazla 3 yayın işi / tick (MAX_JOBS_PER_TICK)
                             ├─ token yenileme (IG/Threads; lease + 6 sa geri çekilme)
                             ├─ etkileşim okuma (FB/IG/Threads/YT polling, 7 gün)
                             ├─ gelen kutusu tick
                             └─ vekil editör gölge çalışması
Webhook: /api/social/webhooks/meta (X-Hub-Signature-256), /api/social/webhooks/tiktok (HMAC + yaş)
Railway reel-worker → yalnız video render (reelJobs), paylaşım yapmaz
```

### Önemli kod yerleri

| Konu | Yol |
|---|---|
| Hesap modeli, tipler | `src/lib/social/accounts/types.ts` |
| Yetkiler (sahiplik) | `src/lib/social/accounts/access.ts`, `actor.ts`, `authz.ts` |
| Yetenek matrisi | `src/lib/social/accounts/capabilities.ts` |
| OAuth akışları | `src/lib/social/accounts/connect/*` (`flows.ts`, `facebookLogin.ts`, `instagramLogin.ts`, `threadsOAuth.ts`, `googleOAuth.ts`, `tiktokOAuth.ts`) |
| OAuth state | `src/lib/social/accounts/oauthState.ts`; eski BYO FB akışı: `src/lib/social/legacyFacebookAppOAuthState.ts` |
| Token şifreleme | `src/lib/crypto/secretCrypto.ts`, `accounts/secretStore*.ts` |
| Yayın defteri (idempotency) | `src/lib/social/accounts/publishLedger.ts`, `uncertainRecords.ts` |
| Kuyruk / worker | `src/lib/social/automation/{jobs,worker,limits,events,handoff}.ts` |
| Eski (Onyeditivi) yol | `/api/cron/social`, `src/lib/social/{facebook,instagram,threads,twitter}.ts`, `legacyLock.ts`, `facebookCredentials.ts` |
| Gelen kutusu | `src/lib/social/inbox/*` |
| Etkileşim | `src/lib/social/engagement/*` |
| Denetim kaydı | `src/lib/social/accounts/audit.ts` → `cmsAuditLogs` |
| Graph sürümü | `src/lib/social/graphConfig.ts` — tek kaynak (Faz 00.1: `v25.0`; başka yerde sabit sürüm test ile engellenir) |
| Admin navigasyon | `src/components/admin/CMSSidebar.tsx` (NAV_GROUPS), `src/components/admin/social/SocialAdminNav.tsx`, `mobile/MobileAdminBottomNav.tsx` |

### Güçlü yanlar (korunmalı)

- Deterministik iş kimliği + transaksiyonel yayın defteri + "belirsiz sonuç asla otomatik tekrar edilmez" kuralı → kör tekrar ile mükerrer paylaşım engelleniyor.
- Platform kimlikleri her yerde **string**, regex ile doğrulanıyor; `Number()` dönüşümü bulunmadı.
- Tokenlar AES-256-GCM ile şifreli (yeni sistem), OAuth state tarayıcı çerezine bağlı, tek kullanımlık, 10 dk.
- Mutasyonlarda same-origin kontrolü; denetim kaydı sırları maskeliyor.
- Webhook imza doğrulaması mevcut.

## Hedef mimari (öneri — Faz 02/17'de kesinleşecek)

1. **Workspace katmanı:** `workspaces`, `workspaceMembers` (rol), her sosyal koleksiyona `workspaceId`; defter ve iş kimliklerine `workspaceId` öneki. NaHaber kurumsal workspace = mevcut veri (geri uyumlu göç; mevcut kayıtlara varsayılan `nahaber` workspace'i atanır).
2. **Sunucu tarafı yetki:** her `/api/social*` çağrısında `workspaceId` üyeliği + rol kontrolü; süper admin erişimi gerekçe alanıyla denetim kaydına yazılır.
3. **Worker ayrıştırma:** tek 5 dk tick yerine Railway/Coolify'da ayrı Publish / Token Refresh / Engagement / Inbox işleyicileri. Kuyruk için önce Firestore defteri korunur; ölçek gerekirse Redis + BullMQ (maliyet onayı ile).
4. **Eski yolun emekliye ayrılması:** Onyeditivi env/`config/socialMedia` tokenları yeni hesap modeline taşınır, `/api/cron/social` ve X global anahtarı defter içine alınır.
5. **Navigasyon:** tek "Social Studio" çalışma alanı — Overview, Hesaplar, Composer, Takvim, Gelen Kutusu, Topluluk, Analitik, Otomasyon, Sistem Sağlığı.
