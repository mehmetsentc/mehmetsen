# UI-OS-1 — NaHaber Newsroom OS final tamamlama raporu

Tarih: 21.12.2026 · Talimatlar: `NaHaber_Claude_Tek_Final_Talimati.md`, `NaHaber_Genel_UI_UX_Denetim_Raporu.md`, "UI-OS-1 — FINAL COMPLETION REQUIRED"
Aday durumu: **READY WITH LIMITATIONS — PRODUCTION NO-GO (yerel aday; canlıya alınmadı, insan onayı ve canlı veriyle deneme bekliyor). Final kabul kapısı: §J**

Bu çalışmada yapılmayanlar:
- Production deploy ya da push.
- Bayrak, rol, hesap ya da veri değişikliği; migration.
- Gerçek yayın ya da AI çağrısı; otomasyon açılması.
- Ek maliyet.

P17.5 kapanışı ilan edilmedi, P18 başlatılmadı, kohort genişletilmedi.

## A. Ortam ve korunan iş (G0)

| Konu | Değer |
|---|---|
| Worktree / dal | `.claude/worktrees/nahaber-claude-tek-final-64c9fa`, `claude/nahaber-claude-tek-final-64c9fa` |
| Önceki yerel commit | `1d88dc5` (UI-OS-1 sayaçlar, onay sekmesi, yapışkan sekmeler, bildirim konumu). Korundu, üzerine eklendi. |
| Canlı dal / canlı sürüm | `origin/claude/nahabber-project-architecture-NZhLO` = `a40b077` = `/api/health` sürümü |
| Diğer worktree'ler | 37 kayıt. Hiçbirine dokunulmadı; stash, revert ya da commit yapılmadı. |
| Canlıya istek | Yalnız `/api/health` okuması |

## B. Görsel test engeli — çözüm: yerel fikstür ortamı

Önceki turda yönetim paneli yalnız production Firebase ile açılabildiği için görsel test yapılamamıştı. Bu turda yalnız geliştirme modunda çalışan bir fikstür ortamı kuruldu.

**Başlatma:** `bash scripts/dev/ui-os-fixture-dev.sh 3456`, ya da `.claude/launch.json` → `ui-os-fixture`.

| Güvenlik koşulu | Nasıl sağlanıyor |
|---|---|
| Production'da açılamaz | `isUiOsFixtureEnabled` üç koşulun birlikte doğru olmasını ister: `NODE_ENV==='development'`, `NEXT_PUBLIC_UI_OS_FIXTURE==='1'` ve proje kimliğinin `demo-` ile başlaması. Production derlemesinde sabit `false` olduğu için kod ölü kalır. 5 birim test bunu kanıtlar (`uiOsFixture.uios1.test.ts`). |
| Gerçek kimlik doğrulama atlanmaz | Fikstür kullanıcısı yalnız istemcideki `AuthProvider` bağlamıdır. Sunucu API'leri hiçbir token kabul etmez: tarayıcıdaki `/api/*` istekleri 503 ile kesilir. |
| Gerçek sisteme bağlanmaz | Betik `.env*` dosyası varsa başlamaz. `env -i` ile temiz ortam açar ve sahte `demo-uios` proje değerleri verir. Firestore ve Auth, ölü bir adrese (`127.0.0.1:9`) yönlendirilir. Ağ günlüğünde dış Firebase isteği görülmedi. |
| Gerçek veri / yayın / AI yok | Haber listesi `uiOsFixtureNewsDocs()` sahte satırlarını gösterir; içlerinde gerçek kişi ya da kurum yok. Yazma yolları ölü adrese gider. |
| Analitik kirlenmez | Fikstürde Cloudflare beacon betiği yüklenmez. |

**Kısıtlar:**
- Sunucu tarafı ana sayfa önbelleği, kimlik bilgisi olmadığı için Google kimlik doğrulamasında hata verir; veri okunmaz.
- Sahte veri yalnız Haberler listesinde var. Diğer ekranlar "okunamadı" durumlarıyla test edildi. Bu, hata ve boş durum ayrımını sınamak için zaten gerekliydi.

## C. Ortak Newsroom OS tasarımı (ana hedef)

**7 çalışma alanı, tek tanım:** `src/lib/admin/workspaces.ts`

| Çalışma alanı | Kapsam (özet) |
|---|---|
| Operasyon Merkezi | Dashboard, Canlı Haber Merkezi, Görev Merkezi, Analitik, Raporlar |
| Haber Masası | Haberler, Onay, Taslak, Planlanan, Okur haberleri, Mail, Etkinlik, Arşiv |
| Medya Stüdyosu | Projeler ve Üretim, Reels, Kaydedilen Reels, Kütüphane, Şablonlar, AI araçları, Seslendirme |
| Sosyal Medya | V3 /admin/sosyal, eski /admin/social, /social-studio, Hesap Merkezi |
| Kaynak ve AI Yönetimi | Crawler ve kaynaklar, AI ekip, görev, talimat, hafıza, maliyet |
| Yayıncı ve Organizasyon | Yayıncılar, yayın hakları, 81 il, il ekipleri, kullanıcılar ve roller |
| Sistem Yönetimi | Ayarlar, kategoriler, sayfa dizilimi, algoritma, reklam, sağlık, API Merkezi |

**Ortak çalışma alanı seçici (`WorkspaceSwitcher`):** Üç kabuğun üstünde aynı bileşen var: CMS kenar çubuğu, Medya Stüdyosu V2 kenar çubuğu ve Sosyal V3 kenar çubuğu.
- Marka satırının altında bulunulan alan yazar, örneğin "NaHaber / Haber Masası".
- Açılan listede 7 alan, simgeleri ve kısa açıklamalarıyla görünür. Kullanıcının yetkisi olmayan alanlar gizlenir.
- Klavye desteği var: Esc, ok tuşları, dışarı tıklayınca kapanma.

Kabuklar fiziksel olarak tek düzende birleştirilmedi. Üçü canlıda ayrı bayraklarla çalışıyor; birleştirme gezinme, yetki ve iş göstergesini topluca değiştirir. Bunun yerine ortak tanım, ortak seçici ve ortak adlar getirildi. Bu, talimatın "güvenliği kanıtlanmadıkça birleştirme" koşuluna uyar.

**CMS menüsü:**
- 7 çalışma alanı başlığına göre yeniden gruplandı. Grup kimlikleri korunduğu için kullanıcıların açık/kapalı tercihleri bozulmaz.
- Medya grubundaki yinelenen Üretimler ve Takvim satırları kaldırıldı.
- "Üretim Merkezi" adı her yerde "Görev Merkezi" oldu.

**Durum standardı** (denetim raporunun "boş ≠ hata ≠ sıfır" ilkesi):

| Ekran | Önce | Sonra |
|---|---|---|
| Haberler listesi | Okuma hatasında ya da sunucuya ulaşılamayınca "Bu filtrede haber bulunamadı" | "Haberler yüklenemedi" ya da "Sunucuya ulaşılamadı — liste doğrulanamadı", ayrıca "Boş görünmesi haber olmadığı anlamına gelmez" notu ve Yeniden dene düğmesi |
| Onay sayacı: kenar çubuğu, zil, Dashboard, mobil | Sayım sorgusu başarısız olunca **0** | Sayım hata verir. Dashboard "–", mobil "Sayılar okunamadı — bekleyen iş olup olmadığı bilinmiyor", kenar çubuğu rozeti gösterilmez |
| Mobil ana sayfa | "Bekleyen iş yok", "Yayınlanmış haber yok" | Okunamadıysa bunu açıkça söyler |
| Sosyal Genel Bakış | "Bağlı hesap 0", "Acil iş görünmüyor", "Bekleyen plan yok" | "—", "Hesap durumu okunamadı — liste eksik olabilir", "Planlar okunamadı" |
| Gelen Kutusu hesap seçici | "Tüm hesaplar (0)" | "(yükleniyor…)" ya da "(okunamadı)" |

**Yapışkan araç çubukları:** Haberler'de sekmelerin yanı sıra kategori, sıralama ve arama satırı da başlığın ve sekmelerin hemen altına yapışır (`--cms-header-h` + `--news-tabs-h`).

## D. Modüller

| Modül | Durum | Not |
|---|---|---|
| Dashboard | DONE (fikstür) | Onay sayımı hatada "–". Kapalıyken yapılan onay sonrası önbellek bayatlığı düzeltildi (aşağıda). |
| Haberler / taslak / onay | DONE (fikstür) | Hata ve boş ayrımı, yapışkan filtre satırı |
| Ham haberler, arşiv, canlı merkez | NOT TESTED | Görsel olarak açılmadı. Kod değişmedi. |
| Medya Stüdyosu ve video kütüphanesi | PARTIAL | Ortak seçici eklendi, hata durumu görüldü. Reels adımları canlı veri gerektiriyor (BLOCKED). |
| Seslendirme ve müzik | PARTIAL | Bayrak kapalıyken 404 veren bağlantılar gizlendi. Ekran değişmedi. |
| Sosyal hesaplar, gelen kutusu, yorum, takvim, analiz, izin, sağlık | PARTIAL | Genel Bakış ve Gelen Kutusu düzeltildi ve görüldü. Diğerleri veri olmadan BLOCKED. |
| 81 il ağı, crawler/AI, yayıncılar, kullanıcılar ve ayarlar | PARTIAL | Menüde doğru çalışma alanına taşındı. Ekranlar görsel olarak test edilmedi. |
| Reels hedef eşleme | İNCELENDİ (salt okunur), kod değişmedi | Bkz. G.1 |
| AI maliyet anomalileri | İNCELENDİ (salt okunur), kod değişmedi | Bkz. G.2 |

## E. Önceki düzeltmelerin doğrulanması

| Konu | Sonuç |
|---|---|
| Dashboard kapalıyken önbellek bayatlığı | **DONE.** `newsCountsEvents` bir değişiklik damgası tutuyor. Dashboard açılınca önbellek zamanı bu damgadan eskiyse önbelleği atar. Toplu onay işleri, Dashboard açık olmasa da `JobTracker` tarafından damgalanır. Birim testli. |
| `loadRef` yarışı | **DONE** (kod incelemesi). `load` nesil sayacı (`loadGenRef`) kullanıyor; geç gelen eski yanıtlar atılıyor. |
| Firestore ek okuma maliyeti | **PARTIAL** (analitik, ölçülmedi). Bekleyen sayımı artık eşzamanlı çağrılar arasında ve 3 sn boyunca paylaşılıyor. Sayfa açılışında kenar çubuğu, zil ve Dashboard 3 ayrı sorgu yerine 1 sorgu yapıyor; mutasyon sonrası tazeleme de aynı paylaşımı kullanıyor. Kalıcı yeni dinleyici ya da yoklama yok. Mutasyonda paylaşım sıfırlanır, bu sayede eski sonuç gösterilmez. |
| Yeni bildirim konumu | **DONE (DOM ölçümü).** Mobil 375: bildirimin altı 676 px, alt menünün üstü 755 px, çakışma yok. Masaüstü 1440 ve Üretimler paneli açık: bildirimin sağı 1068 px, panel ≈1085 px'te başlıyor; bildirim panelin soluna kayıyor (`html[data-job-panel=open]`). Çekmece ve modallar ayrı denenmedi (NOT TESTED). |

## F. Kapılar ve görsel kanıt

| Kapı | Sonuç |
|---|---|
| TypeScript | Önce 63 hata, sonra 63 hata. **Yeni hata yok.** Eski 63 hata gizlenmedi. |
| Birim testler (yeni) | `uiOsFixture` 5/5, `workspaces` 6/6 (135 route dosya sisteminden), `routeAvailability` 2/2, `newsCountsEvents` geçti, `studioNav` güncellendi |
| Vitest (tam takım) | Önce (taban, `a40b077`): 80 dosya / 58 test başarısız. Sonra: 79 dosya / 57 test başarısız, 5758 geçti. Dosya karşılaştırmasında iki fark çıktı: `tiktok.test.ts` ve `freshnessHealth.test.ts`. İkisi de tek başına 25/25 geçiyor; tam takım yükü altında dalgalanıyorlar ve değişen kodla ilgileri yok. `ogStoryRender` bu kez geçti. **Yeni gerçek başarısızlık yok.** Eski 57 başarısız test gizlenmedi. |
| Lint | **NOT TESTED.** Depoda ESLint yapılandırması yok (`eslint.config.*` / `.eslintrc*`). `next lint` etkileşimli kurulum istiyor; yapılandırma eklemek bu işin kapsamı dışında. |
| `next build` | **BLOCKED (ortam).** Sahte, üretim dışı ortam değişkenleriyle denendi. Derleme yalnız iki modülü bulamadığı için durdu: `@napi-rs/canvas` (4 kez) ve `ffmpeg-static` (1 kez). İkisi de `package.json`'da tanımlı, ancak yerel `node_modules`'ta kurulu değil (sunucu tarafı reels/list-studio yolları). Tip ya da derleme hatası çıkmadı. Değişen dosyaların hiçbiri bu modülleri içe aktarmıyor. Paket kurulumu ağ ve indirme gerektirdiği için yapılmadı. Coolify derlemesi bu paketleri kurar. |
| Görsel matris | 1920, 1440, 1280, 1024, 768 ve 375 (mobil önayar; 390 yerine) genişliklerinde `/admin`, `/admin/news`, `/admin/video`, `/admin/sosyal`, `/admin/sosyal/gelen-kutusu` açıldı. **Yatay taşma her ölçümde yok** (`scrollWidth ≤ innerWidth`). Açık ve koyu temanın ikisi de denendi. |
| Ağ / performans | Fikstürde tarayıcı istekleri yalnız localhost ve ölü adrese gitti. Gerçek Firestore okuma sayısı ölçülemez (veri yok). **NOT TESTED** (canlı ölçüm gerekli). |

**Ekran görüntüleri** (`docs/ui-os/ekran/`, 14 dosya):
- `01` Haberler, bağlantı yok durumu
- `02` Onay sekmesi, yapışkan sekme ve filtre satırı
- `03`, `06`, `07` Haberler 1440, 1024 ve 768
- `04` Dashboard "–"
- `05`, `14` Sosyal Genel Bakış, açık ve koyu
- `08`, `09` Mobil ana sayfa ve mobil bildirim
- `10` Gelen Kutusu 375
- `11` Üretimler paneli açıkken bildirim
- `12` Çalışma alanı seçici (7 alan)
- `13` Koyu tema, kaydırılmış

"Önce" görüntüleri bu ortamda yok, çünkü önceki sürüm fikstür olmadan açılamıyordu. Önceki durum, ekran kaydındaki karelerle (bölüm B, önceki rapor) belgelenmiştir.

## G. Salt okunur incelemeler (kod değişmedi)

**G.1 Reels hedef hesap eşleme** (`manualTargets.ts`, `publishScope.ts`)
- Kodda puanlama ya da ön seçim yok. Her hesap ya seçilebilir ya da gerekçesiyle seçilemez olarak listelenir.
- Başka ildeki ya da konu hesabı bir haberde seçilebilir çıkabilir. Bunun olası nedenleri:
  - **(a)** `video_story` biçiminde, kayıtlı hikâye kapsamı olmayan il hesaplarının varsayılan kapsamı `any`.
  - **(b)** Merkez ve konu hesaplarında kayıtlı kapsam yoksa varsayılan `any` ve tüm kategoriler.
  - **(c)** Kapsamı `national` olan hesap. Spor "yerel" kategori ağacında olmadığından il haberi ulusal sayılıyor.
- Seçilebilir hesaplarda "neden uygun" gerekçesi arayüze taşınmıyor.
- **Öneri (ayrı iş):** `geoMatch`/`categoryMatch` olumlu gerekçesini gösterin.
- Eskişehir ve Turizm hesaplarının gerçek kapsam kayıtları canlı veri gerektiriyor: **BLOCKED.**

**G.2 AI maliyet ekranı** (`aggregate.ts`)
- Her deneme ayrı olay olarak sayılıyor. Hata `success:false`, tekrar `attempt>1`; bu yüzden 118 hata ile 8 tekrar tutarlı.
- "Kapsama" maliyet kapsaması değil. Token alanı taşıyan olayların oranı.
- "Tekrarlanan girdi" seçili aralıkta aynı mesaj özetinin (hash) ve işlemin 2+ kez görülmesi. Sağlayıcı tekrarı, kuyruk ya da kiralama yeniden işlemesi ve elle tekrar meşru nedenler. Kod bunları `classifyRepeatedStage1Group` ile ayırıyor.
- 2 çağrılık bir tekrar tek başına çift faturalama kanıtı değil.
- Şunlar canlı günlük gerektiriyor: **BLOCKED.**
  - `category_classifier` hatalarının nedeni.
  - Önbellekten karşılanan token değerinin gerçek sıfır mı, sağlayıcının boş bıraktığı alan mı olduğu.
  - Tarama tavanının (10.000 belge) aşılıp aşılmadığı.

**G.3 "Bugün üretilen 0"** kök nedeni (`createdAt` alanının sayı mı Timestamp mı olduğu) canlı veri olmadan doğrulanamaz: **BLOCKED.** Okunamazsa artık "–" gösteriliyor.

## H. Değişen dosyalar (bu tur, `1d88dc5` üstüne)

- **Yeni dosyalar:**
  - `src/lib/admin/workspaces.ts` ve testi
  - `src/components/admin/os/WorkspaceSwitcher.tsx`
  - `src/lib/admin/routeAvailability.ts` ve testi
  - `src/lib/dev/uiOsFixture.ts` ve testi
  - `src/lib/dev/uiOsFixtureNews.ts`
  - `scripts/dev/ui-os-fixture-dev.sh`
  - `.claude/launch.json`
  - `docs/ui-os/ekran/*`
- **Kabuklar:** `CMSSidebar.tsx`, `StudioSidebar.tsx`, `SocialShell.tsx`, `studioNav.ts` (ve testi)
- **Durumlar:**
  - `news/page.tsx`
  - `adminNewsService.ts` (sayım hatası yüzeye çıkar, paylaşılan sayım, fikstür listesi)
  - `admin/page.tsx`, `NewsroomOsDashboard.tsx`, `MobileHome.tsx`
  - `sosyal/screens/Management.tsx`, `InboxView.tsx`
- **Bağlantılar:** `MobileMenu.tsx`, `MobileCreateSheet.tsx`, `AdminSectionTabs.tsx`, `SocialStudioHub.tsx`
- **Bildirim ve iş:** `Toast.tsx`, `JobTracker.tsx`, `newsCountsEvents.ts` (ve testi)
- **Fikstür bağlantısı** (yalnız dev): `AuthProvider.tsx`, `firebase/auth.ts`, `firebase/firestore.ts`, `layout.tsx`
- **Belgeler:** `ROUTE_ENVANTERI.md` (135 route → 7 çalışma alanı tablosu) ve bu rapor

**Etki:**
- API rotası, Firestore kuralı, şema, cron, kuyruk, ortam değeri ve bayrak değişmedi.
- Davranış değişikliği yalnız sunum katmanında: sayım hatası artık 0 yerine hata olarak gösteriliyor.

## I. Aday durumu, deneme ve geri alma

**Durum:** READY WITH LIMITATIONS. Yalnız yerel commit var: push yok, deploy yok.

Sınırlamalar:
- Canlı veriyle görsel deneme yapılmadı.
- Lint yapılandırması yok.
- Sosyal, Medya ve AI ekranlarının çoğu veri olmadan yalnız durum ekranlarıyla görüldü.

**İnsan denemesi** (yalnız okuma; canlıya alındıktan sonra, onayınızla):
1. Herhangi bir yönetim sayfasında sol üstteki "NaHaber / …" satırına tıklayın. 7 çalışma alanı listelenmeli; Medya ve Sosyal ekranlarında da aynı seçici olmalı.
2. Haberler'de aşağı kaydırın. Sekmeler ve filtre satırı görünür kalmalı.
3. Kenar çubuğu, zil, Dashboard ve mobil ana sayfa: onay sayısı gerçek değeri göstermeli. Bağlantı yoksa "–" ya da "okunamadı" görünmeli, asla sahte 0 görünmemeli.
4. Toplu onaydan sonra Dashboard'u açın. Sayı yenilemeden güncel olmalı.

**Geri alma:**
- Yayına alınırsa bu tur ve `1d88dc5` için `git revert`.
- Fikstür kodu production'da çalışmaz. Geri almak için `src/lib/dev/*` ve `scripts/dev/*` silinip içe aktarmaları kaldırılır.

**Açık işler (ayrı karar gerektirir):**
1. Kabukların fiziksel birleşmesi: fikstür ortamı artık var, bayrak arkasında yapılabilir.
2. Eski ve yeni sosyal ekranlar için parite tablosu çıkarılması ve eskilerin "Gelişmiş" alana taşınması.
3. API Merkezi'nin iki bayrağının (menü ve sayfa) tutarlılığı.
4. Reels seçilebilir hesaplarda gerekçe gösterimi.
5. Kamu sitesinde `/haber/[slug]` LCP sorunu (ayrı performans işi).

---

## J. FINAL ACCEPTANCE GATE (21.12.2026)

**Karar: READY WITH LIMITATIONS — yerel aday, PRODUCTION NO-GO (insan onayı ve canlı veriyle deneme gerekli).**
Push, deploy, bayrak, migration, gerçek yayın, AI çağrısı, ek maliyet: **yok**.

### J1. Aday ve korunan iş
| Konu | Değer |
|---|---|
| Aday temeli | `fecaa5789445edba25e67080e3e08c7c08d81e88` (bu turun commit'i), temeli `8c9d26b7e1b50a4424bb7ae9d2a77ac881fd48c4` |
| Canlı | `origin/claude/nahabber-project-architecture-NZhLO` = `a40b077` (dokunulmadı) |
| Diğer worktree / dirty dosyalar | Dokunulmadı. Geçici karşılaştırma worktree'si `uios1-perf-before` (a40b077, ayrık HEAD) iş bitince kaldırıldı. |

### J2. Build engeli
| Kontrol | Sonuç | Kanıt |
|---|---|---|
| Eksik paketler | **PASS** — lockfile sürümleriyle yalnız bu worktree'ye (`node_modules`, git dışı) kuruldu: `@napi-rs/canvas` 1.0.11, `ffmpeg-static` 5.3.0, `@anthropic-ai/sdk` 1.20.0. Paylaşılan `node_modules` ve lockfile değişmedi. SDK kuruldu ama **çağrılmadı**. | build2 hatası: `Module not found: '@anthropic-ai/sdk'` → kurulumdan sonra geçti |
| Production build | **PASS** — `BUILD_EXIT=0`, «Compiled with warnings» (yalnız protobufjs «critical dependency» uyarısı), 450/450 statik sayfa. İki tur alındı: ilk final build fikstür dizesi sızıntısını gösterdi (aşağıda), düzeltmeden sonra ikinci build temiz. | `next build`, `NODE_ENV=production`, `env -i` temiz ortam, sahte `demo-uios` değerleri |
| Build sırasında tip denetimi | **ÇALIŞTI** — günlükte «Linting and checking validity of types». `ignoreBuildErrors` yok. | build günlüğü |
| `tsc --noEmit` | 7 hata — **hepsi tabanda var olan test dosyası hataları** (aiStudio/library.test ×3, finops deployGate ×2, seo feedPublicAuthor, factChecker). Yeni hata 0. Taban 63 hatanın 56'sı eksik paket kaynaklıydı ve kurulumla kapandı. | `tsc` çıktısı |
| Lint | **NOT TESTED** — ESLint yapılandırması yok | — |
| SSG sırasında sunucu okuması | 206 satır «Could not load the default credentials»: Firebase Admin'e kimlik verilmedi, **hiçbir gerçek veri okunmadı** | build günlüğü |

### J3. Testler ve gerilemeler
| Takım | Sonuç |
|---|---|
| İlgili testler (fikstür, hesap kapsamı, workspaces, adminNewsService) | **323/323 PASS** (31 dosya) |
| Tam `vitest run` | 58 test başarısız / 5981 geçti. Başarısız **dosya** 80 → 44: kurulan canvas/ffmpeg ile 39 dosya artık geçiyor. |
| Yeni başarısız görünen 3 dosya | `cityLandingCanonical.seo1b`, `localDiscoveryExperiment.seo1d1`, `generatePreviews`: tek başına **24/24 PASS**. Build ile aynı anda çalışırken zaman aşımı (yük kaynaklı, flaky). Bu çalışma bu dosyalara dokunmuyor. **Yeni gerileme: 0.** |
| Bilinen bozuk testler | CLAUDE.md listesindekiler aynen (yeni sayılmadı) |

### J4. Fikstür güvenliği
| Koşul | Sonuç | Nasıl |
|---|---|---|
| Production'da etkin değil | **PASS** (2. final build). 1. final build'de iki ölü dize paketteydi: `__uiosToast` (7 dosya) ve `ui-os-fixture-uid` (16 + 1). Koşul `false` olduğu için çalışmıyordu, ama modüller arası sabit katlanmadığından paketteydi. Satır içi `NODE_ENV` koşuluna geçildi. 2. build: «UI-OS fikstür», `__uiosToast`, `ui-os-fixture-uid`, `__uiOsFetchGuard`, fikstür verisi, `uiOsFixtureApi` → **static 0 / server 0**. `demo-uios` (39) ve `connectAuthEmulator` (48) sayıları `a40b077` build'iyle aynı: sahte build env değeri ve Firebase SDK'nın kendi kodu. `127.0.0.1` 9↔8: fark, mevcut uygulama kodunun (kiracı çerezi, URL denetimi) farklı parçalara bölünmesi; fikstür kodu değil. | Her çağrı noktası satır içi `process.env.NODE_ENV === 'development' && …` ile korunur; build bunu `false` sabitine katlar ve dalı siler. Son build `NEXT_PUBLIC_UI_OS_FIXTURE=1` ile **bilerek** alındı (en kötü durum). |
| Sunucu auth bypass | **YOK** | `a40b077`'den beri `src/app/api` altında tek değişiklik: reels/share GET yanıtına `matchReason` alanı. Middleware, sunucu auth, Firebase Admin, `next.config`/CSP değişmedi. Sahte oturum yalnız istemcide; token sunucuya gitmez çünkü `/api/*` istekleri tarayıcıda fikstür kaydından cevaplanır ya da 503 alır. |
| Gerçek Firebase / Neon / AI / sosyal / analitik isteği | **YOK** | Firestore ve Auth ölü `127.0.0.1:9`'a yönlenir (CSP de engeller). Fikstür fetch koruması: yerel olmayan her host 503 ve `__uiOsBlocked` günlüğü. Cloudflare beacon fikstürde yüklenmez. |
| Production kimlik bilgisi / yazma | **YOK** | Betik `.env*` varsa başlamaz, `env -i` kullanır. Tüm yazma yöntemleri fikstürde 403 «yazma kapalı». |
| Testler izole | **EVET** | Birim testler `vi.stubEnv` ile; ağ yok. |

### J5. Dolu durumlar (sahte veri, «Fikstür» önekli)
| Alan | Durum | Kanıt |
|---|---|---|
| Dashboard + canlı haber merkezi | DONE | 15, 30 |
| Medya Stüdyosu / Video / Reels | DONE | 17, 29, 34 |
| Seslendirme / ses / müzik | DONE | 16 |
| Sosyal hesaplar | DONE | 19, 32 |
| Paylaşımlar / yorumlar / gelen kutusu | DONE | 20, 21, 22 |
| Yayın takvimi | DONE | 23 |
| Analiz + platform izinleri | DONE — **gerçek hata bulundu ve düzeltildi**: günlük grafik sütunları 0 yükseklikte çiziliyordu (`items-end` yüzünden yüzde yüksekliği çözülmüyordu) | 24a → 24b, 25, 33 |
| 81 il / marka ağı | PARTIAL — matriste açıldı ve taşma yok; dolu ekran görüntüsü alınmadı | — |
| Crawler / AI | DONE | 27, 28 |
| Yayıncılar / sistem ayarları | PARTIAL — fikstür yanıtı var, matriste açıldı; ekran görüntüsü yok | — |
| Haber listesi, mobil ana sayfa, `/admin/videos` | PARTIAL — doğrudan Firestore okur; öykünücü indirmesi onaysız olduğundan kurulmadı. Hata/boş ayrımı doğrulandı (01, 08). `/admin/videos`'ta erişim yokken «video yok» yerine artık «Kuyruk okunamadı» (gerçek düzeltme). | 01, 08 |
| İçerik Oluştur'da «Uygun:» gerekçesi | Kod + 3 birim test PASS; **görsel NOT TESTED** (V3 Oluştur ekranı bu seçiciyi kullanmıyor; Reels paylaşım adımı fikstürde render başlatmadan açılamıyor) | test |

### J6. İstenen düzeltmeler
| İş | Sonuç |
|---|---|
| Eski/yeni sosyal parite tablosu | DONE — `docs/ui-os/SOSYAL_PARITE.md`: 76 işlev (27 VAR, 12 KISMİ, 15 YOK, 22 V3 BAĞLANTI). En büyük boşluklar: hesap bağla/yeniden bağla/duraklat yalnız eski ekranda; belirsiz yayın listesi ve kontrollü yeniden gönderim yalnız eski ekranda; Paylaşımlar sekmesi `social:view` ile açılıyor ama API `central` istiyor (yayıncı boş liste görebilir); başarısız planlar yeniden planlanamıyor; V3'te AI yanıt taslağı yok. |
| API Merkezi bayrak/menü uyumsuzluğu | DONE (bayrak değerine dokunmadan) — sayfa kapalıyken 404 yerine «API Merkezi bu ortamda kapalı» + geri dönüş (31). Canlıdaki iki bayrağın gerçek değerleri: **BLOCKED** (okunmadı). |
| Reels hedef seçiminde uygunluk gerekçesi | DONE (kural değişmedi) — `newsScopeMatchReasonFor` yalnız mevcut eşleşmenin olumlu nedenini metne çevirir; 3 yerde «Uygun: …» gösterilir. 43/43 test PASS. |
| Canlı veriyle doğrulama | **BLOCKED** — bu görevde canlı erişim yok |

### J7. Görsel kanıt
- **135 route durumu:** `ROUTE_ENVANTERI.md` tam tablo — DONE 8 · PARTIAL 12 · NOT TESTED 115. Sosyal'in 14 alt ekranı tek catch-all satırında; tamamı matriste.
- **Genişlik matrisi** (33 route × 1440 / 375): **yatay taşma 0** (her ölçümde `scrollWidth == innerWidth`). 24 px altı tıklama alanları: `/admin` il haritası SVG bağlantıları (238), `/admin/news` satır onay kutuları (181, 1440), ham haberler (73/17), `/admin/video` «Tümü» çipleri (13), ayarlar girişleri (12), oluştur (11), yorumlar «Haber» çipleri (6), analiz (6), yayıncılar (7). Bunlar **düzeltilmedi**; tasarım kararı gerektirir.
- **Tek görsel rapor:** `docs/ui-os/GORSEL_RAPOR.html` — önceki 14 + bu tur 21 = 35 görüntü, önce/sonra çifti dahil.

### J8. Performans (aynı izole koşul; dürüst sınırlar)
**Ölçülen: production paket boyutu** (iki build de aynı makinede, aynı sahte env ile alındı):

| Route | Önce (a40b077) First Load | Aday First Load | Fark |
|---|---|---|---|
| `/admin` | 434 kB | 435 kB | +1.0 kB |
| `/admin/news` | 628 kB | 629 kB | +1.0 kB |
| `/admin/live-center` | 393 kB | 393 kB | +0.0 kB |
| `/admin/video` | 755 kB | 756 kB | +1.0 kB |
| `/admin/videos` | 424 kB | 424 kB | +0.0 kB |
| `/admin/sosyal/[[...path]]` | 324 kB | 328 kB | +4.0 kB |
| `/admin/media-studio/reels` | 419 kB | 419 kB | +0.0 kB |
| `/admin/media-studio/reels/ayarlar` | 479 kB | 479 kB | +0.0 kB |
| `/admin/ai-usage` | 394 kB | 394 kB | +0.0 kB |
| `/admin/crawler/raw-articles` | 463 kB | 463 kB | +0.0 kB |
| `/admin/api-merkezi` | 427 kB | 428 kB | +1.0 kB |
| `/admin/settings` | 403 kB | 404 kB | +1.0 kB |
| `/admin/publishers` | 399 kB | 400 kB | +1.0 kB |
| `/` | 241 kB | 241 kB | +0.0 kB |
| `__shared` | 104 kB | 104 kB | +0.0 kB |

120 ortak /admin route: ortalama fark +0.6 kB, en büyük artış +4.0 kB, en büyük azalış +0.0 kB.

Yorum: Sosyal V3'teki +4 kB, uygunluk gerekçesi ve analiz düzeltmesi. Diğerleri ≤1 kB (çalışma alanı seçici ve durum metinleri). Yükleme hızında iyileşme **iddia edilmiyor**.

- **Firestore okuma sayısı (statik analiz, ölçüm değil):** `a40b077`'ye göre yeni `getDocs` / `onSnapshot` / `getCountFromServer` çağrı noktası **0**. Değişen iki çağrı: (1) video kuyruğu `onSnapshot` artık `includeMetadataChanges` kullanır; ek olaylar yerel metadata'dır, sunucu okuması eklemez; (2) bir sayım hatası artık 0'a çevrilmeden yüzeye çıkar. Onay sayacı önceki commit'te tek paylaşılan sözle birleştirilmişti (aynı anda gelen çağrılar tek sorgu).
- **Fikstür çalışma zamanı:** reels/ayarlar'da her GET iki kez görünür; bu React StrictMode'un geliştirmede efektleri iki kez çalıştırmasından kaynaklanır (`reactStrictMode` ayarı yok → App Router varsayılanı açık). Production'da tek çağrı beklenir; **production'da ölçülmedi**.
- **Gerçek Firestore maliyeti: ÖLÇÜLMEDİ.** Filtre hızı, CLS ve yükleme süresi için güvenilir önce/sonra ölçümü yapılmadı: eski sürüm aynı fikstür ortamına sahip değil, bu yüzden karşılaştırılabilir değil. Ölçülmemiş iyileşme iddia edilmiyor.

### J9. Değişen dosyalar (bu tur, `8c9d26b` üstüne)
- **Gerçek uygulama düzeltmeleri:** `AnalyticsView.tsx` (günlük grafik), `FirestoreVideoQueueClient.tsx` (okunamadı ≠ boş), `api-merkezi/page.tsx` + `[section]/page.tsx` + yeni `FeatureOffNotice.tsx`, `publishScope.ts` + `manualTargets.ts` + `reels/share/route.ts` + `MediaPartsV2.tsx` + `CarouselShareV2.tsx` + `ComposerTargetPicker.tsx` (uygunluk gerekçesi)
- **Yalnız geliştirme fikstürü:** `uiOsFixture.ts` (+test), yeni `uiOsFixtureApi*.ts` (5 dosya), `uiOsFixtureDashboard.ts`; satır içi koşul: `AuthProvider.tsx`, `firebase/auth.ts`, `firebase/firestore.ts`, `layout.tsx`, `Toast.tsx`, `admin/page.tsx`, `live-center/page.tsx`, `adminNewsService.ts`
- **Test:** `publishScope.matchReason.uios1.test.ts`
- **Belgeler:** bu rapor, `ROUTE_ENVANTERI.md`, `SOSYAL_PARITE.md`, `GORSEL_RAPOR.html`, `ekran/15–34`

### J10. Engeller, geri alma, insan denemesi
**Açık engeller:**
1. Canlı veriyle doğrulama: BLOCKED.
2. Firestore öykünücüsü indirilmedi (indirme onayı yok). Bu yüzden haber listesi, mobil ana sayfa, kenar çubuğu rozetleri ve taslaklar dolu durumda görülmedi.
3. Sosyal parite boşlukları (§J6).
4. Fikstürde `workspaces/**`, reviewer ve threads-identity uçları yok.
5. Küçük tıklama alanları (§J7).
6. Lint yapılandırması yok.

**Geri alma:** Hiçbir şey push edilmedi. Bu turu atmak: `git reset --hard 8c9d26b`. Tüm UI-OS-1'i atmak: `a40b077`'ye dönmek. Yayına alınırsa `git revert <SHA>`. Fikstür kodu production paketinde yer almaz.

**İnsan adayı tarayıcıda nasıl açar** (yalnız yerel, gerçek veri yok):
```bash
cd ~/nahaber/.claude/worktrees/nahaber-claude-tek-final-64c9fa && bash scripts/dev/ui-os-fixture-dev.sh 3456
```
Sonra `http://localhost:3456/admin` açılır (giriş gerekmez; «Fikstür Yönetici»). Görsel özet: `docs/ui-os/GORSEL_RAPOR.html`.

**STOP.** Yeni faz başlatılmadı; P17.5 kapanışı ilan edilmedi, P18 başlatılmadı.
