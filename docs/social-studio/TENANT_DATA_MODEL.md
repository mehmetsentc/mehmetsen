# Tenant veri modeli — Faz 02

Kaynak: `src/lib/social/workspace/types.ts`, `store.ts`. Tüm yeni koleksiyonlar Firestore kurallarında istemciye kapalıdır (`allow read, write: if false`). Bu koleksiyonlara yalnız Admin SDK, sunucu korumasının arkasından erişir.

| Koleksiyon | Doc ID | Alanlar | Not |
|---|---|---|---|
| `socialWorkspaces` | `ws_…` | name, slug, kind, status (active/suspended/archived), ownerUid, createdAt/By, updatedAt, isTest, expiresAt, settings | `settings` = güvenlik ve veri ayarları |
| `socialWorkspaceMembers` | `{ws}__{uid}` | workspaceId, uid, role, status (active/suspended/removed), invitedBy, acceptedAt, expiresAt | ID deterministik: tek üyelik, kolay kontrol |
| `socialWorkspaceInvitations` | `sha256(token)` | workspaceId, email, role, status (pending/accepted/revoked), invitedBy, expiresAt (7 gün), acceptedBy/At, revokedBy | Ham token saklanmaz, yalnız bir kez gösterilir |
| `socialWorkspaceBrands` | rastgele | workspaceId, name, managedBy (workspace / nahaber_network), accountIds | Bağlanan her hesabın alanı doğrulanır |
| `socialWorkspaceAudit` | otomatik | workspaceId, actorUid, action, targetType, targetId, detail, createdAt | token/secret/code/password/cipher anahtarları yazılmaz |
| `socialSupportGrants` | otomatik | workspaceId, requestedBy, reason (≥20 karakter), scopes, durationMs (≤4 sa), status, decidedBy, expiresAt | Yalnız `allowSupportAccess` açık alanda |
| `socialWebhookReview` | hash(sağlayıcı, hesap, neden, gün) | provider, accountId, reason, count, firstAt, lastAt | Mesaj içeriği yok |

## Güvenlik ayarları (`settings`)

| Alan | Varsayılan | Kim değiştirir |
|---|---|---|
| aiMessageProcessing | false | Yalnız sahip (`ai:policy`); açmak için DPA kabulü ve sağlayıcı gerekir |
| aiAllowedProviders | [] | Sahip; platform listesinin alt kümesi olmalı |
| aiDpaAccepted | false | Sahip |
| allowSupportAccess | false | `workspace:settings` |
| inviteDomain | null | `workspace:settings` (davetleri tek alan adına sınırlar) |
| requirePublishApproval | false | `workspace:settings` |

## Mevcut koleksiyonlarda yeni alanlar

| Koleksiyon | Alan | Yazan |
|---|---|---|
| `socialAccounts` | `ownership.workspaceId` | Yeni müşteri bağlantıları (OAuth state'ten) |
| `socialAccounts` | `workspaceId`, `workspaceMigration` (üst düzey) | Yalnız migration Apply (onay bekliyor) |
| `socialConversations`, `socialMessages` | `workspaceId` | Webhook alımı |
| `socialComplianceRequests` | `matchedWorkspaceIds`, `reviewAccountIds` | Uyum işleyicisi |

Rol ve izin modeli: [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md). Entitlement (paket hakları) bu fazda modellenmedi. Ücretlendirme bağlantısı Faz 19'a bırakıldı.
