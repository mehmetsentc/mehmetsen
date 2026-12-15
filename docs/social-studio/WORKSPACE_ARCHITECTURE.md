# Workspace (çalışma alanı) mimarisi — Faz 02

> 15 Ara 2026. Kod: `src/lib/social/workspace/*`, API: `src/app/api/admin/social/workspaces/**`, ekran: `/admin/social/workspace`.

## İlke

- Mevcut sistem korunur. Kurumsal, il, yayıncı ve kişisel sahiplik (`socialAccounts.ownership`) aynen çalışır. Workspace bunların **üstüne** eklenir.
- Müşteri çalışma alanı açık bir kayıttır (`socialWorkspaces`). Hesapları `ownership.workspaceId` ile bağlanır. Bu türün başka bir sahiplik alanıyla birlikte bulunması geçersiz sayılır.
- **NaHaber merkez yöneticisinin müşteri hesaplarında örtük yetkisi yoktur.** Platform super admin yalnız üst veri görür (`platform/` ucu, sayılar). DM, token ve medyaya erişemez. Destek erişimi yalnız müşterinin açtığı, süreli, gerekçeli ve denetlenen izinle mümkündür (`supportAccess.ts`).
- İstemciden gelen workspaceId'ye güvenilmez. Her istekte üyelik sunucuda okunur (`authorize.ts`).

## Alan türleri

| Kimlik | Tür | Kaynak | Üyelik |
|---|---|---|---|
| `ws_nahaber` | Kurumsal (merkez + 81 il) | Türetilmiş (legacy) | CMS rolleri ve il ekipleri |
| `ws_pub_<publisherId>` | Yayıncı | Türetilmiş (legacy) | Postgres `publisher_members` |
| `ws_usr_<uid>` | Kişisel | Türetilmiş (legacy) | Sahip kullanıcı |
| `ws_<rastgele>` | business / agency / creator / enterprise / publisher / reviewer | Firestore kaydı | `socialWorkspaceMembers` |

Türetilmiş alanlar seçicide görünür ama salt okunurdur. Üyelikleri bugünkü yerlerinde yönetilir.

## Merkezi koruma (7 adım)

`guard.ts → requireWorkspace(request, workspaceId, permission)`:

1. **Oturum:** Bearer Firebase ID token, iptal kontrolüyle doğrulanır. Mutasyonlarda istek aynı kaynaktan gelmelidir.
2. **Bayrak:** `SOCIAL_WORKSPACES_ENABLED` kapalıysa 404 `feature_disabled` döner.
3. **Üyelik:** `socialWorkspaceMembers/{ws}__{uid}` sunucudan okunur. Üye olmayan, olmayan alanla aynı 404'ü alır.
4. **Etkinlik:** Üyelik ve alan etkin ve süresi dolmamış olmalı. Askıya alınan ya da kaldırılan üyenin erişimi o anda biter.
5. **Rol:** Rolün istenen izni olmalı; yoksa 403.
6. **Kayıt:** Her kayıt erişiminde `assertInWorkspace` ile kaydın alanı kontrol edilir (marka, davet, üye, destek izni).
7. **Denetim:** Her değişiklik `socialWorkspaceAudit`'e yazılır; token, sır ve kod alanları atlanır.

## Mevcut uçlara uygulanan izolasyon

| Alan | Değişiklik |
|---|---|
| Hesap erişimi (`accounts/access.ts`) | Workspace hesaplarında yetki yalnız rol izniyle verilir (`accounts:connect`, `content:publish`, `accounts:view`). Merkez yöneticiye örtük yetki yok. |
| Hesap listesi (`connect/flows.ts`) | Kullanıcının üye olduğu alanların hesapları eklenir. |
| OAuth (`oauthState.ts`, `connectionStore.ts`) | workspaceId state'te korunur. Başka sahipte olan hesap `owned_elsewhere` alır; sessiz taşıma yapılmaz. |
| İşçi (`automation/worker.ts`) | İş, kural ve hesap alanı uyuşmazsa iş iptal edilir. |
| Planlı paylaşım (`scheduledShares.ts`) | Workspace hesabında, çalışma anında kullanıcının yetkisi yeniden doğrulanır. |
| Webhook / gelen kutusu (`inbox/store.ts`) | Konuşma ve mesaja `workspaceId` damgalanır. Alanı çözülemeyen hesap için kayıt yazılmaz, yalnız ID içeren bir inceleme kaydı tutulur. |
| Gelen kutusu, yorum, moderasyon listeleri | Müşteri alanı kayıtları kurumsal ekrandan düşürülür. |
| AI taslak (`inbox/ai.ts`) | K40 platform politikası + alan politikası. Yeni alanda varsayılan kapalı. |
| Uyum (`compliance/store.ts`) | Eşleşen her hesap alanıyla ilişkilendirilir. Alanı belirsiz hesap inceleme listesine yazılır. |
| Platform istatistiği | Müşteri hesapları sayıma alınmaz. |

## Bayraklar

| Bayrak | Varsayılan | Etkisi |
|---|---|---|
| `SOCIAL_WORKSPACES_ENABLED` | kapalı | Açık alanlar, üyelikler ve yeni API uçları. Kapalıyken tüm uçlar 401 veya 404 döner. |
| `SOCIAL_WORKSPACE_ONBOARDING` | kapalı | Gerçek müşteri alanı açılışı. Kapalıyken yalnız `isTest:true` alan açılır. |

Bayrak kapalıyken mevcut davranış değişmez. Bunun tek istisnası, çalışma alanı çözülemeyen hesaplardaki işçi ve webhook korumalarıdır; canlı 65 hesabın hepsi çözüldüğü için bunlardan etkilenen hesap yoktur ([dry run](MIGRATION_DRY_RUN.md)).
