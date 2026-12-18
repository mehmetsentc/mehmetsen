# Facebook App Review: gönderilen metinler (Faz 04C.1)

**Gönderim durumu: gönderildi (16 Ara 2026, 18:36), Meta panelinde "Review in progress".** Üç izin: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`. Müşteri girişi artık yalnız bu üçünü ister. Önceki paketlerdeki Facebook metinlerinin yerine geçer.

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

## Reviewer instructions (as entered in the form)

The interface is in Turkish; English meanings are given in parentheses. Steps: sign in at https://www.nahaber.com/social-studio → **Hesap Merkezi** (Account Center) → **İçerik Oluştur** (Create content) → **Yayın Kuyruğu** (Publishing queue) → **Gönderi Merkezi** (Post Center) for edit and delete. The text also states:

- Facebook Login is used only to connect a Page, not to sign in to NaHaber.
- Only listed Pages can be connected in the test workspace, and each account has a small daily limit.
- Pages held only in a Meta business portfolio may not be listed, because `business_management` is not requested.
- Access is time-limited and can be renewed.

The username and password are typed only into the form by the owner. They are never stored in this repository.

**Süre:** Form, giriş bilgisinin gönderimden sonra bir yıl geçerli kalmasını istiyor. NaHaber'de üst sınır 30 gün; erişim panelden ayda bir yenilenmeli.

## Data handling answers (entered 16 Dec 2026, confirmed by the owner)

| Question area | Answer |
|---|---|
| Data controller | KSD Organizasyon San. ve Tic. Ltd. Şti., Türkiye |
| Processors | Google (Belgium, Germany, Netherlands, USA), Hetzner (Germany, Finland), Railway (Netherlands, USA), Cloudflare (Italy, USA) |
| Data given to public authorities for national security, last 12 months | No |
| Policies for such requests | None of the above |
| Data protection officer | Left empty by the owner's decision |

Cloudflare küresel bir ağdır; ülke listesi gözlenen uç noktaya dayanır ve tam olmayabilir.

## Second package, later: `business_management` (not part of this submission)

Draft: *Many businesses and agencies hold their Pages in a Meta business portfolio. Since Graph API v17, `/me/accounts` leaves out those Pages unless the person has granted `business_management` and has a role in that business. NaHaber would use the permission only to list those Pages so the person can choose the one to connect. NaHaber does not manage ads, people, roles or other business assets.*

Needed first: the customer login must ask for this permission in a test build, with its own recording showing a portfolio Page that appears only after the grant. Until it is approved, NaHaber must tell customers that portfolio-only Pages may not be listed.

## Üç ayrı kayıt

**Durum:** Üçü de gerçek oturumda çekildi ve forma yüklendi (16 Ara 2026): `pages_show_list` 84 sn, `pages_read_engagement` 139 sn, `pages_manage_posts` 204 sn. 1080p, sessiz, İngilizce altyazılı. Şifre, kod ve başka sekme görünmüyor; bağlayan kişinin Facebook adı ve yönettiği diğer Sayfaların adları görünüyor.

**Araç:** `scripts/app-review/`. Ham kayıtlar depoya konmaz.

Meta her izin için ayrı kayıt ister: 1080p ya da üstü, ses yok, İngilizce altyazı, giriş öncesinden başlar, izin verilen an görünür ([kayıt kuralları](https://developers.facebook.com/docs/app-review/submission-guide/screen-recordings), [izinler](https://developers.facebook.com/docs/permissions)). Ekran genişliği en çok 1440. Süre ve dosya sınırı belgede bulunamadı.

| Kayıt | Sahne | İngilizce altyazı |
|---|---|---|
| Ortak başlangıç | Çıkış yapılmış giriş sayfası | The user opens NaHaber Social Studio and signs in. |
| | Hesap Merkezi → Hesap bağla → Facebook | The user starts the official Facebook Login. |
| | Meta ekranı: Ayarları düzenle → Sayfa → üç izin → Kaydet | The user grants the three Page permissions. |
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
| Her izin için son 30 günde başarılı çağrı | Var |
| Privacy, Terms, veri silme adresi, kategori, iletişim | Tanımlı; metinler yayında |
| Uygulama simgesi | Yüklendi |
| Website platformu | Eklendi: `https://www.nahaber.com/` |
| Tech Provider | Beyan proje sahibinin onayıyla verildi |
| `public_profile` | Başvuruya dahil |
| Platform Terms ve Developer Policies kabulü | Son pencerede, proje sahibinin onayıyla |
| İzinli kullanım beyanları | Dördü de proje sahibinin onayıyla işaretlendi |
| Üç kayıt | Yüklendi |
