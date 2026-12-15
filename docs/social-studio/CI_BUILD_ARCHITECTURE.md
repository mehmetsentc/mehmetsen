# Sunucu dışı derleme — Faz 03 hazırlığı

**Durum: hazır, canlıya bağlı değil.** Coolify bugünkü gibi kendi sunucusunda derler. Geçiş, dağıtım mimarisi değişikliği olduğu için ayrı onay ister.

## Neden

Derleme ~5–6 GB bellek ister; 8 GB'lık sunucuda üç yayının ilk denemesi bellek yetmediği için düştü ([BUILD_MEMORY_REPORT.md](BUILD_MEMORY_REPORT.md)). 12 GB swap riski azaltır, kaldırmaz.

## Hat

```
ci/** dalı ya da elle → test (tip denetimi, sosyal testler, kural emülatörü)
                      → Docker imajı → sır dosyası taraması → açılış denemesi
                      → (yalnız elle seçilirse) GHCR, commit SHA etiketi + digest
                      → [ONAY] Coolify imajı digest ile çeker
```

| Dosya | Görev |
|---|---|
| `.github/workflows/social-studio-ci.yml` | Hat. Canlı dalda çalışmaz, dağıtım yapmaz |
| `deploy/ci/Dockerfile` | Çok aşamalı imaj. Kökte değil: Coolify yapı türü değişmez |
| `deploy/ci/Dockerfile.dockerignore` | İzin listesi: listede olmayan dosya imaja giremez |
| `deploy/ci/tsc-baseline.mjs` | Bilinen 7 eski tip hatası dışında hata olursa düşer |
| `deploy/ci/public-env.mjs` | Yalnız `NEXT_PUBLIC_*` yazar |

## Ortam ayrımı

- Derlemeye yalnız tarayıcıya zaten giden `NEXT_PUBLIC_*` değerleri girer (GitHub Variables). Tanımlı değilse sahte yer tutucu kullanılır; böyle bir imaj **canlıya uygun değildir**.
- Sırlar yalnız Coolify çalışma ortamındadır.

## Ücret (15 Ara 2026, docs.github.com)

| Kalem | Herkese açık depo (bugün) | Depo özel yapılırsa (Free plan) |
|---|---|---|
| Standart koşucu | Ücretsiz | Aylık dakika kotası |
| Container Registry | Şu an ücretsiz | Şu an ücretsiz; değişiklik en az 1 ay önce duyurulur |
| Actions önbelleği | 10 GB | 10 GB |

Derleme ve testler ~10–20 dk sürer. Depo özel yapılırsa ayda kabaca 100 koşu kotaya sığar; kota kesin sayısı geçişten önce hesap sayfasından doğrulanmalı.

## Çalıştırma sonucu

**PASS.** `a84d175`, [koşu 49569636813](https://github.com/mehmetsentc/mehmetsen/actions/runs/49569636813) (15 Ara 2026):
- Test işi 2 dk 49 sn: tip denetimi (yeni 0), sosyal testler, kural emülatörü 19/19.
- İmaj işi 7 dk 29 sn: 434/434 sayfa, ~499 MB imaj, sır dosyası yok, sırsız açılış başarılı, `/social-studio` 404.
- İmaj yer tutucu değerlerle derlendi ve depoya gönderilmedi; canlıya uygun değildir. GHCR gönderimi, digest ve Coolify'ın imajı çekmesi NOT TESTED.

## Geçiş planı (onaydan sonra)

1. `NEXT_PUBLIC_*` değerleri GitHub Variables'a.
2. İmaj GHCR'a; Coolify'da **ikinci** kaynak olarak, alan adı bağlamadan çalıştır.
3. Duman testi; sonra alan adını yeni kaynağa taşı. Eski kaynak durur.

## Geri dönüş

- İmaj sürümü: önceki digest'i seç ve yeniden başlat; derleme gerekmez.
- Mimari: alan adını eski kaynağa geri al. Eski derleme yolu silinmez.
