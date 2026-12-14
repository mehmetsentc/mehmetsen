# Social Studio — Kod Denetimi (Faz 00 ek)

> 14 Ara 2026, dal `claude/nahaber-social-studio-32cc1c` (Faz 00.1 lokal commit `1744ccc` dahil). Salt okuma denetimi: kaynak dosya değiştirilmedi, `.env*` okunmadı, sır değeri yazılmadı.
> Satır numaraları bu dalda `grep -n` / okuma ile doğrulandı. Üst düzey resim için [ARCHITECTURE.md](ARCHITECTURE.md), [SECURITY.md](SECURITY.md), [CURRENT_STATE.md](CURRENT_STATE.md), [PLATFORM_CAPABILITIES.md](PLATFORM_CAPABILITIES.md). Bu belge onlarla çelişmez; daha derine iner ve **yeni bulguları** ⚠️ ile işaretler.
>
> Durum etiketi: **VAR** (uygulanmış, çalışır), **KISMİ** (var ama eksik/riskli), **YOK**.

---

## 1. Veritabanı şeması

**Firestore (sosyal verinin tamamı, Admin SDK).** Sabitler `src/lib/firebase/collections.ts:43` ve `:118-153`:

| Koleksiyon | Belge kimliği | İçerik / ana alanlar | Yazan |
|---|---|---|---|
| `socialAccounts` | `{platform}_{externalId}` | Metaveri: `ownership`, `status`, `connectionMethod`, `tokenExpiresAt`, `grantedPermissions`, `publishScope`, `refreshLeaseUntil` | `connect/connectionStore.ts`, `tokenRefresh.ts` |
| `socialAccountSecrets` | hesap kimliği | `{kind:'encrypted', accessTokenEncrypted, tokenType}` veya `{kind:'legacy', legacySource}` (`secretStore.shared.ts:28-41`) | `secretStore.ts:71-78` |
| `socialOAuthStates` | `sha256(state)` | `uid, platform, ownership, bindingHash, expiresAt, consumedAt, ttlDeleteAt` (`oauthState.ts:139-152`) | OAuth başlatma |
| `socialConnectSessions` | `sha256(sessionId)` | FB sayfa seçimi; şifreli kullanıcı tokenı, sayfa listesi (`connectSessions.ts:50-65`) | FB callback |
| `socialPublishRecords` | `{newsId}__{accountId}__{format}` | Yayın defteri: `status, attemptId, leaseUntil, externalPostId, history` (`publishLedger.ts:36-55`) | tüm yayın yolları |
| `smmQueue` | `auto__…`, `plan__…`, rastgele | Otomasyon + planlı işler (`automation/jobs.ts:38-60`) **ve** Newsroom OS manuel kayıtları (`services/newsroomOs/smmQueueService.ts:33-58`) | worker, scheduledShares, os-ops |
| `socialAutomationRules` / `…Counters` / `…State` | kural id / hesap id / `legacyHandoff`, `workerHeartbeat`, imleçler | Kurallar, günlük sayaçlar, devir kayıtları | `ruleStore.ts`, `limits.ts`, `handoff.ts` |
| `socialEngagementQueue`, `socialEngagement`, `socialComments` | — | Etkileşim okuma kuyruğu, haber başına sayılar, platform yorumları (`engagement/collections.ts`) | engagement tick |
| `socialInboxSettings`, `socialReplies`, `socialConversations`, `socialMessages`, `socialInboxCounters` | — | Gelen kutusu (`inbox/store.ts:10`, 90 gün saklama `:70`) | inbox |
| `socialWebhookEvents` | gövde özeti | Webhook idempotency (yalnız TikTok kullanıyor: `tiktokWebhook.ts:169`) | TikTok webhook |
| `config/socialMedia` | sabit | **Düz metin** `facebookPageToken`, `instagramToken` (`tokenStore.ts:19-27`) | `token`, `update-token` rotaları |
| `config/socialAutoShare`, `socialCategoryRules`, `socialFacebookApps`, `socialPlaces`, `socialAgentSettings/ShadowRuns`, `socialDecisionLog`, `accountCenter*` | — | Eski ayarlar, BYO FB app (şifreli secret/token: `facebookAppStore.ts:195,206`), vekil editör, Hesap Merkezi | çeşitli |
| `cmsAuditLogs` | otomatik | Sosyal denetim kayıtları (`accounts/audit.ts:114-123`) | `writeSocialAudit` |

**firestore.rules:** sosyal koleksiyonların hepsi `allow read, write: if false` (`firestore.rules:379-426`, `447-473`). `config`, `smmQueue`, `socialWebhookEvents`, `socialFacebookApps`, `socialCategoryRules`, `socialPlaces` için **açık kural yok** → Firestore varsayılanı reddeder (güvenli ama belgelenmemiş).

**Postgres (drizzle, yalnız site içi sosyal grafik):** `src/db/schema/socialGraph.ts` — `userProfiles` (:15), `userPublisherFollows` (:49), `articleLikes` (:67), `savedArticles` (:86), `articleComments` (:102), `socialEvents` (:124). Erişim `src/services/social/socialGraphRepository.ts`. Platform hesaplarıyla ilişkisi yok.

**Boşluklar:** şema TypeScript tipleriyle tanımlı, merkezi şema/migrasyon yok; `parseSocialAccount` geçersiz belgeyi sessizce `null` döndürür (`types.ts:271-281`) → bozuk kayıt listelerde görünmez olur. `smmQueue` iki farklı şemayı (otomasyon işi + Newsroom OS kaydı) aynı koleksiyonda tutar (bkz. §25). `workspaceId` hiçbir koleksiyonda yok.

**Durum: KISMİ**

---

## 2. SocialAccount modeli

- Platformlar: `facebook | instagram | threads | youtube | tiktok` (`accounts/types.ts:14`). **X yok.**
- Bağlantı yöntemleri ve platform eşleşmesi: `types.ts:17-37`. Durumlar `active | paused | needs_reauth | disabled` (`:39`).
- Ayrık birleşim tipi: `FacebookPageAccount`, `InstagramFacebookLoginAccount`, `InstagramLoginAccount`, `ThreadsAccount`, `YouTubeAccount`, `TikTokAccount` (`:117-163`); ortak alanlar `:82-115`.
- Sahiplik: `ownerUid | publisherId | central | citySlug` — öncelik sırası `ownershipKind` (`:64-71`), normalize `:74-80`.
- Kimlik: `accountIdFor = platform_externalId` (`:244-247`), `externalId` regex `^[0-9A-Za-z_-]{1,64}$` (`:237`). Okumada belge kimliği ↔ alanlar çapraz doğrulanır (`:280`, `:318`, `:323`, `:336`, `:341`, `:345`).
- Tarayıcıya giden şekil `SocialAccountPublic` (`:169-195`) token içermez; `publishPermissionState` yalnız platformun bildirdiği izinlerden türetilir (`:230-235`).

**Boşluklar:** Kimlik global tekil (`platform_externalId`) → aynı Facebook sayfası/IG hesabı **tek bir sahipliğe** bağlanabilir; başka sahiplik `owned_elsewhere` ile reddedilir (`connect/connectionStore.ts:131-132`). Çok kiracılı (workspace) modelde aynı varlığı iki çalışma alanının yönetmesi bu kimlik şemasıyla mümkün değil. `publishScope` tipi `unknown` (`types.ts:114`). Takipçi sayısı, profil resmi, platform URL'si gibi alanlar yok.

**Durum: VAR** (tek kiracı için sağlam; çok kiracıya uygun değil)

---

## 3. OAuth bağlantı modelleri (state, binding cookie, connection method)

- **Yeni akış state'i** `accounts/oauthState.ts`: 32 bayt rastgele state + ayrı 32 bayt bağlama değeri (`:83`, `:135-136`); Firestore'da yalnız **hash** saklanır (`:139`, `:146`); TTL 10 dk (`:31`); çerez `__Host-nh_social_oauth`, HttpOnly, SameSite=Lax (`:32`, `:96-102`).
- Tüketim transaksiyonla, **önce yakılır sonra değerlendirilir** (`:182-189`); süre, platform, bağlama (timing-safe `:161-165`, `:195`), yöntem, uid kontrolleri (`:191-207`).
- Callback: `connect/flows.ts:263-329`. `cms_session` varsa initiator ile eşleşmeli (`:282`); merkez/il sahipliği için oturum **zorunlu** (`:292-293`); kişisel/yayıncı bağlantılarında yalnız bağlama çerezi + state uid'ine güvenilir (yorum `:278-281`). Başlatanın **güncel** yetkisi yeniden kontrol edilir (`:300-301`).
- Facebook sayfa seçimi ikinci bir tek kullanımlık oturumla yapılır (`connectSessions.ts:43-66`, çerez `__Host-nh_social_select` `:21`); seçimde kullanıcı tokenı silinir (`:183`).
- **Eski BYO FB app akışı** (Faz 00.1): `src/lib/social/legacyFacebookAppOAuthState.ts:44-76` aynı desen; tüketimde `cms_session` uid **zorunlu** (`:113`); callback `api/admin/social/facebook-app/callback/route.ts:66-97` ve güncel `system:settings` kontrolü.
- Bağlantı yöntemi sabit eşleme: `flows.ts:81-87` (`instagram → instagram_login`).

**Boşluklar:** PKCE hiçbir akışta yok (`grep code_verifier` boş). ⚠️ Callback sonrası bağlama çerezi temizlenmiyor — `outcome(...)` çağrıları boş çerez listesiyle döner (`flows.ts:244-250`, `:287-329`); state tek kullanımlık olduğu için risk düşük, hijyen eksik. ⚠️ BYO callback Meta'nın `error_description` metnini admin yönlendirmesine taşır (`facebook-app/callback/route.ts` `oauthErrorDesc`), yeni akış ise bunu bilerek yapmaz (`flows.ts:217`).

**Durum: VAR**

---

## 4. Provider adapter'ları

| Platform | Dosya | Giriş fonksiyonları |
|---|---|---|
| Facebook | `src/lib/social/facebook.ts` (954 satır) | `publishToFacebook` :922, `publishFacebookStory` :944, `testFacebookPost` :758 |
| Instagram | `src/lib/social/instagram.ts` (577) | `publishToInstagram` :550, `publishInstagramStory` :567 |
| Threads | `src/lib/social/threads.ts` (401) | `publishToThreads` :386 |
| X | `src/lib/social/twitter.ts` (189) | `publishToTwitter` :113 — env `X_API_KEY…` (:118-121) |
| Reels/Video (FB/IG/Threads) | `src/lib/social/reelAdapters.ts` | :44, :49, :99, :136, :183 |
| YouTube | `src/lib/social/youtubeShorts.ts` | `publishYouTubeShort` :159 |
| TikTok | `src/lib/social/tiktokPublish.ts`, `tiktokService.ts` | `publishTikTokVideo` :183, `publishTikTokForNews` :198 |
| Bağlantı istemcileri | `accounts/connect/{facebookLogin,instagramLogin,threadsOAuth,googleOAuth,tiktokOAuth,metaHttp}.ts` | — |

Ortak nokta yalnız sonuç tipi `SocialPublishResult` (`src/lib/social/types.ts:25`) ve hedef çözümleme `resolvePublishTarget` (`accounts/resolvePublishTarget.ts:166`). Yetenek matrisi `accounts/capabilities.ts:67-78` (`ADAPTER_IMPLEMENTED`).

**Boşluklar:** **Ortak adapter arayüzü yok** (`publish/validate/refresh/revoke/fetchMetrics` sözleşmesi yok); yönlendirme `publishOneSocial.ts` (1210 satır) içinde platform başına `if` blokları ve `t as never` tip kaçışlarıyla yapılır (`publishOneSocial.ts:1010`, `:1019`, `:1034`, `:1113`). Meta için `metaHttp.ts` 15 sn timeout veriyor (`:81`) ama `X-App-Usage` / `X-Business-Use-Case-Usage` hız sınırı başlıkları hiçbir yerde okunmuyor. `appsecret_proof` yok.

**Durum: KISMİ**

---

## 5. API route'ları

Yetki yardımcıları: `requireActor` (herhangi bir Firebase kullanıcısı + mutasyonda same-origin; `connect/actorRoute.ts:7-17`), `requireAccountManager` (`system:settings` + kapsamsız CMS + same-origin; `connect/routeHelpers.ts:48-60`), `verifyCmsToken(req, perm)`, `isNewsroomAuthorized` (`src/lib/newsroomAuth.ts:32-56`).

| Rota | Metot | Yetki | Amaç |
|---|---|---|---|
| `/api/social/accounts`, `…/[id]`, `…/[id]/check`, `…/[id]/reconnect`, `…/connect`, `/api/social/facebook-pages` | GET/PATCH/DELETE/POST | `requireActor` + `canManageAccount` | Kişisel/yayıncı/il hesapları bağlama, durdurma, kaldırma |
| `/api/social/rules`, `…/[id]`, `…/preview` | GET/POST/PATCH/DELETE | `requireActor` + `ruleScopeProblem` | Hesaba bağlı otomasyon kuralları |
| `/api/social/share`, `/targets`, `/history`, `/news`, `/me` | POST/GET | `requireActor` | Manuel paylaşım, hedef listesi, geçmiş |
| `/api/social/eligibility` | POST | `verifyCmsToken('news:publish', scopeAware)` | Haberin sosyal uygunluk bayrağı |
| `/api/social/facebook`, `/instagram` | POST | `isNewsroomAuthorized` | Eski tek hedefli yayın |
| `/api/social/test` | GET/POST | `isNewsroomAuthorized`; production'da 404 | Test yayını |
| `/api/social/webhooks/meta` | GET/POST | verify token / `X-Hub-Signature-256` | DM webhook |
| `/api/social/webhooks/tiktok` | POST | `TikTok-Signature` HMAC + yaş | Yayın durumu / yetki kaldırma |
| `/api/social/article/*`, `/comments*`, `/publisher/*` | GET/POST/DELETE | `requireSocialUser` (`social/apiAuth.ts`) | Site içi sosyal grafik (Postgres) |
| `/api/admin/social/accounts*`, `…/facebook-pages`, `…/connect`, `…/[id]/reconnect` | GET/PATCH/POST | `requireAccountManager` | Merkezi hesap yönetimi |
| `/api/admin/social/oauth/[platform]/callback` | GET | state + bağlama çerezi + `cms_session` | OAuth dönüşü |
| `/api/admin/social/automation/{rules,jobs,preview,handoff}` | GET/POST/PATCH/DELETE | `requireAccountManager` | Merkezi otomasyon |
| `/api/admin/social/{comments,inbox/*,publish-records*,agent*,threads-identity,places}` | GET/POST/PUT | `requireAccountManager` | Moderasyon, gelen kutusu, belirsiz kayıtlar, vekil editör |
| `/api/admin/social/{reels/*,story-projects/*,media-projects/*}` (~30 rota) | GET/POST/… | çoğu `requireAccountManager`; `reels/{news,share,template-prefs}`, `scheduled-shares`, `tiktok`, `network/city` → `requireActor` | Video/kart üretimi, planlı paylaşım, TikTok diyaloğu |
| `/api/admin/social/force-reshare` | POST | CMS `news:publish` **veya** `CRON_SECRET` (`route.ts:170-179`) | Yeniden paylaşım |
| `/api/admin/social/token` | GET/POST | `system:settings` (`route.ts:59`, `:81`) | Eski FB/IG tokenını **düz metin** yazar (`:107`) |
| `/api/admin/social/update-token` | POST | yalnız `CRON_SECRET`, `!==` karşılaştırma (`route.ts:20`) | Eski tokenı **düz metin** yazar (`:37`), denetim kaydı yok |
| `/api/admin/social/facebook-app`, `…/oauth`, `…/callback` | GET/POST/DELETE | `system:settings`; callback state + `cms_session` | BYO Facebook uygulaması |
| `/api/admin/social/{auto-share,category-rules}` | GET/PUT | `news:read` / `news:edit` | Eski otomatik paylaşım ayarları |
| `/api/admin/social/diagnose` | GET | `news:edit` | Token/izin teşhisi |
| `/api/admin/social/test-facebook` | GET/POST | `isNewsroomAuthorized`; GET → POST (`route.ts:45-47`) | **Gerçek** FB test paylaşımı |
| `/api/cron/social-automation` | GET/POST | `CRON_SECRET` (`===`, `route.ts:25-28`) veya `isNewsroomAuthorized` | Paylaşılan worker tick |
| `/api/cron/social` | GET/POST | `isNewsroomAuthorized` (`route.ts:805`) | Eski Onyeditivi cron'u |
| `/api/admin/os-ops?resource=smm-queue` | GET/POST | `social:view` / `social:publish` (`os-ops/route.ts:44-47`, `:155-164`) | "Paylaşım Kuyruğu" ekranı |
| `/api/social-engagement/[id]` | GET | herkese açık | Haber sayfasında platform sayıları + onaylı yorumlar |

⚠️ **Yeni bulgu (Yüksek):** `isNewsroomAuthorized` GET/HEAD isteklerinde `ai:use` izni olan **her** CMS kullanıcısını kabul eder (`newsroomAuth.ts:51-54`). `ai:use` `author` ve `video_editor` rollerinde de var (`src/types/cms.ts:160`, `:166`). Bu üç rota GET'i yayın işine bağlar: `/api/admin/social/test-facebook?newsId=…` (`route.ts:45-47` → `testFacebookPost` → `publishToFacebook`, `facebook.ts:876`), `/api/cron/social` (`route.ts:818`) ve `/api/cron/social-automation` (`route.ts:68`). Sonuç: yazar rolündeki bir kullanıcı kurumsal Facebook sayfasına test gönderisi attırabilir veya eski/yeni yayın döngüsünü tetikleyebilir. `/api/social/test` production'da 404 döndüğü için hariç.

**Durum: KISMİ** (yetki deseni tutarlı değil: 5 ayrı mekanizma)

---

## 6. Token yönetimi

- Yeni sistem: tek kayıt `socialAccountSecrets/{id}` (`secretStore.ts:46-48`); token türleri `facebook_page | instagram_user | threads_user | youtube_refresh | tiktok_refresh` (`secretStore.shared.ts:26`). YouTube ve TikTok'ta yalnız **refresh token** saklanır; erişim tokenı yayın anında üretilip saklanmaz (`resolvePublishTarget.ts:211-243`).
- Okuma/şifre çözme yalnız sunucuda; hata durumunda `null` (`secretStore.ts:87-94`). Yayın öncesi `status === 'active'` ve `tokenExpiresAt` kontrolü (`resolvePublishTarget.ts:185`, `:188`).
- Bağlantı kesme: sır silinir, hesap `disabled`, kuyruktaki işler iptal (`actorSocial.ts:120-161`); yalnız TikTok platformda revoke edilir (`:125`, `:164-181`). `GOOGLE_OAUTH_REVOKE_URL` tanımlı (`graphConfig.ts:57`) ama **hiç kullanılmıyor**.
- Eski sistem: `config/socialMedia` düz metin → env yedeği (`tokenStore.ts:33-55`), 5 dk bellek önbelleği (`:9`); Threads ve IG kimliği yalnız env (`resolvePublishTarget.ts:113-122`); X yalnız env (`twitter.ts:118-121`).

**Boşluklar:** iki paralel token deposu; FB kullanıcı tokenı saklanmadığı için sayfa tokenı düşerse yeniden bağlama gerekir (bilinçli). Google/Meta revoke yok.

**Durum: KISMİ**

---

## 7. Token şifreleme

- `src/lib/crypto/secretCrypto.ts`: AES-256-GCM, 12 bayt rastgele IV, `iv:tag:data` hex (`:29-37`), çözmede auth tag doğrulanır (`:39-51`).
- Anahtar yoksa yazma reddedilir, düz metin yedeği yok (`secretStore.ts:58`, `:60-62` şifreli metnin düz metni içermediğini de kontrol eder).

**Boşluklar:** ⚠️ **AAD yok** — şifreli metin hesap kimliğine bağlı değil; bir belgedeki şifreli metin başka hesabın belgesine kopyalanırsa sorunsuz çözülür (Firestore yazma yetkisi gerektirir, düşük olasılık). Anahtar sürümü/rotasyonu yok, `GMAIL_TOKEN_ENCRYPTION_KEY`'e geri düşer (`secretCrypto.ts:9-12`), 64 hex'ten uzun anahtar sessizce kırpılır (`:18`). Eski `config/socialMedia` düz metin (S1/S4).

**Durum: KISMİ**

---

## 8. Token yenileme

- `accounts/tokenRefresh.ts`: yalnız Instagram Login ve Threads (`:50-54`); 15 gün pencere, en az 24 sa yaş, 6 sa geri çekilme, tick başına 3 (`:28-32`). Transaksiyonel lease (`:89-96`), yeni token şifrelenip son kullanma ile **tek transaksiyonda** yazılır (`:134-140`); 190 → `needs_reauth` (`:125-130`); her sonuç denetim kaydına (`:145-154`).
- YouTube: yayın anında refresh → access (`googleOAuth.ts:151-157`). TikTok: yayın anında refresh; TikTok refresh tokenı döndürürse yenisi yazılır (`tiktokOAuth.ts:277-299`).
- Facebook sayfa tokenı: yenileme yok (süresiz kabul; `tokenRefresh.ts:10-11`).

**Boşluklar:** ⚠️ Süresi dolmuş hesap sorgusu durum filtresi ve sıralama olmadan `limit(10)` (`tokenRefresh.ts:65`): süresi dolmuş ve zaten `needs_reauth`/`disabled` olan ≥10 hesap varsa yeni süresi dolan **aktif** hesaplar hiç işaretlenmez (açlık). Aynı desen `due` sorgusunda `limit(20)` (`:75`). TikTok rotasyonu kilitsiz ve iki ayrı yazma (`tiktokOAuth.ts:292-297`, `.catch(() => undefined)` ile metaveri hatası yutuluyor) — eşzamanlı iki yayın eski refresh tokenı kullanabilir (SECURITY S9).

**Durum: KISMİ**

---

## 9. Hesap bağlama akışları

| Platform | Akış | Kod |
|---|---|---|
| Facebook | FB Login (opsiyonel `config_id`, `oauthConfig.ts:56-58`) → kod değişimi + uzun ömürlü kullanıcı tokenı (`facebookLogin.ts:49-78`) → izin kontrolü → sayfa listesi → seçim oturumu → sayfa tokenı + `debug_token` (`flows.ts:348-383`, `:558-623`) | `facebookLogin.ts`, `connectSessions.ts` |
| Instagram | Instagram Login → kısa → uzun token (`instagramLogin.ts:32-77`) → profesyonel hesap kontrolü (`flows.ts:385-417`) | `instagramLogin.ts` |
| Threads | Threads OAuth → uzun token → kapsam doğrulama (`threadsOAuth.ts:29-84`) | `threadsOAuth.ts` |
| YouTube | Google OAuth `access_type=offline`, `prompt=consent select_account` (`googleOAuth.ts:106-109`); refresh token yoksa veya >1 kanal varsa red (`flows.ts:470-473`) | `googleOAuth.ts` |
| TikTok | Login Kit v2; yalnız refresh token saklanır (`tiktokOAuth.ts:10`) | `tiktokOAuth.ts` |
| Eski (legacy) | `legacyMigration.ts` Onyeditivi kimliklerini `connectionMethod:'legacy'` kaydı olarak ekler (`:90`); OAuth'a geçiş yalnız açık "yeniden bağla" ile (`connectionStore.ts:124-129`) | — |

Kayıt tek transaksiyonda (`connectionStore.ts:117-…`), şifreleme transaksiyondan önce (`:100-107`), test ortamında izin listesi (`:110`).

**Boşluklar:** ⚠️ `instagram` + `facebook_login` (sayfaya bağlı IG) tip olarak var (`types.ts:124-128`) ama **yeni bağlantı yolu yok** — `METHOD_FOR_PLATFORM.instagram = 'instagram_login'` (`flows.ts:83`) ve `connectionStore.ts:156-166` yalnız `instagram_login` üretir. CURRENT_STATE'deki "FB Login (sayfaya bağlı) ve Instagram Login" ifadesindeki ilk yol bugün yalnız legacy kayıtlar için geçerli. Bir seçim oturumu tek sayfa bağlar (`connectSessions.ts:183`) → N sayfa için N kez OAuth. X bağlantı akışı yok.

**Durum: KISMİ**

---

## 10. Hesap discovery

- Facebook: `/me/accounts` imleçle sayfalanır, `paging.next` (token içerir) izlenmez (`facebookLogin.ts:105-130`); `tasks` içinde gerekli görev yoksa sayfa seçilemez (`flows.ts:590`). Seçim ekranı 25'lik sayfalar (`flows.ts:539-556`), oturumda en çok 1000 sayfa (`connectSessions.ts:58`).
- YouTube: `channels?mine=true&maxResults=5` (`googleOAuth.ts:170-176`).
- Instagram/Threads/TikTok: discovery yok — giriş yapan tek kimlik bağlanır.

**Boşluklar:** FB sayfasına bağlı `instagram_business_account` keşfi, Business Manager (`/me/businesses`, `owned_pages`) keşfi ve toplu seçim yok. 60 IG hesabının her biri ayrı Instagram Login gerektirir.

**Durum: KISMİ**

---

## 11. Platform kimlikleri

Her yerde **string**. Doğrulamalar: `externalId` regex (`types.ts:237`), hesap kimliği regex (`accountStore.ts:18`), FB sayfa id `^[0-9]{1,30}$` (`facebookLogin.ts:120`), IG kullanıcı id `^[0-9]{1,40}$` ve `String(r.user_id)` (`instagramLogin.ts:89-90`), webhook sahibi id `^[0-9]{1,40}$` (`inbox/store.ts:450`), haber id `^[A-Za-z0-9_-]{1,128}$` (`jobs.ts:32`, `publishLedger.ts:31`). `Number()` dönüşümü bulunmadı (ARCHITECTURE.md ile uyumlu).

**Durum: VAR**

---

## 12. Publishing

- Merkez: `publishOneSocial` (`publishOneSocial.ts:462`). Hedefli yayın → `publishToTarget` (ledger claim → hedefi yeniden çöz → adapter; legacy'e düşmez, `:959-979`, `accounts/targetedPublish.ts:179`). Hedefsiz çağrı → legacy kimlik + ortak ledger kilidi (`:950-958`, `legacyLock.ts:79`).
- Hedefli çağrı yalnız yetkili manuel paylaşımda (`publishOneSocial.ts:482-484`); otomasyon çağrıları ayrıca doğrulanır (`:480-482`, `:368`).
- Sonuç sınıflama: istisna / id'siz başarı / ağ hatası / 5xx → `uncertain`, asla otomatik tekrar yok (`publishLedger.ts:238-249`).
- Eski FB yolu için ek hız sınırı 20/gün, 2/saat (`facebookRateLimit.ts:15-16`, kullanım `facebook.ts:593`).

**Boşluklar:** ⚠️ X ledger dışında: `wantTw` varsayılan **açık** (`publishOneSocial.ts:623`), tek koruma haber belgesindeki `twitterTweetId` alanı (`:628`, transaksiyonsuz), çağrı `:1028`. Haber yayımlanınca `after(() => publishOneSocial(id))` hedefsiz çağrı yapar (`api/admin/news/[id]/route.ts:705`, `:797`) → Çanakkale/hikâyeye uygun haberler X'e de gider. ⚠️ `uncertain` sınıflaması Türkçe hata metni regex'ine bağlı (`publishLedger.ts:217-231`, ör. `, kod (1|2)`): adapter mesajı değişirse kesin hata "belirsiz"e veya tersine kayabilir.

**Durum: KISMİ**

---

## 13. Scheduling

- Planlı paylaşım `scheduledShares.ts`: aynı `smmQueue`, id `plan__{haber}__{hesap}__{biçim}` (`:22`), `kind: scheduled_share`, `autoDueAt` = plan saati; hedef başına transaksiyon, en çok 30 hedef (`:24-60`). Video/kart planlama anında hazırlanır (yorum `:4-5`).
- Çalıştıran: 5 dk worker tick (`automation/jobs.ts:27-29` `WORKER_KINDS`).
- Otomasyonda sessiz saat ve aralık ertelemesi (`automation/limits.ts:30-41`, `:78-95`, saat dilimi `Europe/Istanbul` `:13`).

**Boşluklar:** Platformun kendi zamanlama API'si (FB `scheduled_publish_time`, YT `publishAt`) kullanılmıyor; doğruluk 5 dk tick + tick başına 3 iş sınırına bağlı (§24). Takvim görünümü yok.

**Durum: KISMİ**

---

## 14. Automation (kurallar, events, vekil editör)

- Kural modeli `automation/types.ts:83-113` (sahiplik hesaptan kopyalanır `:86-87`; `enabledAt` sonrası haberler, backfill yok `:94-95`; günlük 1–50, aralık 5 dk–24 sa). En çok 500 kural (`ruleStore.ts:27`), etkin kurallar 30 sn önbellek (`:46-51`).
- Olay: haber yazıldığında `onNewsWritten` (`automation/events.ts:134`) → deterministik iş (`events.ts:49-122`) → `after()` içinde en çok 3 iş (`:156-167`). Çağıranlar: `api/admin/news/route.ts:368`, `news/[id]/route.ts:653`, `:880`, `:892`, `news-queue/[id]/approve/route.ts:132`, `social/eligibility/route.ts:71`, `services/newsDraftService.ts:922`.
- Güvence: `reconcile.ts` `publishedAt` imleci, 2 dk gecikme, ≤3 sayfa/tick (`reconcile.ts:30-34`, `:138-144`).
- Sınırlar: hesap başına en sıkı kural geçerli (`limits.ts:52`), sayaç rezervasyonu (`:78`) ve iadesi (`:97`).
- Legacy devir: `socialAutomationState/legacyHandoff` (`handoff.ts:46-95`).
- Vekil editör: yalnız gölge mod, yayın yok, `SOCIAL_AGENT_SHADOW_ENABLED=1` olmadan çalışmaz (`agent/tick.ts:1-9`, `:40`, `:68-69`).

**Boşluklar:** Kural sahipliği oluşturma anında kopyalanır; hesap sahipliği değişirse kural eski sahiplikle kalır (`types.ts:86-87`). Canlıda 0 açık kural (CURRENT_STATE) → yeni otomasyon yolu üretimde fiilen çalışmıyor, yayınlar legacy + manuel yoldan.

**Durum: VAR** (kapalı)

---

## 15. Analytics

- Gönderi başına etkileşim okuma: FB/IG/Threads/YT (`engagement/fetchers.ts:276`), 7 günlük pencere (`engagement/model.ts:24`), yaşa göre 30 dk → 24 sa aralık (`:128-131`), tick başına 6 (`engagement/store.ts:52`, `:98`). İzin kapsamları `model.ts:90-110`.
- Herkese açık özet: `/api/social-engagement/[id]` (`route.ts:19`) → `readPublicEngagement` (`store.ts:234`); admin özeti `recentEngagement` (`:279`).

**Boşluklar:** Hesap düzeyi analitik (takipçi, erişim, demografi) yok; zaman serisi saklanmıyor (yalnız son değer); 7 günden sonra okuma durur; dışa aktarma/rapor yok. Tick başına 6 okuma × 288 tick ≈ 1.700/gün tavanı.

**Durum: KISMİ**

---

## 16. Inbox

- DM: Meta webhook → `ingestMessagingWebhook` (`inbox/store.ts:442`), mesaj kimliğiyle idempotent; 90 gün saklama ve tick'te süpürme (`:70`, `:705`). Abonelik `subscribed_apps` yalnız `messages` alanı (`inbox/platform.ts:126-130`).
- Yorum gelen kutusu: polling ile gelen `socialComments` üzerinden; cevap/gizle (`store.ts:337`, `:370`), AI taslak (`:393`, `inbox/ai.ts`), otomatik cevap env + duraklatma anahtarı arkasında (`:172-183`), tick başına 5 (`:69`, `:674`). Belirsiz gönderim onayı (`:412`).
- Hesap Merkezi (`src/lib/accountCenter/*`) ayrı bir şeydir: NaHaber'in **kendi** uygulama içi hesapları (`accountCenter/model.ts:1-14`).

**Boşluklar:** ⚠️ `listConversations` hesap/sahiplik filtresi olmadan tüm konuşmaları döndürür (`inbox/store.ts:540-546`); bugün yalnız merkez yöneticiler erişebildiği için sızıntı yok, il/yayıncı/workspace erişimi açılırsa olur (SECURITY S10). Atama, etiket, SLA, okunma durumu yok.

**Durum: KISMİ**

---

## 17. Comments

- Platform yorumları: polling ile `socialComments`'e `pending` olarak yazılır; editör onaylarsa haber sayfasında gösterilir (`engagement/store.ts:29`, `:253`, `:302`; en çok 30 onaylı `model.ts:25`). Rota `/api/admin/social/comments` (`requireAccountManager`).
- Site içi yorumlar ayrı: Postgres `articleComments` (`socialGraph.ts:102`), `/api/social/comments` (`requireSocialUser`).

**Boşluklar:** Yorumlar için webhook (`feed`/`comments` alanı) yok → gecikme polling aralığına bağlı; 7 gün sonra yeni yorum gelmez. IG hesaplarının çoğunda yorum izni eksik (CURRENT_STATE).

**Durum: KISMİ**

---

## 18. Webhooks

- Meta: `api/social/webhooks/meta/route.ts` — GET verify token timing-safe, ≥16 karakter (`inbox/webhookAuth.ts:15-25`); POST `X-Hub-Signature-256`, FB veya IG app secret (`:11-13`, `:27-36`); 512 KB sınır (`route.ts:18`, `:30`); 500 → Meta tekrar dener, idempotent (`:44-48`).
- TikTok: `TikTok-Signature t=…,s=…` HMAC timing-safe, 73 sa yaş (`tiktokWebhookAuth.ts:18`, `:39-47`); olay idempotency `socialWebhookEvents` (`tiktokWebhook.ts:169`); `authorization.removed` → `needs_reauth` + sır silme (`:5`).

**Boşluklar:** ⚠️ Meta webhook yalnız `entry.messaging` işler (`inbox/store.ts:448-450`); `entry.changes` (yorum, mention, sayfa olayları) yok sayılır. ⚠️ **Meta Data Deletion / Deauthorize callback rotası yok** (`grep signed_request|deauthoriz|data_deletion` boş) — App Review ve KVKK için gerekli. Meta webhook'unda `socialWebhookEvents` kullanılmıyor (mesaj kimliği idempotency'si var, ama teslimat düzeyi yok). TikTok gelecekteki zaman damgalarını reddetmiyor (`tiktokWebhookAuth.ts:47` yalnız geçmişe bakar). Gövde tamamen okunduktan sonra boyut kontrolü (`meta/route.ts:29-30`).

**Durum: KISMİ**

---

## 19. Permissions

- CMS izinleri: `social:view | social:publish | social:manage` tanımlı (`src/types/cms.ts:102-104`); `super_admin` üçü (`:125`), `managing_editor` view+publish (`:140`), `editor` yalnız view (`:152`).
- Sosyal hesap yönetimi **`system:settings`** ile (`accounts/authz.ts:21-27`) — `social:manage` bilinçli olarak kullanılmıyor (`authz.ts:8-9`). Kapsamlı (il/kategori) personel reddedilir (`:25`).
- Menü `social:view` ile gösteriliyor (`components/admin/CMSSidebar.tsx:178-181`) → editör menüyü görür, sunucu 403 verir (KNOWN_ISSUES K13).
- `social:view` yalnız `os-ops` smm-queue listesinde (`os-ops/route.ts:45`), `social:publish` yalnız orada enqueue'da (`:156`) kullanılıyor.
- Hesap düzeyi: `canManageAccount` / `canPublishToAccount` / `canViewAccount` / `canUseForManual` (`accounts/access.ts:53-85`); yeni bağlantı sahipliği yalnız aktörün haklarından (`:94-105`).

**Boşluklar:** Beş ayrı yetki mekanizması (§5). `ai:use` ile GET yayın tetikleme (§5 ⚠️). `canManageSocialAccountOwnership` sahiplik parametresini yok sayar (`authz.ts:30-35`, `_ownership`).

**Durum: KISMİ**

---

## 20. User ownership

Sahiplik dört tür: kişisel (`ownerUid`), yayıncı (`publisherId`), merkez (`central`), il (`citySlug`) (`types.ts:51-80`). Aktör hakları sunucuda Firebase + CMS rolü/kapsamı + yayıncı üyeliğinden türetilir (`accounts/actor.ts:17-34`, `:48-62`), istemci gövdesinden asla (`access.ts:93`). Kişisel hesap yalnız sahibine (`access.ts:65`), il yöneticisi yalnız kendi iline (`:71`, `:103`), merkez kuralı yalnız merkez yöneticisi (`:143`). Kişisel hesap kural günlük sınırı 10 (`:130`). OAuth state kişisel hesabı başkasına bağlamayı engeller (`oauthState.ts:131`).

**Boşluklar:** Sahiplik devri (ör. il → merkez) için akış yok; `owned_elsewhere` ile kilitlenir (`connectionStore.ts:131-132`). Canlıda kişisel/yayıncı hesap 0 (CURRENT_STATE) → bu yollar üretimde denenmemiş.

**Durum: VAR**

---

## 21. Workspace desteği

`workspaceId`/`tenantId`/`organizationId` sosyal kodda hiç geçmiyor (`grep` boş). Kiracı benzeri tek ayrım sahiplik türü (§20). Merkez yönetici tüm il/yayıncı hesaplarını görür (`access.ts:69-71`, `:84`); gelen kutusu, defter, kuyruk listeleri global (`inbox/store.ts:540`, `publishLedger.ts:282`, `jobs.ts:397`).

**Durum: YOK**

---

## 22. Audit logs

`writeSocialAudit` → `cmsAuditLogs` (`accounts/audit.ts:114-123`); ~70 eylem türü (`:13-83`), sırlar `redactSecrets` ile maskelenir (`:99-112`). Yazma hatası yutulur, işlem devam eder (`:119-122`). Token yenileme, OAuth başlat/callback, hesap oluştur/bağla/kes, kural değişiklikleri, belirsiz onay, gelen kutusu eylemleri kayıtlı.

**Boşluklar:** ⚠️ Denetim kaydı **yok**: `update-token` (`route.ts:17-43`), `facebook-app` POST/DELETE ve callback, `auto-share`, `category-rules`, `test-facebook`, `force-reshare` cron yolu. Kayıtta IP, user-agent, istek kimliği, workspace yok; `actorLabel = actorId` (`:103`). Sorgulama/saklama politikası yok. `social.account.disconnect` birleşimde iki kez (`:18`, `:37`, zararsız).

**Durum: KISMİ**

---

## 23. Workers (Railway scripts)

- `scripts/worker/reel-worker.ts`: `reelJobs` kuyruğunu izler, yalnız video render; Neon bayrağı `reel_jobs_owner` (`:1-15`). Sosyal paylaşım yapmaz.
- `scripts/worker/crawler-tick.ts`: haber crawler'ı, `crawler_tick_owner` bayrağı (`:1-9`). Sosyal kodu yok.
- Sosyal işlerin tamamı Next.js süreci içinde: cron tick + `after()`.

**Boşluklar:** Ayrı yayın / token / etkileşim / gelen kutusu worker'ı yok (ARCHITECTURE hedef 3). Tick Next.js isteği içinde 200 sn bütçeyle çalışır (`automation/worker.ts:37`, `route.ts:23` `maxDuration=300`).

**Durum: KISMİ**

---

## 24. Cron görevleri

| Rota | Repo'daki program | Gerçek program | Ne yapar |
|---|---|---|---|
| `/api/cron/social-automation` | `vercel.json:127-130` `*/5` | Coolify Scheduled Task `*/5` (CURRENT_STATE §1; repo'da değil) | `runAutomationTick` → lease kurtarma (`worker.ts:103`), token yenileme (`:112-113`), reconcile (`:122`), ≤3 iş (`:35`, `:127-133`), etkileşim (`:141-155`), gelen kutusu (`:159-167`); ardından vekil editör gölge (`route.ts:41-50`) ve Hesap Merkezi (`:51-60`) |
| `/api/cron/social` (eski) | yok | Coolify listesinde yok | Çanakkale haberlerini FB/IG'ye (`route.ts:1-16`, `:802-819`) — elle/GET ile tetiklenebilir |
| `/api/cron/reel-jobs-sweep` | `vercel.json` `*/5` | Coolify | Reel işleri (sosyal değil) |

**Boşluklar:** Program kaynağı repo dışında (Coolify paneli); `vercel.json` artık canlıyı yansıtmıyor. Tek tick tüm işleri sırayla yapar; tick'ler arası küresel kilit yok (iş claim'leri transaksiyonel olduğu için çift yayın yok, ama paralel tick'ler token/etkileşim bütçesini paylaşır). Saatte en çok 36 otomasyon yayını (3 × 12) — K15.

**Durum: KISMİ**

---

## 25. Queue sistemi (smmQueue, publish ledger, lease, uncertain)

- **İş kuyruğu** `smmQueue`: deterministik id `auto__{haber}__{hesap}__{biçim}` (`jobs.ts:68`), `plan__…` (`scheduledShares.ts:22`). Durumlar `queued|processing|published|failed|cancelled|uncertain|skipped|awaiting_approval` (`jobs.ts:36`). Claim transaksiyonel, 10 dk lease, en çok 3 deneme (`:30-31`, `:191-247`). Sonuç yalnız lease sahibi `attemptId` ile yazılır (`:255-262`). Lease kurtarma defterle karar verir: defter yoksa yeniden kuyruk, başarılıysa yayınlandı, aksi halde `uncertain` (`:287-317`). Hesap kesilince kuyruk iptal (`:333-340`).
- **Yayın defteri** `socialPublishRecords`: id `{haber}__{hesap}__{biçim}` (`publishLedger.ts:55`), canlı lease → `in_progress`, süresi geçmiş `publishing` → `uncertain` (`:123-136`), `succeeded` yalnız `force` ile aşılır (`:141`), `uncertain` yalnız tam kayıt kimliği + attempt onayıyla (`:77-84`, `:139`). Geç gelen başarı `uncertain`'ı düzeltebilir (`:183-190`). Operatör listesi/yeniden yayın `uncertainRecords.ts:37`, `:75`.
- **Redis/BullMQ yok.**

**Boşluklar:** ⚠️ **"Paylaşım Kuyruğu" ekranının kök nedeni (K3):** `listSmmQueue` sıralama olmadan `col().limit(150)` okur, sonra bellekte `createdAt`'e göre sıralar (`services/newsroomOs/smmQueueService.ts:26-31`). Firestore belge kimliği sırasıyla ilk 150 belgeyi döndürdüğü için ekran rastgele/eski bir alt küme gösterir (`auto__…` önekli eski kayıtlar). ⚠️ `enqueueSmmItem` `kind` alanı olmayan kayıt yazar (`:41-55`), worker yalnız `account_automation | scheduled_share` alır (`jobs.ts:29`, `:230`) → os-ops'tan eklenen kayıtlar **asla işlenmez** ("publish worker bağlanınca işlenir" notu `os-ops/route.ts:161`). İki şema tek koleksiyonda. Dead-letter, öncelik, hesap bazlı eşzamanlılık ve platform hız sınırına göre geri çekilme yok.

**Durum: VAR** (defter + lease güçlü), kuyruk görünürlüğü **KISMİ**

---

## Eski (legacy / Onyeditivi) yol

- Kimlik: `config/socialMedia` düz metin + env (`tokenStore.ts:19-55`); BYO FB app şifreli (`facebookAppStore.ts:195`, `:206`), öncelik `facebookCredentials.ts:1-10`; IG/Threads kimliği env (`resolvePublishTarget.ts:113-122`); X env (`twitter.ts:118-121`).
- Tetikleyiciler: haber yayın `after()` (`api/admin/news/[id]/route.ts:705`, `:797`), `/api/cron/social` (programsız), `/api/social/{facebook,instagram}`, `force-reshare` cron yolu (`route.ts:248`), `test-facebook`.
- Köprü: hedefsiz çağrılar `legacyAccountId` ile yeni defterin kilidini paylaşır (`publishOneSocial.ts:469-474`, `legacyLock.ts:73-79`); haber belgesindeki eski alanlar (`twitterTweetId` vb.) okunur.
- Yazma uçları: `/api/admin/social/token` (`system:settings`, düz metin `:107`, denetimli) ve `/api/admin/social/update-token` (yalnız `CRON_SECRET`, `!==`, düz metin `:37`, denetimsiz).
- Ek koruma yalnız eski FB yolunda: 20/gün, 2/saat (`facebookRateLimit.ts:15-16`).

**Durum: KISMİ** — çalışıyor ve fiilen canlı yayınların ana yolu; emekliye ayırma planı ARCHITECTURE hedef 4.

---

## Öncelikli bulgular (önem sırasıyla)

1. **Yüksek — GET ile yayın tetikleme, `ai:use` yeterli.** `newsroomAuth.ts:51-54` GET'te `ai:use` kabul ediyor; `author`/`video_editor` rolleri bu izne sahip (`cms.ts:160`, `:166`). `/api/admin/social/test-facebook` GET → gerçek FB paylaşımı (`route.ts:45-47`), `/api/cron/social` (`:818`) ve `/api/cron/social-automation` (`:68`) GET'te yayın döngüsünü çalıştırır. Öneri: bu rotalarda GET'i kaldır veya `cron:trigger`/`system:settings` iste.
2. **Yüksek — Düz metin eski tokenlar, iki yazma ucu.** `config/socialMedia` (`token/route.ts:107`, `update-token/route.ts:37`); `update-token` denetimsiz ve timing-safe değil (`:20`). (S1/S4'ü genişletir: `token` rotası da düz metin yazıyor.)
3. **Yüksek — X ledger dışı ve varsayılan açık** (`publishOneSocial.ts:623`, `:628`, `:1028`), haber yayınında otomatik hedefsiz çağrı (`news/[id]/route.ts:705`).
4. **Yüksek — Meta Data Deletion/Deauthorize callback yok**; App Review ve KVKK için ön koşul.
5. **Orta — Token yenileme açlığı:** durum filtresiz `limit(10)` / `limit(20)` (`tokenRefresh.ts:65`, `:75`).
6. **Orta — TikTok refresh rotasyonu kilitsiz, iki ayrı yazma, metaveri hatası yutuluyor** (`tiktokOAuth.ts:292-297`).
7. **Orta — "Paylaşım Kuyruğu" yanlış alt küme gösteriyor** (`smmQueueService.ts:27`) ve os-ops kayıtları hiç işlenmiyor (`:41-55` ↔ `jobs.ts:29`).
8. **Orta — Ortak adapter arayüzü yok;** 1210 satırlık `publishOneSocial.ts`, `t as never` kaçışları, hız sınırı başlıkları okunmuyor.
9. **Orta — Meta webhook yalnız DM** (`inbox/store.ts:448-450`); yorumlar polling + 7 gün sınırı.
10. **Orta — Şifrelemede AAD ve anahtar sürümü yok,** Gmail anahtarına geri düşüş (`secretCrypto.ts:9-18`, `:29-37`).
11. **Orta — Denetim kaydı eksik uçlar:** `update-token`, `facebook-app*`, `auto-share`, `category-rules`, `test-facebook`; IP/UA yok (`audit.ts:99-112`).
12. **Orta — Workspace yok;** hesap kimliği global tekil (`types.ts:244-247`, `connectionStore.ts:131-132`), gelen kutusu/defter listeleri global (`inbox/store.ts:540`).
13. **Düşük — Sayfaya bağlı IG (`facebook_login`) için yeni bağlantı yolu yok** (`flows.ts:83`); tek oturum tek sayfa (`connectSessions.ts:183`).
14. **Düşük — `uncertain` sınıflaması Türkçe hata metni regex'ine bağlı** (`publishLedger.ts:217-231`).
15. **Düşük — Hijyen:** callback'te bağlama çerezi temizlenmiyor (`flows.ts:244-250`); `CRON_SECRET` karşılaştırmaları `===` (`cron/social-automation/route.ts:27`, `force-reshare/route.ts:173`); Google revoke sabiti kullanılmıyor (`graphConfig.ts:57`); PKCE yok.

## Belirlenemeyenler

- Coolify görev tanımları repo'da değil; `/api/cron/social`'ın başka bir yerden (harici cron, elle) çağrılıp çağrılmadığı koddan anlaşılamaz.
- `/api/admin/social/test-facebook` için canlıda CMS oturumu olan bir yazarın bu GET'i gerçekten kullanıp kullanmadığı (loglar incelenmedi). Bulgu kod düzeyindedir; canlıda denenmedi (paylaşım yasağı).
- Firestore TTL politikalarının (`ttlDeleteAt`) konsolda etkin olup olmadığı.
- `CRON_SECRET` sızıntısının (S11) geçerliliği.
