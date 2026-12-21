# UI-OS-1 — NaHaber Newsroom OS tek final geliştirme raporu

Tarih: 21.12.2026 · Talimat: `NaHaber_Claude_Tek_Final_Talimati.md` · Aday durum: **PARTIAL — HUMAN VISUAL RETEST REQUIRED**

Bu çalışmada canlıya deploy, push, gerçek yayın, AI çağrısı, bayrak, rol, hesap ya da veri değişikliği yapılmadı.

## A. Yetki ve ortam

| Konu | Değer |
|---|---|
| Çalışma alanı | `.claude/worktrees/nahaber-claude-tek-final-64c9fa`, dal `claude/nahaber-claude-tek-final-64c9fa` |
| Taban / HEAD | `a40b077` |
| Canlı dal | `origin/claude/nahabber-project-architecture-NZhLO` = `a40b077` |
| Canlı sürüm | `https://www.nahaber.com/api/health` → `"version":"a40b077"`, `env: production` (21.12 15:24 UTC) |
| Barındırma | Yanıt Cloudflare arkasından geliyor (`server: cloudflare`), Vercel başlığı yok. Hetzner/Coolify proje notlarıyla tutarlı. Coolify panelinden **doğrulanmadı** (UNVERIFIED). |
| Paralel işler | 30+ başka worktree ve kilitli oturum var. Hiçbirine dokunulmadı; stash ya da commit yapılmadı. |
| Girdi eksikliği | `NaHaber_Genel_UI_UX_Denetim_Raporu.md` diskte bulunamadı, kullanılamadı. Ekran kaydı (7:37, 1920×1080) 6 sn aralıklı karelerle incelendi. |

## B. Ekran kaydı sorun matrisi

| Zaman | Sayfa | Sorun | Kök neden | Durum |
|---|---|---|---|---|
| 0:00, 4:00 | Dashboard | «Onay bekleyen 4», toplu onaydan sonra da 4 | Modül düzeyinde 5 dk önbellek (`_pageStatsCache`), mutasyonda geçersizleşmiyordu | **Düzeltildi, birim testli; tarayıcıda denenmedi** |
| 0:36 | Kenar çubuğu | «Onay Bekleyenler 4» rozeti düşmüyor | Rozet yalnız `pathname` değişince okunuyor; onay aynı sayfada oluyor | **Düzeltildi** (sayaç olayı) |
| 0:36 | Haberler › Onay | Toplu onay bitince Onay sekmesinde 50 «Yayında» haber | `nahaber:job-finished` dinleyicisi `[]` bağımlılıkla bir kez kuruluyor, ilk render'daki `load` (filtre «Tümü») çağrılıyordu (stale closure) | **Düzeltildi** (`loadRef`) |
| zil | Başlık | Bekleyen rozeti 2 dk gecikmeli | 2 dk aralıklı okuma | **Düzeltildi** (mutasyonda ek okuma) |
| 0:00 | Dashboard | «Bugün üretilen 0», canlı akışta bugün 16:05 yayınları var | Sayım hatası sessizce `0` yapılıyordu. Gerçek neden (Timestamp/number karışımı ya da sayım hatası) canlı veri okunmadan **doğrulanamadı** | **Kısmi:** artık okunamazsa «–» ve «Sayılamadı» gösteriliyor; sayı uydurulmuyor. Kök neden UNVERIFIED |
| 1:30–1:48 | Haberler | Kaydırınca sekmeler kayboluyor | Sekme çubuğu yapışkan değildi | **Düzeltildi:** başlığın altına yapışık (`--cms-header-h`) |
| 0:36, 1:30, 2:10… | Her yer | Bildirimler sağ üstte filtreleri/aramayı kapatıyor | Toaster `top-right`, top 76 | **Düzeltildi:** sağ alt, «üretim sürüyor» düğmesinin üstü; mobilde alt menünün üstü |
| 4:48 | Sosyal › Gelen Kutusu | Süzgeç sekmeleri kesik («ap bekleyen», «Cevapla») | Gizli kaydırma çubuklu yatay taşma | **Düzeltildi:** dar bölmede satır kırar (`Segmented wrap`) |
| 0:12 | Analitik | Cihazlar %0, diğer kartlar «Veri yok» | Kayıt yokken yüzde hesaplanıyordu | **Düzeltildi:** «Veri yok» |
| tümü | — | Üç ayrı kabuk: CMS, Medya Stüdyosu, Sosyal Stüdyo (farklı kenar çubuğu, başlık, iş göstergesi) | Bayraklı üç ayrı shell (envantere bakın) | **Açık** — bkz. I |
| 1:30 | Reels paylaşım | Trabzonspor haberi için Eskişehir/Turizm/Karadeniz hesapları uygun görünüyor | Hedef eşleme kuralı (okunmadı) | **Açık / incelenmedi**; uygunluk kuralı değiştirilmedi |
| 1:20–2:30 | Reels adım 3 | «Metin hazırlanıyor» uzun bekleme, ilerleme yok | AI metin işi | **Açık**, ölçülmedi |
| 6:00 | AI Maliyet | 118 hata / 8 retry, «Repeated input calls» 2'şer | Snapshot. Fatura değil | **İncelenmedi** (salt okunur log incelemesi yapılmadı) |
| üst şerit | — | Kırmızı üst çubuk | Tarayıcının PWA pencere başlığı (theme-color), uygulama içi değil | Değişiklik yok |

## C. Route / özellik paritesi

Ayrıntı: `docs/ui-os/ROUTE_ENVANTERI.md`. Özet:
- 135 sayfa tarandı.
- Hiçbir route kaldırılmadı ve yönlendirilmedi; bütün eski bağlantılar aynen geçerli.
- Menüde dosyası olmayan bağlantı yok. Bayrağa bağlı iki olası tutarsızlık ve 9 menüsüz sayfa listelendi.

## D. Ortak kabuk ve tasarım kararları

Bu turda yapılanlar (mevcut bileşenler genişletildi, yeni bileşen yok):
- `CMSHeader`: başlığın gerçek yüksekliği `--cms-header-h` CSS değişkeni olarak yayınlanıyor. Böylece sayfa araç çubukları başlığın hemen altına yapışabiliyor; ilk kullanım Haberler.
- `Segmented` (Sosyal V3): `wrap` seçeneği eklendi.
- Toaster: yönetimde sağ alt.

Kabukların tek kabukta birleşmesi **yapılmadı**. Gerekçe: üç kabuk ayrı bayraklarla (`MEDIA_STUDIO_V2_SHELL`, `SOCIAL_STUDIO_V3`) canlıda çalışıyor. Birleştirme navigasyon, yetki ve iş göstergesi davranışını topluca değiştirir; görsel doğrulama ortamı olmadan yapılması güvenli değil.

Önce/sonra ekran görüntüsü **yok**. Yönetim paneli yerelde ancak üretim Firebase'iyle açılabiliyor (`.env.local`); proje kuralı gereği kullanılmadı, fixture/emülatör ortamı da hazır değil.

## E. Değişen dosyalar ve testler

| Dosya | Değişiklik |
|---|---|
| `src/lib/admin/newsCountsEvents.ts` (yeni) | Sayaç tazeleme olayı + `jobAffectsNewsCounts` |
| `src/lib/admin/newsCountsEvents.uios1.test.ts` (yeni) | 3 test |
| `src/app/admin/news/page.tsx` | `loadRef` ile stale closure düzeltmesi; onay/red/kaldır sonrası sayaç olayı; yapışkan sekme çubuğu |
| `src/components/admin/CMSSidebar.tsx` | Rozetler sayaç olayında yeniden okunur |
| `src/components/admin/CMSHeader.tsx` | Zil rozeti olayda okunur; `--cms-header-h` |
| `src/app/admin/page.tsx` | Olayda önbellek geçersiz + yeniden okuma; okunamayan sayı `null` |
| `src/components/admin/os/NewsroomOsDashboard.tsx` | `null` → «–» + «Sayılamadı»; «Bugün üretilen» açıklaması netleşti |
| `src/components/admin/sosyal/ui.tsx`, `screens/InboxView.tsx` | Sekmeler satır kırar |
| `src/components/ui/Toast.tsx` | Yönetimde sağ alt konum |
| `src/app/admin/analytics/page.tsx` | Cihazlar: veri yoksa «Veri yok» |

Doğrulama:
- **TypeScript:** önce 63 hata, sonra 63 hata. Satır satır aynı, **yeni hata yok**.
- **Vitest (tam):** önce 80 dosya / 58 test başarısız, sonra 79 dosya / 57 test başarısız. **Yeni başarısız yok.** `ogStoryRender.test.ts` bu kez geçti (dalgalı). Başarısızlıkların hepsi önceden var (çoğu reels/ffmpeg).
- **Lint ve `next build`:** çalıştırılmadı (NOT TESTED).
- Test çalıştırması `scripts/_ai_editor_scale_p1_1_dryrun_output.md` dosyasını yeniden yazıyor; geri alındı.

Performans ve istek sayısı:
- Ölçülmedi (NOT TESTED).
- Koddan çıkarım: kalıcı ek dinleyici ya da yoklama yok. Ek okuma yalnız onay, red, kaldırma ve toplu onay bittikten sonra, kullanıcı mutasyonunda yapılıyor: kenar çubuğu rozet sayımı + zil sayımı + (dashboard açıksa) KPI sayımları. Önceden bu okumalar 2–5 dk sonra ya da sayfa değişince zaten yapılıyordu.

## F. Etki beyanı

- **Veri, finans, yetki, bayrak, cron, kuyruk, yayıncı, sosyal, AI, R2:** Değişen dosyalar yalnız istemci arayüz kodu ve bir yardımcı modül. API rotası, servis, kural, şema ve ortam değişkeni değişmedi (`git diff --stat` ile doğrulanabilir).
- **Sır ve kişisel veri:** Rapora sır ya da kişisel veri yazılmadı.
- **Canlıya istek:** Canlıya yalnız bir okuma isteği gitti (`/api/health`).

## G. Aday durumu

**PARTIAL — READY FOR HUMAN VISUAL RETEST** (yalnız yukarıdaki düzeltmeler için). Commit edilmedi, push yok, deploy yok. Yerel otomatik testler geçiyor; gerçek tarayıcıda insan denemesi yapılmadı.

## H. İnsan denemesi (yazma gerektirmeyen ve gerektiren adımlar ayrı)

Yalnız okuma:
1. Haberler sayfasında aşağı kaydırın. Sekmeler (Tümü / Yayında / Onay…) başlığın altında görünür kalmalı.
2. Bir bildirim çıktığında sağ altta, «üretim sürüyor» düğmesinin üstünde görünmeli; filtreleri kapatmamalı.
3. Sosyal › Gelen Kutusu'nda süzgeç sekmelerinin altı da tam okunmalı.
4. Analitik › Cihazlar: kayıt yoksa «Veri yok» yazmalı.

Normal iş akışında zaten yapılan onay (ek test verisi gerekmez):
1. Onay sekmesinde bekleyen haberleri toplu onaylayın.
2. İş bitince liste «Onay» sekmesinde kalmalı ve yayındaki haberler görünmemeli.
3. Kenar çubuğu rozeti, zil ve dashboard «Onay bekleyen» sayısı yenilemeye gerek kalmadan düşmeli.

Geri alma:
- Değişiklik commit edilmedi; `git checkout -- <dosyalar>` ve iki yeni dosyanın silinmesiyle geri alınır.
- Commit edilip yayına alınırsa tek bir `git revert` yeterli olur.

## I. Açık riskler ve öneriler (ayrı iş)

1. **Kabuk birleştirme (en büyük UX kazancı):** CMS, Medya Stüdyosu V2 ve Sosyal V3 için tek başlık, tek iş göstergesi ve tek kenar çubuğu deseni gerekiyor. Önce emülatör/fixture tabanlı görsel test ortamı kurulmalı, sonra bayrak arkasında birleştirilmeli.
2. **Sosyal ekranlarının üçlemesi:** Eski /admin/social, V3 /admin/sosyal ve /social-studio birbirini tekrar ediyor. Parite tablosu çıkarılıp eskiler «Gelişmiş» alana taşınmalı. Bu iş bayrak ve ürün kararı gerektirir.
3. **«Bugün üretilen 0»:** Canlı veride `news.createdAt` tipinin (number / Timestamp) salt okunur doğrulaması gerekiyor. Üretim kimliği kullanılacağı için onay gerekir.
4. **Reels hedef eşleme:** Spor haberine Eskişehir/Turizm hesaplarının önerilme nedeni salt okunur incelenmeli; eşleme kuralı değiştirilmemeli.
5. **Medya Stüdyosu bayrağı kapalıyken 404 veren bağlantılar** ve API Merkezi'nin iki ayrı bayrağı (bkz. envanter).
6. **Aynı adlı farklı ekranlar:** «Ekip ve Yetkiler» 4 ekranda, «Görev/Üretim Merkezi» aynı sayfanın 2 adı. Adlandırma kararı gerekiyor.
7. **AI maliyet:** 118 hata / 8 retry ve tekrarlanan `generate_article` girdileri salt okunur log incelemesi gerektiriyor.
8. **Kamu sitesi:** Analitikteki Speed Insights'ta `/haber/[slug]` LCP 15.29 sn, FCP 10.93 sn görünüyor. Ayrı performans işi; P18 ya da kohort genişletme yapılmadı.
