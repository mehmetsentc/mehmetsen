# NaHaber Social Studio — Rakip Analizi ve Tasarım Stratejisi

Hazırlanma tarihi: 14 Aralık 2026
Kapsam: Hootsuite, Buffer, Metricool, Sprout Social, SocialPilot, Agorapulse, Later, Publer
Amaç: Bu ürünlerin hesap ve içerik yönetimini nasıl kurduğunu herkese açık resmî kaynaklardan anlamak, ardından NaHaber Social Studio için özgün bir tasarım stratejisi çıkarmak. Strateji, bugün yaklaşık 65 hesabı olan ve ileride çok kiracılı (multi-tenant) SaaS'a dönüşecek bir yapıya göre yazıldı.

> Not: Bu belge bir ürünün markasını, adlandırmasını ya da görünümünü kopyalamaz. Ürün bölümlerindeki özellik adları yalnız tanımlamak için kullanıldı. Bölüm 4'teki öneriler kalıpları genel olarak anlatır.

---

## 1. Yöntem ve kaynaklar

### 1.1 Yöntem

- Yalnız herkese açık sayfalar kullanıldı: ürün ve özellik sayfaları, fiyat sayfaları, resmî yardım merkezleri ve dokümanlar, sürüm notları.
- Hiçbir üründe hesap açılmadı, deneme başlatılmadı, oturum açılmadı, form doldurulmadı. Çerez onayı verilmedi (sayfalar otomatik araçla, çerez kabul edilmeden okundu).
- Sayfa metinleri veri olarak işlendi. İçlerindeki yönergelere uyulmadı.
- Bazı yardım sayfaları otomatik okumaya kapalıydı (401, 403, 404, 429 ya da yönlendirme döngüsü). Bu durumlarda bilgi, aynı ürünün resmî alan adındaki başka bir sayfadan ya da arama motorunun gösterdiği resmî yardım sayfası özetinden alındı. Bu tür bilgiler **(arama özeti)** diye işaretlendi. Doğrulanması bir derece daha zayıftır.
- Oturum açmadan görülemeyen ve hiçbir resmî belgede anlatılmayan ekranlar **ERİŞİLEMEDİ** diye işaretlendi. Ekran düzeni hakkında tahmin yürütülmedi.
- Fiyatlar ve limitler erişim tarihindeki sayfalardan alındı. Satıcılar bunları sık değiştirir.

### 1.2 Ziyaret edilen ya da başvurulan adresler (erişim tarihi: 2026-12-14)

**Hootsuite**
- https://www.hootsuite.com/platform — okundu
- https://www.hootsuite.com/plans — okundu
- https://www.hootsuite.com/faq — okundu
- https://www.hootsuite.com/en-hk/platform/integrations — okundu
- https://www.hootsuite.com/platform/social-media-approval-tool — okundu
- https://help.hootsuite.com/s/article/social-account-inbox-permissions — okundu
- https://www.hootsuite.com/whats-new/schedule-your-first-comment-on-instagram-posts-in-create — (arama özeti)
- https://www.hootsuite.com/whats-new/facebook-first-comment-in-perchs-composer — (arama özeti)
- https://www.hootsuite.com/whats-new/enhanced-flexible-approvals — (arama özeti)
- https://help.hootsuite.com/s/article/overview-streams — (arama özeti)
- https://www.hootsuite.com/platform/inbox — 404
- https://help.hootsuite.com/hc/en-us/articles/204598240 — 401

**Buffer**
- https://buffer.com/pricing — okundu
- https://buffer.com/publish — okundu
- https://buffer.com/community — okundu
- https://buffer.com/analyze — okundu
- https://support.buffer.com/articles/understanding-roles-in-your-buffer-organization-7hfOl6J4fz — (arama özeti)
- https://support.buffer.com/articles/adding-users-and-setting-up-permissions-ixjiLpe2fd — (arama özeti)
- https://support.buffer.com/en-us/articles/using-buffer-as-an-agency-IiSh8b1pGx — 429, (arama özeti)
- https://support.buffer.com/article/568-supported-channels — 429
- https://buffer.com/features — 404

**Metricool**
- https://metricool.com/pricing/ — okundu (iki parça hâlinde)
- https://metricool.com/metricool-mega-tutorial/ — okundu
- https://metricool.com/approval-system/ — okundu
- https://help.metricool.com/how-to-manage-your-clients-brands-in-metricool-fkod6 — okundu
- https://help.metricool.com/en/roles-and-permissions-in-metricool-rhljq — (arama özeti)
- https://help.metricool.com/connecting-by-social-network-jidia — (arama özeti)
- https://metricool.com/connect-social-networks-with-metricool/ — (arama özeti)

**Sprout Social**
- https://sproutsocial.com/pricing/ — okundu
- https://sproutsocial.com/features/ — okundu
- https://support.sproutsocial.com/hc/en-us/articles/38267314140813-How-to-create-manage-and-organize-Groups-and-Social-Profiles-in-Sprout-Social — 403, (arama özeti)
- https://support.sproutsocial.com/hc/en-us/articles/205974715 (onay akışı) — (arama özeti)
- https://media.sproutsocial.com/uploads/Sprout-Social-Message-Approval-Product-Guide.pdf — (arama özeti)
- https://support.sproutsocial.com/hc/en-us/articles/48428076602765-Network-Reauthorization-Cadences-Token-Expiration — (arama özeti)
- https://support.sproutsocial.com/hc/en-us/articles/360049603891-How-do-I-troubleshoot-profile-disconnections — (arama özeti)
- https://support.sproutsocial.com/hc/en-us/articles/15632585403021-What-types-of-posts-can-I-publish-in-Sprout — (arama özeti)
- https://support.sproutsocial.com/hc/en-us/articles/4415387657613-Universal-Right-Bar — (arama özeti)
- https://sproutsocial.com/integrations/ — (arama özeti)

**SocialPilot**
- https://www.socialpilot.co/pricing — okundu
- https://www.socialpilot.co/ — okundu
- https://www.socialpilot.co/features/teams-management — okundu
- https://help.socialpilot.co/article/75-getting-started-guide — (arama özeti)
- https://help.socialpilot.co/article/339-how-to-approve-posts-sent-for-approval — (arama özeti)
- https://help.socialpilot.co/article/808-how-to-create-a-new-social-inbox — 404, (arama özeti)
- https://help.socialpilot.co/article/460-how-do-i-schedule-posts-in-bulk — (arama özeti)
- https://help.socialpilot.co/article/839-how-to-use-the-first-comment-feature-in-the-new-create-post — (arama özeti)
- https://www.socialpilot.co/social-media-scheduling-tool — (arama özeti)
- https://www.socialpilot.co/plans — boş içerik
- https://www.socialpilot.co/social-inbox — 404

**Agorapulse**
- https://www.agorapulse.com/pricing/ — okundu
- https://www.agorapulse.com/features/social-media-publishing/ — okundu
- https://support.agorapulse.com/en/articles/13779845-the-agorapulse-glossary — okundu
- https://support.agorapulse.com/en/articles/9542481-team-settings-explained — okundu
- https://intercom.help/agorapulse/en/articles/10393493-how-to-delete-or-hide-an-item-in-the-inbox — (arama özeti)
- https://support.agorapulse.com/en/articles/14658483-automated-moderation-best-practices — (arama özeti)

**Later**
- https://later.com/pricing/ — okundu
- https://later.com/social-media-scheduler/ — okundu
- https://help.later.com/hc/articles/360044369654 (Social Set / Access Group) — (arama özeti)
- https://help.later.com/hc/articles/31010972850199 (Social Inbox) — (arama özeti)
- https://later.com/social-media-inbox/ — (arama özeti)
- https://help.later.com/hc/en-us/articles/360042772934-Enable-Auto-Publishing — (arama özeti)
- https://help.later.com/hc/articles/360043099194 (ilk yorum) — (arama özeti)

**Publer**
- https://publer.com/help/en/article/what-social-networks-are-supported-npoun1.md — okundu
- https://publer.com/help/en/category/workspaces-uvl6u6/ — okundu
- https://publer.com/docs/posting/create-posts/networks — okundu
- https://publer.com/help/en/article/what-are-the-different-member-roles-and-permission-levels-ior42l/ — (arama özeti)
- https://publer.com/help/en/article/how-to-bulk-schedule-16hbbj4 — (arama özeti)
- https://publer.com/help/en/article/how-to-respond-to-comments-with-ai-assist-auf23w — (arama özeti)
- https://publer.com/pricing ve https://publer.com/plans — yönlendirme döngüsü, okunamadı

---

## 2. Ürün bazında inceleme

Her ürün aynı başlıklarla anlatıldı. "ERİŞİLEMEDİ" yazan yerde resmî ve herkese açık bir anlatım bulunamadı.

### 2.1 Hootsuite

- **Dashboard:** Planlama, yayın, etkileşim ve analizi tek panelde toplayan bir yapı olarak anlatılıyor. Kurumsal planda panel özelleştirilebiliyor. Ana sayfa yerleşiminin ayrıntısı **ERİŞİLEMEDİ**.
- **Hesap bağlama:** SSS'ye göre kayıttan sonra panel profilleri bağlamaya yönlendiriyor. Sonradan hesap eklemek için ana sayfanın üstünde bir "hesap ekle" düğmesi var. Yardım merkezinde her ağ için ayrı bağlantı makalesi bulunuyor. Facebook Sayfası için Sayfa yöneticisi ya da editörü olmak, Instagram ve TikTok için işletme hesabı gerekiyor. Hesap sayısı Essentials'ta 5, Standard'da 10, üst planlarda sınırsız.
- **Hesap detayları:** İzinler her sosyal hesap için ayrı veriliyor: Ayarlar > Sosyal hesaplar > hesap ayrıntıları > Üyeler. Hesap detay ekranının görünümü **ERİŞİLEMEDİ**.
- **İçerik hazırlama:** Composer'da yapay zekâ metin yazarı, fikir ve başlık üretimi, tasarım şablonu entegrasyonları, toplu zamanlama ve en iyi yayın saati önerisi var. Sürüm notlarına göre her ağa farklı görsel ya da video yüklenebiliyor. Instagram, Facebook Sayfası ve LinkedIn için ilk yorum zamanlanabiliyor (arama özeti).
- **Yayın takvimi:** "Planner" adlı takvim görünümünde taslak ve zamanlanmış gönderiler izleniyor. Ayrıntılı ekran **ERİŞİLEMEDİ**.
- **Mesaj kutusu:** Özel mesajlar ve herkese açık yorumlar tek gelen kutusunda toplanıyor. Plana göre kayıtlı yanıtlar, otomatik yanıt, Instagram için otomatik DM, etiketleme, mesaj atama, yetenek bazlı yönlendirme ve sohbet botu var. WhatsApp mesajları da gelen kutusunda alınıp yanıtlanabiliyor.
- **Yorum yönetimi:** Yorumlar ayrı bir modülde değil, gelen kutusunun içinde. "Mesaj maskeleme" ve toplu çözme yetkisi bazı rollere özel.
- **Analiz:** Gönderi performansı, duygu analizi, sektör kıyası, yatırım getirisi, zamanlanmış ve özel raporlar. Kurumsal planda ücretli ve organik karşılaştırması ile web analitiği bağlantısı var.
- **Ekip yönetimi:** Organizasyon > ekipler > sosyal hesap izinleri hiyerarşisi kullanılıyor. Hesap bazında rol seviyeleri tam yetkiden "sınırlı"ya kadar uzanıyor. Arada editör, müşteri hizmetleri sorumlusu ve temsilcisi, yanıtlayıcı rolleri var. Onay akışında en fazla üç sıralı onaylayıcı, yedek onaylayıcılar, düzenleme ve onay geçmişi ile politika denetimi bulunuyor. Onay akışı yalnız üst planlarda.
- **Navigasyon:** Yardım merkezi oluşturma ve planlama, konuşma yönetimi (gelen kutusu ve akışlar) ile analiz başlıklarıyla düzenlenmiş. Akışlar (Streams) dinleme için ayrı bir bölüm. Uygulamadaki güncel sol menünün tam listesi **ERİŞİLEMEDİ**.
- **Çoklu marka:** Ekipler ve hesap bazında izinlerle ayrıştırılıyor. Yüzlerce hesap için resmî bir "klasör" ya da "grup" anlatımı bulunamadı (**ERİŞİLEMEDİ**).
- **Platformlar:** Facebook ✔ (Sayfa ve grup), Instagram ✔ (feed, carousel, Reels, Story), Threads ✔ (yayın, zamanlama, taslak), WhatsApp ✔ (yalnız gelen kutusu), TikTok ✔, X ✔, YouTube ✔.
- **Dikkat çeken limitler:** Deneme sürümünde günlük gönderi sınırı (organizasyon başına 10–20) var ve toplu zamanlama kapalı. Onay akışı ve gelişmiş gelen kutusu yüksek fiyatlı planlarda.

### 2.2 Buffer

- **Dashboard:** Ürün sayfaları kuyruk ve takvim, topluluk ve analiz alanlarını anlatıyor. Ayrı bir genel bakış panosu **ERİŞİLEMEDİ**.
- **Hesap bağlama:** Fiyatlandırma kanal başına. Ücretsiz planda en fazla 3 kanal var, 10 kanalın üstünde hacim indirimi uygulanıyor. Ağ bazlı bağlantı adımları **ERİŞİLEMEDİ** (destek sayfası 429 verdi).
- **Hesap detayları:** Her kanal için ayrı paylaşım saatleri ve ayrı saat dilimi tanımlanıyor. Detay ekranının görünümü **ERİŞİLEMEDİ**.
- **İçerik hazırlama:** Her ağ için ayrı metin kutusu açılıyor. Metin, etiket, bağlantı ve saat ağa göre değiştirilebiliyor ve her sürüm o kanalın kuyruğunda ayrı bir gönderi oluyor. Instagram önizlemesi, ücretli planlarda ilk yorum, carousel ve Reels desteği ile ton değiştirme, kısaltma ve yeniden yazma yapan bir yapay zekâ asistanı var.
- **Yayın takvimi:** Haftalık ve aylık görünüm var. Kanal, etiket ve gönderi türüne göre filtrelenebiliyor, gönderiler sürükle-bırakla taşınıyor. Kuyrukta "sıradaki boş saat", "öne al" ya da belirli bir zaman seçilebiliyor.
- **Mesaj kutusu:** "Community" modülü yorumlara ve bahsetmelere odaklanıyor. Özel mesaj desteği sayfada anlatılmıyor (**ERİŞİLEMEDİ**).
- **Yorum yönetimi:** Yanıtlanmamış, en yeni ve en eski sıralaması, tarih ve kanal filtresi, toplu "çözüldü" işareti, kayıtlı yanıtlar, yapay zekâ yanıt önerisi ve yanıt hızını ölçen bir puan var.
- **Analiz:** Tüm kanallar ve tek kanal görünümleri, en iyi 5 gönderi, haftalık öneriler, Instagram ve Facebook için kıyas, PDF ve CSV dışa aktarma, metrik tanımları ve güncellenme sıklığı.
- **Ekip yönetimi:** Roller kanal bazında daraltılabiliyor. Yayın ve topluluk izinleri ayrı ayrı veriliyor. "Onay gerekir" yetkisi olan kullanıcı taslak gönderip onaya yolluyor. Onay akışı yalnız Team planında (arama özeti).
- **Navigasyon:** Ürün sayfalarına göre ana alanlar yayın (kuyruk ve takvim), topluluk ve analiz. Uygulama menüsünün tam listesi **ERİŞİLEMEDİ**.
- **Çoklu marka:** Organizasyon düzeyinde ortak medya kütüphanesi, şablon, etiket, kayıtlı yanıt ve etiket (hashtag) grupları var. Kullanıcılar kendi "kanal gruplarını" ve "kayıtlı görünümlerini" oluşturabiliyor (arama özeti).
- **Platformlar:** Facebook ✔, Instagram ✔, Threads ✔, WhatsApp ✘ (anılmıyor), TikTok ✔, X ✔, YouTube ✔.
- **Dikkat çeken limitler:** Ücretli planlarda kanal başına 5.000 zamanlanmış gönderi, ücretsiz planda kanal başına 10. API istek kotası kanal başına hesaplanıyor.

### 2.3 Metricool

- **Dashboard:** Belirli bir ana sayfa anlatılmıyor. Mobil uygulama analiz ekranında açılıyor. **ERİŞİLEMEDİ**.
- **Hesap bağlama:** Temel birim "marka". Her markada her ağdan yalnız bir profil olabiliyor, aynı ağdan iki hesap için iki marka açmak gerekiyor. Instagram profesyonel hesap ister ve tam işlev için Facebook Sayfasına bağlı olmalı. Threads hesabının herkese açık olması, sahibinin 18 yaşından büyük olması ve 100'den fazla takipçisi olması gerekiyor. Müşteri, Metricool hesabı olmadan paylaşılabilir bir bağlantıyla kendi ağlarını bağlayabiliyor.
- **Hesap detayları:** Bağlantı sorunları için ağ bazında yardım makaleleri var (yanlış Facebook Sayfası görünmesi, Instagram bağlantısının kopması gibi). Ekran görünümü **ERİŞİLEMEDİ**.
- **İçerik hazırlama:** Ağa özgü seçenekler sunuluyor: Instagram ortak yazar ve ürün etiketi, TikTok müzik ve gizlilik, YouTube gizlilik ve etiket. Masaüstü ve mobil önizleme ile Instagram feed önizlemesi var. İlk yorum Facebook, Instagram, LinkedIn, TikTok ve YouTube'da destekleniyor.
- **Yayın takvimi:** "Planning" bölümünde takvimin üzerinde en iyi saatler koyu renkle gösteriliyor (100+ takipçi gerekir). En fazla 200 gönderilik, döngüyle yinelenen otomatik listeler, CSV içe aktarma ve RSS bağlantısı var.
- **Mesaj kutusu:** Bağlı profillerin yorum ve mesajları tek yerde. "Çözülmemiş", "okunmamış" ve "tümü" sekmeleri ile ağ, mesaj türü ve kullanıcı filtreleri var. Kayıtlı yanıtlar destekleniyor.
- **Yorum yönetimi:** Yorum silme ya da gizleme uygulamada yapılamıyor, ağın kendi uygulamasında yapılması gerekiyor.
- **Analiz:** Organik ve reklam verisi, rakip takibi, PDF ve PPT raporlar, kampanya panoları (salt okunur müşteri bağlantısıyla) ve harici veri stüdyosu bağlayıcısı.
- **Ekip yönetimi:** Hazır roller ve özel rol tanımlanabiliyor. "Ekip üyesi" rolü bütün markalara, sonradan eklenenler dahil, uygulanıyor. "Ortak çalışan" ise yalnız seçilen markaları görüyor. Onayda hiç onaylayıcı, en az biri ya da hepsi seçenekleri var ve tek bir ret yayını durduruyor. Dış onaylayıcı e-postadaki bağlantıdan hesapsız onay veriyor. Toplu onay ve yayından önce iç inceleme panosu da var.
- **Navigasyon:** Altı ana bölüm var: Analiz, Raporlar, Gelen kutusu, Planlama, link-in-bio ve Reklamlar. Marka adının yanında bir marka değiştirici açılır menü bulunuyor.
- **Çoklu marka:** Plan kademeleri marka sayısına göre belirleniyor (5, 10, 15, 25, 50 ya da özel). Fiyat kullanıcı başına değil, marka başına. Marka listesinin klasör ya da etiketle gruplanması **ERİŞİLEMEDİ**.
- **Platformlar:** Facebook ✔, Instagram ✔, Threads ✔, WhatsApp ✘ (anılmıyor), TikTok ✔, X ✔ (ek paket), YouTube ✔.
- **Dikkat çeken limitler:** Marka başına ağ başına tek profil. Bizim gibi 60 Instagram hesabı olan bir yapıda bu, 60 ayrı marka demek.

### 2.4 Sprout Social

- **Dashboard:** Ürün sayfası ana sayfa panosunu ayrıntılı anlatmıyor. **ERİŞİLEMEDİ**.
- **Hesap bağlama:** Yardım merkezine göre X, Facebook, TikTok, LinkedIn, Instagram (yalnız işletme), Pinterest, YouTube (marka hesabı), Bluesky, Threads ve WhatsApp bağlanabiliyor. Profil sayısı Essentials ve Standard'da 5, üst planlarda sınırsız.
- **Hesap detayları / bağlantı sağlığı:** Yardım merkezi her ağın yeniden yetkilendirme sıklığını açıklıyor. Örneğin LinkedIn'de 60 ile 365 gün arasında değişiyor, Meta ve YouTube'da sabit bir süre yok ve yeniden yetki ancak parola ya da yetki değişince gerekiyor. Süre dolmadan uygulama içinde uyarı gösteriliyor ve hesap sahibine ile profil bağlayabilen herkese e-posta gidiyor. Bildirim çekmecesinde bir "Sorunlar" sekmesi ve ayarlarda "yeniden bağlan" seçeneği var (arama özeti).
- **İçerik hazırlama:** Çok profilli yayın, kuyruk, taslak, en iyi gönderim zamanı, CSV ile toplu zamanlama (350 gönderiye kadar), Instagram ızgara planlaması ve Facebook öne çıkarma var. Threads'te 20 görsele kadar carousel yapılabiliyor. TikTok Story ve YouTube oynatma listesi gibi bazı türler desteklenmiyor. İlk yorum için bir yardım makalesi var (arama özeti). Composer'daki yapay zekâ ayrıntıları **ERİŞİLEMEDİ**.
- **Yayın takvimi:** Profil, ağ ve kampanya etiketine göre ortak takvim tutuluyor ve taslaklar takvimde duruyor. Yayın bölümünün sol menüsünde takvim, kuyruk, taslaklar ve onay görünümleri var.
- **Mesaj kutusu:** Birleşik gelen kutusunda kayıtlı görünümler, sol tarafta görünüm seçimi, üstte filtre menüsü, otomatik etiketleme kuralları (Professional ve üstü), duygu analizi ve mesaj artışı uyarısı (Advanced), vaka yönetimi ve kayıtlı yanıtlar var. WhatsApp mesajları da gelen kutusunda.
- **Yorum yönetimi:** Gelen kutusu içinde. Etiket raporu ile etiketlenmiş mesajların performansı ölçülebiliyor.
- **Analiz:** Profil, grup ve gönderi raporları, ağlar arası raporlar, rakip raporu, web analitiği entegrasyonu ve zamanlanmış rapor gönderimi.
- **Ekip yönetimi:** Her kullanıcıya her profil için ayrı yetki veriliyor: erişim yok, salt okuma, onay gerekir, yanıt verebilir, tam yayın. Onaylama yetkisi grup düzeyinde. Onay akışında çok adım, her adımda "herhangi biri" ya da "hepsi" kuralı var ve tam yayın yetkili kullanıcı bile akış izin vermiyorsa adımı atlayamıyor. Kurumsal planda organizasyon rolleri ile profil izin setleri ayrılıyor.
- **Navigasyon:** Üst menüde gelen kutusu, yayın, raporlar ve dinleme gibi bölümler var. Her bölümün kendi sol menüsü bulunuyor. Sağda her ekranda açık duran bir çubuk oluşturma, paylaşılan bağlantılar ve yardım kısayollarını tutuyor. Menünün tam sırası **ERİŞİLEMEDİ**.
- **Çoklu marka:** Profiller "gruplar" altında toplanıyor ve izinler grup ya da profil düzeyinde veriliyor.
- **Platformlar:** Facebook ✔, Instagram ✔, Threads ✔, WhatsApp ✔, TikTok ✔ (işletme hesabı), X ✔, YouTube ✔.
- **Dikkat çeken limitler:** Fiyat koltuk başına. Mesaj etiketleme, duygu analizi ve uyarılar üst planlarda.

### 2.5 SocialPilot

- **Dashboard:** **ERİŞİLEMEDİ**.
- **Hesap bağlama:** Accounts > Connect Account yolu kullanılıyor ve kullanıcı ağın yetkilendirme sayfasına yönlendiriliyor. Ağ bazında bağlantı türleri tanımlı (Threads profili, TikTok profili, YouTube kanalı gibi). Hesap sayısı plana göre 10, 20 ya da 50.
- **Hesap detayları:** "Hesapları yönet" ekranında hesap bazında "müşteri onayı gerekir" ayarı yapılıyor. İlk yorumun yayınlanamadığı durumlar da (yetki eksikse) burada bildiriliyor (arama özeti). Ekranın görünümü **ERİŞİLEMEDİ**.
- **İçerik hazırlama:** "Her platform için özelleştir" açıldığında her ağ için ayrı alanlar ve ayrı ilk yorum alanı geliyor. Instagram, Facebook ve LinkedIn'de ilk yorum var. Yapay zekâ ile içerik üretimi ve 500 gönderiye kadar CSV ile toplu zamanlama yapılabiliyor.
- **Yayın takvimi:** İçerik takvimi var. Ayrıntısı **ERİŞİLEMEDİ**.
- **Mesaj kutusu:** Yalnız Facebook Sayfası, Instagram (işletme ve içerik üretici) ve LinkedIn Sayfası destekleniyor. İstenildiği kadar ayrı gelen kutusu açılabiliyor (müşteri, marka ya da ekip başına) ve her hesap tek bir gelen kutusunda yer alıyor (arama özeti).
- **Yorum yönetimi:** Gelen kutusu içinde. Ayrıntısı **ERİŞİLEMEDİ**.
- **Analiz:** Görüntülenme, beğeni, yorum ve paylaşım ölçülüyor. Özel raporlar ve e-postayla otomatik PDF gönderimi var.
- **Ekip yönetimi:** Sahip, yönetici, müdür ve içerik zamanlayıcı rolleri var. Müdür onayı ve müşteri onayı yapılabiliyor. Müşteri giriş yapmadan bir bağlantıdan onay veriyor. "Otomatik onay" açıksa, onaylanmamış gönderi yayından bir saat önce kendiliğinden yayına giriyor. Slack bildirimi de var.
- **Navigasyon:** Hesaplar ve gönderiler (toplu zamanlama alt menüsüyle) bölümleri anılıyor. Tam menü **ERİŞİLEMEDİ**.
- **Çoklu marka:** Müşteri yönetimi ve beyaz etiket üst planlarda. Hesap grupları kullanıcıya özel olduğu için ekip arkadaşının oluşturduğu grubu görmek mümkün değil.
- **Platformlar:** Facebook ✔, Instagram ✔, Threads ✔, WhatsApp ✘, TikTok ✔, X ✔, YouTube ✔.
- **Dikkat çeken limitler:** Gelen kutusu yalnız üç ağı kapsıyor. Hesap grupları paylaşılamıyor. "Otomatik onay" bir haber kurumu için riskli bir varsayılan olur.

### 2.6 Agorapulse

- **Dashboard:** **ERİŞİLEMEDİ**.
- **Hesap bağlama:** Sözlüğe göre her profil bir yetki anahtarına (token) bağlı. Anahtarın süresi dolunca profil yeniden bağlanmalı. Yalnız kendi eklediği profilleri bağlayabilen, yenileyebilen ve kaldırabilen ücretsiz bir "profil bağlayıcı" koltuğu var. Böylece hesabın asıl sahibi parolasını paylaşmadan bağlantıyı yapabiliyor.
- **Hesap detayları:** Her profil için ayrı rol veriliyor: yönetici, editör, moderatör (gelen kutusunu yönetir ve zamanlar ama yayınlayamaz), misafir. Ekranın görünümü **ERİŞİLEMEDİ**.
- **İçerik hazırlama:** Tek önizleme ekranından her profile ayrı sürüm hazırlanıyor. İlk yorum Facebook, Instagram ve LinkedIn'de, X'te ise zincir (thread) destekleniyor. CSV ile 200 gönderiye kadar toplu içe aktarma, kuyruklar, birden çok gönderiye aynı metni ekleyen özel alanlar ve yapay zekâ yazım yardımcısı var.
- **Yayın takvimi:** Yayınlanmış, zamanlanmış, kuyruktaki ve atanmış gönderiler aylık ya da haftalık görünümde izleniyor. Hesabı olmayan kişilerle paylaşılan takvimde gönderi kabul ediliyor, reddediliyor ya da yorumlanıyor. Takvime iç notlar eklenebiliyor.
- **Mesaj kutusu:** Yorum, değerlendirme, DM, bahsetme ve reklam yorumları tek yerde. Atama, etiket, kayıtlı yanıt ve otomatik kurallar var. Kurallar ve/veya mantığıyla etiketliyor, gizliyor, atıyor ve yönlendiriyor. Duygu durumu tetikleyici olarak kullanılamıyor, onun yerine anahtar kelime kullanılıyor.
- **Yorum yönetimi:** Gizleme Facebook, Instagram, TikTok, YouTube ve X'te yapılabiliyor. Gizlenen Instagram yorumunu yazan kişi görmeye devam ediyor. Facebook ve Instagram DM'leri API üzerinden silinemiyor.
- **Analiz:** Kitle, içerik, topluluk yönetimi ve rakip raporları. Üst planlarda ayrıntılı raporlar var.
- **Ekip yönetimi:** Organizasyon rolleri (sahip, ortak sahip, müdür, ileri üye, üye) ile profil rolleri birbirinden ayrı. Özel rol şablonları tanımlanabiliyor. Onay basit, tek adımlı ve toplu onaylı olabiliyor. Çok adımlı onay ve dış onaylayıcıya sihirli bağlantı Custom planda.
- **Navigasyon:** Yardım merkezi yapay zekâ ve otomasyon, gelen kutusu, entegrasyonlar, yayın, organizasyon yönetimi ve raporlar başlıklarıyla düzenlenmiş. Uygulama menüsünün tam listesi **ERİŞİLEMEDİ**.
- **Çoklu marka:** Organizasyon altında "workspace"ler var. Üyeler belirli workspace'lerle sınırlanıyor ve diğerleri onlara gizli kalıyor. Workspace yönetimi yalnız Custom planda.
- **Platformlar:** Facebook ✔ (Facebook Grupları artık desteklenmiyor), Instagram ✔, Threads ✔, WhatsApp ✘, TikTok ✔, X ✔, YouTube ✔.
- **Dikkat çeken limitler:** Standart planlarda 10 profil. Otomatik kurallar ücretsiz katmanda profil başına bir kural.

### 2.7 Later

- **Dashboard:** **ERİŞİLEMEDİ**.
- **Hesap bağlama:** Temel birim "Social Set": her ağdan birer profil içeren paket. Plana göre 1 set (8 profil), 2 set (16 profil) ya da 6 set (48 profil) alınabiliyor, ek set ayrıca satılıyor. TikTok'ta otomatik yayın için profilde en az bir herkese açık video olmalı ve bu ayar yalnız web'den açılıyor.
- **Hesap detayları:** Settings > Social Sets & Access Groups ekranında setler yeniden adlandırılıyor ve profiller sürükle-bırakla setler arasında taşınıyor. Taşıma sırasında gönderiler taşınıyor, medya taşınmıyor.
- **İçerik hazırlama:** Görsel feed planlayıcı (ızgara önizleme), profile göre biçim uyarlama ve aynı anda en fazla 10 profile zamanlama yapılabiliyor. İlk yorum yalnız otomatik yayınlanan Instagram gönderilerinde çalışıyor. Otomatik yayın ile bildirimle elle yayın arasında geçiş yapılabiliyor. Yapay zekâ ile başlık üretiliyor ve kredi sayısı plana bağlı.
- **Yayın takvimi:** Aylık takvim, takvim üzerinde en iyi saat önerisi ve sürükle-bırak.
- **Mesaj kutusu:** Instagram ve Facebook DM'leri ile Instagram, Facebook ve TikTok yorumları tek yerde. Beta durumunda. DM'ler okunmadı diye işaretlenemiyor. Üye bazında gelen kutusu erişimi kısıtlanamıyor. Yalnız orta ve üst planlarda var.
- **Yorum yönetimi:** Gelen kutusu içinde. Ayrıntısı **ERİŞİLEMEDİ**.
- **Analiz:** Ürün sayfasında anılıyor. Ayrıntısı bu çalışmada incelenmedi (**ERİŞİLEMEDİ**).
- **Ekip yönetimi:** İçerik onayı ve dış yorum orta ve üst planlarda. Kullanıcı sayısı 1, 2 ya da 4 ve ek kullanıcı satın alınabiliyor.
- **Navigasyon:** **ERİŞİLEMEDİ**.
- **Çoklu marka:** "Access Group" kullanılıyor. Her erişim grubunun kendi medya kütüphanesi, profilleri ve kullanıcıları var. Kullanıcı tek tek setlere değil, gruplara atanıyor ve gruplar birbirinin profilini, analizini ve kampanyalarını görmüyor.
- **Platformlar:** Facebook ✔, Instagram ✔, Threads ✔, WhatsApp ✘, TikTok ✔, X — fiyat sayfasında anılmıyor (belirsiz), YouTube ✔.
- **Dikkat çeken limitler:** Set başına her ağdan bir profil var ve gelen kutusu üç ağla sınırlı.

### 2.8 Publer

- **Dashboard:** **ERİŞİLEMEDİ**.
- **Hesap bağlama:** 13 ağ destekleniyor. Her bağlı varlık ayrı hesap sayılıyor (örneğin iki Facebook Sayfası ve bir grup 3 hesap). Ücretli planlarda hesap sayısı 3'ten başlayıp artırılabiliyor ve her 10. hesap ya da üye ücretsiz. X yalnız ücretli planlarda var, çünkü X'in API maliyeti yüksek.
- **Hesap detayları:** Sosyal hesaplar workspace'ler arasında taşınabiliyor. Üyeler kendi kimlik bilgileriyle ya da sahibin kimlik bilgileriyle yayın yapabiliyor. Ekranın görünümü **ERİŞİLEMEDİ**.
- **İçerik hazırlama:** Resmî API dokümanı ağ bazlı biçim ve limitleri ayrıntılı veriyor. Örneğin Threads'te 500 karakter, Instagram başlığında 2.200 karakter, Reels 3–90 saniye, YouTube başlığında 100 karakter. İlk yorum ve takip yorumu zamanlanabiliyor ve yapay zekâyla üretilebiliyor. Altı yoldan (CSV, toplu yükleme, medya kütüphanesi, RSS ve diğerleri) 500 gönderiye kadar toplu zamanlama yapılıyor.
- **Yayın takvimi:** Yayınlanmış gönderiye takvimden açılıp yorumları görülebiliyor. Takvim ekranının ayrıntısı **ERİŞİLEMEDİ**.
- **Mesaj kutusu:** Birleşik bir gelen kutusu resmî belgelerde anlatılmıyor. Yorumlara yayınlanmış gönderi üzerinden yanıt veriliyor. Özel mesaj **ERİŞİLEMEDİ**.
- **Yorum yönetimi:** Gönderi bazında yapılıyor ve yapay zekâ yanıt taslağı hazırlıyor.
- **Analiz:** Resmî ayrıntı **ERİŞİLEMEDİ** (yalnız üçüncü taraf iddiaları bulundu, kullanılmadı).
- **Ekip yönetimi:** Yönetici, editör ve müşteri rolleri var. Yayın yetkisi üye ve hesap bazında ayarlanıyor: tam yetki, onay gerekir ya da müşteri dış onayı. Üye yalnız kendisine atanmış hesapları görüyor.
- **Navigasyon:** **ERİŞİLEMEDİ**.
- **Çoklu marka:** Workspace'ler müşterileri ya da işletmeleri ayırıyor. Workspace oluşturma, değiştirme ve silme ile hesap taşıma işlemleri belgelenmiş.
- **Platformlar:** Facebook ✔ (Sayfa, grup, kişisel profil), Instagram ✔ (işletme), Threads ✔, WhatsApp ✘, TikTok ✔, X ✔ (ücretli plan), YouTube ✔. Telegram, Mastodon, Bluesky ve WordPress de destekleniyor.
- **Dikkat çeken limitler:** Ücretsiz planda hesap başına 10 zamanlanmış gönderi ve 24 saatlik geçmiş. Toplu modda yinelenen gönderi yok.

---

## 3. Karşılaştırma tablosu

Kısaltmalar: ✔ = var, ✘ = yok ya da anılmıyor, ? = resmî kaynakta açık değil, E = ERİŞİLEMEDİ, (üst) = yalnız üst plan.

| Özellik | Hootsuite | Buffer | Metricool | Sprout Social | SocialPilot | Agorapulse | Later | Publer |
|---|---|---|---|---|---|---|---|---|
| Dashboard | Tek panel, kurumsalda özelleştirilebilir | E | Analiz ekranıyla açılıyor | E | E | E | E | E |
| Hesap bağlama | Ağ başına OAuth, ana sayfada ekle düğmesi | Kanal başı fiyat | Marka başına ağ başı 1 profil, paylaşılabilir bağlantı | Ağ başına OAuth, sınırsız (üst) | Connect Account, OAuth | Ücretsiz "bağlayıcı" koltuğu | Set başına ağ başı 1 profil | Her varlık ayrı hesap |
| Bağlantı sağlığı | Yeniden bağlama yetkisi rolde | E | Ağ bazlı sorun giderme makaleleri | Süre dolmadan uyarı, Sorunlar sekmesi, e-posta | İlk yorum hatası uyarısı | Token süresi, yenileme | E | E |
| Hesap detayları | Hesap başı üye izinleri | Kanal başı saat ve saat dilimi | E | Profil başı yetki | Hesap başı müşteri onayı | Profil başı rol | Set ve profil taşıma | Workspace'ler arası taşıma |
| Ağ başına özelleştirme | ✔ (medya dahil) | ✔ ayrı metin kutusu | ✔ ağa özel seçenekler | ✔ | ✔ | ✔ tek önizlemede | ✔ | ✔ |
| Önizleme | ? | ✔ | ✔ masaüstü, mobil ve feed | ✔ ızgara | ? | ✔ | ✔ ızgara | ? |
| İlk yorum | ✔ IG, FB, LinkedIn | ✔ (ücretli) | ✔ 5 ağ | ✔ | ✔ IG, FB, LinkedIn | ✔ IG, FB, LinkedIn | ✔ yalnız otomatik IG | ✔ ilk ve takip yorumu |
| Yapay zekâ | ✔ yazar ve görsel | ✔ asistan | ✔ asistan | ? | ✔ | ✔ | ✔ krediyle | ✔ |
| Toplu zamanlama | ✔ | Kuyruk | ✔ CSV, otomatik liste (200) | ✔ 350 | ✔ 500 | ✔ 200 | ? | ✔ 500 |
| Takvim | ✔ | ✔ hafta/ay, filtre, sürükle | ✔ en iyi saat ısısı | ✔ kampanya etiketi | ✔ | ✔ paylaşılan, notlu | ✔ aylık ve ızgara | ✔ |
| Birleşik gelen kutusu | ✔ (atama: üst) | Yalnız yorum | ✔ | ✔ görünümler | ✔ 3 ağ, çoklu kutu | ✔ kurallarla | ✔ beta, 3 ağ | ✘ (gönderi bazında) |
| Yorum gizleme/silme | ✔ (maskeleme) | Çözüldü işareti | ✘ uygulamada yok | ? | ? | ✔ gizle (5 ağ) | ? | ? |
| Otomatik triyaj | ✔ etiket, yönlendirme (üst) | ✘ | ✘ | ✔ otomatik etiket, uyarı (üst) | ✘ | ✔ kural motoru | ✘ | ✘ |
| Analiz | Kapsamlı, kıyas | Öneriler, metrik tanımları | Organik, reklam, rakip | Grup raporu, etiket raporu | PDF e-posta | Topluluk raporu | E | E |
| Roller | Organizasyon, ekip, hesap | Kanal başı, yayın ve topluluk ayrı | Ekip ve ortak çalışan ayrımı | Profil başı 5 seviye | 4 rol | Organizasyon ve profil rolü ayrı | Grup bazlı | Hesap başı yetki |
| Onay akışı | 3 adıma kadar (üst) | ✔ (Team) | Biri, hepsi; dış e-posta onayı | Çok adım, herhangi biri ya da hepsi | Müdür ve müşteri, otomatik onay | Çok adım ve dış bağlantı (Custom) | ✔ (orta, üst) | Hesap başı onay |
| Navigasyon | Oluştur, planla, gelen kutusu, analiz, akış | Yayın, topluluk, analiz | 6 bölüm ve marka değiştirici | Üst menü, bölüm sol menüsü, sağ çubuk | E | E | E | E |
| Çoklu marka | Ekipler | Organizasyon, kanal grupları | Marka (fiyat marka başı) | Profil grupları | Müşteri, kullanıcıya özel grup | Workspace (Custom) | Access Group ve Social Set | Workspace |
| Facebook | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| Instagram | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| Threads | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| WhatsApp Business | ✔ (gelen kutusu) | ✘ | ✘ | ✔ | ✘ | ✘ | ✘ | ✘ |
| TikTok | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| X | ✔ | ✔ | ✔ (ek paket) | ✔ | ✔ | ✔ | ? | ✔ (ücretli) |
| YouTube | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |

---

## 4. NaHaber Social Studio için özgün tasarım stratejisi

### 4.1 Bağlam

NaHaber'in durumu incelenen ürünlerin çoğunun hedef kitlesinden farklı:
- **Tek yayıncı, çok sayıda yerel hesap.** Bugün yaklaşık 60 Instagram hesabı var: il, bölge ve kategori hesapları. Bunlara Facebook, Threads, TikTok ve YouTube ekleniyor. Bu yapı "çok müşterili ajans" değil, "tek kurumun çok şubesi" modeline benziyor. Ajans ürünlerinin "marka başına ağ başına bir profil" kalıbı (marka, set) bizim için 60 ayrı marka anlamına gelir ve kullanılamaz.
- **Haber hızı.** İçerik dakikalar içinde onlarca hesaba gitmeli, ama yanlış hesaba ya da yanlış ile gitmemeli.
- **Gelecekte çok kiracılı SaaS.** Bugünkü "il ve bölge" ağacı yarın başka bir kiracının "şube ve departman" ağacı olacak. Bu yüzden hiyerarşi sabit kodlanmamalı.
- **Kurum kuralları.** CLAUDE.md'deki kısıtlar varsayılan olarak tasarıma girmeli: canlıda otomatik paylaşım yok, TikTok gizliliği her gönderide elle seçiliyor, kaynak videolarda yayın hakkı varsayılan olarak kapalı.

### 4.2 Benimsenecek kalıplar (öneriler)

**1. İki katmanlı kapsam: Kiracı > Çalışma alanı > Hesap**
En üstte kiracı (bugün yalnız NaHaber), altında bir ya da birkaç çalışma alanı (örneğin "Ulusal", "Yerel Ağ", "Kampanya"), en altta sosyal hesaplar. Kullanıcı yalnız yetkili olduğu çalışma alanlarını görür. Diğerleri listede bile görünmez. Bu kalıp birkaç rakipte görülüyor (erişim grubu ya da workspace ile yalıtım). Bunu SaaS'ın veri yalıtım sınırı olarak tasarlamak gerekir: veritabanında her satırda kiracı kimliği tutulur ve satır düzeyinde güvenlik uygulanır.

**2. Gruplama için ağaç ve etiket birlikte**
Rakiplerin çoğu ya düz grup ya da paket kullanıyor. Bizim ihtiyacımız iki eksenli:
- **Hiyerarşik konum ağacı:** Ülke > Bölge (7 coğrafi bölge) > İl (81) > (isteğe bağlı) İlçe. Bir hesap ağaçta tek bir düğüme bağlanır.
- **Serbest etiketler:** kategori (spor, ekonomi, magazin), dil, hesap türü (ana marka, yerel, tematik), sorumlu masa.
- **Kaydedilmiş seçimler (akıllı gruplar):** "Ege + spor etiketli + Instagram" gibi sorgular kaydedilir ve yayında, takvimde, gelen kutusunda ve analizde aynı seçici kullanılır. Gruplar kişisel değil ortak olmalı. Rakiplerden birinde grupların kullanıcıya özel olması zayıf nokta olarak not edildi.

**3. Tek, her yerde aynı hesap seçici**
Her ekranın başında aynı bileşen kullanılır: ağaçtan seçim, etiket filtresi, ağ filtresi ve "yalnız bağlantısı sağlıklı olanlar" anahtarı. Seçimde kaç hesap olduğu ve ağlara göre dağılımı (örneğin "38 Instagram, 12 Threads") her zaman görünür. Yanlış hesaba yayın riskini en çok azaltan şey budur.

**4. Ana navigasyon: göreve göre 6 bölüm ve küresel "Oluştur"**
Önerilen üst seviye: **Bugün** (operasyon panosu) · **Oluştur** · **Takvim** · **Gelen Kutusu** · **Analiz** · **Hesaplar**. **Ayarlar** (kiracı, kullanıcılar, roller, faturalama) ayrı durur. "Oluştur" her ekrandan bir kısayol ve kalıcı bir düğmeyle açılır. Marka ya da çalışma alanı değiştirici başlıkta durur. Bölüm adları Türkçe ve fiil ya da nesne odaklı olmalı. Rakiplerin ürün içi marka adları (hayvan ya da yapı adları gibi) kullanılmamalı.

**5. "Bugün" panosu: istisnaları öne çıkaran operasyon görünümü**
Klasik grafik panosu yerine şunlar gösterilir: başarısız ya da takılmış gönderiler, onay bekleyenler (en eskiye göre), son 24 saatte yanıtsız yorum ve DM sayısı (il bazında ısı haritası), bağlantısı bozulan ya da süresi yaklaşan hesaplar, bugünkü takvimdeki boşluklar (hiç gönderisi olmayan iller). Her kart doğrudan ilgili filtreli listeye götürür.

**6. Bağlantı sağlığı birinci sınıf bir nesne olmalı**
Her hesap için durum tutulur: *Sağlıklı · Yakında süresi dolacak · Yetki eksik · Kopuk · Platform kısıtlı*. Ayrıca son başarılı API çağrısı zamanı, token bitişi ve eksik izinlerin listesi saklanır. Kopukluk bildirimi yalnız hesap sahibine değil, o hesabın masa sorumlusuna da gider. Kopuk hesaplar yayın seçicisinde uyarıyla işaretlenir ve varsayılan olarak seçimden çıkarılır. Rakiplerden birinin süre dolmadan uyarı ve "sorunlar" sekmesi kalıbı iyi bir örnek. Biz bunu 60+ hesap için toplu bir **sağlık tablosu** ve toplu "yeniden bağlan" sihirbazıyla genişletmeliyiz.

**7. Parola paylaşmadan bağlama: davet bağlantısı ve bağlayıcı rolü**
Yerel muhabir ya da il temsilcisi hesabın sahibi olabilir. Ona tek kullanımlık ve süreli bir "hesabını bağla" bağlantısı gönderilir. Kişi platformun OAuth ekranından geçer, NaHaber'de yalnız "bağlayıcı" rolü alır ve başka hiçbir şey göremez. Bu kalıp iki rakipte farklı biçimlerde var (ücretsiz bağlayıcı koltuk, paylaşılabilir bağlantı). OAuth bitince hesap otomatik olarak ağaçta doğru ile ve etiketlere atanmak üzere "yerleştirilmeyi bekleyenler" kuyruğuna düşer.

**8. Composer: ortak taslak, ağ sekmeleri ve hesap bazlı değişkenler**
- Ana metin ve medya bir kez girilir. Her ağ için sekmede metin, medya kırpma ve ağa özel alanlar (TikTok gizliliği zorunlu ve varsayılansız, YouTube başlığı, Instagram ortak yazar) ayarlanır.
- **Değişken yer tutucular:** `{il}`, `{il_hashtag}`, `{bolge}` gibi değişkenler sayesinde 40 il hesabına giden aynı haber her hesapta yerel etiketle çıkar. Rakiplerdeki "özel alan" kalıbını hesap meta verisine bağlamak bizim için asıl kazanç.
- Ağ limitleri canlı doğrulanır: Threads 500 karakter, Instagram başlığı 2.200 karakter, Reels süresi, X 280 karakter. Limit aşılırsa hangi hesapların etkilendiği listelenir.
- Ağ bazlı gerçekçi önizleme ve "rastgele 3 hesapla önizle" düğmesi eklenir (değişkenlerin doğru dolduğunu görmek için).
- İlk yorum ağ bazında opsiyonel olur ve desteklemeyen ağlarda alan gizlenir.

**9. Toplu yayın güvenlik ağı**
20'den fazla hesaba ya da ulusal hesaba gidecek gönderilerde son adımda bir özet ekranı gösterilir: hesap sayısı, ağ dağılımı, kopuk olup atlanacaklar, ağ limitini aşanlar. Kullanıcı açık bir onay verir (tarayıcının kendi onay penceresi değil, uygulama içi adım). Yayın hesaplara kademeli dağıtılır, platform hız sınırlarına uyulur ve gönderi başına durum izlenir. Bir hesap başarısız olursa yalnız o hesap için tek tıkla yeniden deneme yapılır.

**10. Onay akışı: kurala bağlı ve çok adımlı**
- Onay kuralı hesap ya da grup düzeyinde tanımlanır: "ulusal hesaplar iki adım", "il hesapları masa editörü onayı", "son dakika etiketi tek adım ve hızlı".
- Her adımda "herhangi biri" ya da "hepsi" seçilir ve yedek onaylayıcı tanımlanır.
- **Otomatik onay yok:** süresi dolan onay, gönderiyi yayınlamaz, "süresi geçti" durumuna alır. Bir rakipteki "onaylanmazsa da yayınla" kalıbından bilinçli olarak kaçınılıyor.
- Onay ekranında hangi hesaplara gideceği ve değişkenlerin dolmuş hâli görünür. Değişiklik geçmişi ve kimin neyi onayladığı denetim kaydında tutulur.
- Dışarıdan inceleyici (örneğin hukuk) hesapsız ama süreli ve yalnız okuma ile onay/ret yetkisi olan bir bağlantıyla katılabilir.

**11. Takvim: il ve hesap ekseninde yoğunluk görünümü**
Gün, hafta ve ay görünümlerine ek olarak bir **ızgara görünümü** olur: satırlarda iller ya da hesaplar, sütunlarda saatler ya da günler. Boş hücreler hangi ilin bugün sessiz kaldığını hemen gösterir. Takvim ortak hesap seçicisiyle filtrelenir, sürükle-bırakla yeniden zamanlanır ve iç notlar alır. Kampanya ya da konu etiketi renk olarak gösterilir. En iyi saat ipucu hücre tonuyla verilir ama kararı kullanıcı verir.

**12. Gelen kutusu: triyaj kuyruğu olarak tasarım**
- Tek kuyrukta yorumlar, DM'ler (desteklenen ağlarda) ve bahsetmeler yer alır. Varsayılan sıralama "yanıtsız ve en eski önce".
- **Atama il ve masa bazlı yapılır:** gelen mesaj hesabın konum düğümüne göre otomatik olarak o ilin sorumlusuna düşer.
- **Kural motoru:** anahtar kelime, ağ, hesap grubu ve mesaj türü koşullarıyla etiketle, ata, gizle, önceliklendir. Hakaret ve spam için hazır Türkçe kural setleri bulunur.
- Durumlar: *Yeni · Atanmış · Yanıtlandı · Çözüldü · Yok sayıldı*. Toplu çözme ve kayıtlı yanıtlar (değişkenli) olur.
- Platformun izin vermediği eylemler (örneğin bazı DM'leri silme) arayüzde gösterilmez ya da nedenini açıklayan bir ipucuyla devre dışı bırakılır.

**13. Analiz: hiyerarşiyle toplanan metrikler**
Metrikler hesaptan ile, bölgeye ve ulusala yukarı doğru toplanır. Kullanıcı ağaçta aşağı inerek "hangi il düşüşte" sorusunu yanıtlayabilir. Her metrik için tanım ve güncellenme sıklığı gösterilir (bir rakipteki şeffaflık kalıbı). Etiket raporu da olur, örneğin "spor etiketli gönderiler bütün illerde nasıl?". Rapor dışa aktarma kiracı ayarına bağlıdır.

**14. Rol modeli: organizasyon rolü ile kapsam rolü ayrı**
- Organizasyon rolleri: Sahip, Yönetici, Üye, Bağlayıcı, Dış İnceleyici.
- Kapsam rolleri (ağaç düğümü, grup ya da hesap bazında): Yayıncı, Onay Gerekir, Moderatör (gelen kutusu ve zamanlama, yayın yok), Analist (salt okuma).
- Yetki ağaçta aşağı miras kalır: "Ege bölgesi moderatörü" Ege'deki her ilin hesabında moderatördür. Yayın yetkisi ile gelen kutusu yetkisi ayrı verilir. Bu ayrım birkaç rakipte var ve bizde haber masası ile sosyal medya ekibi farklı kişiler olduğu için önemli.

**15. Toplu hesap işlemleri**
Hesaplar listesinde çoklu seçimle şunlar yapılabilir: etiket ekle/kaldır, ağaçta taşı, onay kuralı ata, sorumlu ata, yayını duraklat (örneğin yas günü ya da yayın yasağı), yeniden bağlama daveti gönder. Toplu işlemler önce önizlenir ve geri alınabilir.

**16. Kurumsal güvenlik varsayılanları**
- Ortam ayrımı: geliştirme ve test ortamında gerçek hesaplara yayın kapısı kapalıdır ve "kuru çalıştırma" modu vardır.
- TikTok gizlilik alanı varsayılansız ve zorunludur. Kaynak videoların yayın hakkı alanı varsayılan olarak "hak yok"tur.
- Her yayın, onay ve bağlantı değişikliği değiştirilemez bir denetim kaydına yazılır.
- Token'lar şifreli saklanır ve arayüzde, logda ya da dışa aktarımda asla gösterilmez.

**17. Ölçeklenme: yüzlerce hesap ve çok kiracı**
- Listeler sanal kaydırma kullanır. Sunucu tarafında sayfalama, filtreleme ve arama yapılır.
- Plan limitleri kiracı başına "hesap", "kullanıcı" ve "çalışma alanı" sayısı olarak tutulur. Fiyatlandırmanın koltuk başı mı hesap başı mı olacağı ileride iş kararı olarak verilir. Veri modeli ikisini de desteklemelidir.
- Platform API kotaları kiracı ve hesap başına izlenir. Kota yaklaşınca yayın kuyruğu yavaşlar ve panoda uyarı çıkar.
- WhatsApp Business ileride gelen kutusu kanalı olarak eklenebilecek şekilde tasarlanmalı. Gelen kutusu veri modeli ağdan bağımsız bir "konuşma ve mesaj" yapısı kullanmalı. Rakiplerden yalnız ikisi WhatsApp'ı destekliyor ve bu bir fark yaratma alanı.

### 4.3 Kaçınılacaklar

1. **"Marka/set başına ağ başına tek profil" modeli.** 60 il hesabını 60 markaya bölmek analizi, gelen kutusunu ve yetkiyi parçalar.
2. **Kullanıcıya özel, paylaşılamayan hesap grupları.** Ekip aynı dili konuşamaz hâle gelir.
3. **Onay süresi dolunca otomatik yayın.** Haber kurumunda yanlış içeriğin yayına çıkması, gecikmeden çok daha pahalıdır.
4. **Gelen kutusu erişimini üye bazında kısıtlayamamak.** İl temsilcileri yalnız kendi illerini görmeli.
5. **Kritik özellikleri (onay, atama, sağlık uyarıları) en pahalı katmana kilitlemek.** SaaS planlarında güvenlik ve doğruluk özellikleri temel pakette olmalı. Hacim ve gelişmiş analiz üst pakete konabilir.
6. **Bağlantı kopukluğunu yalnız e-postayla bildirmek.** Uygulama içinde sürekli görünür olmalı ve yayın seçicisini etkilemeli.
7. **Grafik ağırlıklı, eylem önermeyen bir ana sayfa.** Operasyon ekibine "şimdi ne yapmalıyım" sorusunun cevabı gösterilmeli.
8. **Rakip marka dili ve görünümü.** Ürün içi hayvan, karakter ya da yapı adları, benzer renk düzenleri ve ikonografi kullanılmamalı. NaHaber'in kendi Türkçe terminolojisi kullanılmalı.
9. **Platformun desteklemediği eylemi destekliyormuş gibi göstermek** (örneğin DM silme ya da her ağda ilk yorum). Desteklenmeyen alan gizlenmeli ve nedeni açıklanmalı.
10. **Tarayıcının kendi onay pencerelerine dayanmak.** Kritik onaylar uygulama içi, okunabilir bir özet adımıyla yapılmalı.

### 4.4 Önceliklendirme önerisi (kısaca)

| Öncelik | Konu | Neden |
|---|---|---|
| P0 | Hesap ağacı ve etiketler, ortak hesap seçici, bağlantı sağlığı tablosu | 65 hesabı yönetebilmenin önkoşulu |
| P0 | Composer değişkenleri, ağ limiti doğrulama, toplu yayın özet adımı | Yanlış ya da hatalı toplu yayını önler |
| P1 | Kurala bağlı onay akışı, denetim kaydı | Haber doğruluğu ve sorumluluk |
| P1 | İl bazlı atamalı gelen kutusu ve kural motoru | Yorum hacmi il sayısıyla büyüyor |
| P2 | İl ve hesap ızgara takvimi, hiyerarşik analiz | Planlama ve performans görünürlüğü |
| P2 | Kiracı ve çalışma alanı yalıtımı, plan limitleri, kota izleme | SaaS'a geçiş |
| P3 | WhatsApp Business gelen kutusu kanalı | Fark yaratma, ileride |

---

## 5. Erişilemeyenler

Aşağıdakiler oturum ya da ücretli plan gerektiriyor ya da resmî ve herkese açık bir belgede anlatılmıyor. Bu belgede bunlar hakkında tahmin yürütülmedi.

| Ürün | Erişilemeyen konu |
|---|---|
| Hootsuite | Güncel sol menünün tam listesi; ana sayfa düzeni; Planner ekranı ayrıntısı; hesap detay ekranı; çok sayıda hesap için klasör ya da grup yapısı; Composer önizleme sekmeleri |
| Buffer | Ana pano; ağ bazlı bağlantı adımları (destek sayfası 429); Community'de DM desteği; uygulama menüsü; kanal grubu ekranı |
| Metricool | Ana pano; hesap detay ekranı; marka listesini gruplama ya da etiketleme; onay için kullanıcı sayısı sınırları |
| Sprout Social | Ana pano; grup ve profil yönetimi makalesinin tam metni (403); Composer'daki yapay zekâ; menü sırası; yorum gizleme ve silme kapsamı |
| SocialPilot | Ana pano; takvim ekranı; gelen kutusu oluşturma makalesinin tam metni (404); yorum yönetimi ayrıntısı; menü yapısı; önizleme |
| Agorapulse | Ana pano; hesap detay ekranı; uygulama menüsü |
| Later | Ana pano; analiz ekranı; menü yapısı; X desteği (fiyat sayfasında anılmıyor); yorum yönetimi ayrıntısı |
| Publer | Fiyat ve plan sayfaları (yönlendirme döngüsü); ana pano; takvim; birleşik gelen kutusu ve DM; analiz; menü yapısı; önizleme |

Ek not: Bazı bilgiler resmî yardım sayfalarının arama motoru özetlerinden alındı ve bölüm 1.2'de **(arama özeti)** diye işaretlendi. Uygulamaya geçmeden önce kritik olanlar (özellikle onay akışlarının hangi planlarda olduğu ve gelen kutusunun ağ kapsamı) resmî sayfalardan bir kez daha doğrulanmalıdır.
