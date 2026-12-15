# Tenant güvenlik matrisi — Faz 02

Her satır: tehdit → kontrol → kanıt (test). Testler: `src/lib/social/workspace/{crossTenant,legacyAndRbac,migration,routes}.test.ts`.

| # | Tehdit | Kontrol | Test |
|---|---|---|---|
| 1 | A, B hesabını okur | `canViewAccount` rol izni; `authorizeCore` üyelik | T01 |
| 2 | A, B hesabını günceller / B adına bağlar | `canManageAccount`, `ownershipFor` üyelik kontrolü | T02 |
| 3 | A, B hesabıyla yayın yapar | `canPublishToAccount`; planlı işte yeniden doğrulama | T03, T09 |
| 4 | A, B tokenını kullanır | Token yalnız hedef yetkisinden sonra çözülür; işçide alan eşleşmesi | T04, T21 |
| 5 | B'nin DM'leri sızar | Üyelik + `dropCustomerWorkspaceRows`; merkez yöneticiye örtük erişim yok | T05 |
| 6 | B'nin yorumları sızar | Aynı | T06 |
| 7 | B'nin analizleri sızar | `analytics:view` + üyelik | T07 |
| 8 | B'nin medyası alınır | Anahtar alana bağlı (`workspaces/{ws}/media/…`), katı regex, `..`/`%2e`/`%2f` reddi, 5 dk imzalı URL | T08 |
| 9 | B'nin otomasyonu değiştirilir | `ruleScopeProblem` + `automation:manage` | T10 |
| 10 | B'nin üyeleri yönetilir | Üye kaydı alana bağlı ID ile okunur; başka alanın üyesi 404 | T11 |
| 11 | Viewer yayın yapar | Rol matrisi | T12 |
| 12 | Yetki yükseltme | `canGrantRole`, `canActOnMember`, kendi rolünü değiştirememe | T13 |
| 13 | Pasif ya da kaldırılmış üye erişir | `isMembershipActive`; rol çözümünde süzülür | T14 |
| 14 | Süresi dolmuş, kullanılmış ya da başka e-postalı davet | Transaction içinde tek kullanım + süre + doğrulanmış e-posta eşleşmesi | T15, T16 |
| 15 | Sahte workspaceId | Biçim kontrolü + üyelik; NaHaber kimliği müşteriye açık değil | T17 |
| 16 | Başka alanın kayıt ID'si (IDOR/BOLA) | Kayıt alanı kontrolü (davet, marka, hesap bağlama) | T18 |
| 17 | Alan değişiminde önbellek sızıntısı | Sekme bazlı seçim, alan + nesil anahtarlı önbellek, geç yanıt atılır | T19 |
| 18 | Reviewer kurumsal hesapları görür | Reviewer yalnız kendi alanında; CMS rolü yok; süre sınırlı | T20 |
| 19 | Webhook yanlış alana yazılır | Yük ID'si = yüklenen hesap; alan çözülemezse yazılmaz, incelemeye gider | T22 |
| 20 | Veri silme ilgisiz hesabı etkiler | Uygulamaya özel kullanıcı ID'siyle birebir eşleşme; alan kaydı | T23 |
| 21 | AI kiracı sınırını aşar | Alan politikası (varsayılan kapalı, DPA + sağlayıcı kesişimi) | T24 |
| 22 | Bayrak kapalıyken yeni uçlar açık kalır | Önce oturum (401), sonra bayrak (404) | routes.test |
| 23 | CSRF / başka kaynaktan değişiklik | Mutasyonlarda aynı kaynak kontrolü | routes.test |
| 24 | Davet tokenı loglara ya da listeye sızar | Token URL'nin `#` kısmında; doc ID hash; liste tokensız; `no-store`, `no-referrer` | T16, routes.test |
| 25 | Firestore istemci SDK ile doğrudan okuma | Yeni koleksiyonlar kurallarda `if false` | Emülatör, gerçek istemci SDK: 19/19 ([rapor](FIRESTORE_EMULATOR_TEST_REPORT.md)) |

## Faz 03 ekleri

| # | Tehdit | Kontrol | Test |
|---|---|---|---|
| 26 | CMS rolüyle müşteri alanına giriş | Yalnız açık üyelik | studio.test (29 uç), E2E 2–3 |
| 27 | İmleçle başka alana geçiş | İmleç yalnız konum taşır; alan süzgeci her istekte sunucudan | studio.test |
| 28 | Marka kimliğiyle başka alanın hesapları | Marka alanı doğrulanır, 404 | studio.test, E2E 15 |
| 29 | A'nın medyasını B'nin içeriğine ekleme | Kimlikler kayıttan doğrulanır | studio.test, E2E 15 |
| 30 | Sahte dosya türü | İçerik imzası denetlenir, uzantıya bakılmaz | studio.test, E2E 13 |
| 31 | Üyelik kaldırıldıktan sonra açık sekme | Sonraki istek 404, panel alan listesini yeniler | E2E 16 |
| 32 | İzleyicinin rolünü yükseltmesi | 403, kayıt değişmez | E2E 12 |
| 33 | İnceleyici süresi dolunca erişim | Üyelik süresi her istekte okunur | E2E 17 |
| 34 | Giriş sonrası dış siteye yönlendirme | `sanitizeReturnPath` ters eğik çizgi ve denetim karakterini reddeder | p3.test |

## Faz 03.1 ekleri

| # | Tehdit | Kontrol | Test |
|---|---|---|---|
| 35 | Başka alanın hesabı ya da medyasıyla yayın | İstekte, iş başında ve yayından hemen önce sahiplik | publish.test S01, S02, S15; E2E yayın 10 |
| 36 | Onayı atlama ya da eski onayı kullanma | Onay içerik özetine bağlı | S04, S05, S16; E2E yayın 3–4 |
| 37 | Yetkisi alınan kişinin bekleyen işi | Çalışma anında üyelik okunur | S06 |
| 38 | Çift gönderi | Deterministik iş kimliği + defterde tek hak | S10, S11; E2E yayın 7 |
| 39 | Müşteri kaydının kurum ekranına karışması | Liste, sayaç ve etkileşim kuyruğu ayrımı | S19 |
| 40 | İmzalı medya adresinin sızması | Yalnız bellekte; 60 dk | S13; E2E yayın 12 |

## Faz 04B ekleri

| # | Tehdit | Kontrol | Test |
|---|---|---|---|
| 41 | İnceleyicinin kurum hesabını görmesi ya da kullanması | Alan sınırı + izin listesi | reviewerGate R01–R14; E2E inceleyici |
| 42 | Listede olmayan hesabın bağlanması | Kayıttan önce ret; anahtar yazılmaz | E2E inceleyici |
| 43 | Süre bitimi ya da kapatma sonrası erişim | Her istekte, önbelleksiz okuma | reviewerGate; E2E inceleyici |
| 44 | Eski uçlardan onaysız yayın | Alan rolü taşınmaz | actorSocial.e2e, crossTenant T20 |
| 45 | Silme talebinin başka hesabı etkilemesi | Kişi kimliği eşleşmesi | compliance #15 |
