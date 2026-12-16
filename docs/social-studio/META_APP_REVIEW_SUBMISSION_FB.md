# Facebook App Review: forma yapıştırılacak metinler (Faz 04B.3)

**Gönderilmedi.** Üç izin: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`. Müşteri girişi artık yalnız bu üçünü ister. Önceki paketlerdeki Facebook metinlerinin yerine geçer.

## App description

NaHaber Social Studio is a social media management tool for publishers and businesses. A user signs in to NaHaber, connects a Facebook Page they manage through the official Facebook Login dialog, and then creates, schedules, edits and deletes their own Page posts from one workspace. NaHaber never asks for social media passwords. Access tokens are encrypted at rest and used only on our servers.

## pages_show_list

**How we use it:** After Facebook Login, we list the Pages the person manages so they can choose the one to connect. We store only the Page they select.
**Why it is necessary:** Without this list the person cannot choose a Page, and nothing can be connected.
**Value to the user:** They connect the right Page without typing any ID.

## pages_read_engagement

**How we use it:** After a post is published through NaHaber, we read that post back from the Page to confirm that it is live, to show its current text and to give the user its link. After an edit or a delete we read again to confirm the result. We do not read followers, comments or other people's data with this permission.
**Why it is necessary:** A successful API response alone does not prove that the post is visible. It is also a dependency of `pages_manage_posts`.
**Value to the user:** They see a confirmed result instead of an assumption.

## pages_manage_posts

**How we use it:** To create, edit and delete the user's own posts on the Page they connected. The user writes a text, link or single-photo post and publishes it immediately or at a time they choose. Text and link posts published through NaHaber can be edited later, and any post published through NaHaber can be deleted, from the Post Center. Nothing is published, edited or deleted without the user's action.
**Why it is necessary:** Publishing and managing Page posts is the core function of the product.
**Value to the user:** One place to prepare, publish and correct Page content.

## Data handling

Tokens are encrypted with AES-256-GCM and never sent to the browser. Content and connected accounts are visible only to members of the user's workspace. Disconnecting an account deletes its token and clears its profile data; records of published posts are kept to prevent duplicates and for audit. A verified Facebook data deletion request closes the matching connection, deletes its token and returns a confirmation code and a status page; remaining records are reviewed manually.

## Reviewer instructions

The interface is in Turkish. English meanings are given in parentheses.

1. Open https://www.nahaber.com/social-studio and sign in with the NaHaber account from the credentials field. It opens a single test workspace.
2. Open **Hesap Merkezi** (Account Center). A test Facebook Page is already connected. Open it to see its status and granted permissions.
3. Open **İçerik Oluştur** (Create content), write a text, select the Page and click **Taslağı kaydet** (Save draft).
4. Open **Yayın Kuyruğu** (Publishing queue), click **Yayınla** (Publish), then **Şimdi yayınla** (Publish now). Click **Gönderiyi aç** (Open post) to see it on Facebook.
5. Open **Gönderi Merkezi** (Post Center) → **Ayrıntı** (Details). Use **Metni düzenle** (Edit text) and **Platformdan sil** (Delete from platform), and check the Page after each step.

Only listed Pages can be connected in the test workspace. To connect your own test Page, please send us its Page ID.

## Üç ayrı kayıt

Meta her izin için ayrı kayıt ister: 1080p ya da üstü, ses yok, İngilizce altyazı, giriş öncesinden başlar, izin verilen an görünür ([kayıt kuralları](https://developers.facebook.com/docs/app-review/submission-guide/screen-recordings), [izinler](https://developers.facebook.com/docs/permissions)). Ekran genişliği en çok 1440. Süre ve dosya sınırı belgede bulunamadı.

| Kayıt | Sahne | İngilizce altyazı |
|---|---|---|
| Ortak başlangıç | Çıkış yapılmış giriş sayfası | The user opens NaHaber Social Studio and signs in. |
| | Hesap Merkezi → Hesap bağla → Facebook | The user starts the official Facebook Login. |
| | Meta izin ekranı, üç izin | The user grants the three Page permissions. |
| 1 `pages_show_list` | Sayfa listesi → seçim | NaHaber lists the Pages the user manages. The user selects one. |
| | Hesap kartı | The selected Page is now connected. |
| 2 `pages_read_engagement` | Yayınlanmış gönderi → Ayrıntı | NaHaber reads the post from the Page and shows its content and status. |
| | Gönderiyi aç | The same post on the Facebook Page. |
| 3 `pages_manage_posts` | İçerik → Şimdi yayınla → Sayfada gönderi | The user creates and publishes a post. It is live on the Page. |
| | Metni düzenle → Sayfada yeni metin | The user edits the text. The Page shows the new text. |
| | Platformdan sil → Sayfada yok | The user deletes the post. It is no longer on the Page. |

Görünmeyecekler: şifre (yazılırken kayıt kesilir), kod, çerez, geliştirici araçları, başka sekme, diğer Sayfaların listesi gereksiz uzunlukta.

## Gönderim öncesi denetim

| Madde | Durum (16 Ara 2026) |
|---|---|
| Her izin için son 30 günde başarılı çağrı | Var: 107 / 107 / 104 |
| Privacy, Terms, veri silme ucu, kategori, iletişim | Tanımlı |
| Uygulama simgesi (512–1024) | **Yüklü değil.** Hazır dosya: `public/brand/app-icon-1024.png` |
| Veri koruma görevlisi alanı | Boş. AB'de iş yapan şirketlerden isteniyor; hukuki karar |
| `public_profile` Advanced Access | Belge, canlıya açılmadan önce ister; başvuruya eklenmeli |
| Tech Provider | Beyan yok; başvuru açılmıyor |
| Üç kayıt | Yok |
