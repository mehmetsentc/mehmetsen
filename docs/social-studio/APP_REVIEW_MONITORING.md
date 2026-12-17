# App Review sonrası izleme ve güvenlik

Başvuru: 16 Ara 2026, 18:36 (`pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `public_profile`). Başvuru anındaki sürüm: `d1d3a71`. 16 Ara 19:17'de canlıda `b05d59c` var (başka oturumun panel düzeltmesi; inceleyici akışına dokunmuyor).

## 1. Durum kaydı

| Tarih | Meta durumu | Uyarı kutusu |
|---|---|---|
| 16 Ara 2026, 18:48 | Review in progress | Yalnız "başvurunuz alındı" bildirimi; ek bilgi isteği yok |
| 16 Ara 2026, 19:06 | Review in progress ("çoğu 20 gün içinde") | Değişiklik yok; gerekli işlem 0 |
| 18 Ara 2026, 01:00 | Review in progress ("çoğu 20 gün içinde") | Tek bildirim 16 Ara tarihli "başvuru alındı"; gerekli işlem 0; inceleyici hesabında 16 Ara 18:37'den sonra yeni giriş yok |

Bakılacak yer: Meta paneli → Review → Uygulama İncelemesi, ayrıca Alert Inbox ve Required actions. Yalnız okunur; "cancel submission" kullanılmaz.

| Durum | Yapılacak |
|---|---|
| Review in progress | Kayda tarih ekle, başka işlem yok |
| Additional information requested | Meta'nın metnini aynen kaydet, aşağıdaki taslağı uyarla, proje sahibine göster; onaysız gönderme |
| Approved | İzin bazında ekran kanıtı al; genel erişim açılmaz, karar proje sahibinin |
| Rejected | İzin bazında gerekçeyi kaydet, düzeltmeyi öner; yeniden gönderim onay ister |

### Yanıt taslakları (EN; yalnız istenen konu için)

- **Reviewer cannot sign in:** "We have verified the test account. Please sign in at https://www.nahaber.com/giris with the credentials in the submission, then open https://www.nahaber.com/social-studio. No code or second factor is required." Göndermeden önce girişi ve erişim bitişini denetle.
- **Page is not listed:** "The app requests only the three Page permissions. A Page that is available to a person only through a business portfolio may not be listed, because we do not request business_management. Please use a Page on which the test user has a direct role."
- **Permission use is not visible:** "pages_show_list: the Page selection step after login. pages_read_engagement: the Page name in Account Center and reading a published post back to confirm it. pages_manage_posts: creating, editing and deleting a post from the Post Center." İlgili ekran kaydının saniyesi eklenir.

## 2. İnceleyici erişimi (K82)

- **Denetim tarihi: 10 Ocak 2027.** Erişim sonu: 15 Ocak 2027, 18:34. Günlük sınır: 20 gönderi. İzin listesi: yalnız Marmara Nahaber.

Yenileme adımları:

1. Meta durumuna bak. Karar geldiyse yenileme yapma; erişimin kapatılmasını proje sahibine sor.
2. Karar yoksa proje sahibinden yenileme onayı al.
3. Yönetici hesabıyla `/admin/social/workspace` → "Süreyi güncelle" → en çok 30 gün. Üst sınır kodda yükseltilmez.
4. Sayfayı yenile; yeni bitişi, günlük sınırı ve izin listesinin yalnız Marmara Nahaber olduğunu doğrula.
5. `/social-studio` üst bandında yeni bitiş tarihi görünmeli.
6. Bir sonraki denetimi yeni bitişten 5 gün öncesine yaz.

Süresiz erişim, yeni hesap ekleme ve diğer müşterilere açma bu prosedürün dışındadır.

## 3. K80: yarıda kalan yayın

**Neden.** Reels paylaşımı web sunucusunda, istek bittikten sonra sürer. Instagram'ın videoyu işlemesi dakikalar alabilir. Sürüm geçişinde Next.js bu işi beklemeye çalışır, ama sunucu süresi dolunca durdurulur. Platform gönderiyi almışsa kimliği deftere yazılamaz. 16 Aralık'taki kayıt böyle `publishing` kaldı.

**İncelemede bulunan ek eksikler**

- Reels yolu kapsayıcı kimliğini ve yayın çağrısının yapılıp yapılmadığını deftere yazmıyordu; müşteri yolu kapsayıcıyı yazıyordu.
- Paneldeki "yeniden yayımla" düğmesi Reels kayıtlarında çalışmıyordu: kayıt kimliği kuralı `reel` biçimini tanımıyordu.
- Panel ekranının Reels kaydında çökmesini başka bir oturum `b05d59c` ile ayrıca düzeltti; iki değişiklik dalda birleştirildi. O sürümde Reels kimliği hâlâ reddedildiği için panelden yinelenen Reels çıkamaz.
- Sorun tek kayda özgü değil: kilidi dolmuş 11 `publishing` kaydı var (8 Reels, 3 hikâye; hepsi Instagram). Diğer belirsiz kayıtların çoğu Instagram'ın sunucu hatası döndürdüğü Reels denemeleri.

**Hazırlanan çözüm (dalda, canlıda değil)**

| Parça | Davranış |
|---|---|
| Kimlik ve işaret | Kapsayıcı kimliği ve "gönderiliyor" işareti yayın çağrısından önce yazılır; yazılamazsa gönderilmez |
| Güvenli kapanış | Kapatma sinyali gelince yeni yayın çağrısı başlamaz; kayıt "gönderilmedi" olur ve yeniden paylaşılabilir |
| Platformda denetle | Belirsiz video kaydını yalnız okuyarak netleştirir; kanıt yoksa belirsiz bırakır |
| Yineleme koruması | Panelden yeniden gönderimde sunucu önce platformu okur; yayınlanmış, işlenen ya da okunamayan video gönderilmez |

**Sınırlar**

- YouTube kapsam dışı: yükleme ile yayın tek çağrıdır.
- Facebook'ta yayın çağrısı yapılmışsa "yayınlanmadı" kanıtlanamaz; belirsiz kalır.
- Yayın çağrısı tam sırasında sunucu zorla kapatılırsa sonuç yine belirsiz olur, ama artık denetlenebilir.
- Video çizimi sırasında kesilen iş baştan başlar; paylaşım yapılmamış olur.
- Kapatma sinyalinin canlı kapsayıcıda Node sürecine ulaştığı ve bekleme süresi doğrulanmadı.

**Karar (16 Ara 2026):** Proje sahibi yayını Meta kararına kadar erteledi. O güne kadar her sürüm geçişinden önce paylaşımlara ara verilir.

**Canlıya alma riski**

| Risk | Etki | Önlem |
|---|---|---|
| Geçiş anında süren Reels | Bu çözüm henüz canlı olmadığından aynı kesinti bir kez daha yaşanabilir | Paylaşımlara ara verilir, süren iş denetlenir |
| Kurumsal Reels yolu değişiyor | Defter yazılamazsa paylaşım durur | İlk paylaşım izlenir; geri alma tek commit |
| Meta incelemesi | İnceleyicinin Facebook akışı bu kodu kullanmaz; geçişte kısa kesinti olabilir | Yoğun olmayan saat |
| Yasal sayfalar | Geçişten sonra Cloudflare'de 6 saate kadar eski kopya | Bölüm 4 |

## 4. K81: yasal sayfaların güncelliği

16 Ara 18:47 denetimi: dört adres de güncel metni sunuyor (`/gizlilik`, `/aydinlatma-metni`, `/ayarlar/kosullar`, `/sosyal-hesap-veri-silme`).

**Neden.** Cloudflare'deki "Edge cache all public pages 6h for cookieless visitors" kuralı sitenin önbellek başlığını yok sayar. `/sosyal-hesap-veri-silme` "saklama" dediği halde saklanıyor. Kod değişikliği bunu tek başına çözmez.

**Önerilen çözüm (uygulanmadı, onay ister).** Aynı kuralın ifadesinin sonundaki dış parantezden önce eklenir:

```
and not http.request.uri.path in {"/gizlilik" "/aydinlatma-metni" "/ayarlar/kosullar" "/sosyal-hesap-veri-silme"}
```

Yalnız bu dört sayfa her istekte sunucudan gelir; diğer sayfaların önbelleği değişmez, ücret yok. Uygulandıktan sonra dört adres önek ile bir kez temizlenir ve `cf-cache-status` değerinin `HIT` olmadığı doğrulanır. Onay gelene kadar metin değişikliğinden sonra önek ile elle temizlenir.

## 5. Hukuki inceleme listesi (KVKK)

Kod ya da belgeyle kanıtlanamadı; metin değiştirilmedi.

| Yer | İfade | Hukukçuya soru |
|---|---|---|
| Aydınlatma metni, 6 | Aktarım "Kurul kararları ve standart sözleşme maddeleri çerçevesinde" | İmzalı standart sözleşme ve Kurum bildirimi var mı? Yoksa hangi hukuki dayanak yazılmalı? |
| Aydınlatma metni, 6 | Google dışındaki sağlayıcılar için aktarım dayanağı yazmıyor (Hetzner, Railway, Cloudflare) | Her biri için ülke ve dayanak eklenmeli mi? |
| Aydınlatma metni, 7 | Hesap verileri "son aktiviteden itibaren 3 yıl" | Bu süreyi uygulayan otomatik silme kodda bulunmadı. Süre mi değişmeli, silme mi eklenmeli? |
| Aydınlatma metni, 5 | Analitik ve kişiselleştirme çerezleri "açık rızanıza tabidir" | Rıza akışı metinle birebir aynı mı? Bu turda denetlenmedi |
| Cloudflare ülke listesi | Başvuruda beyan edilen işleme ülkeleri | Liste eksiksiz mi? |

## 6. Instagram ve Threads paketi (gönderilmedi)

Ayrı başvurular olarak hazır tutulur; Facebook sonucu ve proje sahibinin kararı beklenir.

| | Instagram | Threads |
|---|---|---|
| İzinler | `instagram_business_basic`, `instagram_business_content_publish` | `threads_basic`, `threads_content_publish` |
| Gerekçe metni (EN/TR) | Hazır: [paket](META_APP_REVIEW_PACK.md) | Hazır: aynı belge |
| Kayıt senaryosu | Hazır: [plan](META_APP_REVIEW_VIDEO_PLAN.md) | Hazır |
| Yasal adresler, veri silme geri çağrısı | Panelde yazılı | Panelde yazılı |
| Müşteri akışıyla gerçek bağlama ve yayın | NOT TESTED | NOT TESTED |
| Ekran kaydı | Yok | Yok |
| Engel | İnceleme alanına bağlanabilecek boşta test hesabı yok | Aynı |
