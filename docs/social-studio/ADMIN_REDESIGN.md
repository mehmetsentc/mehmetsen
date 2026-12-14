# Admin Paneli — Modül Denetimi ve Yeniden Yapılandırma Planı

> Faz 00 genişletilmiş denetim, 14 Ara 2026. Canlı CMS (`www.nahaber.com/admin`, süper admin oturumu) salt okunur incelendi. Hiçbir ayar kaydedilmedi, hiçbir hesap bağlantısı kesilmedi, hiçbir paylaşım yapılmadı.
> Ekran görüntüleri: `evidence/phase-00/cms-NN-*.jpg|png`. Rakip ürün kalıpları: [COMPETITOR_ANALYSIS.md](COMPETITOR_ANALYSIS.md). Kod ayrıntısı: [CODE_AUDIT.md](CODE_AUDIT.md).
> **Production UI kodu değiştirilmedi.** Aşağıdaki wireframe'ler düşük ayrıntılı taslaktır.

## 1. Modül modül denetim

Ölçütler: işlev, kullanıcı deneyimi (UX), gerçek veri bağlantısı, eksikler, tekrarlar, navigasyon, görsel, performans (DOM düğüm sayısı / buton sayısı canlıda ölçüldü), yetki.

| # | Modül (rota) | Mevcut işlev | Gerçek veri | Bulgular | Kanıt |
|---|---|---|---|---|---|
| 1 | **Hesap Merkezi** (`/admin/hesap-merkezi`) | İki sekme: "NaHaber Hesapları" (site içi 2 hesap: nahabercom, onyeditivi — mesaj/yorum/bildirim) ve "Sosyal Platform" (65 sosyal hesap kartı; Yorumlar/DM/Hesap; "Webhook Kayıt", "DM aboneliği aç (61)", "İlleri eşle") | Evet | **Sarı uyarı:** "Meta webhook yapılandırılmamış — `SOCIAL_META_WEBHOOK_VERIFY_TOKEN` eksik veya kısa". Kartlarda: mesaj izni eksik 63, DM aboneliği kapalı 61, yorum/beğeni izni eksik 62. Sosyal hesapları **ikinci kez** listeliyor (Sosyal Hesaplar ile tekrar). Koyu tema yok. | cms-17, cms-18, cms-19 |
| 2 | **Sosyal Hesaplar** (`/admin/social/accounts`) | 65 hesap tablosu; platform / kapsam / sahiplik / durum / otomasyon filtreleri; "Yeni hesap ekle"; satırda "Yönet", "Yeniden bağla" | Evet (65 doğrulandı) | Toplu işlem yok; hesap grupları/etiket yok; tüm hesaplar tek istekte geliyor (1606 DOM düğümü, 70 buton — 65 hesapta sorun yok, yüzlerce hesapta sorun). IG satırlarının çoğunda "Yorum/beğeni izni eksik". | cms-02 |
| 3 | **Genel Bakış** (`/admin/social/overview`) | 6 sayaç (65 / 64 hazır / 1 işlem / 0 kural / 15 yayın 24 sa / **0 belirsiz**), işlem gereken hesaplar, platform durumu notları | Evet | **Tutarsızlık:** "Belirsiz sonuç 0" yazıyor; Paylaşım Masası aynı anda **46 belirsiz** Instagram kaydı listeliyor (3–14 Ara). Grafik/takvim yok. | cms-01 |
| 4 | **Paylaşım Masası** (`/admin/social`) | Eski (Onyeditivi) masa: haber seç → Post/Hikâye → FB·IG·Th·X; "Sonucu belirsiz paylaşımlar"; eski otomasyon anahtarları; BYO Facebook uygulaması gelişmiş ayarları; 81 il açılır listesi | Evet | **Eski otomasyonlar AÇIK:** Otomatik Post (cron, yalnız Çanakkale), Otomatik Hikâye, Yayında anlık — üç onay kutusu işaretli. "0 açık kural" göstergesi bu yolu saymıyor → kullanıcı otomasyonun kapalı olduğunu sanabilir. Haber listesinin başında 4 aylık haber. 46 belirsiz kayıt "Platformda kontrol ettim, yeniden yayımla" butonuyla. | cms-03 |
| 5 | **Hesaplara Paylaş** (`/admin/social/shares`) | 4 adımlı sihirbaz: İçerik → Biçim (görselli gönderi / hikâye) → Hesaplar → Onay | Evet | İyi tasarlanmış güvenli akış (varsayılan seçili hesap yok). Haberlerin çoğunda "Harici kaynak: sosyal yayın ve görsel kullanım onayı yok" — hak yönetimi doğru uygulanıyor. Video/reels/carousel seçeneği yok. Masa ile aynı işi yapıyor. | cms-04 |
| 6 | **Paylaşım Kuyruğu** (`/admin/smm/queue`) | `smmQueue` listesi: kuyruk 0, yayınlandı 69, başarısız 3, toplam 100 | Kısmen | Son kayıt **24.11** → güncel değil. Kök neden (kod): `smmQueueService.ts:27` sıralamasız `limit(150)` okuyor. Ham kimlikler ("news n0f2c…") okunur değil. Vercel dönemi `ENOENT outro-soft.wav` hataları. Farklı yerleşim (SocialAdminNav yok). | cms-05 |
| 7 | **Yorumlar** (`/admin/social/comments`) | Onay bekleyen / Yayında / Reddedilen / Platformda silinen; 7 gün okuma | Evet (0 kayıt) | Boş: hesapların çoğunda yorum izni yok; webhook yorum (`changes`) işlemiyor, yalnız polling. Yanıt/gizle eylemleri arayüzde ancak kayıt gelince görünür. | cms-07 |
| 8 | **Gelen Kutusu** (`/admin/social/inbox`) | Mesajlar + Otomatik cevap ayarları; AI taslak | Evet (0 kayıt) | Boş; "izin + mesaj bildirimlerini aç" uyarısı. Hesap Merkezi'ndeki mesaj sekmesiyle tekrar. | cms-06 |
| 9 | **İl Ağı** (`/admin/social/network`) | 81 il tablosu + Türkiye haritası: hesabı bağlı il 43/81, yayın izni hazır 43, otomasyonu açık 0, il hesabı 45 | Evet | Yararlı. `/admin/smm` haritasıyla kavram tekrarı. | cms-08 |
| 10 | **Otomasyon Kuralları** (`/admin/social/automation`) | Hesap başına kural; "kuralı olmayan hesaplar — önerilen kapalı taslak"; tick durumu | Evet | Son tick 14/12 16:10 (3,7 sn), token kontrolü 0 sorun, etkileşim 6 gönderi güncellendi. **"Çalışanın son değerlendirmesi: 24/11 23:10"** → bir alt süreç 20 gündür değerlendirme yazmıyor. Eski yol devri burada ama masa üzerindeki eski anahtarlar ayrı. | cms-09, cms-20 |
| 11 | **Vekil Editör** (`/admin/social/agent`) | Son 30 gün AI yazı düzeltme istatistikleri, hesap başına gölge mod ve yayın saatleri | Evet | Gölge modda (paylaşım yok). "Uyum henüz ölçülmedi". Kaynak site adları (domain) listesi gösteriliyor. | cms-10 |
| 12 | **Post Kartı** (`/admin/social/gorsel`) | Son 48 saat 80 haberden görsel kart üretimi | Evet | **Farklı yerleşim:** üst bar ve sekme menüsü yok (kullanıcı kayboluyor). Haberlerin çoğunda küçük görsel yok (yer tutucu ikon). İkinci bir Post Kartı uygulaması da var (Faz 00 envanteri). | cms-11 |
| 13 | **Reels** (`/admin/social/reels`) | Reels Stüdyosu: Tek haber / Günün öne çıkanları / Kaydedilenler / Video yükle / Medya projesi / Metinden video; TTS kota sayaçları | Evet | **En ağır sayfa: 6937 DOM düğümü, 553 buton.** Sol menü daraltılmış açılıyor (tutarsız). Medya Merkezi altında ikinci Reels rotası var. | cms-12 |
| 14 | **Video Stüdyosu** (`/admin/social/studio`) | 1–10 dk proje tabanlı video, 9:16/16:9, 12 şablon, ses listesi | Evet | Sosyal yayından çok üretim aracı; Medya Merkezi'ne ait. İkinci Video Stüdyosu var. | cms-13 |
| 15 | **İl Ses ve Renk** (`/admin/social/sound`) | İl başına renk/sunucu/ses/müzik; kategori kuralları | Evet | "İl ses ve renk profilleri açık" **kapalı**, 0/81 ilde ayarlı. Video üretim ayarı; sosyal menüde yanlış yerde. | cms-14 |
| 16 | **Konumlar** (`/admin/social/places`) | IG/FB konum etiketi eşleme | Evet | Yalnız Çanakkale satırı; "Otomatik arama kapalı (Meta izni yok)". | cms-15 |
| + | **İl SMM Ajanları** (`/admin/smm`) | 81 il haritası, SMM ajan durumu 81/81 aktif | Evet | İl Ağı ile ikinci harita; sayfa içi not zaten "bağlı hesaplar için İl Ağı" diyor. | cms-16 |
| + | **81 İl ve Lokasyon** (`/admin/locations`) | İl SEO/RSS/SMM içerik matrisi, ilçeler | Evet | Sosyal değil, içerik/taksonomi ayarı; sosyal menüde. | cms-21 |

Konsol: incelenen sayfalarda hata görülmedi (Genel Bakış, Lokasyonlar). Sayfa yükleme (navigation timing) 170–650 ms.

### Navigasyon sorunları (ölçülen)

- Aynı işlev üç yerde: sol menü "Sosyal Medya" grubu (13 öğe), sosyal sayfalardaki sekme satırı (13 sekme + "Haber paylaşım masası"), mobil alt menü.
- Aynı sayfaya farklı adlar: "Sosyal Hesaplar"/"Hesaplar", "Hesaplara Paylaş"/"Paylaşımlar", "Otomasyon Kuralları"/"Otomasyon".
- 3 sayfa ortak yerleşimi kullanmıyor: Paylaşım Kuyruğu, Post Kartı (üst bar yok), Reels (menü daralmış).
- Üretim araçları (Reels, Video Stüdyosu, Post Kartı, İl Ses ve Renk) ile yayın yönetimi aynı menüde.

### Yetki sorunları

- Sol menü sosyal grubu `social:view` ile gösteriliyor, sunucu hesap yönetiminde `system:settings` istiyor → görünen ama çalışmayan ekran riski (SECURITY.md).
- **Kritik (kod, canlıda denenmedi):** `isNewsroomAuthorized` GET isteklerinde `ai:use` iznini yeterli sayıyor (`src/lib/newsroomAuth.ts:51-54`); bu izin `author` ve `video_editor` rollerinde var (`src/types/cms.ts`). `GET /api/admin/social/test-facebook?newsId=…` doğrudan POST'u çağırıp gerçek Facebook paylaşımı yapıyor (`route.ts:45-47`). `/api/cron/social` ve `/api/cron/social-automation` GET ile de yayın döngüsünü çalıştırıyor. → SECURITY S12.

## 2. Sorulara yanıtlar

**Hangi ekranlar birleştirilmeli?**
- Paylaşım Masası + Hesaplara Paylaş → tek **Composer** (sihirbazın güvenli adımları korunur; masadaki haber listesi içerik seçiciye dönüşür).
- Gelen Kutusu + Hesap Merkezi › Sosyal Platform mesaj/yorum sekmeleri + Yorumlar → tek **Unified Inbox** (Mesajlar / Yorumlar / Bahsetmeler sekmeleri).
- İl Ağı + İl SMM Ajanları haritası → tek **İl Ağı** (harita katmanı seçici: bağlantı / izin / ajan / son 24 sa yayın).
- Genel Bakış + Paylaşım Kuyruğu + belirsiz kayıtlar + Otomasyon tick durumu → **Overview** ve **System Health**.

**Hangi ekranlar korunmalı?** Sosyal Hesaplar (tablo + filtre mantığı), Hesaplara Paylaş sihirbazının güvenlik kuralları (varsayılan seçili hesap yok, hak kontrolü), Otomasyon Kuralları (kapalı taslak yaklaşımı), Vekil Editör (gölge mod), İl Ağı.

**Hangi ekranlar geliştirilmeli?** Hesaplar (gruplar, toplu işlem, sunucu tarafı sayfalama, sağlık sütunları), Overview (doğru belirsiz sayacı, eski yol otomasyonunu da göstermesi), Kuyruk (sıralı sorgu, okunur başlıklar), Inbox (webhook `changes`, atama), Takvim (yok — yeni).

**Hangi ekranlar gereksiz tekrar?** `/admin/smm` haritası, `/admin/smm/queue` (yeni Publishing ekranına taşınır), ikinci Reels / Post Kartı / Video Stüdyosu rotaları, Hesap Merkezi'ndeki sosyal kart listesi.

**Hesap Merkezi ↔ Sosyal Hesaplar ilişkisi:** "Hesap Merkezi" adı NaHaber site içi hesaplara (nahabercom, onyeditivi) kalsın ve **"Site Hesapları"** olarak yeniden adlandırılsın (rota korunur). "Sosyal Platform" sekmesi kaldırılıp yerine Account Center'a bağlantı konur. Social Studio'daki **Account Center** tek sosyal hesap kaynağıdır (D-005).

**Yüzlerce hesap nasıl yönetilmeli?** Hesap ağacı (Ülke › Bölge › İl) + etiketler (kategori, masa, dil) + kaydedilmiş seçimler; sunucu tarafı sayfalama ve arama; toplu eylemler (otomasyonu aç/kapa, kural şablonu uygula, bağlantı kontrolü, etiketle); sağlık görünümü yalnız istisnaları gösterir (kopuk, izin eksik, süre doluyor, son 24 sa sessiz). Aynı hesap seçici bileşeni Composer, Takvim, Inbox, Analitik'te kullanılır.

**Super Admin ve müşteri paneli ortak bileşenleri:** Uygulama kabuğu (üst bar, workspace seçici, sol menü), hesap seçici, hesap tablosu, Composer, takvim, inbox listesi, analiz kartları, sağlık rozeti. Super Admin'e özel: workspace listesi, tüm tenant sağlığı, platform uygulama/izin durumu, maliyet panosu, denetim kayıtları (gerekçe alanıyla).

**İl ağı ve tematik hesaplar:** İki boyut: *coğrafya* (ağaç: Genel / Bölge / İl) ve *tema* (etiket: Futbol, Teknoloji, Medikal, Magazin…). Mevcut "kapsam" alanı (Genel 6 / Bölge 9 / İl 41 / Kategori 9) bu modele doğrudan eşlenir; yeni alan gerekmez, yalnız etiket desteği eklenir.

**Mevcut otomasyon yeni yapıya nasıl entegre edilmeli?** `smmQueue` + `socialPublishRecords` defteri ve "belirsiz asla otomatik tekrar" kuralı korunur. Eski masadaki üç otomasyon anahtarı Automation Center'da "Eski yol (Onyeditivi)" kartı olarak gösterilir ve hesap başına devre (handoff) tamamlanınca kaldırılır. Kurallar hesap grubu/etiket düzeyinde tanımlanabilir hale gelir (şu an hesap başına).

## 3. Önerilen navigasyon

```
Social Studio
├─ Overview            (istisna odaklı pano)
├─ Composer            (yeni gönderi; masa + sihirbaz birleşik)
├─ Takvim              (planlı / yayınlanan / başarısız)
├─ Inbox               (Mesajlar · Yorumlar · Bahsetmeler)
├─ Analitik
├─ Hesaplar            (Account Center: ağaç + tablo + sağlık)
├─ Otomasyon           (kurallar · eski yol devri · vekil editör)
├─ İl Ağı              (harita katmanları)
└─ Sistem Sağlığı      (kuyruk · belirsiz · tick · webhook · token)

Medya Merkezi (ayrı grup — üretim)
├─ Reels Stüdyosu · Video Stüdyosu · Post Kartı · İl Ses ve Renk · Konumlar

Ayarlar
└─ Site Hesapları (eski "Hesap Merkezi") · 81 İl ve Lokasyon
```

Tek menü kaynağı (`NAV_GROUPS`) hem sol menüyü hem sekme satırını hem mobil menüyü üretir; aynı sayfanın tek adı olur.

## 4. Wireframe'ler (düşük ayrıntı)

Ortak kabuk tüm ekranlarda: `[NaHaber logo] [Workspace: NaHaber ▾] [Ara ⌘K] ........ [Bildirim] [Kullanıcı]` + sol menü (yukarıdaki ağaç). NaHaber kırmızısı birincil eylem rengi, mevcut `admin.css` token'ları ve açık/koyu tema korunur.

### 4.1 Social Overview
```
┌ Overview ───────────────────────────────────── [Son 24 sa ▾] [+ Yeni gönderi] ┐
│ [Bağlı 65] [Hazır 64] [İşlem gerekli 1] [Belirsiz 46 ⚠] [Başarısız 3] [24 sa 15]│
├─ Dikkat gerektirenler (istisnalar) ───────────────┬─ Bugün ────────────────────┤
│ ⚠ 46 belirsiz yayın — platformda kontrol et  [Aç] │ 09:00 ▪▪▪  12:00 ▪▪        │
│ ⚠ TikTok "Haber|TG" yeniden bağlanmalı      [Bağla]│ 15:00 ▪   18:00 ▪▪▪▪       │
│ ⚠ 62 hesapta yorum izni yok                 [Liste]│ (takvim şeridi)            │
│ ⚠ Eski yol otomasyonu AÇIK (3 anahtar)      [Ayar] │                            │
│ ⓘ 38 il bugün sessiz                         [Harita]                           │
├─ Platform sağlığı ────────────────────────────────┴────────────────────────────┤
│ IG 60 ●  FB 1 ●  Threads 1 ●  TikTok 2 ◐  YT 1 ●  X (global anahtar) ◐          │
└────────────────────────────────────────────────────────────────────────────────┘
```

### 4.2 Account Center
```
┌ Hesaplar ───────────────────────────────── [Bağlantı kontrolü] [+ Hesap bağla] ┐
│ Ağaç            │ [Ara…] [Platform▾][Durum▾][Etiket▾][Sahiplik▾]  65 hesap      │
│ ▾ Türkiye       │ ☐ Hesap          Platform  Kapsam   Sağlık        Otom.  ⋯   │
│   ▾ Ege (9)     │ ☐ @izmir.nahaber  IG        İl      ● Hazır       Kapalı ⋯   │
│     İzmir (1)   │ ☐ @medikal.nah..  IG        Kategori◐ İzin eksik   Kapalı ⋯   │
│   ▸ Marmara     │ ☐ Haber|TG        TikTok    Genel   ✖ Yeniden bağla —    ⋯   │
│ Etiketler       │ ────────────────────────────────────────────────────────────  │
│  #futbol #tekno │ Seçili 2: [Etiketle] [Kural şablonu] [Otomasyon aç/kapa]      │
│ Kayıtlı seçimler│ ‹ 1 2 3 › (sunucu tarafı sayfalama)                           │
└─────────────────┴───────────────────────────────────────────────────────────────┘
```

### 4.3 Account Detail
```
┌ @izmir.nahaber · Instagram · İl: İzmir · Sahiplik: İl ekibi ──── [Yeniden bağla]┐
│ [Genel] [İzinler] [Yayınlar] [Otomasyon] [Inbox] [Analitik] [Denetim kaydı]      │
│ Bağlantı: Instagram Login · token 41 gün geçerli · son kontrol 14.12 16:10       │
│ İzinler: content_publish ✔  manage_comments ✖  manage_messages ✖  insights ✖     │
│   → "Eksik izinleri iste" (OAuth yeniden yetkilendirme)                          │
│ Yetenekler: Gönderi ✔ Story ✔ Reels ◐(otomasyonda kapalı) Carousel ◐ DM ✖        │
│ Son 10 yayın  | durum | platform kimliği (string) | belirsiz? [Platformda aç]    │
│ Kural: "İzmir yerel haber" kapalı  [Düzenle]                                     │
└──────────────────────────────────────────────────────────────────────────────────┘
```

### 4.4 Connect Account
```
┌ Hesap bağla ─────────────────────────────────────────────────────────────────────┐
│ 1 Platform   [Instagram] [Facebook Sayfası] [Threads] [TikTok] [YouTube] [X*]    │
│              [WhatsApp — yakında / onay gerekli]                                  │
│ 2 Sahiplik   (•) Merkez ( ) İl ekibi ( ) Kişisel ( ) Yayıncı                     │
│ 3 Kapsam     Ağaçtan seç: Ege › İzmir   Etiketler: [+]                           │
│ 4 Yetkiler   İstenecek izinler listesi + neden gerektiği (sade dil)              │
│ 5 [Platformda giriş yap →]  (resmî OAuth; şifre NaHaber'de toplanmaz)            │
│ Bilgi: Meta izinleri şu an "test" düzeyinde; yalnız uygulamada rolü olan         │
│ kullanıcılar bağlayabilir (App Review sonrası herkes).                           │
└──────────────────────────────────────────────────────────────────────────────────┘
```

### 4.5 Publishing Calendar
```
┌ Takvim ──────────── [Hafta|Ay|Liste]  [Hesap seçici: Ege ▾] [Durum▾]  ‹ 15–21 Ara ›┐
│         Pzt     Sal     Çar     Per     Cum     Cmt     Paz                       │
│ 09:00 [IG×4]  [IG×3]                                                              │
│ 12:00 [FB][Th]        [IG×6 ⚠1]                                                   │
│ 18:00 [IG×5]  [TikTok ◐ onay bekliyor]                                            │
│ Renk: planlı ○  yayınlandı ●  başarısız ✖  belirsiz ⚠  onay bekliyor ◐            │
│ Görünüm 2: il × saat ızgarası (hangi il ne zaman sessiz)                          │
└──────────────────────────────────────────────────────────────────────────────────┘
```

### 4.6 Universal Composer
```
┌ Yeni gönderi ─────────────────────────────────────────────────────────────────────┐
│ İçerik: [Haberden seç ▾ / Serbest]   Hak durumu: ✔ Sosyal yayına uygun           │
│ Hedefler: [Hesap seçici — varsayılan BOŞ]  Seçili: 12 IG, 1 FB, 1 Th              │
│ ┌ Ortak metin ───────────────┐  ┌ Önizleme: [IG][FB][Th][TikTok] ──────────────┐  │
│ │ {baslik} — {il} #{il_tag}  │  │ (platform başına gerçekçi önizleme)          │  │
│ └────────────────────────────┘  └───────────────────────────────────────────────┘  │
│ Biçim: (•) Görselli gönderi ( ) Story ( ) Reels ( ) Carousel   (yetenek yoksa gri) │
│ Platform özel: IG ilk yorum · TikTok gizlilik [SEÇİN ▾ zorunlu] · X uzunluk 240/280│
│ Zaman: (•) Şimdi ( ) Planla [tarih]   Kademeli gönderim: 3 hesap/dk               │
│ [Taslak kaydet]                         [Özeti gör → Onayla ve gönder]            │
└──────────────────────────────────────────────────────────────────────────────────┘
```

### 4.7 Unified Inbox
```
┌ Inbox ── [Mesajlar 0] [Yorumlar 0] [Bahsetmeler —]   [Hesap seçici] [Atanan: Ben▾]┐
│ Konuşmalar               │ Konuşma                         │ Bağlam               │
│ ● @okur · IG · 2 dk      │ …mesaj geçmişi…                 │ Hesap, il, etiket    │
│ ○ Yorum · FB · 1 sa      │ AI taslak: "…" [Düzenle][Gönder]│ 24 sa pencere: 21 sa │
│                          │ [Ata ▾] [Etiket] [Tamamlandı]   │ Önceki konuşmalar    │
│ Boş durum: "Mesaj izni olan hesap: 2/65 — izinleri iste" (sebep gösterir)         │
└──────────────────────────────────────────────────────────────────────────────────┘
```

### 4.8 Analytics
```
┌ Analitik ── [Son 30 gün ▾] [Hesap seçici] [Platform▾] [Dışa aktar CSV] ───────────┐
│ [Yayın sayısı] [Görüntülenme] [Etkileşim] [Etkileşim oranı] [Takipçi değişimi]    │
│ Zaman serisi grafiği (platform renkli)                                            │
│ En iyi gönderiler tablosu · İl karşılaştırma (harita ısı katmanı) · Saat ısı haritası│
│ Not: metrik adları platformun güncel adlarıyla (IG "views"; kaldırılan metrik yok) │
└──────────────────────────────────────────────────────────────────────────────────┘
```

### 4.9 Automation Center
```
┌ Otomasyon ─────────────────────────────────────────────── [+ Kural] [Şablonlar] ┐
│ Eski yol (Onyeditivi): Otomatik Post ● Otomatik Hikâye ● Yayında anlık ●          │
│   → hesap başına devir: 0/65 [Devri planla]                                       │
│ Kurallar (grup/etiket düzeyinde)                                                  │
│  Kural              Hedef            Tetik           Durum   Son 24 sa  Limit     │
│  İl yerel haber     İl hesapları(41) Haber yayını   Kapalı  —          5/gün      │
│ Vekil Editör: gölge mod · uyum ölçümü [Rapor]                                     │
│ Tick: 14.12 16:10 · 3,7 sn · alt süreç son değerlendirme 24.11 ⚠                  │
└──────────────────────────────────────────────────────────────────────────────────┘
```

### 4.10 System Health
```
┌ Sistem Sağlığı ──────────────────────────────────────────────────────────────────┐
│ Kuyruk: bekleyen 0 · işleniyor 0 · başarısız 3 · belirsiz 46 [Listele]            │
│ Cron: social-automation */5 ● son 16:10 · crawler-tick ● · reel-jobs-sweep ●      │
│ Webhook: Meta callback kayıtlı ● · verify token env ✖ · son olay —                │
│ Token: süresi dolan 0 · 15 gün içinde 0 · yeniden bağlanacak 1                    │
│ Platform uygulamaları: Meta (Live, Standard Access) · TikTok (Sandbox) · X (PPU)  │
│ Graph sürümü: v21.0 (canlı) → v25.0 (bekleyen deploy) · son tarih 21.01.2027      │
│ Maliyet: X kredi $9,98 · TTS kotaları · AI token (ölçülmüyor ⚠)                   │
└──────────────────────────────────────────────────────────────────────────────────┘
```
