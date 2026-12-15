# Anahtar değiştirme planı — Faz 03.1

**Ertelendi:** proje sahibi 15 Ara 2026'da S-02 ve S-03 için şu anda işlem istemedi. Risk açık kalır.

**Hiçbir anahtar değiştirilmedi.** İki işlem de proje sahibinin onayını ve kendi oturumunu gerektirir. Yeni değerler sohbete, belgeye ya da depoya yazılmaz.

## S-03 — Mobil imza deposu parolası

| Konu | Durum |
|---|---|
| Sağlayıcı / hizmet | Yerel Java anahtar deposu / Android sürüm imzası |
| Etki alanı | Yalnız yeni Android sürümü imzalama. Site ve sosyal hesaplar etkilenmez |
| Neden | Parola açıkta. Depo dosyası başka yoldan ele geçerse sahte güncelleme imzalanabilir |
| Bağımlılar | Yerel Android derlemesi |

1. İmza deposunun ve yerel imza ayar dosyasının depo dışına yedeğini alın.
2. `keytool -storepasswd` ve `keytool -keypasswd` ile iki parolayı değiştirin (araç parolayı gizli sorar).
3. Yeni parolayı yalnız yerel, izlenmeyen `android/keystore.properties` dosyasına yazın (örnek: `keystore.properties.example`).
4. Doğrulama: `keytool -list` yeni parolayla açılmalı, eskisiyle açılmamalı; deneme sürümü imzalanmalı.
5. Play Console → Uygulama imzalama durumunu not edin. "Play App Signing" açıksa yükleme anahtarı da ücretsiz sıfırlanabilir.

Geri dönüş: yedek depo. Eski parola yeniden kullanılmaz. İmza anahtarının kendisi değişmediği için kullanıcı güncellemeleri etkilenmez.

## S-02 — Mobil dağıtım özel anahtarı

| Konu | Durum |
|---|---|
| Sağlayıcı / hizmet | Apple Developer / iOS dağıtımı |
| Etki alanı | Bu anahtara bağlı sertifika hâlâ etkinse yalnız o sertifika |
| Bağımlılar | Yayındaki paket farklı bir sertifika kullanıyor |

1. Apple Developer → Certificates: bu anahtara ait sertifika var mı, bakın (seri numarası proje sahibindeki listede).
2. Yoksa işlem bitti. Varsa ve yayındaki sertifika değilse **Revoke**.
3. Doğrulama: yayındaki sertifika listede etkin kalmalı. Mağazadaki uygulama sertifika iptalinden etkilenmez; yalnız yeni yükleme yeni sertifika ister.

Geri dönüş: iptal geri alınamaz; gerekirse yeni sertifika oluşturulur.

## S-06 — Firebase istemci anahtarları (sertleştirme, acil değil)

Google Cloud → Credentials: Android anahtarına paket adı + imza özeti, web anahtarına alan adı kısıtı. Yanlış kısıt girişi bozar; önce tek anahtarda denenmeli.

## Dokunulmayacaklar

Token şifreleme anahtarı, cron sırrı, webhook doğrulama değeri ve TikTok anahtarları sızmadı ya da daha önce yenilendi. 65 hesabın yeniden yetkilendirilmesi gerekmez.

## Faz 04B — doğrulama (15 Ara 2026)

Hiçbir anahtar değiştirilmedi; erteleme kararı geçerli. Türleri ve bugünkü durumları salt okunur denetlendi; sonuçlar depo herkese açık olduğu için yalnız proje sahibine iletildi.

- **S-03:** Google Play'de uygulama imzalama anahtarını **Google** tutuyor; yükleme anahtarı ayrı. Yerel depo parolasını değiştirmek imza anahtarını değiştirmez ve kullanıcı güncellemelerini bozmaz. Yükleme anahtarı gerekirse Play üzerinden ayrıca sıfırlanır.
- **S-02:** Apple portalı yeniden giriş istedi; sertifikanın portaldaki durumu NOT TESTED.
- CI mobil derleme yapmıyor; iki işlem de CI'ı etkilemez.
