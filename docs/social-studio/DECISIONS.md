# Kararlar

Her karar: tarih, bağlam, karar, durum (Önerildi / Kabul / Reddedildi).

## D-001 — Mevcut sistem genişletilecek, yeniden yazılmayacak (14 Ara 2026, Kabul — master talimat)
Yeni hesap modeli (`socialAccounts` + şifreli `socialAccountSecrets` + `socialPublishRecords` defteri + `smmQueue`) temel alınır. Eski Onyeditivi yolu yeni modele taşınarak emekliye ayrılır; üçüncü bir sistem kurulmaz.

## D-002 — Kuyruk için şimdilik Firestore defteri korunur (14 Ara 2026, Önerildi)
Mevcut idempotency (deterministik iş kimliği + transaksiyonel claim + "uncertain asla otomatik tekrar") sağlam. Redis/BullMQ yalnız Faz 17'de ölçüm gerekirse ve maliyet onayıyla eklenir.

## D-003 — Platform kimlikleri string kalır (14 Ara 2026, Kabul — mevcut kod zaten uyumlu)
`accounts/types.ts` regex doğrulaması korunur; yeni kod `Number()` dönüşümü yapmaz, test ile korunur.

## D-004 — Faz sıralaması (14 Ara 2026, Kısmen kabul — kullanıcı Faz 00.1'i onayladı; Faz 04'ün öne alınması henüz karara bağlanmadı)
- Graph API v21.0'ın ~21 Oca 2027 sona ermesi nedeniyle küçük bir "Faz 00.1 Kritik bakım" önerilir.
- Meta App Review / Tech Provider süreci uzun olduğu için Faz 04 hazırlığının Faz 02'den önce yapılması önerilir.
- Diğer sıralama aynı kalır.

## D-005 — "Hesap Merkezi" adı (14 Ara 2026, Önerildi)
`/admin/hesap-merkezi` site içi NaHaber hesaplarını yönetiyor; Social Studio'daki "Account Center" ile karışmaması için Faz 01'de yeniden adlandırma ("Site Hesapları" vb.) önerilir. Rota korunur (geri uyumluluk).

## D-006 — Kanıt dosyaları (14 Ara 2026, Kabul)
Ekran görüntüleri `docs/social-studio/evidence/phase-NN/` altında; kişisel mesaj, token, e-posta içeren görüntü depoya eklenmez.

## D-007 — Graph API hedef sürümü v25.0 (14 Ara 2026, Uygulandı — lokal)
Resmî sürüm tablosu: v21.0 → 21 Oca 2027 sona erer; v25.0 → 29 Tem 2028; en güncel v27.0 (bitiş TBD). Belgelenmiş bitiş tarihi olan en uzun ömürlü sürüm seçildi; v26/v27 değişikliklerinin "tüm sürümler" kısmı zaten v25'e de uygulanıyor. Kodun çağırdığı uçlar için v22–v27 arasında kırıcı değişiklik bulunmadı. Sonraki yükseltme v25 bitişinden en az 3 ay önce planlanmalı.

## D-008 — Cron sırrı yalnız HTTP başlığında (14 Ara 2026, Uygulandı — lokal)
`isNewsroomAuthorized` sorgu parametresini kabul etmez; Coolify'daki 9 görev başlık kullandığı için kırılma yok. Kendi `?secret=` kontrolü olan `football-sync`, `on-this-day` rotaları dış çağıran ihtimali nedeniyle bu fazda değiştirilmedi.

## D-010 — Meta uyum callback'leri tek dinamik rota (14 Ara 2026, Kabul — Faz 04A)
`/api/social/compliance/{facebook|instagram|threads}/{deauthorize|data-deletion}`; ürün başına ayrı app secret; eşleme yalnız platform + OAuth yöntemi + aynı app-scoped kimlik; legacy hiç eşleşmez.

## D-011 — Talep kaydı ile gerçek silme ayrı (14 Ara 2026, Kabul — Faz 04A)
Callback token + profil verisini hemen siler ve bağlantıyı kapatır; kalan kayıtların silinmesi Faz 02 izolasyonu ve saklama politikası onayından sonra. Durum sayfası `completed` göstermez.

## D-012 — FB Login for Business: user token configuration + bayrak (14 Ara 2026, Kabul — Faz 04A)
Mevcut kodla uyumlu User access token configuration; `SOCIAL_FB_LOGIN_USE_CONFIG=1` olmadan klasik scope. System-user configuration Faz 05'te değerlendirilir.

## D-013 — Instagram Login korunur, Unified Login ayrı yöntem olarak eklenir (14 Ara 2026, Önerildi — Faz 06)
Resmî belgede Instagram Login için kapanış tarihi yok; mevcut 60 bağlantıya dokunulmaz.


## D-014 — Belgelenmemiş uyum callback'leri yalnız kayıt modunda (14 Ara 2026, Kabul — Faz 04A.1)
Varsayılan olarak yalnız `facebook:data-deletion` veri değiştirir. Diğerleri kaydedilir, eşlenir, `pending_review` döner; kanıtla `SOCIAL_COMPLIANCE_ENFORCE` açılır.

## D-015 — Uyum idempotency'si istek başına (14 Ara 2026, Kabul — Faz 04A.1)
Anahtar `issued_at` içerir; aynı kullanıcının sonraki talebi yutulmaz. Yarım kalan işlem tekrar teslimde sürdürülür.

## D-016 — Webhook verify token değerini asistan girmez (14 Ara 2026, Kabul — Faz 04A.1)
Değer bir sır; araç güvenlik kuralı asistanın form alanına token girmesini yasaklıyor. Proje sahibi üretip Coolify'a (ve isteğe bağlı Meta formuna) girer; asistan ekranı hazırlar ve sonucu doğrular.

## D-020 — Workspace mevcut sahipliğin üstüne katman olarak eklenir (15 Ara 2026, Kabul — Faz 02 direktifi)
`ownership` kaynak olmaya devam eder. NaHaber, yayıncı ve kişisel alanlar türetilir; yalnız müşteri alanları kayıtlıdır. Merkez yöneticinin müşteri verisinde örtük yetkisi yoktur.

## D-021 — Eksik workspaceId NaHaber sayılmaz; marka kanıtı ek koşul (15 Ara 2026, Kabul)
Sınıflandırma yalnız `central` bayrağı ya da 81 il kanıtıyla yapılır. Adında marka olmayan kurumsal hesap sahip teyidi ister. Belirsiz kayıt karantinaya alınır.

## D-022 — Uyum callback'i birebir eşleşen hesabı her durumda işler (15 Ara 2026, Kabul)
Platform kullanıcısı izni geri aldığında o bağlantının tokenı zaten geçersizdir ve Meta işlenmesini ister. İzolasyonu uygulamaya özel kullanıcı ID'siyle birebir eşleşme sağlar. Alanı belirsiz hesap yine iptal edilir, ayrıca inceleme listesine yazılır. Gerçek veri silme kapısı (`SOCIAL_COMPLIANCE_ENFORCE`) değişmedi; IG ve Threads yıkıcı moda alınmadı.

## D-023 — Davet bağlantısı e-postasız, tek kullanımlık (15 Ara 2026, Kabul)
Gerçek müşterilere e-posta gönderilmez. Bağlantı bir kez gösterilir; token URL'nin `#` kısmında taşınır, sunucuda yalnız hash'i tutulur.

## D-024 — Yedekleme paketi ve 6 hesabın sahipliği (15 Ara 2026, Kabul)
Proje sahibi iki bekleyen kararı onayladı. (1) Firestore PITR, günlük (7 gün) ve haftalık (8 hafta) yedek açıldı. (2) Adında NaHaber markası olmayan 6 kurumsal hesap (Radyo Pegai Biga, TELEVOLE, Astroloji Tivi, Onyedi Tivi Threads, MAGAZİN TİVİ TikTok, "Haber | Türkiye'nin Gündemi" TikTok) NaHaber'e aittir; Apply sırasında `--owner-confirmed` ile verilir. Migration Apply bu onayın kapsamında değildir.

## D-025 — Ek maliyet yok; yedekleme geri alındı (15 Ara 2026, Kabul)
Proje sahibi ek maliyet istemiyor. D-024'ün (1). maddesi geçersizdir: PITR ve yedek zamanlamaları kapatıldı, ücretli geri yükleme provası yapılmayacak. Sonuç: workspace migration Apply bekler (doğrulanmış yedek şartı). Çalışma alanı `ownership`'ten türetildiği için mevcut sistem Apply olmadan çalışır.

## D-026 — Müşteri paneli ayrı kabuk, ortak servis (15 Ara 2026, Kabul — Faz 03 direktifi)
`/social-studio` CMS'ten bağımsızdır; `/api/admin` korumaları gevşetilmez. Sağlayıcı, OAuth ve hesap servisleri ortaktır. Müşteriye CMS rolü verilmez.

## D-027 — Gerçek yayın müşteri paneline bağlanmadı (15 Ara 2026, Kabul)
Test alanında yalnız deneme yapılır ve bu açıkça yazılır. Gerçek yayın mevcut motora Faz 11'de bağlanır; ikinci motor yazılmaz.

## D-028 — Varsayılan sıralama belge kimliği (15 Ara 2026, Kabul)
Bileşik dizin ve yazma maliyeti eklemez. En yeni sıralaması dizin yayınlanana kadar açık hata verir; sessiz tam tarama yapılmaz.

## D-029 — Göç yalnız manifestle (15 Ara 2026, Kabul)
Apply ve rollback manifest olmadan çalışmaz. Manifest yedek değildir; yedek şartının yerine geçip geçmeyeceğine proje sahibi karar verir.

## D-030 — PKCE yalnız desteği kanıtlı platformda (15 Ara 2026, Kabul)
Google'da açıldı. Meta ve TikTok'ta resmî destek doğrulanmadan gönderilmez.

## D-031 — CI dosyaları kök dizinde değil (15 Ara 2026, Kabul)
Kökte Dockerfile bulunması Coolify'ın yapı türünü etkileyebilir. Hat yalnız `ci/**` dalında ya da elle çalışır.

## D-032 — Müşteri yayını mevcut motora bağlandı, bayrakla kapalı (15 Ara 2026, Kabul — Faz 03.1 direktifi)
D-027'nin yerine geçer. Aynı kuyruk ve defter; müşteri işleri ayrı zaman alanlarıyla kurumsal sorgulardan ayrılır. Yeni bayrak: `SOCIAL_WORKSPACE_PUBLISHING`.

## D-033 — "Yayınlandı" yalnız geri okumayla (15 Ara 2026, Kabul)
Platformun başarılı yanıtı yetmez; gönderi geri okunamazsa sonuç belirsizdir ve yeniden gönderilmez.

## D-034 — Onay içerik özetine bağlı, kendi içeriğini onaylama yok (15 Ara 2026, Kabul)
Onay zorunluyken son düzenleyen onaylayamaz. Tek kişilik alanlar kilitlenmesin diye alan sahibi istisnadır.

## D-035 — İmaj yalnız özel kayıt deposuna (15 Ara 2026, Kabul)
Derleme çıktısı kaynak kod ve derlemeye özel anahtar içerir. Depo herkese açıkken gönderim iş akışı çalışmaz.

## D-036 — Depo belgelerinde sızıntının yeri yazılmaz (15 Ara 2026, Kabul)
Depo herkese açık; dosya adı ve commit yalnız proje sahibine verilir.

## D-037 — İnceleyici erişimi ayrı kapıyla (15 Ara 2026, Kabul — Faz 04B direktifi)
Genel müşteri bayrakları açılmadan, yalnız listelenen kullanıcı ve test hesapları için. İki anahtar birlikte gerekir; kapı yalnız daraltır.

## D-038 — Eski uçlar çalışma alanı rolü taşımaz (15 Ara 2026, Kabul)
Alan hesapları yalnız yeni yayın geçidinden kullanılır; onay ve sınır başka yoldan atlanamaz.

## D-039 — Yeni kişisel Meta bağlantısı kayıt açılana kadar kapalı (15 Ara 2026, Kabul)
Public OAuth kapalı kuralının sunucu tarafı. Yeniden bağlama ve personel etkilenmez.

## D-040 — Firestore kuralları inceleyici için yayınlanmaz (15 Ara 2026, Kabul)
Canlı kurallar listelenmeyen koleksiyonu zaten reddediyor. Kural yayını ayrı ve acil olmayan bir iştir.
