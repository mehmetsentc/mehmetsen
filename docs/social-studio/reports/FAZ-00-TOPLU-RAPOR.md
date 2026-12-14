# NaHaber Social Studio — Faz 00, 00.1 ve 00.2 Toplu Raporu

> Tarih: 14 Ara 2026 · Dal: `claude/nahaber-social-studio-32cc1c` · Durum: **lokal, canlıda değil**
> Ayrıntılı faz raporları: [PHASE-00](PHASE-00.md) · [PHASE-00.1](PHASE-00.1.md) · [PHASE-00.2](PHASE-00.2.md)

## 1. Kısa özet

| Faz | Ne yapıldı | Commit | Son durum |
|---|---|---|---|
| **00** | Tam sistem denetimi: canlı CMS'teki 16 sosyal modül, kod (25 başlık), Meta / TikTok / X geliştirici panelleri, 8 rakip ürün, admin paneli yeniden yapılandırma planı, yetenek matrisi, mimari plan | `e79cd8e`, `cbab3bc` (yalnız belge) | READY WITH LIMITATIONS |
| **00.1** | Kritik bakım: Graph API v21 → v25, eski Facebook OAuth güvenliği, cron şifresi yalnız başlıkta | `1744ccc` | READY WITH LIMITATIONS |
| **00.2** | Acil güvenlik: GET ile yayın açığı kapatıldı, eski tokenlar şifreli, kuyruk sıralı, belirsiz sayacı düzeltildi | `1fc35ab` | READY WITH LIMITATIONS |

- Canlı dal (`claude/nahabber-project-architecture-NZhLO`) bu dalın tabanında duruyor.
- Bu dal 4 commit önde; fast-forward ile alınabilir, çakışma yok.
- Hiçbir sosyal hesapta paylaşım yapılmadı. Hiçbir hesabın bağlantısı kesilmedi.
- Platform ayarı, ortam değişkeni ve veritabanı değiştirilmedi. Ücretli işlem yok.

**"READY WITH LIMITATIONS" ne demek:**
- Kod hazır ve lokal testlerden geçti.
- Canlı ortamda doğrulama ancak deploy'dan sonra yapılabilir.
- Faz 00'da iki madde doğrulanamadı: Meta Data Use Checkup ve X callback ayarı.

---

## 2. Faz 00 — Denetimde bulunanlar

### 2.1 Altyapı
- **Site:** Hetzner + Coolify üzerinde, önünde Cloudflare var.
- **Zamanlanmış görevler:** Coolify'da 9 görev var. Hepsi cron şifresini `Authorization: Bearer` başlığıyla gönderiyor.
- **Railway:** `crawler-tick` ve `reel-worker`.
- **Sosyal veri:** Firestore'da tutuluyor (yayın defteri ve `smmQueue`). Postgres yalnız site içi sosyal grafiği tutuyor.
- **Yazılım sürümleri:** Next.js 15, React 19, TypeScript 5.7, Tailwind 3.4.

### 2.2 Sosyal hesaplar (canlı)

| | |
|---|---|
| Toplam | **65** — Instagram 60, TikTok 2, Facebook 1, Threads 1, YouTube 1 |
| Yayına hazır | 64 |
| Yeniden bağlanmalı | 1 (TikTok "Haber \| Türkiye'nin Gündemi") |
| İl ağı | 81 ilin 43'ünde bağlı hesap var |
| Belirsiz paylaşım | **46** (Instagram, 3–14 Ara). Genel Bakış bunları yanlışlıkla 0 gösteriyordu; 00.2'de düzeltildi |
| İzin eksikleri | 63 hesapta mesaj izni yok, 62 hesapta yorum izni yok, 61 hesapta DM aboneliği kapalı |

### 2.3 Admin paneli
- Sosyal menü üç ayrı yerde tekrarlanıyor: sol menü (13 öğe), sekme satırı (13 sekme) ve mobil menü.
- **Tekrarlanan ekranlar:**
  - Hesap Merkezi ile Sosyal Hesaplar
  - Paylaşım Masası ile Hesaplara Paylaş
  - İl Ağı ile İl SMM Ajanları haritası
  - Reels, Post Kartı ve Video Stüdyosu (her biri ikişer kez)
- Üç sayfa ortak yerleşimi kullanmıyor: Kuyruk, Post Kartı ve Reels.
- Reels sayfası çok ağır: 6.937 DOM düğümü, 553 buton.
- **Eski otomasyonlar açık:** Otomatik Post (yalnız Çanakkale), Otomatik Hikâye ve Yayında anlık. Otomasyon ekranı ise "0 kural" gösteriyor.
- Otomasyonun bir alt süreci 24 Kasım'dan beri değerlendirme yazmıyor.
- Önerilen yeni yapı (tek "Social Studio" menüsü ve 10 ekran taslağı): [ADMIN_REDESIGN.md](../ADMIN_REDESIGN.md).

### 2.4 Meta (salt okunur inceleme)
- **Tamam olanlar:** İşletme doğrulaması yapılmış (12 Kas 2026), uygulama Live modunda.
- **App Review'a hiç başvurulmamış.** Tüm izinler "Ready for testing" (Standard Access) seviyesinde. Advanced Access yok, Tech Provider değil.
- **Tester zorunluluğunun gerçek nedeni:** Standard Access, yalnız uygulamada rolü olan kişilerin hesaplarında çalışır. 62 tester bu yüzden eklenmiş. Rolü olmayan bir müşteri bugün hesap bağlayamaz.
- **Hazır olanlar:**
  - Gizlilik, Koşullar ve Veri Silme sayfaları açılıyor (HTTP 200).
  - Facebook Login yönlendirme adresi kodla aynı.
  - Instagram webhook adresi ve alanları kayıtlı.
- **Eksikler:**
  - Veri silme callback'i kodda yok; sadece bilgi sayfası var.
  - Threads uygulamasında kaldırma (Uninstall) ve silme (Delete) callback adresleri boş.
  - Webhook doğrulama anahtarı (`SOCIAL_META_WEBHOOK_VERIFY_TOKEN`) canlı ortamda tanımlı değil. Bu yüzden DM ve yorum webhook'ları çalışmıyor.
  - WhatsApp kullanım durumu (use case) eklenmemiş.
- İzin izin değerlendirme: [META_APPROVAL_STATUS.md](../META_APPROVAL_STATUS.md).

### 2.5 TikTok ve X
- **TikTok:** Canlı bağlantılar Sandbox uygulamasıyla ("NaHaber Test") çalışıyor. Sandbox'ta 2 hedef kullanıcı tanımlı. Production uygulaması taslak halinde, hiç incelemeye gönderilmemiş. Denetimden (audit) geçmeyen uygulama yalnız "sadece ben" gizliliğiyle paylaşabilir.
- **X:** Kullandıkça öde planı, Development uygulaması, tek hesap tokenı. Bakiye ≈ $9,98. Son 30 günde ücretli paylaşım yok. OAuth 1.0a 31 Mart 2027'de kapanıyor.

### 2.6 Kod denetimi — en önemli bulgular
Ayrıntı: [CODE_AUDIT.md](../CODE_AUDIT.md).

| Bulgu | Önem | Durum |
|---|---|---|
| Yazar rolü GET isteğiyle gerçek Facebook paylaşımı ve yayın döngüsü tetikleyebiliyordu (S12) | Yüksek | ✅ 00.2'de kapatıldı |
| Eski Facebook/Instagram tokenları düz metin yazılıyordu, iki uçtan (S1/S4) | Yüksek | ✅ 00.2'de yeni yazımlar şifreli; eski veri Faz 03'te taşınacak |
| X paylaşımı yayın defterinin dışında; mükerrer paylaşım koruması zayıf | Yüksek | Faz 10 |
| Meta veri silme callback'i yok | Yüksek | Faz 04 |
| Webhook yorumları ve mention'ları işlemiyor; yalnız DM işliyor | Orta | Faz 13 |
| Token yenilemede açlık riski (`limit(10)`): kopuk hesaplar sırayı tıkayabilir | Orta | Faz 03 |
| Paylaşım Kuyruğu ekranı eski kayıtları gösteriyordu (K3) | Orta | ✅ 00.2 |
| Platformlar için ortak bağdaştırıcı (adapter) arayüzü yok; 1.210 satırlık tek dosya | Orta | Faz 03 |
| Çoklu müşteri (workspace) yapısı yok | Orta | Faz 02 |

### 2.7 Rakip analizi
- Hootsuite, Buffer, Metricool, Sprout Social, SocialPilot, Agorapulse, Later ve Publer incelendi. Yalnız herkese açık kaynaklar kullanıldı.
- NaHaber için özgün tasarım stratejisi çıkarıldı: 17 öneri ve kaçınılacak 10 şey.
- Belge: [COMPETITOR_ANALYSIS.md](../COMPETITOR_ANALYSIS.md).

### 2.8 Üretilen belgeler
- **Ana belgeler:** MASTER_PLAN, CURRENT_STATE, ARCHITECTURE (mimari geliştirme planıyla), PLATFORM_CAPABILITIES (6 platform), META_APPROVAL_STATUS.
- **Sorun ve risk listeleri:** KNOWN_ISSUES (K1–K29), SECURITY (S1–S15).
- **Diğer:** API_COSTS, DECISIONS, NEXT_TASK, CHANGELOG, ADMIN_REDESIGN, CODE_AUDIT, COMPETITOR_ANALYSIS, research/PLATFORM_API_SUPPORT.
- **Kanıt:** 24 ekran görüntüsü. İçlerinde şifre, token veya e-posta adresi yok; tarandı.

---

## 3. Faz 00.1 — Kritik bakım (kod)

1. **Meta Graph API v21.0 → v25.0.**
   - v21.0, 21 Oca 2027'de kapanıyor; v25.0 Tem 2028'e kadar destekleniyor.
   - Sürüm artık tek yerden okunuyor (`graphConfig.ts`).
   - Resmî değişiklik notlarında, kodun kullandığı uçlar için kırıcı değişiklik bulunmadı.
2. **Eski "Onyeditivi" Facebook bağlantısı (OAuth) güvenliği:** Bağlantı isteği artık tarayıcıya bağlı, tek kullanımlık ve 10 dakika geçerli. Callback, işlemi başlatan kullanıcının oturumunu ve güncel yetkisini yeniden kontrol ediyor.
3. **Cron şifresi yalnız başlıkta:**
   - `?secret=` gibi URL parametreleri artık kabul edilmiyor.
   - Karşılaştırma sabit zamanlı yapılıyor.
   - Coolify'daki 9 görevin hepsi zaten başlık kullanıyor; etkilenmiyorlar.
4. **Açık şifre bulgusu (S11):** `push_football_fix3.command` dosyasında açık yazılmış bir cron şifresi vardı. Çalışma kopyasında maskelendi ama git geçmişinde duruyor. Şifrenin değiştirilmesi **onayınızı bekliyor**.

Test: 18 yeni test. Sosyal test grubunda 597/597 geçti.

---

## 4. Faz 00.2 — Acil güvenlik (kod)

1. **GET ile yayın açığı kapandı (S12):**
   - Yazar, video editörü ve editör rollerindeki "yalnız görüntüleme" izni artık sadece üç salt okunur ekranda geçerli: `ai/status`, `ai/logs`, `ai/queue`.
   - Cron ve yayın rotaları bu izinle artık açılmıyor.
   - `test-facebook` rotasında GET kaldırıldı.
2. **Eski tokenlar şifreli (S4):**
   - Tokenlar `*Enc` alanlarına AES-256-GCM ile şifrelenerek yazılıyor; düz metin alanlar siliniyor.
   - Yeni Instagram tokenı verilmezse mevcut olan kaybolmuyor, şifreli alana taşınıyor.
   - Şifreleme anahtarı yoksa kayıt reddediliyor (503).
   - `update-token` şifreyi sabit zamanlı karşılaştırıyor ve denetim kaydı yazıyor.
3. **Sabit zamanlı karşılaştırma (S15):** Sosyal rotalardaki cron şifresi karşılaştırmaları sabit zamanlı hale geldi.
4. **Paylaşım Kuyruğu (K3):** Ekran artık en yeni kayıtları gösteriyor (sorgu sunucuda sıralanıyor).
5. **Belirsiz sayacı (K17):** Genel Bakış artık Paylaşım Masası ile aynı kaynaktan sayıyor. Okuma yetkisi yoksa "0" yerine "—" gösteriyor.

Test: 13 yeni test geçti. Sosyal test grubunda 583 testin 582'si geçti; başarısız olan test, yeni şifreleme anahtarı gereksinimi için güncellendi ve geçiyor.

---

## 5. Toplu doğrulama durumu

| Kontrol | Sonuç |
|---|---|
| Yeni regresyon testleri (00.1: 18, 00.2: 13) | Hepsi geçti |
| Sosyal + cron test grubu | Geçti. 2 dosya, ortamda eksik paketler yüzünden yüklenemiyor (bilinen durum) |
| Tip denetimi (tsc) | 54 hata; bu önceki durumla aynı, yeni hata yok |
| Build | NOT TESTED (ortamda eksik paketler) |
| Canlı ortamda doğrulama | NOT TESTED (deploy yok) |

---

## 6. Toplu canlıya alma paketi

**Kapsam:** 4 commit (`e79cd8e`, `1744ccc`, `cbab3bc`, `1fc35ab`). Kod değişikliği yalnız 00.1 ve 00.2'de; diğer ikisi belge.

**Canlıda değişecek davranışlar:**
- Facebook, Instagram ve Messenger çağrıları Graph v25.0'a geçer.
- Cron rotaları URL'deki `?secret=` parametresini reddeder. Coolify görevleri başlık kullandığı için etkilenmez.
- Yazar, video editörü ve editör rolleri GET ile cron/yayın rotalarını çalıştıramaz.
- Eski Facebook token kaydı şifreli yapılır.
- Genel Bakış'ta belirsiz paylaşım sayısı gerçek değeri gösterir (bugün 46 civarı olmalı).
- Paylaşım Kuyruğu en yeni kayıtları gösterir.

**Deploy öncesi kontrol (salt okunur):**
- Coolify'da `SECRET_ENCRYPTION_KEY` (ya da `GMAIL_TOKEN_ENCRYPTION_KEY`) tanımlı mı? Değeri okunmaz, yalnız varlığına bakılır.
- Tanımlı değilse eski token kaydı 503 döner. Bu güvenli bir hata: veri bozulmaz.

**Deploy sonrası doğrulama (salt okunur, paylaşım yapılmaz):**
1. Coolify Deployments'ta canlı commit `1fc35ab` mi?
2. `/admin/social/automation`: 5 dakikalık otomasyon turu hatasız tamamlanıyor mu (token kontrolü ve etkileşim okuma)?
3. `/admin/social/overview`: belirsiz sayısı masadakiyle aynı mı?
4. `/admin/smm/queue`: en üstte bugünün kayıtları var mı?
5. Herhangi bir hesapta "Bağlantıyı kontrol et" (salt okunur GET) v25.0 ile başarılı mı?
6. Coolify'daki 9 zamanlanmış görev 401 almadan çalışıyor mu?

**Geri dönüş:** Commit'leri geri alıp yeniden deploy etmek yeterli. Veri göçü yok. Tek istisna: deploy'dan sonra eski Facebook token kaydı yapıldıysa, düz metin alan silinmiş ve token yalnız şifreli `*Enc` alanında kalmış olur. Eski kod bu alanı okumaz; geri dönüşten sonra token kaydının bir kez yeniden yapılması gerekir.

**Son tarih:** Graph v21.0 21 Oca 2027'de kapanıyor; bu paket ondan önce canlıda olmalı.

---

## 7. Kullanıcı kararı / işi bekleyenler

| # | Konu | Tür |
|---|---|---|
| 1 | Bu paketin canlıya alınması | Deploy onayı |
| 2 | Sızan cron şifresinin değiştirilmesi (S11) | Production şifre değişikliği, onay gerekir |
| 3 | Coolify'da `SOCIAL_META_WEBHOOK_VERIFY_TOKEN` tanımlanması | Ortam değişkeni, onay gerekir |
| 4 | Eski otomasyonların (Otomatik Post / Hikâye / Yayında anlık) açık kalması bilinçli mi? | Karar |
| 5 | 46 belirsiz Instagram paylaşımının platformda elle kontrolü | Kullanıcı işi (sistem bunları otomatik tekrar paylaşmaz) |
| 6 | TikTok "Haber \| Türkiye'nin Gündemi" hesabının yeniden bağlanması | Kullanıcı işi |
| 7 | Railway `crawler-tick` servisinin güncel commit'e alınması; Hetzner 2FA | Kullanıcı işi |

## 8. Sonraki faz

**Faz 01 — Profesyonel admin paneli ve navigasyon.** Plan: [ADMIN_REDESIGN.md](../ADMIN_REDESIGN.md).
- Tek "Social Studio" menüsü kurulacak, tekrar eden ekranlar birleştirilecek.
- Eski URL'ler çalışmaya devam edecek.

Faz 01 kendiliğinden başlatılmaz.
