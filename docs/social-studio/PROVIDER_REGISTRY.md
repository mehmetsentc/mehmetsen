# Platform kaydı — Faz 03 / 03.1

- `src/lib/social/providers/registry.ts`: 7 platform, 15 yetenek, OAuth yöntemleri. Saf veri; istemci de kullanır.
- `status.ts`: onay ve ortam durumları (kaynak + tarih).
- `health.ts`: bağlantı durumu ve anahtar sağlığı.
- `adapters.ts`: yetenekleri **mevcut** servislere bağlar. Yeni yayın ya da token motoru yoktur.

## Bağlantı yöntemleri

| Platform | Yöntem | Durum | Not |
|---|---|---|---|
| Facebook | Facebook ile giriş | active | Sayfa seçimi girişten sonra yapılır. |
| Instagram | Instagram ile giriş | active | İşletme ya da içerik üretici hesabı gerekir. |
| Instagram | Facebook üzerinden birleşik giriş | planned (Faz 06) | Mevcut hesaplar dönüştürülmez. |
| Threads | Threads ile giriş | active |  |
| WhatsApp Business | WhatsApp Business kaydı | planned (Faz 08) |  |
| TikTok | TikTok ile giriş | active |  |
| X | X ile giriş | planned (Faz 10) |  |
| YouTube | Google ile giriş | active | Kanal Google hesap seçicisinde seçilir. |

Instagram'ın iki yöntemi ayrı kayıttır. Birleşik giriş Faz 06'da eklenince mevcut 60 hesap dönüştürülmez.

## Yetenek matrisi (müşteri paneli açısından)

| Yetenek | Facebook | Instagram | Threads | WhatsApp Business | TikTok | X | YouTube |
|---|---|---|---|---|---|---|---|
| Resmî giriş başlatma | Var | Var | Var | Planlı | Var | Planlı | Var |
| Giriş dönüşü | Var | Var | Var | Planlı | Var | Planlı | Var |
| Hesapları bulma | Var | Var | Var | Planlı | Var | Planlı | Var |
| Hesap seçimi | Var | Sınırlı | Sınırlı | Planlı | Sınırlı | Planlı | Sınırlı |
| Erişim anahtarı alma | Var | Var | Var | Planlı | Var | Planlı | Var |
| Anahtar yenileme | Yok | Var | Var | Planlı | Var | Planlı | Var |
| Anahtar sağlığı | Var | Var | Var | Planlı | Var | Planlı | Var |
| Verilen izinler | Var | Var | Var | Planlı | Var | Planlı | Var |
| Hesap yetenekleri | Var | Var | Var | Planlı | Var | Planlı | Var |
| Bağlantı kaldırma | Var | Var | Var | Planlı | Var | Planlı | Var |
| Yayın | Var | Var | Var | Yok | Sınırlı | Planlı | Sınırlı |
| Analiz | Sınırlı | Sınırlı | Sınırlı | Planlı | Planlı | Planlı | Sınırlı |
| Gelen kutusu | Sınırlı | Sınırlı | Sınırlı | Planlı | Yok | Planlı | Sınırlı |
| Etkileşim | Sınırlı | Sınırlı | Sınırlı | Planlı | Yok | Planlı | Sınırlı |
| Yayın doğrulama | Var | Var | Var | Planlı | Var | Planlı | Var |

"Sınırlı" ve "Planlı" gerekçeleri kayıttaki `note` alanındadır ve arayüzde görünür.

## Yeni platform eklemek

1. `registry.ts` kaydı (varsayılan: `planned`).
2. Servis yazıldığında `adapters.ts` bağlantısı.
3. `status.ts` alanları, kaynak ve tarihle.
4. `studio.test.ts` kayıt tutarlılığı testi eksik alanı yakalar.

## Müşteri yayını (Faz 03.1)

Yukarıdaki matriste "Yayın: Var / Sınırlı" kurumsal motoru da kapsar. Müşterinin gönderebildiği türleri `customerPublish` alanı belirler; denetim, arayüz ve adaptör aynı alanı okur.

| Platform | Türler | Görsel | Metin sınırı |
|---|---|---|---|
| Facebook | metin, bağlantı, görsel | JPEG, PNG ≤ 8 MB | 63.206 |
| Instagram | görsel, Reels | JPEG ≤ 8 MB | 2.200 |
| Threads | metin, bağlantı, görsel | JPEG, PNG ≤ 8 MB | 500 (emoji bayt sayılır) |
| TikTok | varsayılan yok; `SOCIAL_TIKTOK_CUSTOMER_PUBLISHING` açıksa yalnız video (`customerPublishGated`) | — | 2.200 |
| WhatsApp, X, YouTube | yok (`customerPublishNote` nedeni söyler) | — | — |
