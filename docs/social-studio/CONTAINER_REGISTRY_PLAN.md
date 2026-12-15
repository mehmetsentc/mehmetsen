# İmaj deposu ve Coolify geçişi — Faz 03.1

**Hazırlık. Canlı dağıtım modeli değişmedi; imaj hiçbir yere gönderilmedi.**

`GitHub Actions → Docker imajı → GHCR (özel) → Coolify imajı özetiyle çeker`

## Neden

Derleme 5–6 GB bellek istiyor ve sunucuda çıkış kodu 137 (bellek yetersiz) ile düşebiliyor. Dışarıda derlenince sunucu yalnız hazır imajı indirir. Sunucu yükseltmesi ve swap değişikliği gerekmez.

## Koşullar

1. Depo özel olmalı ([plan](PRIVATE_REPOSITORY_MIGRATION.md)). `image-publish` iş akışı depo herkese açıkken çalışmaz: imajda uygulama kaynağı ve derlemeye özel anahtarlar var.
2. Altı `NEXT_PUBLIC_FIREBASE_*` değeri GitHub Variables'ta olmalı; eksikse iş durur.

## Kurulum (onaydan sonra)

| Konu | Plan |
|---|---|
| Kayıt deposu yetkisi | Coolify'da yalnız `read:packages` yetkili anahtar. Proje sahibi oluşturur ve doğrudan Coolify'a girer |
| Sürüm sabitleme | Etiket değil özet (`…@sha256:…`). İş akışı gönderdiği imajı özetiyle geri çekip kimliğini karşılaştırır |
| Sağlık | İmajdaki HEALTHCHECK `/api/health`; süreç yanıtını ölçer, veritabanını ölçmez |
| Hazır olma | Trafik, sağlık "healthy" olduktan sonra yeni kapsayıcıya geçer |
| Çalışma ortamı | Sırlar yalnız Coolify'da. `check-runtime-env.mjs` eksikleri adıyla bildirir |
| Başarısız yayın | Yeni kapsayıcı sağlıklı olmazsa eskisi kalır |
| Saklama | Son 3 imaj; canlıdaki ve bir önceki silinmez |
| Geri dönüş | Önceki özeti seç, yeniden başlat; derleme yok |

## Sıra

Önce ikinci bir Coolify kaynağı, alan adı bağlanmadan. Denetimler geçince alan adı taşınır. Eski kaynak bir hafta durur.

## Maliyet

Bugün 0. Depo özel olunca ücretsiz Actions kotası kullanılır; ödeme yöntemi yoksa kota dolunca iş durur, ücret oluşmaz. Container Registry şu an ücretsiz; ücretlenirse ~1,5 GB (3 imaj) ücretsiz 500 MB sınırını aşar ve karar gerekir.

## Faz 04B (15 Ara 2026)

Değişiklik yok: depo herkese açık olduğu için gönderim yapılmadı. Depo özel olunca sıra: CI koşusu → `image-publish` (elle) → özetle geri çekme → SBOM karşılaştırması → alan adı bağlanmamış ikinci Coolify kaynağı. Gönderim ve sunucudan çekme ayrı onay ister.
