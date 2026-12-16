# Yasal Metin Taslakları — Faz 04B

**Yayınlanmadı. Hukuki onay değildir.** Yalnız kodda bulunan davranış yazıldı. Yayın proje sahibinin onayını ister; hukukçu incelemesi önerilir.

## Yayındaki metinlerde düzeltilecekler

| Sayfa | Bugün yazan | Gerçek |
|---|---|---|
| `/sosyal-hesap-veri-silme` | Üç platformun talebinde bağlantı kapatılır, anahtar silinir | Yalnız Facebook veri silme talebinde. Diğerleri kaydedilir ve incelenir |
| `/gizlilik` §7 | Barındırma: Vercel | Hetzner sunucuları, Cloudflare |
| `/gizlilik` §5 | Veriler üçüncü taraflarla paylaşılmaz | Yorum yanıt taslağı istenirse metin maskelenip AI sağlayıcısına gider |
| `/gizlilik` | YouTube, müşteri çalışma alanları, AI yok | Var |
| `/ayarlar/kosullar` | Yalnız haber sitesi | Social Studio hizmeti tanımlı değil |

## Gizlilik politikası eki (TR)

**Sosyal hesap bağlama.** Hesabınızı platformun kendi ekranında, resmî OAuth ile bağlarsınız. Şifrenizi görmeyiz. Hesap kimliği, ad, kullanıcı adı, verdiğiniz izinler, anahtarın geçerlilik süresi ve şifrelenmiş erişim anahtarı saklanır. Anahtar yalnız sunucuda kullanılır.

**Amaç.** Bağlı hesabı göstermek, hazırladığınız içeriği talimatınızla yayınlamak, sonucun platformda göründüğünü doğrulamak ve bağlantının sağlığını denetlemek. Bu verileri satmayız, reklam için kullanmayız.

**Çalışma alanları.** İçerikleriniz, medyanız ve bağlı hesaplarınız yalnız çalışma alanınızın üyelerine görünür.

**Mesaj ve yorumlar.** Yalnız bu özellik etkin ve izin verilmişse işlenir.

**İstatistikler.** NaHaber hesaplarının gönderilerinde görüntülenme, beğeni, yorum ve paylaşım sayıları platformun resmî arayüzünden okunur.

**Yapay zekâ.** Müşteri çalışma alanlarında mesaj ve yorumların yapay zekâya gönderilmesi varsayılan olarak kapalıdır. NaHaber'in kendi hesaplarında editör yanıt taslağı isterse metin, e-posta, telefon ve benzeri bilgiler maskelendikten sonra izinli sağlayıcıya gider.

**Hizmet sağlayıcılar.** Google Firebase (kimlik doğrulama, veritabanı, dosya; veritabanı konumu AB), Hetzner (sunucu), Cloudflare (ağ güvenliği), bağladığınız platformlar. Haber üretiminde kullanılan AI sağlayıcıları ayrıca listelenir: **[proje sahibi listeyi ve sözleşme durumunu doğrulamalı]**.

**Saklama.** Erişim anahtarı bağlantı süresince saklanır, bağlantıyı kaldırınca silinir. Yayın kayıtları yinelenen gönderiyi önlemek ve denetim için saklanır. **[Süreler onaylanmadı; metne yazılmadı]**

**Haklarınız.** KVKK madde 11 ve uygulanıyorsa GDPR kapsamındaki talepler: bilgi@nahaber.com.

## Privacy policy addendum (EN)

**Connecting accounts.** You connect accounts through the platform's own official OAuth screen. We never see your password. We store the account ID, name, username, granted permissions, token expiry and the encrypted access token. The token is used only on our servers.

**Purpose.** To show the connected account, publish the content you prepare on your instruction, confirm that the post is live, and check the health of the connection. We do not sell this data or use it for advertising.

**Workspaces.** Your content, media and connected accounts are visible only to members of your workspace.

**Messages and comments.** Processed only if the feature is enabled and you have granted the permission.

**Artificial intelligence.** In customer workspaces, sending messages or comments to AI providers is off by default.

**Service providers.** Google Firebase (authentication, database, files; the database is located in the EU), Hetzner (servers), Cloudflare (network security) and the platforms you connect.

**Deletion.** Disconnecting an account deletes its token and clears its profile data. Records of published posts are kept to prevent duplicates and for audit. To request deletion of remaining data, write to bilgi@nahaber.com.

## Veri silme sayfası: "Platform üzerinden gelen silme talepleri" (TR)

> Facebook üzerinden gönderdiğiniz veri silme talebinin imzası doğrulanır; o kimlikle bağlanmış hesabın bağlantısı kapatılır ve şifreli erişim anahtarı silinir. Size verilen onay koduyla durumu bu sayfada görebilirsiniz. Instagram ve Threads tarafından iletilen talepler kaydedilir ve elle incelenir. Yalnız uygulama erişimini kaldırmak veri silme talebi sayılmaz; verilerinizin silinmesi için bize yazın. Kalan kayıtlar incelenip işlem bitmeden "tamamlandı" gösterilmez.

## Kullanım koşulları: Social Studio bölümü (TR)

> Social Studio, yetkili olduğunuz sosyal medya hesaplarını bağlayıp içerik hazırlamanızı ve yayınlamanızı sağlar. Yalnız yönetme yetkiniz olan hesapları bağlayabilir, yalnız hakkına sahip olduğunuz içerikleri yayınlayabilirsiniz. Platformların kendi koşulları da geçerlidir. Platform kaynaklı kesinti ya da ret durumunda sonuç size gösterilir. Bağlantıyı istediğiniz zaman kaldırabilirsiniz.

Yazılmayanlar: imzalanmamış veri işleme sözleşmesi, atanmamış veri koruma görevlisi, otomatik silme süresi.

## Faz 04B.3 — canlı metinle yeniden karşılaştırma (16 Ara 2026)

Yayınlanmadı. Yukarıdaki farklar sürüyor. Ek bulgular:

| Sayfa | Yazan | Gerçek / öneri |
|---|---|---|
| `/ayarlar/kosullar` | Platform "kişisel ve ticari olmayan amaçlarla" kullanılır | İşletme müşterisiyle çelişir. Öneri: "Social Studio, ticari kullanım dahil, çalışma alanı üyelerine açıktır" istisnası |
| `/ayarlar/kosullar` | "Bir kişi yalnızca bir hesap açabilir" | Ekip ve test hesaplarıyla çelişebilir; Social Studio bölümünde istisna |
| `/gizlilik` §5 | Veriler yalnız "seçtiğiniz haberleri" yayınlamak için | Müşteri kendi metnini, bağlantısını ve görselini de yayınlıyor |
| `/sosyal-hesap-veri-silme` | Instagram ve Threads talebinde de bağlantı kapatılır | Yalnız Facebook silme talebinde. Adresler panele yazıldığı için düzeltme artık daha acil |
| Üç sayfa | Yalnız Türkçe | İnceleyici için İngilizce özet önerilir |
