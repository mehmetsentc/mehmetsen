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

## Mimari geliştirme planı (Faz 00 genişletilmiş, 14 Ara 2026)

İlke: **çalışan bileşen yeniden yazılmaz.** Bir bileşenin değiştirilmesi önerildiğinde nedeni yazılır. Mevcut güçlü yanlar (deterministik iş kimliği, transaksiyonel yayın defteri, "belirsiz asla otomatik tekrar", string platform kimlikleri, AES-256-GCM sırlar, çereze bağlı OAuth state) temel olarak kalır.

| Konu | Mevcut | Öneri | Yeniden yazma? / gerekçe | Faz |
|---|---|---|---|---|
| Multi-tenant | Yok; sahiplik = merkez / il / kişisel / yayıncı | Firestore'da `workspaces/{id}` + her sosyal koleksiyona `workspaceId` alanı. Mevcut kayıtlar `nahaber` workspace'ine atanır. Sorgular repository katmanında zorunlu `workspaceId` filtresiyle yapılır | Hayır — alan eklenir, model korunur | 02 |
| Workspace | Yok | `workspaceMembers/{wsId_uid}` (rol, kapsam düğümleri). Super Admin üyeliksiz erişir ama her erişim gerekçe ile denetim kaydına yazılır | Yeni | 02 |
| User roles | CMS rolleri (`src/types/cms.ts`); `social:manage` tanımlı ama kullanılmıyor; GET'te `ai:use` yayın tetikleyebiliyor (S12) | Workspace rolleri: owner, admin, editor, publisher, analyst, inbox_agent, viewer. Kapsam rolü ağaç düğümüne (bölge/il) bağlanır ve aşağı miras kalır. Mutasyonlar yalnız POST + same-origin | Kısmen — `isNewsroomAuthorized` yayın rotalarında kullanılmaz (acil düzeltme ayrı) | 00.2 / 02 |
| Account ownership | `ownership` + global tekil hesap kimliği; başka sahiplikte `owned_elsewhere` reddi | Hesap kimliği `{workspaceId}_{platform}_{externalId}` olur; aynı platform varlığı iki workspace'te bağlanabilir mi kuralı açıkça seçilir (öneri: hayır, devir akışıyla) | Göç gerekir; mevcut kimlik formatı korunarak `workspaceId` alanı eklenir, belge kimliği değişmez | 02/03 |
| Provider registry | Ortak arayüz yok; `publishOneSocial.ts` (1210 satır) `t as never` dallanmalarıyla yönlendiriyor | `SocialProvider` arayüzü: `connect`, `discover`, `capabilities`, `publish(kind)`, `readEngagement`, `refreshToken`, `revoke`. Mevcut platform istemcileri **sarmalanır**, içleri değişmez | Hayır — adapter sarmalayıcı; yönlendirme tablosu `publishOneSocial`'ın yerini kademeli alır | 03 |
| Capability matrix | `capabilities.ts` (biçim + izin durumu) | `CAN_PUBLISH_*`, `CAN_READ_COMMENTS`, `CAN_DM`… yetenekleri hesap başına; platform tarafı (bu belge) + izin tarafı birleşir; UI yalnız mevcut yeteneği aktif gösterir | Genişletme | 03 |
| OAuth | 6 akış, state çereze bağlı, tek kullanım; PKCE yok; callback sonrası çerez temizlenmiyor | PKCE (TikTok, X OAuth2, Google), çerez temizliği, eksik izin için yeniden yetkilendirme ("izinleri iste") akışı; Threads Uninstall/Delete callback'leri; Meta Data Deletion callback | Hayır — mevcut akışlara ek | 03/04 |
| Publishing | Defter + lease + belirsiz; X defter dışında; eski Onyeditivi yolu açık | X defter içine; eski yol hesap başına devredilip kapatılır; belirsiz sınıflama Türkçe hata metni regex'i yerine hata kodu ile | Kısmen (X yolu) — çünkü mükerrer paylaşım riski | 05–10 |
| Scheduling | `smmQueue` + 5 dk tick (3 iş/tick) | Planlı gönderi belgesi (`scheduledPosts`) + kuyruk; takvim bu belgeden okur; platform-native zamanlama kullanılmaz (tek kaynak NaHaber) | Hayır | 12 |
| Inbox | Yalnız DM webhook; yorumlar polling 7 gün; konuşmalar filtresiz | Webhook `changes` (yorum/mention) işleme, atama, workspace filtresi, 24 sa pencere göstergesi | Genişletme | 13/14 |
| Analytics | Gönderi başına temel sayılar + IG insights | Günlük snapshot koleksiyonu (`socialMetricsDaily`), hesap + gönderi düzeyi; platform metrik adları sürümle eşlenir | Yeni koleksiyon | 15 |
| Automation | Hesap başına kural, kapalı taslak, vekil editör gölge modda; eski yol açık; bir alt süreç 24.11'den beri değerlendirme yazmıyor | Kural hedefi grup/etiket; eski yol kartı; alt süreç sağlık kontrolü | Hayır | 16 |
| Workers | Coolify cron */5 tek tick + Railway reel-worker | Önce aynı tick içinde işleri ayır (publish / token / engagement / inbox ayrı bütçe); ölçüm gerekirse ayrı worker'lar | Hayır — ölçüm olmadan ayrıştırma yok | 17 |
| Queue | Firestore `smmQueue`; os-ops kayıtları `kind` olmadan yazılıyor ve işlenmiyor | `kind` zorunlu; ekran sıralı sorgu; Redis/BullMQ yalnız ölçüm + maliyet onayıyla | Hayır | 17 |
| Webhooks | Meta (HMAC, yalnız DM), TikTok (HMAC + yaş) | Meta `changes`, Threads webhook (Advanced Access sonrası), olay idempotency anahtarı, verify token env'i Coolify'da tanımlanmalı | Genişletme | 13 |
| Security | Bkz. SECURITY.md (S1–S12) | Acil: S12 (GET ile yayın), S1/S4 (düz metin token uçları), S11 (sır rotasyonu). Sonra: AAD + anahtar sürümü, `appsecret_proof`, denetim kaydına IP/UA | Hayır | 00.2 / 02 / 03 |
| API costs | X kredi, TTS kotaları, AI ölçülmüyor | Workspace + platform başına sayaç ve günlük tavan; ücretli işlem öncesi uyarı | Yeni | 02/17 |
| Database migration | Firestore şemasız; Postgres yalnız site grafiği | Göçler betik + kuru çalıştırma (dry-run) + ileri/geri; `workspaceId` doldurma idempotent; **production göçü kullanıcı onayıyla** | — | 02 |
| Deployment | Coolify (Hetzner); `[deploy]` etiket kuralları CLAUDE.md'de (Vercel dönemi) | Faz başına tek toplu deploy, öncesinde lokal tsc + test; deploy sonrası salt okunur doğrulama listesi | — | her faz |
| Rollback | Elle commit geri alma | Her faz raporunda geri dönüş adımı; özellik bayrağı (Firestore `config/socialFlags`) ile yeni ekranlar kapatılabilir; veri göçleri ters betikli | — | her faz |

## Faz 02 — Çok kiracılı temel (15 Ara 2026)

Workspace katmanı mevcut sahiplik modelinin üstüne eklendi; ikinci bir sistem kurulmadı. Ayrıntılar:

- [WORKSPACE_ARCHITECTURE.md](WORKSPACE_ARCHITECTURE.md): alan türleri, 7 adımlı koruma, mevcut uçlara etkisi.
- [TENANT_DATA_MODEL.md](TENANT_DATA_MODEL.md): koleksiyonlar ve alanlar.
- [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md): 8 rol, 31 izin.
- [WORKSPACE_API_INVENTORY.md](WORKSPACE_API_INVENTORY.md): uçlar.
- İzolasyon: [WORKER_ISOLATION.md](WORKER_ISOLATION.md), [MEDIA_ISOLATION.md](MEDIA_ISOLATION.md), [AI_MESSAGE_PRIVACY.md](AI_MESSAGE_PRIVACY.md).
