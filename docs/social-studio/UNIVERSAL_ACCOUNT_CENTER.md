# Evrensel Hesap Merkezi — Faz 03

İki yüz, tek servis katmanı:

| Yüz | Adres | Kim | Durum |
|---|---|---|---|
| Kurumsal | `/admin/social/accounts` | NaHaber hesap yöneticisi (CMS rolü) | Değişmedi, canlıda |
| Müşteri | `/social-studio/accounts` | Çalışma alanı üyesi (CMS rolü gerekmez) | Bayrak arkasında, canlıda 404 |

Site içi takip ve profil özellikleri (`/profil`, takipçi grafiği) bu merkezle ilgisizdir; burada yalnız dış platform hesapları vardır.

## İşlevler

| İşlev | Yer | Not |
|---|---|---|
| Liste, arama, platform / durum / marka süzgeci | `accounts` GET | İmleçli, en çok 100 ([ACCOUNT_PAGINATION.md](ACCOUNT_PAGINATION.md)) |
| Tablo ve kart görünümü | `AccountCenter.tsx` | — |
| Sayaçlar | `accounts/summary` | `count()` toplamı, alan başına 60 sn önbellek |
| Bağlama | `accounts/connect` | Resmî OAuth; alan sunucuda doğrulanır |
| Facebook sayfa keşfi ve seçimi | `facebook-pages` | 10 dk oturum, kullanıcı + alan + çerez bağlı |
| Ayrıntı: bağlantı, anahtar sağlığı, izinler, yetenekler | `accounts/[id]` GET | Beyaz listeli görünüm (`studio/view.ts`) |
| Bağlantı kontrolü | `accounts/[id]/check` | Tek salt okunur platform çağrısı |
| Yeniden yetkilendirme | `accounts/connect` + `reconnectAccountId` | Yalnız aynı alanın hesabı |
| Bağlantı kesme | `accounts/[id]` DELETE | İki adımlı onay; mevcut kesme servisi |

## Hesap taşınmaz

Başka sahibi olan bir hesap bağlanmak istenirse `owned_elsewhere` döner. Kayıt ve anahtar değişmez, mesaj sahibin kim olduğunu söylemez. Tarayıcıda doğrulandı (E2E 8).

## Platform durumu

Her alan ayrıdır. Canlı olmayan bilgi kaynağını ve kontrol tarihini taşır (`providers/status.ts`). Canlıdaki varsayılan (müşteri bağlantısı kapalı):

| Alan | Facebook | Instagram | Threads | WhatsApp Business | TikTok | X | YouTube |
|---|---|---|---|---|---|---|---|
| Ortam | Canlı uygulama | Canlı uygulama | Canlı uygulama | Kullanım durumu eklenmedi | Sandbox | Uygulama yok | Google Cloud projesi yapılandırılmış |
| İstenen izinler | pages_show_list, pages_read_engagement, pages_manage_posts | instagram_business_basic, instagram_business_content_publish | threads_basic, threads_content_publish | Yok | user.info.basic, video.publish | Yok | youtube.upload, youtube.readonly |
| Advanced Access | Yok — yalnız uygulamada rolü olan hesaplar | Yok — yalnız uygulamada rolü olan hesaplar | Yok — yalnız uygulamada rolü olan hesaplar | Yok | Uygulanamaz | Uygulanamaz | Uygulanamaz |
| App Review | Gönderilmedi | Gönderilmedi | Gönderilmedi | Gönderilmedi | Gönderilmedi | Uygulanamaz | Google doğrulama durumu doğrulanmadı |
| Herkese açık bağlantı | Kapalı | Kapalı | Kapalı | Yok | Kapalı | Yok | Kapalı |
| Webhook doğrulaması | Doğrulandı | Doğrulandı | Doğrulanmadı | Kurulmadı | Uç nokta var; canlı olay doğrulanmadı | Kurulmadı | Kullanılmıyor |
| Yayın doğrulaması | Mevcut sayfalarda doğrulandı | Mevcut hesaplarda doğrulandı | Mevcut hesaplarda doğrulandı | Uygulanamaz | Sandbox ile sınırlı | Doğrulanmadı | Mevcut kanalda korunuyor |
| API desteği | Sayfa gönderisi, hikâye | Gönderi, hikâye, Reels | Metin, görsel, video | NaHaber’de henüz yok (Faz 08) | Video | NaHaber’de müşteri bağlantısı yok (Faz 10) | Video yükleme |

"Verilen izinler", "bağlantı durumu" ve "anahtar sağlığı" platform değil hesap bazındadır; hesap ayrıntısında gösterilir.
