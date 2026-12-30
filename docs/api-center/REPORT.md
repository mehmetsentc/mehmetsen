# API Merkezi — sonuç raporu (20 Aralık 2026)

**Son durum: READY WITH LIMITATIONS.** Kod yerelde hazır ve test edildi. Üretime alınmadı, commit edilmedi, hiçbir gerçek sağlayıcı çağrılmadı.

## A. Yetki ve çalışma alanı
- Dal `claude/nahaber-api-management-b9b8aa`, ayrı worktree. Taban `750dd50`; iş sonunda canlı dalın başı hâlâ aynıydı.
- Üretim bayrakları, ortam değişkenleri, veritabanı, Meta süreçleri ve diğer ajanların dosyaları değiştirilmedi.

## B. Mevcut altyapı (kullanılan)
Yönetim kabuğu, Firebase oturumu ve `super_admin` rolü, Neon/Drizzle, R2 medya deposu, hız sınırlayıcı ve Reels'in aylık ses sayacı yeniden kullanıldı.

## C. Yapılanlar
- 23 `api_*` tablosu; yalnız ekleyen migration ve geri alma dosyası.
- Yönetim API'si, gateway (`/api/gateway/v1/tts/synthesize`, `/status`), bakım ucu.
- 12 bölümlü ekran, masaüstü ve telefon.
- Mevcut dosyalarda 5 küçük ek: menü, mobil menü, mobil başlık, rota sabiti, şema dışa aktarımı.

## D. Anahtar yönetimi
- AES-256-GCM zarf şifreleme. Ana anahtar yalnız `API_CENTER_KEK` ortam değişkeninde; yoksa kasa kapalı kalır.
- Anahtar yalnız yazılır; yanıt, kayıt, denetim, dışa aktarma ve sunucu günlüğünde görünmediği test edildi.
- Aşamalı değiştirme, anında iptal, 15 dakikalık yeniden giriş şartı.

## E. Sağlayıcı envanteri
Tümü **NOT_CONFIGURED**. «Hazır» = kod yazıldı, gerçek çağrıyla doğrulanmadı.

| Sağlayıcı | Türkçe | Ticari kullanım (belge) | Ücretsiz hak (belge, 20.12.2026) | Adaptör |
|---|---|---|---|---|
| Google Cloud TTS | Var | Bilinmiyor | 4M karakter/ay; Chirp 1M. Aşım otomatik ücretli | Hazır |
| Gemini TTS | Var | Bilinmiyor | Sınır yayımlanmıyor | Hazır |
| Azure Speech F0 | Var | **Yok** | 500 bin karakter/ay | Hazır |
| Cloudflare Workers AI | Kanıt yok | Bilinmiyor | 10 bin neuron/gün | Hazır |
| ElevenLabs | Var | **Yok** | 10 bin kredi/ay | Hazır |
| Cartesia | Var | **Yok** | 20 bin kredi/ay | Hazır |
| Fish Audio | Var | **Yok** | Belirsiz | Hazır |
| Inworld | Var | Var | 1 USD, tek sefer | Hazır |
| Deepgram | Var | Bilinmiyor | 199 USD, tek sefer; aşım ücretli | Hazır |
| Speechify | Var | Var (koşullar çelişkili) | 333 bin karakter/ay | Hazır |
| Murf | Sınırlı | **Yok** | 100 bin karakter, tek sefer | Hazır |
| Voice RSS | Var | Bilinmiyor | 350 istek/gün | Hazır |
| PatientDesk AI | Var | Var | 5.000 istek/gün | Hazır |
| Onysoft | Var | Var | 100 istek, 100 bin karakter/gün (beta) | Hazır |
| Ditfa | Sınırlı | Bilinmiyor | 300 istek/gün | Hazır |
| Sonex Labs | Sınırlı | Var | 19.040 kredi, tek sefer | Hazır |
| Amazon Polly | Var | İzinli | AWS kredisi (USD) | Var (30 Ara 2026, gerçek anahtarla denenmedi) |

## F. Bağlı servisler
Hiçbir canlı servis bağlanmadı. Servis başına imzalı kimlik, dar yetki, günlük/dakikalık sınır, yenileme ve iptal hazır.

## G. Ölçüm
Kota önce atomik ayrılır, sonra kesinleşir. Yanıtı gelmeyen istek «belirsiz» kalır ve elle uzlaştırılır. Yerel sayaç ile sağlayıcı sayacı ayrı gösterilir. Metin, kişisel veri ve sır deftere yazılmaz.

## H. Testler

| Denetim | Sonuç |
|---|---|
| Birim (86) ve entegrasyon (38), yerel Postgres | PASS 124/124 |
| Tarayıcı: production derlemesi + Chrome, masaüstü ve 390 px | PASS 13/13 |
| Migration: iki kez uygulama, geri alma, yeniden uygulama (yerel) | PASS |
| Production derlemesi | PASS |
| Tip denetimi | Yeni dosyalarda hata yok; başka modüllerde önceden var olan 7 hata |
| Yönetim bileşenleri testleri | 37/38; kalan `videoEditor.ssr` kaynakta artık olmayan bir metni arıyor, bu işle ilgisiz |
| ESLint | NOT TESTED — projede yapılandırma yok |
| Deponun bütün test takımı | NOT TESTED — yalnız ilgili testler koşuldu |
| Gerçek sağlayıcı bağlantısı, ses kalitesi, gerçek kota | NOT TESTED — anahtar yok |
| Gerçek R2 önbelleği, Neon üretimi, Coolify | NOT TESTED |

Sağlayıcı yanıtları testlerde taklittir. Güvenlik testleri yetkisiz erişim, CSRF, IDOR, SSRF/DNS rebinding, tekrar saldırısı, sır sızıntısı, ortam ve önbellek ayrımı, eşzamanlı kota, çift sayım ve ücretliye geçiş engelini kapsar.

## I. Veri güvenliği
Üretim verisine dokunulmadı, gerçek analitiğe sentetik trafik gitmedi, hiçbir anahtar taşınmadı veya yazdırılmadı.

## J. Maliyet
Ek maliyet: 0 USD. Ücretli kullanım kapalı; açmak için bayrak, hesap izni, uygun mod, bilinen fiyat ve sert para sınırı birlikte gerekir. Zamanlayıcı bağlanırsa veritabanına küçük ek yük getirir.

## K. Kullanım
`OPERATING_GUIDE.md` (açılış, anahtar, servis, acil kapatma), `MIGRATION_PLAN.md` (10 adım).

## L. Geri alma
Bayrakları kapatmak yeter. Tabloları silen dosya anahtarları ve geçmişi kalıcı yok eder.

## M. Sınırlamalar ve sahibin bilmesi gerekenler
1. Bugün yalnız seslendirme işlemi var. Metin, görsel ve video sağlayıcıları kaydedilebilir ama çağrılamaz.
2. Fiyat değişikliği otomatik izlenmez; bu uyarı türü yok. Fiyatlar elle sürümlenir.
3. İki adımlı doğrulama altyapısı projede yok; yerine yakın zamanda giriş şartı var.
4. Bakım ucu zamanlanmadı; uyarılar elle denetlenir.
5. Ana anahtar değişince eski kayıtlar topluca yeniden şifrelenmez; anahtarlara yeni sürüm eklenir.
6. `.env.example` güncellenmedi (korumalı dosya); adlar kılavuzda.
7. **Mevcut `/admin/api-management` sayfası** anahtarları tarayıcıda `Math.random` ile üretip Firestore'a düz metin yazıyor. Kullanan kod bulunamadı; dokunulmadı.
8. **Azure F0** ile üretilmiş ses daha önce yayınlandıysa lisans açısından gözden geçirilmeli.
9. Mevcut Google seslendirme kodu anahtarı URL sorgusunda gönderiyor.

**Üretime alma ve etkinleştirme için proje sahibinin açık onayı bekleniyor.**
