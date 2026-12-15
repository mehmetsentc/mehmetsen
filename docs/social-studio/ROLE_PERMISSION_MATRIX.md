# Rol / izin matrisi — Faz 02

Bu tablo koddan üretildi: `src/lib/social/workspace/permissions.ts` (`WORKSPACE_ROLE_PERMISSIONS`). Test: `legacyAndRbac.test.ts`.

| İzin | Açıklama | Sahip | Yön. | SMM | Editör | Onay | Topluluk | Analist | İzleyici |
|---|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `workspace:view` | Çalışma alanını görme | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `workspace:manage` | Çalışma alanını yönetme | ✓ | ✓ | · | · | · | · | · | · |
| `workspace:settings` | Güvenlik ve veri ayarları | ✓ | ✓ | · | · | · | · | · | · |
| `members:view` | Üyeleri görme | ✓ | ✓ | ✓ | · | · | · | · | · |
| `members:invite` | Üye davet etme | ✓ | ✓ | · | · | · | · | · | · |
| `members:remove` | Üye kaldırma | ✓ | ✓ | · | · | · | · | · | · |
| `members:role` | Rol değiştirme | ✓ | ✓ | · | · | · | · | · | · |
| `brands:view` | Markaları görme | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `brands:manage` | Marka yönetimi | ✓ | ✓ | ✓ | · | · | · | · | · |
| `accounts:view` | Hesapları görme | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `accounts:connect` | Hesap bağlama | ✓ | ✓ | ✓ | · | · | · | · | · |
| `accounts:disconnect` | Hesap kaldırma | ✓ | ✓ | ✓ | · | · | · | · | · |
| `accounts:health` | Hesap sağlık kontrolü | ✓ | ✓ | ✓ | · | · | · | ✓ | · |
| `content:draft` | İçerik hazırlama | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | · |
| `content:approve` | İçerik onaylama | ✓ | ✓ | ✓ | · | ✓ | · | · | · |
| `content:publish` | İçerik yayınlama | ✓ | ✓ | ✓ | · | ✓ | · | · | · |
| `content:schedule` | Zamanlama | ✓ | ✓ | ✓ | ✓ | · | · | · | · |
| `content:cancel` | Yayın iptali | ✓ | ✓ | ✓ | · | ✓ | · | · | · |
| `inbox:read` | Mesaj okuma | ✓ | ✓ | ✓ | · | · | ✓ | · | · |
| `inbox:reply` | Mesaj yanıtlama | ✓ | ✓ | ✓ | · | · | ✓ | · | · |
| `comments:read` | Yorum okuma | ✓ | ✓ | ✓ | · | · | ✓ | · | · |
| `comments:moderate` | Yorum moderasyonu | ✓ | ✓ | ✓ | · | · | ✓ | · | · |
| `analytics:view` | Analiz görme | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · |
| `reports:export` | Rapor dışa aktarma | ✓ | ✓ | ✓ | · | · | · | ✓ | · |
| `automation:manage` | Otomasyon yönetimi | ✓ | ✓ | ✓ | · | · | · | · | · |
| `media:view` | Medya görme | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `media:upload` | Medya yükleme | ✓ | ✓ | ✓ | ✓ | · | · | · | · |
| `media:delete` | Medya silme | ✓ | ✓ | ✓ | · | · | · | · | · |
| `compliance:request` | Veri silme talebi | ✓ | ✓ | · | · | · | · | · | · |
| `audit:view` | Denetim kaydı | ✓ | ✓ | · | · | · | · | · | · |
| `ai:policy` | AI veri işleme izni | ✓ | · | · | · | · | · | · | · |

Roller: Sahip = Sahip (`WORKSPACE_OWNER`); Yön. = Yönetici (`WORKSPACE_ADMIN`); SMM = Sosyal medya yöneticisi (`SOCIAL_MEDIA_MANAGER`); Editör = İçerik editörü (`CONTENT_EDITOR`); Onay = Onaylayıcı (`APPROVER`); Topluluk = Topluluk yöneticisi (`COMMUNITY_MANAGER`); Analist = Analist (`ANALYST`); İzleyici = İzleyici (`VIEWER`)

## Kurallar

- **Yetki yükseltme yok:** Davet ya da rol değişikliğinde yalnız kendi rolünden zayıf bir rol verilebilir (`canGrantRole`). Sahip rolünü yalnız sahip verir.
- **Kendi rolünü değiştirememe:** Kimse kendi rolünü ya da durumunu değiştiremez.
- **Son sahip:** Son etkin sahip kaldırılamaz, askıya alınamaz ve düşürülemez (işlem transaction içinde sayılır).
- **Üst rol koruması:** Yönetici, sahibi askıya alamaz ve kaldıramaz (`canActOnMember`).
- **AI politikası** yalnız sahiptedir.
- **Platform super admin** (unscoped CMS `super_admin`) hiçbir alana örtük üye değildir. `platform/` ucunda yalnız üst veri görür. Test alanı açabilir; gerçek müşteri alanı açmak için onboarding bayrağı gerekir.
- **Reviewer:** `reviewer` türündeki alan her zaman test alanıdır ve 30 günle sınırlıdır. Reviewer'a CMS rolü verilmez.

## Mevcut hesap izinlerine eşleme (workspace hesapları)

| `access.ts` kontrolü | Gerekli workspace izni |
|---|---|
| canViewAccount | `accounts:view` |
| canManageAccount (bağlantı, kapsam, otomasyon) | `accounts:connect` (+ kurallarda `automation:manage`) |
| canPublishToAccount / manuel paylaşım | `content:publish` |
