# Workspace API envanteri — Faz 02

Tüm uçlar `runtime=nodejs`, `dynamic=force-dynamic`. Yanıt başlıkları `Cache-Control: no-store` ve `Referrer-Policy: no-referrer`. Mutasyonlarda istek aynı kaynaktan gelmelidir. Hepsi önce oturum doğrular, sonra bayrağa bakar.

| Uç | Yöntem | İzin | Not |
|---|---|---|---|
| `/api/admin/social/workspaces` | GET | oturum | Seçici: türetilmiş alanlar + etkin üyelikler (bayrak açıksa) |
| `/api/admin/social/workspaces` | POST | platform super admin | Onboarding kapalıyken yalnız `isTest:true` |
| `/api/admin/social/workspaces/[id]` | GET / PATCH | `workspace:view` / `workspace:manage` | Rol ve izin listesini döner |
| `…/[id]/settings` | PATCH | `workspace:settings` (+ AI alanları için `ai:policy`) | Sağlayıcılar platform listesinin alt kümesi |
| `…/[id]/members` | GET / PATCH | `members:view` / `members:role` ya da `members:remove` | Kendi kaydını değiştiremez; son sahip korunur |
| `…/[id]/invitations` | GET / POST / DELETE | `members:invite` | E-posta gönderilmez; bağlantı bir kez döner |
| `/api/admin/social/workspaces/invitations/accept` | POST | oturum (doğrulanmış e-posta) | Tek kullanım, transaction |
| `…/[id]/brands` | GET / POST / PATCH | `brands:view` / `brands:manage` | NaHaber ağ markası salt okunur |
| `…/[id]/accounts` | GET | `accounts:view` | Yalnız herkese açık alanlar; token yok |
| `…/[id]/audit` | GET | `audit:view` | Son 100 kayıt |
| `…/[id]/media` | GET `?key=` | `media:view` | Anahtar alan kontrolü + 5 dk imzalı URL |
| `…/[id]/support` | POST / PATCH | platform admin talebi / sahip kararı (`ai:policy`) | ≤4 sa, gerekçe ≥20 karakter |
| `/api/admin/social/workspaces/platform` | GET | platform super admin | Yalnız sayılar ve üst veri |

## Değişen mevcut uçlar

Gelen kutusu, yorumlar ve moderasyon listeleri müşteri alanı kayıtlarını kurumsal ekrandan düşürür. Hesap listesine üye olunan alanlar eklenir. `social-platform-stats` müşteri hesaplarını saymaz. Hepsinin ayrıntısı: [WORKSPACE_ARCHITECTURE.md](WORKSPACE_ARCHITECTURE.md).

## Faz 03 — müşteri API'si

Hepsi `requireWorkspace` ile korunur; mutasyonlarda aynı kaynak şarttır. Ön ek: `/api/social-studio/workspaces`.

| Uç | Yöntem | İzin |
|---|---|---|
| `/` | GET | oturum (yalnız açık üyelikler) |
| `/accept` | POST | oturum + doğrulanmış e-posta |
| `/[ws]` | GET / PATCH | `workspace:view` / `workspace:manage` |
| `/[ws]/accounts` | GET | `accounts:view` |
| `/[ws]/accounts/summary` | GET | `accounts:view` |
| `/[ws]/accounts/connect` | POST | `accounts:connect` + bağlantı kapısı |
| `/[ws]/accounts/[id]` | GET / DELETE | `accounts:view` / `accounts:disconnect` |
| `/[ws]/accounts/[id]/check` | POST | hesap yönetim izni |
| `/[ws]/facebook-pages` | GET / POST | `accounts:connect` |
| `/[ws]/providers` | GET | `accounts:view` |
| `/[ws]/content`, `/[ws]/content/[id]` | GET / POST | `workspace:view`, `content:draft`, `content:approve`, `content:publish` (eyleme göre) |
| `/[ws]/media`, `/[ws]/media/[id]` | GET / POST / DELETE | `media:view`, `media:upload`, `media:delete` |
| `/[ws]/members`, `invitations`, `brands`, `settings`, `audit` | — | Faz 02 tablosuyla aynı |

29 uç/yöntem birleşiminin her biri girişsiz 401, yabancı alan 404, CMS editörü 404 ve bayrak kapalı 404 ile test edildi.

## Yetki envanteri — mevcut sosyal rotalar

Kaynak taramasıyla üretildi (15 Ara 2026): 168 rota. Korumasız görünen 5 rota elle incelendi: üçü bilinçli olarak herkese açık ve salt okunur, ikisi korumalı yönetici ucunun yeniden dışa aktarımı. Tarama koruma çağrısının **varlığını** gösterir; her rotanın davranış testi değildir. Sunucu eylemi (`use server`) dosyası yoktur.

| Katman | Koruma |
|---|---|
| İşçi (`cron/social-automation`) | Cron sırrı (sabit zamanlı); işte alan eşleşmesi yeniden doğrulanır ([WORKER_ISOLATION.md](WORKER_ISOLATION.md)) |
| Webhook (Meta, TikTok) | İmza doğrulama; alan çözülemezse yazılmaz |
| Anahtar deposu | Yalnız sunucu; istemci kuralı `false`; hedef yetkisinden sonra çözülür |
| Müşteri medyası | Kayıt + anahtar öneki + 5 dk imzalı URL ([MEDIA_ISOLATION.md](MEDIA_ISOLATION.md)) |

<details><summary>Tüm rotalar</summary>

| Uç | Yöntem | Koruma |
|---|---|---|
| `/api/admin/account-center` | GET,POST | `cmsAuthServer`, `requireSuperAdmin`, `verifyCmsToken` |
| `/api/admin/ad-studio/[id]/align` | POST | `requireAccountManager` |
| `/api/admin/ad-studio/[id]/media` | POST | `requireAccountManager` |
| `/api/admin/ad-studio/[id]/render` | GET,POST | `requireAccountManager` |
| `/api/admin/ad-studio/[id]` | GET,PATCH,DELETE | `requireAccountManager` |
| `/api/admin/ad-studio/[id]/voice` | POST | `requireAccountManager` |
| `/api/admin/ad-studio` | GET,POST | `requireAccountManager` |
| `/api/admin/ad-studio/voices` | POST | `requireAccountManager` |
| `/api/admin/list-studio/[id]/media` | POST | `requireAccountManager` |
| `/api/admin/list-studio/[id]/render` | GET,POST | `requireAccountManager` |
| `/api/admin/list-studio/[id]` | GET,PATCH,DELETE | `requireAccountManager` |
| `/api/admin/list-studio/[id]/sample` | POST | `requireAccountManager` |
| `/api/admin/list-studio/[id]/share` | GET,POST | `requireAccountManager` |
| `/api/admin/list-studio/[id]/voice` | POST | `requireAccountManager` |
| `/api/admin/list-studio/events` | GET,POST | `requireAccountManager` |
| `/api/admin/list-studio` | GET,POST | `requireAccountManager` |
| `/api/admin/media-studio` | GET,POST | `cmsAuthServer`, `verifyCmsToken` |
| `/api/admin/media-studio/workspaces/[id]/zip` | GET | `cmsAuthServer`, `verifyCmsToken` |
| `/api/admin/media/import` | POST | `cmsAuthServer`, `verifyCmsToken` |
| `/api/admin/media/scrape-video` | POST | `cmsAuthServer`, `verifyCmsToken` |
| `/api/admin/meta-webhook-register` | POST | `cmsAuthServer`, `verifyCmsToken`, `verifyToken`, `verify_token` |
| `/api/admin/social-platform-assign-city` | POST | `cmsAuthServer`, `verifyCmsToken` |
| `/api/admin/social-platform-stats` | GET | `cmsAuthServer`, `verifyCmsToken` |
| `/api/admin/social/accounts/[id]/reconnect` | POST | `requireAccountManager` |
| `/api/admin/social/accounts/[id]` | GET,PATCH | `requireAccountManager` |
| `/api/admin/social/accounts/connect` | POST | `requireAccountManager` |
| `/api/admin/social/accounts/facebook-pages` | GET,POST | `requireAccountManager` |
| `/api/admin/social/accounts` | GET | `requireAccountManager` |
| `/api/admin/social/agent/backfill` | POST | `requireAccountManager` |
| `/api/admin/social/agent` | GET,PUT | `requireAccountManager` |
| `/api/admin/social/auto-share` | GET,PUT | `cmsAuthServer`, `verifyCmsToken` |
| `/api/admin/social/automation/handoff` | POST | `requireAccountManager` |
| `/api/admin/social/automation/jobs` | GET | `requireAccountManager` |
| `/api/admin/social/automation/preview` | POST | `requireAccountManager` |
| `/api/admin/social/automation/rules/[id]` | PATCH,DELETE | `requireAccountManager` |
| `/api/admin/social/automation/rules` | GET,POST | `requireAccountManager` |
| `/api/admin/social/category-rules` | GET,PUT | `cmsAuthServer`, `verifyCmsToken` |
| `/api/admin/social/comments` | GET,POST | `requireAccountManager` |
| `/api/admin/social/diagnose` | GET | `cmsAuthServer`, `verifyCmsToken` |
| `/api/admin/social/facebook-app/callback` | GET | `cmsAuthServer`, `resolveCmsAuthForUid`, `verifyCmsSessionToken` |
| `/api/admin/social/facebook-app/oauth` | GET | `cmsAuthServer`, `verifyCmsToken` |
| `/api/admin/social/facebook-app` | GET,POST,DELETE | `cmsAuthServer`, `verifyCmsToken` |
| `/api/admin/social/force-reshare` | POST | `CRON_SECRET`, `cmsAuthServer`, `cronSecret`, `verifyCmsToken` |
| `/api/admin/social/health` | GET | `requireAccountManager` |
| `/api/admin/social/inbox/comments` | POST | `requireAccountManager` |
| `/api/admin/social/inbox/conversations` | GET,POST | `requireAccountManager` |
| `/api/admin/social/inbox/settings` | GET,POST | `requireAccountManager` |
| `/api/admin/social/media-projects/[id]/news` | POST | `requireAccountManager` |
| `/api/admin/social/media-projects/[id]/render` | GET,POST | `requireAccountManager` |
| `/api/admin/social/media-projects/[id]` | GET,PATCH,DELETE | `requireAccountManager` |
| `/api/admin/social/media-projects/[id]/share` | GET,POST | `requireAccountManager` |
| `/api/admin/social/media-projects` | GET,POST | `requireAccountManager` |
| `/api/admin/social/network/city` | GET | `requireActor` |
| `/api/admin/social/oauth/[platform]/callback` | GET | `handleOAuthCallback` |
| `/api/admin/social/overview-stats` | GET | `requireAccountManager` |
| `/api/admin/social/places` | GET,POST | `requireAccountManager` |
| `/api/admin/social/publish-records/[id]/republish` | POST | `requireAccountManager` |
| `/api/admin/social/publish-records` | GET | `requireAccountManager` |
| `/api/admin/social/reels/branding` | GET,POST | `requireAccountManager` |
| `/api/admin/social/reels/custom-templates` | GET,POST,DELETE | `requireAccountManager` |
| `/api/admin/social/reels/digest` | GET,POST | `requireAccountManager` |
| `/api/admin/social/reels/digest/share` | GET,POST | `requireAccountManager` |
| `/api/admin/social/reels/library` | GET | `requireAccountManager` |
| `/api/admin/social/reels/media-approval` | POST | `requireAccountManager` |
| `/api/admin/social/reels/music/[id]` | POST,DELETE | `requireAccountManager` |
| `/api/admin/social/reels/music` | GET,POST | `requireAccountManager` |
| `/api/admin/social/reels/news` | GET | `requireActor` |
| `/api/admin/social/reels/personas` | GET,POST | `requireAccountManager` |
| `/api/admin/social/reels/presets` | GET,POST,DELETE | `requireAccountManager` |
| `/api/admin/social/reels/preview` | POST | `requireAccountManager` |
| `/api/admin/social/reels/render` | GET,POST | `requireAccountManager` |
| `/api/admin/social/reels/share` | GET,POST | `requireActor` |
| `/api/admin/social/reels/skor` | GET,POST | `requireAccountManager` |
| `/api/admin/social/reels/template-prefs` | GET | `requireActor` |
| `/api/admin/social/reels/tts-usage` | GET,POST | `requireAccountManager` |
| `/api/admin/social/reels/voices` | GET,POST | `requireAccountManager` |
| `/api/admin/social/scheduled-shares` | GET,POST,PATCH | `requireActor` |
| `/api/admin/social/story-projects/[id]/animate` | GET,POST | `requireAccountManager` |
| `/api/admin/social/story-projects/[id]/assets` | GET,POST | `requireAccountManager` |
| `/api/admin/social/story-projects/[id]/images` | GET,POST | `requireAccountManager` |
| `/api/admin/social/story-projects/[id]/plan` | GET,POST | `requireAccountManager` |
| `/api/admin/social/story-projects/[id]/render` | GET,POST | `requireAccountManager` |
| `/api/admin/social/story-projects/[id]` | GET,POST,DELETE | `requireAccountManager` |
| `/api/admin/social/story-projects/[id]/share` | GET,POST | `requireAccountManager` |
| `/api/admin/social/story-projects` | GET,POST | `requireAccountManager` |
| `/api/admin/social/test-facebook` | POST | `CRON_SECRET` |
| `/api/admin/social/threads-identity` | GET | `requireAccountManager` |
| `/api/admin/social/tiktok` | GET,POST | `requireActor` |
| `/api/admin/social/token` | GET,POST | `cmsAuthServer`, `verifyCmsToken` |
| `/api/admin/social/update-token` | POST | `CRON_SECRET`, `cronSecret` |
| `/api/admin/social/workspaces/[workspaceId]/accounts` | GET | `requireWorkspace` |
| `/api/admin/social/workspaces/[workspaceId]/audit` | GET | `requireWorkspace` |
| `/api/admin/social/workspaces/[workspaceId]/brands` | GET,POST,PATCH | `requireWorkspace` |
| `/api/admin/social/workspaces/[workspaceId]/invitations` | GET,POST,DELETE | `requireWorkspace` |
| `/api/admin/social/workspaces/[workspaceId]/media` | GET | `authorizeMediaKey`, `requireWorkspace` |
| `/api/admin/social/workspaces/[workspaceId]/members` | GET,PATCH | `requireWorkspace` |
| `/api/admin/social/workspaces/[workspaceId]` | GET,PATCH | `requireWorkspace` |
| `/api/admin/social/workspaces/[workspaceId]/settings` | PATCH | `requireWorkspace` |
| `/api/admin/social/workspaces/[workspaceId]/support` | POST,PATCH | `requireSignedInUser`, `requireWorkspace` |
| `/api/admin/social/workspaces/invitations/accept` | POST | `requireSignedInUser` |
| `/api/admin/social/workspaces/platform` | GET | `requireSignedInUser` |
| `/api/admin/social/workspaces` | GET,POST | `requireSignedInUser`, `resolveSocialActorForUid` |
| `/api/admin/video/projects/[id]/assets` | POST | `requireAccountManager` |
| `/api/admin/video/projects/[id]/clone-voice` | GET,POST | `requireAccountManager` |
| `/api/admin/video/projects/[id]/news` | POST | `requireAccountManager` |
| `/api/admin/video/projects/[id]/render` | GET,POST | `requireAccountManager` |
| `/api/admin/video/projects/[id]` | GET,PATCH,DELETE | `requireAccountManager` |
| `/api/admin/video/projects/[id]/share` | GET,POST | `requireAccountManager` |
| `/api/admin/video/projects/[id]/voice` | POST | `requireAccountManager` |
| `/api/admin/video/projects` | GET,POST | `requireAccountManager` |
| `/api/cron/social-automation` | GET,POST | `CRON_SECRET`, `isVercelCron` |
| `/api/cron/social` | GET,POST | `CRON_SECRET` |
| `/api/og/social/[id]` | GET | Herkese açık (paylaşım görseli) |
| `/api/publisher-studio/[publisherId]/content/[contentId]/media` | POST | `withContentAuth` |
| `/api/publisher-studio/[publisherId]/managed-ads/[adId]/media` | POST | `withSelfManagedAdsAuth` |
| `/api/reels/music/[name]` | GET | Herkese açık (sabit müzik dosyası, ad beyaz listeli) |
| `/api/social-engagement/[id]` | GET | Herkese açık, salt okunur (onaylı yorum ve sayılar) |
| `/api/social-studio/workspaces/[workspaceId]/accounts/[accountId]/check` | POST | `requireWorkspaceAccount` |
| `/api/social-studio/workspaces/[workspaceId]/accounts/[accountId]` | GET,DELETE | `requireWorkspaceAccount`, `workspaceActor` |
| `/api/social-studio/workspaces/[workspaceId]/accounts/connect` | POST | `requireWorkspace`, `requireWorkspaceAccount`, `workspaceActor` |
| `/api/social-studio/workspaces/[workspaceId]/accounts` | GET | `requireWorkspace` |
| `/api/social-studio/workspaces/[workspaceId]/accounts/summary` | GET | `requireWorkspace` |
| `/api/social-studio/workspaces/[workspaceId]/audit` | GET | `requireWorkspace` |
| `/api/social-studio/workspaces/[workspaceId]/brands` | GET,POST,PATCH | `requireWorkspace` |
| `/api/social-studio/workspaces/[workspaceId]/content/[contentId]` | PATCH,POST | `requireApproval`, `requirePublishApproval`, `requireWorkspace` |
| `/api/social-studio/workspaces/[workspaceId]/content` | GET,POST | `requireWorkspace` |
| `/api/social-studio/workspaces/[workspaceId]/facebook-pages` | GET,POST | `requireWorkspace`, `workspaceActor` |
| `/api/social-studio/workspaces/[workspaceId]/invitations` | POST,GET,DELETE | `requireWorkspace` |
| `/api/social-studio/workspaces/[workspaceId]/media/[assetId]` | GET,DELETE | `requireWorkspace` |
| `/api/social-studio/workspaces/[workspaceId]/media` | GET,POST | `requireWorkspace` |
| `/api/social-studio/workspaces/[workspaceId]/members` | GET,PATCH | `requireWorkspace` |
| `/api/social-studio/workspaces/[workspaceId]/providers` | GET | `requireWorkspace` |
| `/api/social-studio/workspaces/[workspaceId]` | GET,PATCH | `requireWorkspace` (yönetici ucundan yeniden dışa aktarım) |
| `/api/social-studio/workspaces/[workspaceId]/settings` | PATCH | `requireWorkspace` |
| `/api/social-studio/workspaces/accept` | POST | oturum + doğrulanmış e-posta + tek kullanımlık belirteç |
| `/api/social-studio/workspaces` | GET | `requireSignedInUser` |
| `/api/social/accounts/[id]/check` | POST | `requireActor` |
| `/api/social/accounts/[id]/reconnect` | POST | `requireActor` |
| `/api/social/accounts/[id]` | PATCH,DELETE | `requireActor` |
| `/api/social/accounts/connect` | POST | `requireActor` |
| `/api/social/accounts` | GET | `requireActor` |
| `/api/social/article/like` | POST | `requireSocialUser` |
| `/api/social/article/save` | POST | `requireSocialUser` |
| `/api/social/article/share` | POST | `verifyUserRequest` |
| `/api/social/article/state` | GET | `verifyUserRequest` |
| `/api/social/article/unlike` | POST | `requireSocialUser` |
| `/api/social/article/unsave` | POST | `requireSocialUser` |
| `/api/social/comments/[commentId]` | DELETE | `requireSocialUser` |
| `/api/social/comments` | GET,POST | `requireSocialUser`, `verifyUserRequest` |
| `/api/social/compliance/[provider]/[event]` | POST,GET | `verifySignedRequest` |
| `/api/social/eligibility` | POST | `cmsAuthServer`, `verifyCmsToken` |
| `/api/social/facebook-pages` | GET,POST | `requireActor` |
| `/api/social/facebook` | POST | `CRON_SECRET` |
| `/api/social/history` | GET | `requireActor` |
| `/api/social/instagram` | POST | `CRON_SECRET` |
| `/api/social/me` | GET | `requireActor` |
| `/api/social/news` | GET | `requireActor` |
| `/api/social/publisher/follow` | POST | `requireSocialUser` |
| `/api/social/publisher/state` | GET | `verifyUserRequest` |
| `/api/social/publisher/unfollow` | POST | `requireSocialUser` |
| `/api/social/rules/[id]` | PATCH,DELETE | `requireActor` |
| `/api/social/rules/preview` | POST | `requireActor` |
| `/api/social/rules` | GET,POST | `requireActor` |
| `/api/social/share` | POST | `requireActor` |
| `/api/social/targets` | GET | `requireActor` |
| `/api/social/test` | POST,GET | `CRON_SECRET` |
| `/api/social/webhooks/meta` | GET,POST | `verifyChallenge`, `verifySignature` |
| `/api/social/webhooks/tiktok` | POST | `verifyTikTokSignature` |

</details>
