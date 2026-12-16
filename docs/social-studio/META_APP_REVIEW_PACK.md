# Meta App Review Paketi — Taslak (Faz 00.4)

> Facebook metinlerinin güncel hali: [META_APP_REVIEW_SUBMISSION_FB](META_APP_REVIEW_SUBMISSION_FB.md) (Faz 04B.3).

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

- **EN:** Used to publish a single photo (JPEG) or a Reel that the user creates and approves in NaHaber Social Studio to their own Instagram professional account, immediately or at a time the user chooses. NaHaber does not post without the user's instruction.
- **TR:** Kullanıcının hazırlayıp onayladığı tek fotoğrafı (JPEG) ya da Reels videosunu kendi Instagram profesyonel hesabında hemen veya seçtiği saatte yayınlamak için. Kullanıcının talimatı olmadan yayın yapılmaz.

### pages_show_list

- **EN:** Used after Facebook Login to list the Pages the user manages so they can choose which Pages to connect to NaHaber.
- **TR:** Facebook girişinden sonra kullanıcının yönettiği sayfaları listeleyip hangilerini bağlayacağını seçtirmek için.

### pages_manage_posts

- **EN:** Used to publish the user's own posts (text, link or a single photo) to the Pages they selected, immediately or at a time the user chooses.
- **TR:** Kullanıcının seçtiği sayfalara kendi gönderilerini (metin, bağlantı, tek fotoğraf) hemen veya seçtiği saatte yayınlamak için.

### pages_read_engagement

- **EN:** Used to read back a post right after it is published through NaHaber, to confirm that it is live on the Page and to show its link to the user. It is also a dependency of pages_manage_posts.
- **TR:** NaHaber'den yayınlanan gönderiyi hemen ardından geri okuyup sayfada yayında olduğunu doğrulamak ve bağlantısını kullanıcıya göstermek için. Ayrıca pages_manage_posts bu izne bağlıdır.

### threads_basic

- **EN:** Used to identify the connected Threads profile (ID, username, profile picture) and display it in the Account Center.
- **TR:** Bağlanan Threads profilini tanımlamak ve Hesap Merkezi'nde göstermek için.

### threads_content_publish

- **EN:** Used to publish text posts, with an optional link or a single image, that the user creates in NaHaber to their own Threads profile, immediately or at a time the user chooses.
- **TR:** Kullanıcının NaHaber'de oluşturduğu metin gönderilerini (isteğe bağlı bağlantı ya da tek görselle) kendi Threads profilinde yayınlamak için.

## Veri işleme ve silme (her izin için ortak)

- **EN:** Tokens are stored encrypted (AES-256-GCM) and used only to perform actions the user requested. Users can disconnect an account at any time; this deletes the stored token and clears the profile data. A verified Facebook data deletion request closes the matching connection and returns a confirmation code; remaining records are reviewed manually (https://www.nahaber.com/sosyal-hesap-veri-silme).
- **TR:** Tokenlar şifreli saklanır ve yalnız kullanıcının istediği işlemler için kullanılır. Kullanıcı bağlantıyı her an kesebilir; token silinir, profil bilgisi temizlenir. Doğrulanmış Facebook silme talebi eşleşen bağlantıyı kapatır ve onay kodu verir; kalan kayıtlar elle incelenir.
- **Durum (Faz 04B):** Metin bugünkü davranışla uyumlu. Instagram ve Threads talepleri yalnız kaydedilip eşlenir; otomatik silme **yazılmaz**.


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

### Gerekçelerde düzeltilecekler (✅ Faz 04B'de yukarıdaki metinlerde düzeltildi)

- "Carousel" ve Facebook/Threads videosu **yazılmamalı**: müşteri panelinde yok.
- `pages_read_engagement`: müşteri panelinde etkileşim özeti yok. Doğru gerekçe: *used to read back a post published through NaHaber to confirm that it is live and show its link*.

---

## Faz 04B — izin dosyaları (15 Ara 2026)

**Başvuru gönderilmedi. Ekran kaydı yok. Yedi iznin hiçbiri gönderime hazır değil.** Bugünkü düzey hepsinde "Ready for testing" (yalnız uygulamada rolü olanlar); istenen düzey Advanced Access. Adlar ve bağımlılıklar güncel [izin belgesinden](https://developers.facebook.com/docs/permissions/) doğrulandı.

### Gönderim grupları (öneri)

Ayrı gönderimin serbest olup olmadığı belgede yazmıyor; panelde başvuru açılınca teyit edilecek.

| Grup | İzinler | Neden ayrı |
|---|---|---|
| 1 Instagram | instagram_business_basic, instagram_business_content_publish | Ayrı giriş ekranı |
| 2 Facebook | pages_show_list, pages_read_engagement, pages_manage_posts | Birbirine bağımlı |
| 3 Threads | threads_basic, threads_content_publish | Ayrı uygulama kimliği |

### İzin başına dosya

| İzin | Bağımlılık | Kullanıcı yararı | Kullanılan özellik | Panel çağrı sayısı | Kayıtta gösterilecek | Test hesabı |
|---|---|---|---|---|---|---|
| instagram_business_basic | — | Hangi hesabın bağlı olduğunu görür | Hesap Merkezi: ad, kullanıcı adı, durum | 120,4 k | Giriş, izin ekranı, hesap adı ve kimliği | IG profesyonel |
| instagram_business_content_publish | business_basic | Tek ekrandan yayınlar | Yayın Kuyruğu | 75,9 k | Görsel ve metin → yayınla → Instagram'da aç | IG profesyonel |
| pages_show_list | — | Sayfasını seçer | Sayfa seçim ekranı | 97 | Giriş → sayfa listesi → seçim | FB Sayfası |
| pages_read_engagement | pages_show_list | Gönderinin gerçekten yayında olduğunu görür | Yayın sonrası geri okuma, "Gönderiyi aç" | 97 | Sonuç satırı ve bağlantı | FB Sayfası |
| pages_manage_posts | pages_read_engagement, pages_show_list | Sayfasına yayın yapar | Yayın Kuyruğu | 97 | Metin, sonra tek görsel → Sayfada aç | FB Sayfası |
| threads_basic | — | Hangi profilin bağlı olduğunu görür | Hesap Merkezi; yayınlanan gönderinin geri okunması | 128 | Giriş → profil adı → yayınlanan gönderi | Threads profili |
| threads_content_publish | threads_basic | Tek ekrandan yayınlar | Yayın Kuyruğu | 24 | Metin, sonra tek görsel → Threads'te aç | Threads profili |

Gerekçe, veri işleme ve silme metinleri (EN + TR) yukarıdaki "İzin başına gerekçe" ve "Veri işleme ve silme" bölümlerindedir. Panel sayıları uygulamanın toplam çağrısıdır; hangi akıştan geldiğini göstermez ve müşteri panelinin kanıtı **sayılmaz**.

### Açık riskler

1. **pages_manage_posts:** izin belgesinin özetine göre kayıt gönderi oluşturma yanında **düzenleme ve silme** de gösterebilir. Müşteri panelinde ikisi de yok (K71). Başvurudan önce belge metni yeniden okunmalı; gerekirse özellik eklenmeli ya da formda yalnız oluşturma kullanıldığı açıkça yazılmalı.
2. **İnceleyicinin kendi hesabı:** Meta, uygulamayı kendi test hesaplarıyla deneyebileceğini yazıyor. Bizim kapımız yalnız izin listesindeki hesapları kabul eder (K70). Talimat, önceden bağlanmış test hesaplarını kullandırır.
3. **threads_basic:** kullanım amacı, gönderinin yalnız sahibine gösterilmesidir. Alan üyeleri aynı hesabın yöneticileri olmalı; talimatta böyle yazıldı.
4. Arayüz Türkçe. Meta İngilizce arayüz önerir, değilse açıklama ister. Kayıtta İngilizce altyazı zorunlu.
5. Test çağrısı gönderimden önceki 30 gün içinde yapılmış olmalı.

---

## Faz 04B.2 — güncelleme (16 Ara 2026)

**Başvuru gönderilmedi, kayıt yok.** Panel sayıları ve durumlar değişmedi.

- **pages_manage_posts:** müşteri paneli artık metin ve bağlantı gönderisini oluşturuyor, düzenliyor, siliyor (Gönderi Merkezi). Yukarıdaki 1 numaralı risk kodda kapandı; gerçek Sayfada NOT TESTED. Fotoğraflı gönderide düzenleme yok.
- Meta her izin için **ayrı** kayıt istiyor: en az 1080p, son 30 gün içinde başarılı çağrı.
- `business_management` giriş ekranında görünürse gerekçe istenebilir; kayıttan önce onsuz ayrı yapılandırma önerilir.

### pages_manage_posts — geçerli gerekçe

- **EN:** Used to create, edit and delete the user's own posts on the Pages they selected. The user writes a text, link or single-photo post and publishes it immediately or at a chosen time. Text and link posts published through NaHaber can later be edited, and any post published through NaHaber can be deleted, from the Post Center. NaHaber does not act without the user's instruction.
- **TR:** Kullanıcının seçtiği Sayfalarda kendi gönderilerini oluşturmak, düzenlemek ve silmek için. Metin ve bağlantı gönderileri Gönderi Merkezi'nden düzenlenir; NaHaber'den yayınlanan her gönderi oradan silinebilir. Kullanıcının talimatı olmadan işlem yapılmaz.

### Kayıt adımları (Facebook)

1. Giriş → "Hesap Merkezi" → Facebook → Meta ekranı → Sayfa seçimi (`pages_show_list`).
2. "İçerik Oluştur" → metin → "Yayın Kuyruğu" → yayınla → Sayfada aç.
3. "Gönderi Merkezi" (Post Center) → "Ayrıntı" (Details): gönderinin Sayfadan okunan sonucu (`pages_read_engagement`).
4. "Metni düzenle" (Edit text) → Sayfada yeni metin. "Platformdan sil" (Delete from platform) → Sayfada gönderi yok (`pages_manage_posts`).
