# Reviewer Workspace Planı

Kontrol tarihi: 14 Ara 2026; Faz 02 ile güncellendi (15 Ara 2026). **Production'da reviewer hesabı açılmadı.** Altyapı hazır, dış erişim ayrı onay ister.

## Gereksinim

Reviewer yalnız kendi alanını görür; 65 hesap, haber CMS'i, production mesajları, başka tokenlar, otomasyonlar ve super admin işlemleri kapalı. Production super admin hesabı asla verilmez.

## Model

- Ayrı workspace (`workspaceId`), sahibi reviewer kullanıcısı; rol `workspace_owner` (CMS rolü yok).
- Sosyal hesap sahipliği `ownerUid = reviewer uid` (mevcut `ownership.ownerUid` türü) → `canManageAccount` yalnız kendi hesaplarına izin verir.
- CMS rotaları: reviewer uid'i hiçbir CMS rolüne eklenmez.
- Gelen kutusu/yorumlar: hesap sahipliği filtresi.

## API kabul testleri (Faz 02'de yazılacak)

1. Reviewer oturumuyla `/api/admin/social/accounts` → yalnız kendi hesapları (0 NaHaber hesabı).
2. Başka hesap kimliğiyle yayın/bağlantı kes/kapsam → 403.
3. `/api/admin/*` CMS uçları → 403.
4. Inbox/comments listeleri başka hesap kaydı döndürmez.
5. Otomasyon kuralı oluşturma yalnız kendi hesabına.
6. Token uçları token parçası döndürmez (mevcut test).

## Ön koşullar

Faz 02 workspace; test FB/IG/Threads hesapları (oluşturma onay ister); Faz 01 arayüzü.

## Faz 02 durumu (15 Ara 2026)

- **Model:** `reviewer` türünde workspace (`ws_<rastgele>`). Her zaman `isTest:true` ve 30 gün sonra kendiliğinden sona erer (`store.ts → createWorkspace`). Sahibi reviewer kullanıcısıdır. CMS rolü **verilmez**.
- **Açılış:** Yalnız platform super admin açabilir (`POST /api/admin/social/workspaces`, `kind: reviewer`). Bayrak (`SOCIAL_WORKSPACES_ENABLED`) kapalı olduğu için production'da kapalı.
- **Kanıt:** `crossTenant.test.ts` T20.
  - Reviewer yalnız kendi alanını görür.
  - Kurumsal, il ve diğer müşteri hesaplarında görme ve yayın yetkisi yoktur; `ws_nahaber` yetkisi reddedilir.
  - Süre dolunca rolü düşer.
- **Kalan engel:** `/admin` arayüzü CMS oturumu istiyor. CMS rolü olmayan bir reviewer'ın yalnız Social Studio'yu kullanabileceği ayrı giriş ve kabuk Faz 03'te (Account Center) yapılacak. Reviewer hesabının dışarıya açılması proje sahibinin onayına bağlı.

## Faz 03 durumu (15 Ara 2026)

CMS'siz giriş engeli kalktı: inceleyici `/social-studio` üzerinden yalnız kendi alanını görür. **Production'da reviewer hesabı açılmadı.**

| Gereksinim | Durum | Kanıt |
|---|---|---|
| CMS rolü yok | PASS | E2E 17 |
| Yalnız kendi test alanı; 65 hesap, haber, mesaj, anahtar görünmez | PASS | E2E 17, 19 |
| Süreli üyelik | PASS | Süre bitince 404 |
| Denetim kaydı | PASS | Üyelik, bağlantı, içerik eylemleri |
| Hesap Merkezi ve yetenekler | PASS | E2E 17 |
| OAuth bağlantı akışı | PASS (taklit platform) | Gerçek Meta ekranıyla NOT TESTED |
| İçerik hazırlama, deneme yayını, geçmiş | PASS | Deneme platforma gitmez |
| Gerçek yayın | BLOCKED | Faz 11 ya da 04B kararı |

**App Review için önemli:** Meta, izinlerin gerçek kullanımını görmek ister. Deneme yayını `*_content_publish` ve `pages_manage_posts` kaydı için yeterli değildir.

## Faz 03.1 durumu (15 Ara 2026)

"Gerçek yayın" satırı artık **kodda hazır**: inceleyici kendi test alanında Facebook, Instagram ve Threads'e yayınlayabilir. Taklit platformla PASS; gerçek Meta hesabıyla NOT TESTED. Production'da reviewer hesabı açılmadı, kimlik bilgisi gönderilmedi.

Açılış sırası (her adım ayrı onay):
1. Reviewer'a ait olmayan, müşteri olmayan test Facebook Sayfası, Instagram profesyonel hesabı ve Threads profili.
2. Canlıda `SOCIAL_WORKSPACES_ENABLED` ve `SOCIAL_WORKSPACE_PUBLISHING` açılır. `SOCIAL_WORKSPACE_ONBOARDING` **kapalı kalır**: yalnız test alanları yayınlayabilir.
3. Süreli reviewer alanı ve CMS rolü olmayan kullanıcı.
4. Üç platformda birer gerçek deneme gönderisi; ekran kaydı.
5. Kimlik bilgisi yalnız App Review formuna girilir.

## Faz 04B durumu (15 Ara 2026)

**Kod hazır, canlıda değil, kapalı.** Dışarıya erişim açılmadı. Genel bayrakları açmak artık gerekmiyor; önceki "Açılış sırası" yerine bu bölüm geçerli.

İki anahtar birlikte gerekir:
1. Sunucu: `SOCIAL_REVIEWER_ACCESS` (onaylı yayınla).
2. Kayıt: `socialReviewerAccess/{alan}` — süper yönetici ekranından. Açık/kapalı, ayrı yayın izni, kullanıcı listesi, test hesabı listesi (`platform_kimlik`), günlük sınır (varsayılan 5, en çok 20), bitiş (en çok 30 gün).

| Özellik | Davranış |
|---|---|
| Kapsam | Yalnız daraltır; alan sınırını ve rolleri aşmaz |
| Rol | Sosyal medya sorumlusu; davet, ayar ve kendi içeriğini onaylama yok |
| CMS | CMS rolü ya da başka alanı olan kişi listeye alınmaz; sonradan rol alırsa erişim düşer |
| Kapatma | Sunucu bayrağı kapalıyken de çalışır; yayın izni de kapanır, yeniden açınca kendiliğinden gelmez |
| Hata | Kayıt okunamazsa erişim yok |
| Migration | Gerekmez; yalnız yeni kayıtlar |

### Açılış sırası (tek onay paketi)

1. Kodun canlıya alınması (bayrak kapalı).
2. `SOCIAL_REVIEWER_ACCESS` açılır.
3. CMS rolü olmayan test kullanıcısı; şifreyi proje sahibi belirler.
4. Alan ve izin listesi; üç test hesabı bağlanır. Yayın izni hâlâ kapalı.
5. Onaylanan gönderiler için yayın izni açılır, bitince kapatılır.

Geri dönüş: ekrandan "kapat" ya da bayrağı kaldırmak. Güvenlik kanıtı: [REVIEWER_SECURITY_VALIDATION](REVIEWER_SECURITY_VALIDATION.md).
