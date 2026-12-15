# Meta App Review Paketi — Taslak (Faz 00.4)

**Durum:** Taslak. **Hiçbir şey gönderilmedi.** Gönderim için önce Tech Provider beyanı (`TECH_PROVIDER_STATUS.md`) ve proje sahibinin son onayı gerekir.

**Ekran kayıtları:** Henüz yok. Çalışmayan özellik için kayıt yapılmaz.

## İlk paket (kanıtlanabilir 7 izin)

| # | İzin | Akış çalışıyor mu | Test çağrısı | Ekran kaydı |
|---|---|---|---|---|
| 1 | instagram_business_basic | Evet (60 hesap) | Var | Faz 04 |
| 2 | instagram_business_content_publish | Evet | Completed | Faz 04 |
| 3 | pages_show_list | Evet | Var | Faz 04 |
| 4 | pages_manage_posts | Evet | Completed | Faz 04 |
| 5 | pages_read_engagement | Evet | Completed | Faz 04 |
| 6 | threads_basic | Evet | Completed | Faz 04 |
| 7 | threads_content_publish | Evet | Completed | Faz 04 |

**İkinci paket:** yorum, mesaj ve insights izinleri. Faz 13–15'te gerçek arayüz bitince hazırlanacak. Şu an bu izinler için test çağrısı da yok.

## Ortak metinler

### App description (EN)

NaHaber Social Studio is a social media management tool for news publishers and independent businesses. Users sign in to NaHaber, connect their own professional Facebook Pages, Instagram professional accounts and Threads profiles through the official Meta login dialogs, and then create, schedule and publish their own content to those accounts from a single dashboard. NaHaber never asks for social media passwords; access tokens are encrypted at rest and can be revoked by the user at any time from the Account Center.

**TR:** NaHaber Social Studio, haber yayıncıları ve bağımsız işletmeler için bir sosyal medya yönetim aracıdır. Kullanıcılar NaHaber'e giriş yapar, kendi profesyonel Facebook Sayfalarını, Instagram profesyonel hesaplarını ve Threads profillerini Meta'nın resmî giriş ekranlarıyla bağlar. Ardından kendi içeriklerini tek panelden oluşturur, zamanlar ve yayınlar. Şifre istenmez; tokenlar şifreli saklanır ve kullanıcı Hesap Merkezi'nden her an iptal edebilir.

### Reviewer test steps (EN, taslak)

1. Open https://www.nahaber.com/giris and sign in with the reviewer test account provided in the "Test credentials" field. This is a limited workspace without access to production data.
2. Go to Social Studio → Account Center → "Connect account" and choose Facebook, Instagram or Threads.
3. Complete the Meta login dialog with the provided test Facebook/Instagram/Threads user and grant the requested permissions.
4. Select the Page / Instagram account to connect; it appears in the Account Center with its capability status.
5. Go to Content Studio, write a short post, attach an image and click "Publish now" (or "Schedule").
6. Open the published post link shown in the result card to verify it on the platform.

**TR:**

1. Reviewer test hesabıyla giriş yapılır. Hesap, production verisine erişimi olmayan sınırlı bir workspace'tir.
2. Hesap Merkezi → "Hesap bağla" → platform seçilir.
3. Meta ekranında test kullanıcısıyla giriş yapılır ve izinler verilir.
4. Bağlanacak hesap seçilir; hesap, yetenek durumlarıyla birlikte listede görünür.
5. İçerik Stüdyosu'nda kısa bir gönderi yazılır, görsel eklenir, "Şimdi yayınla" veya "Zamanla" seçilir.
6. Sonuç kartındaki bağlantıdan gönderi platformda doğrulanır.

**Önkoşullar (henüz yok):**

- Reviewer workspace (Faz 02 temeli).
- Reviewer için test FB, IG ve Threads hesapları. Bunlar gerçek müşteri hesabı olmamalı; test hesabı oluşturmak onay ister.
- Faz 01'deki yeni İçerik Stüdyosu ve Hesap Merkezi arayüzü.

## İzin başına gerekçe (EN + TR)

### instagram_business_basic

- **EN:** Used to read the connected Instagram professional account's ID, username and profile picture so the user can see which account is connected in the Account Center, and to keep the connection healthy (token refresh and health checks). Data is shown only to members of the workspace that connected the account.
- **TR:** Bağlanan IG hesabının ID, kullanıcı adı ve profil görselini okuyup Hesap Merkezi'nde göstermek ve bağlantı sağlığını korumak (token yenileme, sağlık kontrolü) için. Veri yalnız hesabı bağlayan workspace üyelerine gösterilir.

### instagram_business_content_publish

- **EN:** Used to publish photos, carousels and Reels that the user creates or approves in NaHaber Content Studio to their own Instagram professional account, immediately or at a scheduled time. Every publish is user-initiated or created by a user-defined schedule; NaHaber does not post without the account owner's instruction.
- **TR:** Kullanıcının İçerik Stüdyosu'nda oluşturduğu veya onayladığı fotoğraf, carousel ve Reels içeriklerini kendi IG hesabına hemen ya da zamanlı yayınlamak için. Her yayın kullanıcı tarafından başlatılır veya kullanıcının kurduğu zamanlamadan gelir.

### pages_show_list

- **EN:** Used after Facebook Login to list the Pages the user manages so they can choose which Pages to connect to NaHaber.
- **TR:** Facebook girişinden sonra kullanıcının yönettiği sayfaları listeleyip hangilerini bağlayacağını seçtirmek için.

### pages_manage_posts

- **EN:** Used to publish the user's own posts (text, link, photo, video) to the Pages they selected, immediately or on schedule.
- **TR:** Kullanıcının seçtiği sayfalara kendi gönderilerini hemen veya zamanlı yayınlamak için.

### pages_read_engagement

- **EN:** Required together with pages_manage_posts to read Page metadata and the engagement (reactions, comments count, shares) of posts published through NaHaber, shown in the post history.
- **TR:** NaHaber'den yayınlanan gönderilerin etkileşim özetini (tepki, yorum sayısı, paylaşım) yayın geçmişinde göstermek ve sayfa bilgisini okumak için.

### threads_basic

- **EN:** Used to identify the connected Threads profile (ID, username, profile picture) and display it in the Account Center.
- **TR:** Bağlanan Threads profilini tanımlamak ve Hesap Merkezi'nde göstermek için.

### threads_content_publish

- **EN:** Used to publish text, image and video posts that the user creates in NaHaber to their own Threads profile, immediately or on schedule.
- **TR:** Kullanıcının NaHaber'de oluşturduğu gönderileri kendi Threads profiline yayınlamak için.

## Veri işleme ve silme (her izin için ortak)

- **EN:** Tokens are stored encrypted (AES-256-GCM) and used only to perform actions the user requested. Users can disconnect an account at any time; Meta deauthorization and data deletion callbacks remove stored tokens and profile data (see Privacy Policy and https://www.nahaber.com/sosyal-hesap-veri-silme).
- **TR:** Tokenlar şifreli saklanır ve yalnız kullanıcının istediği işlemler için kullanılır. Kullanıcı bağlantıyı her an kesebilir. Deauthorize ve silme callback'leri token ile profil verisini siler.
- **Durum:** Callback'ler henüz yok. Bu cümle, Faz 04'te endpoint'ler canlıya alınmadan gönderilemez.


---

## Faz 04A — readiness sınıflandırması (14 Ara 2026)

| İzin | Durum | Eksik |
|---|---|---|
| instagram_business_basic | SCREEN_RECORDING_REQUIRED | Reviewer workspace, ekran kaydı, Tech Provider |
| instagram_business_content_publish | SCREEN_RECORDING_REQUIRED | Aynı |
| pages_show_list | SCREEN_RECORDING_REQUIRED | Aynı; FB bağlantısı bugün yalnız rol sahiplerinde |
| pages_manage_posts | SCREEN_RECORDING_REQUIRED | Aynı |
| pages_read_engagement | SCREEN_RECORDING_REQUIRED | Aynı |
| threads_basic | SCREEN_RECORDING_REQUIRED | Aynı |
| threads_content_publish | SCREEN_RECORDING_REQUIRED | Aynı |

Hepsi için: izin tanımlı ✅, test çağrısı ≤30 gün ✅ (panel "Completed"), gerçek akış çalışıyor ✅ (rol sahibi hesaplarla), OAuth izni hesaplarda verilmiş ✅ (`grantedPermissions`), uyum callback'leri kodda ✅ / panelde ⏳, reviewer workspace ❌ (REVIEWER_WORKSPACE_PLAN), ekran kaydı ❌. Hiçbiri READY_FOR_SUBMISSION değil; SUBMITTED/APPROVED/REJECTED yok.

`instagram_content_publish`: PERMISSION eklendi → TEST_CALL_REQUIRED + IMPLEMENTATION_REQUIRED (FB Login ile IG bağlama akışı yok, K29).

---

## Faz 04A.1 — izin bazında kontrol (14 Ara 2026)

| İzin | Kod | Gerçek akış | Test çağrısı | Uyum | Reviewer erişimi | Ekran kaydı | Bağımlılık | EN gerekçe | Durum |
|---|---|---|---|---|---|---|---|---|---|
| instagram_business_basic | ✅ | ✅ (60 hesap, rol sahibi) | ✅ panel "Completed" (00.4) | ⚠️ IG callback kayıt modunda | ❌ | ❌ | — | ✅ gerçek işlev | REVIEWER_WORKSPACE_REQUIRED |
| instagram_business_content_publish | ✅ | ✅ | ✅ | ⚠️ aynı | ❌ | ❌ | business_basic | ✅ | REVIEWER_WORKSPACE_REQUIRED |
| pages_show_list | ✅ | ✅ | ✅ | ✅ FB data deletion etkin | ❌ | ❌ | — | ✅ | REVIEWER_WORKSPACE_REQUIRED |
| pages_manage_posts | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | pages_show_list, pages_read_engagement | ✅ | REVIEWER_WORKSPACE_REQUIRED |
| pages_read_engagement | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | pages_show_list | ✅ | REVIEWER_WORKSPACE_REQUIRED |
| threads_basic | ✅ | ✅ (1 hesap) | ✅ | ⚠️ Threads callback kayıt modunda | ❌ | ❌ | — | ✅ | REVIEWER_WORKSPACE_REQUIRED |
| threads_content_publish | ✅ | ✅ | ✅ | ⚠️ aynı | ❌ | ❌ | threads_basic | ✅ | REVIEWER_WORKSPACE_REQUIRED |

Gerekçe metinlerinde **yazılmayacaklar:** otomatik veri silme "tamamlandı", tenant izolasyonu, token iptali (Meta'ya revoke çağrısı yok), Unified Login. Hiçbir izin READY_FOR_SUBMISSION değil. Başvuru gönderilmedi.

---

## Faz 03 — yeni arayüze göre güncelleme (15 Ara 2026)

Yedi izin değişmedi. **Başvuru gönderilmedi, ekran kaydı hazırlanmadı.** Önceki "Reviewer test steps" yerine aşağıdaki adımlar geçerlidir.

### Reviewer test steps (EN)

1. Open https://www.nahaber.com/social-studio and sign in with the test account from the "Test credentials" field. The account has no newsroom access and sees a single test workspace.
2. Open "Hesap Merkezi" (Account Center) and click "Hesap bağla" (Connect account).
3. Choose Facebook, Instagram or Threads and complete the official Meta dialog.
4. For Facebook, select the Page to connect. The account appears in the list with its connection status, granted permissions and capabilities.
5. *(Pending, see below)* Create a post in "İçerik Oluştur", approve it in "Yayın Kuyruğu", publish it and open the published post.

### İzin bazında hazırlık

| İzin | Arayüzde gösterilebilir | Eksik |
|---|---|---|
| instagram_business_basic | Evet: bağlama, hesap ayrıntısı | Reviewer erişimi, kayıt |
| pages_show_list | Evet: sayfa seçimi | Aynı |
| threads_basic | Evet: bağlama, hesap ayrıntısı | Aynı |
| pages_read_engagement | Kısmen: yetenek durumu | Müşteri panelinde etkileşim verisi yok |
| instagram_business_content_publish | **Hayır** | Müşteri panelinde gerçek yayın |
| pages_manage_posts | **Hayır** | Aynı |
| threads_content_publish | **Hayır** | Aynı |

### Faz 04B teknik hazırlık listesi

1. Karar: gerçek yayın müşteri paneline mi bağlanacak (test alanıyla sınırlı), yoksa inceleme kurumsal panelde mi gösterilecek. Öneri: ilki; reviewer CMS görmemeli.
2. Test Facebook Sayfası, Instagram ve Threads hesapları (onay ister).
3. Production'da bayrak ve reviewer alanı (onay ister).
4. Tech Provider beyanı (proje sahibi).
5. Gerçek akışla ekran kaydı.

---

## Faz 03.1 — yayın akışıyla güncelleme (15 Ara 2026)

**Başvuru gönderilmedi, ekran kaydı yapılmadı.** Aşağıdaki adımlar önceki "Reviewer test steps" bölümlerinin yerine geçer. Akış taklit platformla doğrulandı; gerçek Meta hesabıyla NOT TESTED olduğu için hiçbir yayın izni hazır sayılmaz.

### Reviewer test steps (EN)

1. Open https://www.nahaber.com/social-studio and sign in with the test account from the "Test credentials" field.
2. Open "Hesap Merkezi" (Account Center), click "Hesap bağla" (Connect account), choose Facebook, Instagram or Threads and complete the official Meta dialog. For Facebook, select the Page.
3. Open "Kreatif Stüdyo" (Creative Studio) and upload a JPEG image.
4. Open "İçerik Oluştur" (Create content), write a text, select the image and the connected accounts, then click "Taslağı kaydet" (Save draft).
5. Open "Yayın Kuyruğu" (Publishing queue), click "Yayınla" (Publish) and confirm with "Şimdi yayınla" (Publish now).
6. Each account shows its own result. Click "Gönderiyi aç" (Open post) to see the post on the platform.

### İzin → ekran → kayıt senaryosu

| İzin | Ekran | Kayıtta gösterilecek | Durum |
|---|---|---|---|
| pages_show_list | Sayfa seçimi | Meta penceresi → sayfa listesi → seçim | Gerçek akış kaydı eksik |
| pages_read_engagement | Hesap ayrıntısı; yayın sonrası gönderinin okunması | Sonuç satırı ve bağlantı | Gerekçe metni düzeltilmeli (aşağıda) |
| pages_manage_posts | Yayın Kuyruğu | Metin + görsel gönder → Sayfada aç | NOT TESTED (gerçek) |
| instagram_business_basic | Hesap Merkezi | Giriş → hesap adı ve durumu | Gerçek akış kaydı eksik |
| instagram_business_content_publish | Yayın Kuyruğu | Görsel gönder → Instagram'da aç | NOT TESTED (gerçek) |
| threads_basic | Hesap Merkezi | Giriş → profil adı ve durumu | Gerçek akış kaydı eksik |
| threads_content_publish | Yayın Kuyruğu | Metin gönder → Threads'te aç | NOT TESTED (gerçek) |

### Gerekçelerde düzeltilecekler

- "Carousel" ve Facebook/Threads videosu **yazılmamalı**: müşteri panelinde yok.
- `pages_read_engagement`: müşteri panelinde etkileşim özeti yok. Doğru gerekçe: *used to read back a post published through NaHaber to confirm that it is live and show its link*.
