# UI-OS-1 — Final Görsel Kabul ve UX Tamamlama

**Durum: READY FOR PRODUCT OWNER VISUAL REVIEW**
Production deploy: YAPILMADI · Push: YAPILMADI · Flag/DB/migration/AI çağrısı: YOK · Finansal delta: 0

| | |
|---|---|
| Önceki aday | `fecaa5789445edba25e67080e3e08c7c08d81e88` (+ docs `4023d80`), korunuyor (yeni commit bunun üstünde) |
| Yeni aday | bu dosyayı içeren commit (dal `claude/nahaber-claude-tek-final-64c9fa`, yalnız yerel) |
| Production | `a40b077` — `/api/health` ve `origin/claude/nahabber-project-architecture-NZhLO` (21 Ara 2026, salt okunur kontrol) |
| Görsel karşılaştırma | `UI_OS_1_FINAL_GORSEL_KABUL.pdf` / `.html` — `ekran/final/once` ↔ `ekran/final/sonra` |

> Bütün görüntüler yerel fikstür ortamındandır (`NODE_ENV=development`, `NEXT_PUBLIC_UI_OS_FIXTURE=1`, sahte «Fikstür» verisi). Gerçek veri ya da canlı görüntü değildir. SONRA görüntülerinde Next geliştirme simgesi («N») gizlendi; production derlemesinde yoktur.

## 1. Ortak tasarım sistemi ve gezinme
- **Tek renk ladder'ı:** CMS, Medya Stüdyosu ve Sosyal Medya aynı lacivert · kırmızı · beyaz değerleri kullanıyor (`src/styles/tokens/admin.css` açık + koyu; değerler `studio.css` ile aynı). Eski kömür grisi koyu tema (ADMIN-DARK-2) lacivert koyu temayla değişti. Okur sitesinin teması değişmedi.
- **Kenar çubukları:** CMS, Sosyal ve Stüdyo aynı `--admin-sidebar` lacivertini kullanıyor (Sosyal'deki sabit `#0b1730` kaldırıldı).
- **Çalışma alanı odaklı menü:** CMS menüsünde yalnız bulunulan çalışma alanının grubu açık, diğer altısı tek satır. Kullanıcının kayıtlı aç/kapa seçimi önce gelir. Rotalar ve yetkiler aynı.
- **Adlar:** «Kaynak ve AI Yönetimi» → **AI Yönetimi**, «Yayıncı ve Organizasyon» → **Yayıncı ve İl Ağı**. Yinelenen menü adları: Stüdyo «Genel Bakış» → **Stüdyo Ana Sayfa**, Stüdyo «Yayın Takvimi» → **Haber Yayın Planı** (Sosyal'deki «Yayın Takvimi» ayrı sayfa olarak kalır).
- **Bildirim / yüzen göstergeler:** boştaki «Üretim yok» düğmesi masaüstünde de gizli (son satır düğmelerini örtüyordu); üretim varken görünür.
- **Dev «Issue» uyarısı:** nedeni fikstürdeki sahte kullanıcıda `stsTokenManager` alanının olmamasıydı (Firestore'un iç token dinleyicisi). Düzeltildi; 52 SONRA görüntüsünde konsol hatası 0.

## 2. Ekranlar (ayrıntı ve görüntüler PDF'te)
| Ekran | Değişiklik |
|---|---|
| Dashboard | Üstte «Şimdi ilgilenilmesi gerekenler» (onay, hatalı AI görevi, başarısız paylaşım, sistem uyarısı + acil satırlar). KPI ikinci sırada. Harita korundu, küçüldü, yanında il özeti. Değerler mevcut yanıtlardan; yeni istek yok; okunamazsa «—». Mobil ana sayfada aynı öncelik listesi. |
| Haberler | Kompakt satır; ana eylemler belirgin, ikincil eylemler «⋯» panelinde (hepsi aynı işleyicilerle). Sekme, filtre, toplu işlem, onay sayacı aynı. Mobil kart satırı. |
| Sosyal hesaplar | Liste (tablo) ↔ Kart; il gruplaması; İl/Bölge/Marka/Bağlantı/Yetki/Kategori süzgeci. Fikstür 69 hesap, 40/81 il. Eski adres parametreleri çalışıyor. |
| Gelen kutusu & yorumlar | Seçili tam konuşma, cevap alanı, ilgili hesap; yorum dizisi + NaHaber cevabı. Cevap / arşiv / moderasyon aynı; yeni işlem uydurulmadı. |
| Medya Stüdyosu | Ana sayfa: sayaç şeridi, kompakt «Yeni içerik», devam eden üretimler + son projeler önde. |
| Reels editörü | Numaralı paneller, seçili haber + şablon + önizleme durumu (fikstür; gerçek render yok). Mobil adım çubuğu artık kesilmiyor. |
| Platform izinleri | Özet, dört durumun açıklaması (Verildi / Eksik / Doğrulanmadı / Desteklenmiyor), yapışkan başlık + hesap sütunu, ikon+metin hücreler. |
| AI maliyet | Ölçülen / Tahmini (≈) / Başarısız / Veri yok ayrımı; 3 ana panel; teknik bölümler kapalı `<details>` içinde, içerik aynı. |
| Görev merkezi | Hatalı işler en üstte kırmızı bölümde, sonra süren, sonra tamamlanan; durum kartları filtre. |

## 3. Korunan işlevler
API route'ları, auth, middleware, `next.config`, CSP, feature flag'ler, servisler (`src/services`), Firestore/Neon/R2 erişimi, cron/kuyruk: **değişmedi** (`git diff --name-only` ile doğrulandı). Yeni `fetch` / `onSnapshot` / `getDocs` satırı yok. Haber onayı ve sayaç senkronu, autosave, sosyal bağlantılar, paylaşım/zamanlama, yorum/mesaj, Reels akışı, üretim görevleri, API kotaları, kullanıcı/rol ekranlarının mantığı değişmedi; yalnız sunum. Eski rotalar ve «Eski ekranlar» bağlantısı duruyor.

## 4. Doğrulama
| Kontrol | Sonuç |
|---|---|
| TypeScript | PASS — yalnız taban 7 hata (test dosyaları: aiStudio/library ×3, finops deployGate ×2, seo feedPublicAuthor, factChecker) |
| İlgili testler (nav, workspaces, studioNav, fikstür, haber sayaç, görev filtre, sosyal nav, güvenlik) | PASS |
| Tam vitest | 58 başarısız / 5981 geçti — önceki adayla aynı sayı. Fark eden 2 test (`reels/originalOverlayService`, `reels/topicFacts`) tek başına 16/16 geçti (tam koşuda 90 sn zaman aşımı; dokunulmayan dosyalar). Yeni gerileme yok. |
| Production build | PASS — exit 0, tip denetimi, 450/450 sayfa |
| Fikstür izi (production paketi) | PASS — eski ve yeni fikstür metinlerinin hepsi static=0 server=0. `demo-uios`/`127.0.0.1`/`connectAuthEmulator` sayıları derleme ortam değişkenlerinden, önceki adayla aynı. |
| First Load JS (120 /admin rotası, önceki adaya göre) | ortalama +0,22 kB; en çok +3 kB (`/admin/sosyal`) |
| Görsel matris (fikstür) | 52 SONRA görüntüsü (1920/1440/1280/768/375, açık+koyu): yatay taşma 0, hata metni 0, konsol hatası 0 |
| Yeni ağ isteği | Yok (statik inceleme). Gerçek Firestore okuma maliyeti: NOT MEASURED |
| Rol/yetki regresyonu | Yetki kodu değişmedi; farklı rollerle tarayıcı denemesi: NOT TESTED |
| Düğme tıklamaları (Onayla, Reddet, paylaş, sil, gönder) | NOT TESTED (fikstürde yazma 403); yalnız «⋯» paneli, konuşma seçimi ve Reels haber seçimi tıklandı |

## 5. Değişen dosyalar (36 kod + belge)
- Ortak: `styles/tokens/admin.css`, `styles/tokens/studio.css` (yalnız yeni sınıflar), `components/admin/CMSSidebar.tsx`, `components/admin/JobTracker.tsx`, `lib/admin/workspaces.ts` (+test), `media-studio/studioNav.ts` (+test)
- Operasyon: `app/admin/page.tsx`, `components/admin/os/NewsroomOsDashboard.tsx`, `components/admin/mobile/MobileHome.tsx`, `app/admin/ai-usage/page.tsx`, `app/admin/live-center/page.tsx`, `components/media-studio/views/ProductionCenterV2.tsx`
- Haber: `app/admin/news/page.tsx`, `components/admin/mobile/MobileContent.tsx`
- Sosyal: `components/admin/sosyal/{SocialShell,StudioRouter,ui}.tsx`, `screens/{AccountsScreen,CommentsView,ComposeScreen,InboxView,Management}.tsx`
- Medya: `components/media-studio/ui/{Workbench,index}.tsx`, `views/{DashboardV2,SavedReelsStrip}.tsx`, `views/reels/{PreviewPanel,ReelsStudioV2}.tsx`
- Yalnız geliştirme fikstürü: `lib/dev/uiOsFixture.ts`, `uiOsFixtureApi{Media,Ops,Social}.ts`, `uiOsFixtureDashboard.ts`, `uiOsFixtureNews.ts`

## 6. Açık riskler ve sınırlar
1. Koyu tema artık kömür grisi değil lacivert: bütün yönetim ekranlarını etkiler (bilinçli marka kararı). Burada görüntülenmeyen eski ekranlarda kontrast farkı olabilir.
2. Medya Kütüphanesi (`/admin/videos`) Firestore'u doğrudan okuduğu için fikstürde «Kuyruk okunamadı» gösterir; dolu hâli görüntülenemedi.
3. Paylaşımlar listesinde teknik kimlik («haber fx-news-N») `ShareHistory` bileşeninden geliyor; değiştirilmedi.
4. Koyu temada Threads/TikTok siyah platform rozeti az seçiliyor (önceden de böyleydi).
5. Fikstürde iki kayıt aynı paylaşım kuyruğu isteğine cevap veriyor; Dashboard 3, başka ekran 1 başarısız gösteriyor (yalnız fikstür tutarlılığı).
6. Mobil ana sayfa hatalı AI görevi sayısını göstermiyor (yeni istek gerektirirdi; istek sayısı korunsun diye eklenmedi).
7. Görev Merkezi'nin Stüdyo dışı eski görünümü (`GorevMerkezi.tsx`) değişmedi.

## 7. Geri alma
Kod yalnız yerel dalda. Geri almak için bu commit'i geri al (`git revert <bu commit>`) ya da dalı `4023d80`'e döndür. Veri, şema, flag veya ayar değişikliği olmadığı için geri alma yalnız kod düzeyindedir. Canlıya alınırsa geri dönüş: önceki canlı commit `a40b077`'ye yeniden yayın.

## 8. Sonraki adım
Ürün sahibi görsel incelemesi: fikstür ortamı `http://localhost:3456/admin` (yeniden başlatmak için `bash scripts/dev/ui-os-fixture-dev.sh 3456`). Deploy yalnız açık onayla.
