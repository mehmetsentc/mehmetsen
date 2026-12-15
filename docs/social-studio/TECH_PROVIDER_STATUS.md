# Tech Provider ve Access Verification Durumu

Kaynak: Meta Developer paneli, 14 Ara 2026, salt okunur inceleme.

## Panelde görülen

- **Pano:** "Become a Tech Provider — Become a Tech Provider to submit to App Review and request access to user data and data from other businesses."
  - Meta'ya göre, NaHaber uygulamasının App Review'a başvurması ve başka işletmelerin verisine erişmesi için önce Tech Provider olarak tanımlanması gerekiyor.
- **Düğmeye basınca açılan pencere:** "Are you building this app to provide services for a client or another business?"
  - Açıklama: Bu seçenek, başka business portföylerine ait verilere hizmet vermek için erişmesi gereken işletmeler içindir. Yayından önce ek veri soruları ve App Review onayı gerekir.
  - Uyarı: **"This decision cannot be reversed after you've been identified as a Tech Provider."**
  - Adımlar: İşletme doğrulaması, ardından Uygulama İncelemesi (veri kullanımı, veri işleme ve veri koruma soruları).
- **Pencerede ne yapıldı:** "Go back" ile çıkıldı. **Beyan yapılmadı.**

## Değerlendirme

- NaHaber'in hedefi, bağımsız müşterilerin kendi hesaplarını bağlaması (direktif §1, §3). Bu tanım Tech Provider'a uyuyor.
- Bu beyan yapılmadan rolsüz kullanıcıya açılım mümkün görünmüyor.
- Beyan **geri alınamaz ve bağlayıcı**. Direktif §5 ve §14 gereği son adım proje sahibine aittir.
- **Business Verification:** Önceki denetimde tamamlandığı raporlandı. Pencere bunu ilk adım olarak sayıyor; tamam görünmesi beklenir. Beyan sonrası ekranda teyit edilecek.
- **Access Verification:** Panelde ayrı bir ekran görülmedi. Meta'nın Tech Provider akışında beyan sonrası istenebilir. Varsayılmadı; beyan sonrası incelenecek.
- **Data Use Checkup ve veri koruma soruları:** Beyan sonrası açılır. Taslak cevapların hazırlanması Faz 04'tedir.

## Beyandan önce hazır olması önerilenler

Bunlar App Review'da sorulacak; beyanı bekletmezler.

1. Veri silme callback'i ve deauthorize callback'i (`DATA_DELETION_COMPLIANCE.md`).
2. Facebook Login for Business configuration'ı (`OAUTH_PUBLIC_FLOW.md`).
3. İzole bir reviewer workspace'i (direktif §13). Faz 02 workspace temeli olmadan sınırlı yapılabilir.

## Proje sahibinin kararı

**"Yes, I'm a Tech Provider"** beyanı ne zaman yapılsın?

- **Öneri:** Callback'ler canlıya alındıktan sonra (Faz 04 başı).
- **Neden:** Beyan sonrası App Review soruları bu endpoint'leri isteyecek.
- **Kim yapar:** Proje sahibi onay verince düğmeye proje sahibi kendisi basar. Asistan bağlayıcı beyanı göndermez.


---

## Faz 04A güncellemesi (14 Ara 2026)

- **Access Verification kaldırıldı:** Meta blogu, 9 Eki 2026 (https://developers.facebook.com/blog/post/2026/10/09/retiring-access-verification-for-tech-provider-apps/). Form panelden çıkıyor; varsayılan sınıf "Direct Integrator". Tech Provider sınıfı açık yükseltmeyle **veya advanced izin talebiyle** gelir. Hâlâ gerekli: Business Verification, App Review, Data Use Checkup, Data Handling Questionnaire, Data Protection Assessment.
- `https://developers.facebook.com/docs/development/release/tech-providers` sayfası bu değişikliğe göre eski.
- İş modeli karşılaştırması: NaHaber bağımsız işletmelerin sayfa/hesap verisine onların adına erişecek → Meta tanımındaki "başka işletmelere ait veriye meşru ihtiyaç" ile örtüşüyor. Tech Provider beyanı uygun.

### Beyan noktası

Pano → "Become a Tech Provider" kartı → pencere "Are you building this app to provide services for a client or another business?" → **"Yes, I'm a Tech Provider"** (geri alınamaz). Düğmeye proje sahibi basar.

### Muhtemel yükümlülükler

Business Verification teyidi; App Review veri soruları; yıllık Data Use Checkup; Data Protection Assessment (güvenlik soruları, gerekirse kanıt); platform politikalarına uyum denetimleri.

### Veri işleme soruları — taslak cevaplar (EN / TR)

Gerçek sisteme dayanır; bilinmeyenler **[DOLDURULACAK]**.

1. **What data do you access and why?** — EN: Page and Instagram/Threads profile identifiers, names, granted permissions, and post results, only to publish content the customer creates and to show publish status. TR: Sayfa ve IG/Threads profil kimlikleri, adlar, verilen izinler ve yayın sonuçları; yalnız müşterinin oluşturduğu içeriği yayınlamak ve durumu göstermek için.
2. **Where is it stored?** — EN: Google Cloud Firestore (server-side Admin SDK only); application servers on Hetzner (EU) behind Cloudflare. TR: Firestore (yalnız sunucu), Hetzner (AB) sunucuları, Cloudflare arkasında. Bölge bilgisi **[DOLDURULACAK: Firestore bölgesi]**.
3. **How are tokens protected?** — EN: AES-256-GCM encryption at rest; never sent to the browser; secrets in the hosting provider's environment store. TR: AES-256-GCM, tarayıcıya gönderilmez, sırlar ortam değişkeninde.
4. **Who can access data?** — EN: Only authenticated users authorized for the owning account (ownership checks on every API); NaHaber staff with admin role. TR: Yalnız hesabın sahibi/yetkili kullanıcılar; yönetici rolündeki personel.
5. **Do you share or sell data?** — EN: No. TR: Hayır.
6. **Deletion?** — EN: Users can disconnect in the app (token deleted); Meta deauthorize and data deletion callbacks revoke the connection and delete tokens; status page with confirmation code. TR: Uygulamada bağlantı kesme; Meta callback'leri; onay kodlu durum sayfası.
7. **Data processors / sub-processors?** — **[DOLDURULACAK: AI sağlayıcıları listesi — proje sahibi doğrulamalı]**.
8. **Security incident process / DPO contact** — **[DOLDURULACAK]**.

---

## Faz 04A.1 — yeniden doğrulama ve altyapı gerçekleri (14 Ara 2026)

**Access Verification:** Blog (https://developers.facebook.com/blog/post/2026/10/09/retiring-access-verification-for-tech-provider-apps/, 9 Eki 2026) onboarding akışında artık istenmediğini söylüyor. **Ancak** https://developers.facebook.com/docs/development/release/tech-providers sayfası hâlâ Access Verification'ı anlatıyor ve geri çekilme notu yok — iki resmî kaynak çelişiyor. Karar: zorunlu kabul edilmez; panelde istenirse yapılır.

**Hâlâ geçerli:** Business Verification, App Review, Data Use Checkup (yıllık), Data Handling Questionnaire, Data Protection Assessment.

### Doğrulanmış altyapı (veri soruları için)

| Konu | Değer | Kaynak |
|---|---|---|
| Firestore | `nahaberapp` (default), konum **eur3** (AB çoklu bölge), PITR **kapalı**, sürüm saklama 1 saat, silme koruması kapalı | Firestore Admin API (salt okunur, 14 Ara) |
| PostgreSQL | Okur profili/takip grafiği (`socialGraph`) — Meta hesap verisi tutmuyor. Bölge **[DOLDURULACAK]** | Kod |
| Uygulama sunucusu | Hetzner + Coolify. Konum **[DOLDURULACAK: Hetzner veri merkezi]** | Proje hafızası |
| CDN / WAF | Cloudflare | Proje hafızası |
| R2 | Bölge **[DOLDURULACAK]** | — |
| Railway | `crawler-tick`, `reel-worker` (sosyal hesap verisi işlemez; bölge **[DOLDURULACAK]**) | — |
| AI alt işleyiciler | Ortak AI yönlendiricisi: DeepSeek, Google Gemini, OpenAI, Groq, OpenRouter, Anthropic; Google TTS. **Gelen kutusu DM/yorum metinleri yanıt taslağı için bu yönlendiriciye gider** (`src/lib/social/inbox/ai.ts`) | Kod |
| DPO | Atanmış DPO **bulunamadı** — atanmış gösterilmez | — |
| Kurumsal iletişim | **[DOLDURULACAK]** | — |

### Beyanın yükümlülükleri (özet)
Beyan geri alınamaz; uygulama "başka işletmelere hizmet veren" sınıfına girer. Sonuçlar: advanced izin başvurularında Business Verification zorunlu; yıllık Data Use Checkup; DPA kapsamında güvenlik soruları ve gerekirse kanıt; politika ihlalinde tüm müşterilerin erişimi etkilenebilir; müşteri verisinin yalnız müşteri adına işlenmesi sözleşmesel yükümlülük. AI alt işleyicilerine DM gönderimi DPA'da açıklanmalı.

**Beyan yapılmadı.** Düğme: Pano → "Become a Tech Provider" → "Yes, I'm a Tech Provider" — proje sahibi.

---

## Faz 04B — beyan paketi (15 Ara 2026)

**Beyan yapılmadı.** Panodaki kart hâlâ duruyor: Tech Provider olmadan App Review'a gönderim yok.

| Konu | Durum | Kaynak |
|---|---|---|
| Business Verification | Doğrulanmış, 12 Kas 2026 | Business Suite |
| Access Verification | 9 Eki 2026 tarihli blog "artık gerekmeyecek" diyor, yürürlük tarihi vermiyor; Tech Providers belgesi hâlâ istiyor | Çelişki sürüyor. Panelde istenirse yapılır |
| Data Use Checkup | Yıllık; Advanced Access alan uygulamalar için | [Belge](https://developers.facebook.com/documentation/resp-plat-initiatives/individual-processes/data-use-checkup) |
| Standard Access | Yalnız uygulamada rolü olan kişiler kullanabilir | [Belge](https://developers.facebook.com/docs/graph-api/overview/access-levels) |
| Geri alma | Panel penceresi: karar geri alınamaz | Panel (14 Ara) |

WhatsApp için Business Suite "daha fazla bilgi gerekli" uyarısı gösteriyor; bu fazın konusu değil (Faz 08).

### İş modeli metni

**TR:** NaHaber Social Studio, haber yayıncıları, içerik üreticileri, işletmeler ve ajansların kendi yetkili sosyal medya hesaplarını resmî OAuth aracılığıyla bağlayıp yönetebildikleri çok kiracılı bir sosyal medya yönetim hizmetidir.

**EN:** NaHaber Social Studio is a multi-tenant social media management service. News publishers, content creators, businesses and agencies connect the social media accounts they are authorised to manage through official OAuth, and manage them from one place.

**EN (why we need other businesses' data):** Our customers are separate businesses. With their permission, NaHaber reads the identity of the Pages and profiles they connect and publishes the posts they create. Each customer's data is kept in its own workspace and is not visible to other customers. We do not sell this data or use it for advertising.

### Proje sahibinin ekranı

1. [Uygulama panosu](https://developers.facebook.com/apps/1854667422370044/dashboard/) → en alttaki **Become a Tech Provider** kartı.
2. Soru: "Are you building this app to provide services for a client or another business?"
3. **Yes, I'm a Tech Provider.** Bu düğmeye yalnız proje sahibi basar.

**Öneri:** Gerçek test yayınları başarılı olduktan sonra. Beyan tek başına hiçbir izni açmaz; testler beyanı beklemez.

---

## Faz 04B.2 — yeniden kontrol (16 Ara 2026)

**Beyan yapılmadı.** Panodaki kart aynı; gerekli işlem 0.

- **Access Verification kalktı.** [Meta duyurusu, 9 Eki 2026](https://developers.facebook.com/blog/post/2026/10/09/retiring-access-verification-for-tech-provider-apps/). Yukarıdaki "çelişki sürüyor" satırı yerine bu geçerli; panel yine de isterse yapılır.
- Hâlâ gerekli: Business Verification (tamam), App Review, yıllık Data Use Checkup, veri işleme soruları.
- Kalan tek adım: Pano → **Become a Tech Provider** → **Yes, I'm a Tech Provider**. Geri alınamaz; proje sahibi basar.
