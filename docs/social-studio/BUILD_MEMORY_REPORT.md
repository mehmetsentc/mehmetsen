# Coolify build belleği — Faz 02 analizi (salt okuma)

> 15 Ara 2026. Analiz salt okumaydı. Ardından onayla 8 GB swap eklendi: [SWAP_PLAN.md](SWAP_PLAN.md).

## Gözlem

- **Coolify (salt okunur):** Tek sunucu var ("localhost", Hetzner CPX32, 8 GB sınıfı). Coolify'ın kendisi, 3 kaynak ve derlemeler aynı makinede çalışıyor. Sunucu metrikleri kapalı olduğu için bellek grafiği yok.
- **Geçmiş:** 14 Ara'da `e3d8bfb`, 15 Ara'da `c9ecbf8` derlemesinin ilk denemesi `next build` sırasında exit 137 ("Killed") ile düştü. İkisi de yeniden denemede geçti. 15 Ara'da `a0fc0141` (Faz 02) aynı nedenle düştü (`Killed … cannot allocate memory`, tip denetimi adımında) ve yeniden denemede geçti.

## Ölçüm (yerel, Faz 02 kodu)

Tam bağımlılıklı kopyada `next build`, `/usr/bin/time -l` ile ölçüldü. Makine 10 çekirdek, 24 GB.

| Ölçü | Değer |
|---|---|
| Sonuç | exit 0, 434/434 sayfa |
| Süre | 250 sn (derleme 78 sn) |
| Maximum resident set size | 5.57 GB |
| Peak memory footprint | 5.93 GB |

Not: `time -l` ana süreci ve en büyük alt süreci ölçer. Paralel derleme işçilerinin **toplam** belleği daha yüksek olabilir.

## Yorum

- 8 GB'lık sunucuda derleme ~6 GB'a çıkarken aynı anda şunlar da çalışıyor: canlı Next sunucusu, Coolify (PHP, Postgres, Redis), Docker build katmanları ve zamanlanmış görevler. Bu yüzden ara ara OOM (exit 137) beklenen bir sonuç.
- **`NODE_OPTIONS=--max-old-space-size` tek başına çözüm değildir.**
  - Yalnız V8 heap'ini sınırlar. Native bellek (SWC, sharp, canvas), işçi süreçleri ve Docker katmanları bu sınırın dışında kalır.
  - Sınır düşük tutulursa derleme bu kez "heap out of memory" ile düşer. Fiziksel bellek sorunu ortadan kalkmaz.
- Faz 02 derleme boyutunu belirgin değiştirmedi: 2 sayfa ve 13 API ucu eklendi, her uç 1.69 kB.

## Seçenekler (öneri; hepsi onay ister)

| # | Seçenek | Etki | Maliyet / risk |
|---|---|---|---|
| A | Derlemeyi sunucu dışında yapmak: CI'da (ör. GitHub Actions) Docker imajı üretip Coolify'a imaj olarak vermek | Canlı sunucuda derleme belleği tamamen kalkar | CI dakikası; kurulum işi |
| B | Mevcut 4 GB swap'ın yanına 8 GB eklemek ([plan](SWAP_PLAN.md)) | OOM yerine yavaşlama | Ücretsiz; disk G/Ç artar, derleme uzar |
| C | Derleme paralelliğini sınırlamak (`experimental.cpus`, `webpackMemoryOptimizations`) | Tepe belleği düşürür | Derleme uzar; ölçülmeli |
| D | Sunucuyu büyütmek (ör. CPX42, 16 GB) | En basit çözüm | Aylık ücret artar |
| E | Ayrı bir derleme sunucusu (Coolify build server) | Canlı trafik etkilenmez | Ek sunucu ücreti |

Önerilen sıra: kısa vadede **B**, kalıcı olarak **A** ya da **E**. C yerel ölçümle denenebilir. Hepsi altyapı değişikliği olduğu için proje sahibinin onayına bağlı.

## Faz 03 (15 Ara 2026)

- Yerel derleme: exit 0, tepe 5,2 GB (ölçüm yöntemi yukarıdakiyle aynı). Faz 03 bellek ihtiyacını artırmadı.
- 12 GB swap ile ilk canlı derleme (`6df4750`) ilk denemede geçti: 7 dk 1 sn. Tek gözlem; kesin kanıt sayılmaz.
- Seçenek A'nın hattı hazırlandı: [CI_BUILD_ARCHITECTURE.md](CI_BUILD_ARCHITECTURE.md).
