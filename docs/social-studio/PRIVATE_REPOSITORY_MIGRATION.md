# Depoyu özele alma planı — Faz 03.1

**Uygulanmadı; onay ister.** Öneri: özele alın. Kaynak kodu ve geçmiş bugün herkese açık, lisans yok, fork yok.

## Bağımlılıklar

| Sistem | Etki | Durum |
|---|---|---|
| Coolify (GitHub App) | Deponun özel kalırken okunabilmesi için uygulamanın bu depoya yetkisi olmalı | **DOĞRULANMADI**: GitHub yeniden giriş istedi, atlanmadı |
| Railway (GitHub App) | Aynı | **DOĞRULANMADI** |
| Vercel, Cursor, Claude uygulamaları | Canlıyı sunmuyor; erişim kaybı canlıyı etkilemez | — |
| Webhook, dağıtım anahtarı | Depoda 0; bağlantılar GitHub App ile | Doğrulandı |
| GitHub Actions | Ücretsiz planda kota başlar (aşağıda) | Bağlantılı sır yok |
| Konteyner paketleri | Görünürlükleri depodan ayrıdır; ayrıca özele alınmalı | 6 herkese açık paket |
| Açık PR (4), fork (0), lisans | Etki yok | Doğrulandı |

## Ücretsiz plandaki sınırlar (docs.github.com, 15 Ara 2026)

- Actions: aylık ücretsiz kullanım kotası var; hattın tamamı koşu başına yaklaşık 20 dk. Kota dolunca ödeme yöntemi yoksa iş çalışmaz, ücret oluşmaz.
- Paket ve çıktı deposu 500 MB. İmaj ~499 MB (sıkıştırılmamış): tek sürüm bile sınırı zorlar. Container Registry deposu bugün ücretsiz; değişiklik en az bir ay önce duyurulur.
- GitHub'ın push koruması özel depoda ücretli ürüne bağlı olabilir. Yerel kanca ve CI taraması bu yüzden var.

## Sıra

1. github.com → Settings → Applications: Coolify ve Railway uygulamalarının bu depoya yetkisini doğrulayın.
2. S-02 ve S-03'ü tamamlayın ([plan](SECRET_ROTATION_PLAN.md)). Özele almak sızıntıyı geri almaz.
3. Settings → Danger Zone → Change visibility → Private.
4. Hemen ardından Coolify'da depo okuma denemesi (yayın başlatmadan dal listesini yenileme).
5. Railway'de aynı kontrol. Konteyner paketlerini özele alın.

Geri dönüş: görünürlük tekrar açılabilir. Çalışan site yeniden derlenene kadar etkilenmez.

## Faz 04B güncellemesi (15 Ara 2026)

**Coolify ve Railway erişimi artık kanıtlı (K65 kapandı):**

| Sistem | Kanıt |
|---|---|
| Coolify | GitHub uygulaması hesapta kurulu ve bu depoda dağıtım kaydı oluşturuyor (15 Ara: 7); bunu yalnız depoya yetkili uygulama yapabilir |
| Railway | GitHub uygulaması kurulu; iki servis de canlı dala itilen commit'le kendiliğinden derlendi |

Sınır: uygulamaların "tüm depolar / seçili depolar" ayarı görülmedi; GitHub yeniden giriş istiyor. Özel depoda okuma ancak geçişten sonra kesin doğrulanır.

**Maliyet (GitHub belgeleri, 15 Ara 2026):** ücretsiz planda özel depo için aylık 12 $ değerinde Actions kullanımı (2 çekirdekli Linux'ta dakikası 0,006 $; yaklaşık 2.000 dk). Hat koşu başına ~20 dk: ayda ~100 koşu. Çıktı deposu 500 MB. Ödeme yöntemi yoksa sınırda iş durur, **ücret oluşmaz**. GHCR imaj depolama şu an ücretsiz. Yıldız ve fork 0; kaybedilecek bir şey yok.

**Geçişten hemen sonra denetim:** Coolify'da dal listesini yenile · Railway'de kaynak bağlantısı · `ci/**` dalında bir koşu · site ve `/api/health`. Başarısızsa: görünürlük geri açılır; çalışan site etkilenmez.

**Karar:** proje sahibinde. Öneri: özele alın. Mobil anahtar işlemlerinin ertelenmiş olması bunu bekletmemeli; özele almak da onların yerine geçmez.
