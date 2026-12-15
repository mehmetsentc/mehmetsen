# Depo güvenliği (K54) — Faz 03.1

> 15 Ara 2026. Depo **herkese açık** olduğu için bu belgede dosya adı, commit kimliği ve konum yazılmaz. Ayrıntı proje sahibine doğrudan verildi.

## Deponun durumu

| Konu | Sonuç |
|---|---|
| Görünürlük | **PUBLIC**. Değiştirilmedi (onay ister) |
| Fork / katkıda bulunan / lisans | 0 / 1 / yok |
| Açık PR | 4 |
| Yazma yetkili dağıtım anahtarı, webhook, sürüm, Actions sırrı | 0 |
| GitHub gizli anahtar taraması ve push koruması | Açık (herkese açık depoda ücretsiz) |
| Varsayılan Actions yetkisi | Yalnız okuma |
| Son dönem klonlama | Var; geçmişteki her şey kopyalanmış sayılmalı |

## Tarama kapsamı

Bütün dallar ve PR referansları (2.165 commit), izlenen dosyalar, Actions çıktıları, herkese açık konteyner paketlerinin küçük ve son katmanları, yayımlanmış mobil paketlerin içi.

**Taranmayan:** hiçbir dala bağlı olmayan commit'ler, 20 MB'tan büyük eski imaj katmanları ve eski imaj etiketleri.

## Sonuç

- Meta, Instagram, Threads, TikTok, X, yapay zekâ sağlayıcısı, veritabanı, depolama ve altyapı anahtarı **bulunmadı**. 65 hesabın anahtarları ve şifreleme anahtarı etkilenmiyor.
- İki kayıt proje sahibinin işlemini bekliyor: [SECRET_EXPOSURE_INVENTORY](SECRET_EXPOSURE_INVENTORY.md), [SECRET_ROTATION_PLAN](SECRET_ROTATION_PLAN.md).
- Geçmiş yeniden yazılmadı. Dosyayı silmek sızıntıyı geri almaz; çözüm anahtarı değiştirmektir.

## Kalıcı koruma

| Katman | Ne yapar |
|---|---|
| `.gitignore`, imaj izin listesi | Anahtar dosyası türleri depoya ve imaja giremez |
| `.githooks/pre-commit` | Commit öncesi tarama; ad ve içerik (`npm run hooks:install`) |
| `scripts/secret-scan.mjs` + `.gitleaks.toml` | Tek kural seti; bulunan değeri yazdırmaz |
| CI `secrets` işi | Aynı tarama, sabit sürüm ve özetle kurulan araç |
| CI `image` işi | İmaj içeriği, dosya adları ve derleme geçmişi |
| `deploy/ci/check-runtime-env.mjs` | Eksik ortam değişkenini ve `NEXT_PUBLIC_` ile açılmış sırrı adıyla bildirir |

Kendini sınama: yerleştirilen 5 sahte anahtarın 5'i yakalandı; kanca sahte anahtarlı commit'i durdurdu.

## Derleme çıktısında bulunan

Next.js her derlemede önizleme ve sunucu eylemi anahtarları üretir ve bunları imajın içine yazar. Tarayıcıya gitmezler, ama **imaj herkese açık bir kayıt deposuna konulamaz**. `image-publish` iş akışı depo özel değilse çalışmaz.

## Faz 04B

Durum: **açık.** Depo PUBLIC, S-02 ve S-03 kapanmadı. Yeni commit'lerde tarama temiz. Coolify ve Railway erişimi kanıtlandı ([geçiş planı](PRIVATE_REPOSITORY_MIGRATION.md)).
