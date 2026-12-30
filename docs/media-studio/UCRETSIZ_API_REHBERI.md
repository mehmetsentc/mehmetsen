# Ücretsiz görsel, video, avatar, müzik ve stok API'leri: nereden alınır, nereye girilir

Kontrol tarihi: 29 Ara 2026 (deAPI, Groq, Agnes AI: 30 Ara 2026). Anahtarı yalnız panele girin; sohbete, belgeye ya da `.env` dosyasına yazmayın.

**Bütün sağlayıcılar, fiyatlar ve bütçe onayı:** [AI sağlayıcıları raporu](../api-center/AI_PROVIDER_RAPORU.md). Panelde Sistem → API Merkezi → AI servisleri.

**Panelde yeri:** Sistem → API Merkezi → Görsel ve video → ilgili kartta «Anahtar gir». «Kaydet ve sına» anahtarı dener; sınama geçmezse servis açılmaz.

| Kart | Servis | Ne için | Ücretsiz hak | Kayıt | Anahtar sayfası | Panelde girilecekler |
|---|---|---|---|---|---|---|
| 1 | deAPI | Konuşan avatar, müzik, kalite artırma, video, görsel | Bir kez 5 $, 30 gün; günde en çok 15 video ve 15 avatar klibi | [Kayıt](https://app.deapi.ai/); kart doğrulaması ister, sanal ve ön ödemeli kart geçmez | [API Keys](https://app.deapi.ai/settings/api-keys) | Anahtar; otomatik yüklemeyi açmayın |
| 2 | Groq | Konuşmayı yazıya dökme (video çevirisi) | Her gün 2 saat konuşma, kartsız | [Giriş](https://console.groq.com/login) | [API Keys](https://console.groq.com/keys) | Anahtar |
| 3 | Agnes AI | Görsel ve video | Görsel ve 720p video şu an 0 $; dakikada 20 görsel, 1 video; bitiş tarihi yayımlanmamış | [Kayıt](https://platform.agnes-ai.com/) | Aynı konsolda «API Key» | Anahtar; bakiye ya da abonelik almayın |
| 4 | Zhipu BigModel | Video ve görsel | Ücretsiz iki model; günlük sınır yayımlanmamış | [Kayıt](https://open.bigmodel.cn/login) | [API keys](https://bigmodel.cn/usercenter/proj-mgmt/apikeys) | Anahtar; filigran onayı verdiyseniz filigran alanına `kapali` |
| 5 | Cloudflare Workers AI | Görsel ve yazıya dökme | Günde 10.000 neuron, yaklaşık 95 görsel ya da 3,5 saat konuşma; her gün yenilenir | [Giriş](https://dash.cloudflare.com/sign-up) | [API Tokens](https://dash.cloudflare.com/profile/api-tokens), «Workers AI» şablonu | Jeton + Hesap kimliği (32 karakter) |
| 6 | Pixabay | Stok foto ve video | Dakikada 100 arama | [Üye ol](https://pixabay.com/accounts/register/) | [API belgesi](https://pixabay.com/api/docs/), «key» satırı | Anahtar |
| 7 | Alibaba Model Studio | Görsel ve video | Bir kez 120 görsel + 30 sn video, 90 gün | [Kayıt](https://account.alibabacloud.com/register/intl_register.htm) | [Model Studio](https://modelstudio.console.alibabacloud.com/), Singapur bölgesi | Anahtar + Workspace ID |
| 8 | PixVerse | Video | AWS Activate üyelerine 3.000 kredi; yaklaşık 187 sn | [Platform](https://platform.pixverse.ai/) | Aynı sayfa | Anahtar; kredi gelmeden bağlamayın |
| 9 | Runware | Görsel ve video | İş e-postasıyla 2 $; yaklaşık 1.800 görsel ya da 100 sn video | [Kayıt](https://my.runware.ai/signup) | [API Keys](https://my.runware.ai/keys) | Anahtar |

Alibaba'da anahtarı almadan önce «Free Quota Only» ayarını açın. Kapalı kalırsa hak bitince ücret yazılır.

Başvuruyla verilen krediler: [Runware Startup](https://runware.ai/startup-program), [fal.ai Startup](https://fal.ai/startups), [AWS Activate](https://aws.amazon.com/startups/credits/).

## Hangi araç hangi servisi ister

| Araç | Gerekenler |
|---|---|
| Seslendirme | Bağlı Google sesi (hazır) |
| Görsel | Görsel servislerinden biri |
| AI video | Video servislerinden biri |
| Film | Ses + video |
| Uzun video, skeç | Ses + görsel |
| Konuşan avatar | Ses + deAPI |
| Spikerli haber | Ses + deAPI + görsel |
| Video çevirisi | Ses + Groq ya da Cloudflare |
| Müzik, kalite artırma | deAPI |
| Videodan video | Ücretsiz servisi yok |

Ücretsiz motorda olmayanlar: klon ses, konuşmacının kendi sesiyle çeviri, kare çoğaltma. Skeçte karakterler çizimdir; ağızları oynamaz.

## Ses: Amazon Polly (AWS kredisi)

Sesler: Burcu (üretken ve nöral), Filiz (standart). 100 $ kredi üretken sesle yaklaşık 3,3 milyon, nöral sesle 6,2 milyon, standart sesle 25 milyon karakter okur.

1. AWS → IAM → Users → Create user; ad `nahaber-polly`. Konsol erişimi vermeyin.
2. İzin: «Attach policies directly» → `AmazonPollyFullAccess`. Yönetici izni vermeyin.
3. Kullanıcı → Security credentials → Create access key. Gizli anahtar bir kez gösterilir.
4. Panel → API Merkezi → API Sağlayıcıları → Katalogdan ekle → Amazon Polly → hesap ekleyin.
5. Anahtar Kasası → Anahtar ekle: tek satır `Access Key ID:Secret Access Key` → Test et → Etkinleştir.
6. Kotalar: 100 $ sınırını AWS Billing › Credits tutarıyla karşılaştırıp doğrulayın. Sonra sağlayıcıyı ve hesabı açın.

Sınır yalnız NaHaber'in kullanımını sayar. AWS hesabı ücretli plandaysa kredi bitince fatura çıkar; Ücretsiz Plan'da kalın.

## Motor nasıl çalışır

- Ücretli model elle seçilip tutarı onaylanmadıkça yalnız ücretsiz haktan üretir; hak bitince ücretli modele geçmez.
- Bir servis hata verirse yalnız yedek izni verilmiş ücretsiz servis denenir. Sonucu belirsiz istek yinelenmez.
- Hak bittiyse iş «Hak bekliyor» olur, yenilenince kendiliğinden sürer. En çok 14 gün bekler.
- «Durdur» yalnız görsel/video kullanımını keser; aynı hesabın ses ayarı değişmez.
- Kampanya Radarı on iki resmî sayfaya günde bir bakar; söz kalkarsa «Sistem Uyarıları»na düşer.
- Çok adımlı işler (film, uzun video, avatar, spikerli haber, skeç, çeviri) parça parça üretilir. Hak bitince kaldığı parçadan sürer; hata alan iş yeniden denenince hazır parçalar kullanılır.

## Yayında açılacak ayar

`API_GATEWAY_MEDIA_ENABLED=true` (site). Kapalıyken anahtarlar girilip sınanabilir, üretim başlamaz. Mevcut `API_USAGE_METERING_ENABLED=true` gerekir. Veritabanı değişikliği yoktur.
