# Coolify sunucusuna 8 GB swap — uygulama planı

> 15 Ara 2026. **Durum: proje sahibinin onayıyla uygulandı** (mevcut 4 GB yanına 8 GB). Derleme sırasındaki etkisi henüz ölçülmedi.
> Betik: `scripts/ops/server-swap.sh`. Gerekçe: [BUILD_MEMORY_REPORT.md](BUILD_MEMORY_REPORT.md).

## Uygulama sonucu (15 Ara 2026, 12:55 UTC)

- `/swapfile` 4 GB (dokunulmadı) + `/swapfile-nahaber` 8 GB; ikisi de açık, öncelik -1. swappiness 10.
- `/etc/fstab`: yalnız bir boş satır ve swap satırı eklendi; `findmnt --verify` 0 hata. Yeniden başlatma denenmedi.
- Boş disk 93 GB. Kapsayıcılar yeniden başlamadı; site 200 (5/5 istek).
- Betik sunucuda: `/root/server-swap.sh` (geri alma için).

## Sunucu kontrolü (15 Ara 2026, salt okuma)

| Ölçü | Değer |
|---|---|
| Bellek | 7.6 GB toplam, 4.4 GB kullanılabilir |
| Mevcut swap | **`/swapfile` 4 GB, 1.1 GB kullanımda** (önceden vardı) |
| Boş disk, dosya sistemi | 100 GB, ext4 |
| swappiness | 60 |
| Son OOM | 12:34:34 UTC, `node`, 3.47 GB RSS; sunucu geneli "Out of memory" |

Sonuç: bu ilk kontrolde `apply` çalıştırılmadı. Plan swap olmadığı varsayımıyla yazılmıştı; varsayım yanlıştı. Derleme 4 GB swap varken düştü. Yeni öneri: mevcut dosyaya dokunmadan yanına 8 GB eklemek (toplam 12 GB), `ALLOW_EXISTING_SWAP=1 bash server-swap.sh apply`. Ayrı onay alındı ve uygulandı. Derleme kapsayıcısı o anda listelenmediği için bellek sınırı görülemedi.

## Ne değişir

| Öğe | Değişiklik |
|---|---|
| `/swapfile-nahaber` | 8 GB swap dosyası (yetki 600) |
| `/etc/fstab` | Tek satır eklenir; yedeği `/etc/fstab.nahaber-swap.bak` |
| `/etc/sysctl.d/99-nahaber-swap.conf` | `vm.swappiness=10` (swap yalnız bellek daralınca kullanılır) |

Yeniden başlatma gerekmez; Coolify ve site kapatılmaz. Ek ücret yok. Dosya yazılırken disk birkaç dakika yoğun çalışabilir.

## Adımlar (sunucuda root, derleme yokken)

1. `bash server-swap.sh check` — salt okuma.
2. Çıktı uygunsa `bash server-swap.sh apply`.
3. `bash server-swap.sh check` ile doğrula.
4. Sonraki onaylı yayında derlemeyi izle.

Betik şu durumlarda hiçbir şeyi değiştirmeden durur: başka swap varsa, boş disk 23 GB'ın altındaysa, dosya sistemi ext4/xfs değilse, aynı adlı dosya varsa.

## Geri alma

`bash server-swap.sh rollback` — swap'ı kapatır, dosyayı, fstab satırını ve sysctl dosyasını siler, swappiness'i 60 yapar. Swap'taki veri belleğe sığmıyorsa durur. `check` ilk çıktısında swappiness 60 değilse eski değer elle geri verilir.

## Sınırlar

- Swap derlemeyi hızlandırmaz; bellek dolunca yavaşlatır ve canlı site de yavaşlayabilir. Kalıcı çözüm derlemeyi sunucu dışına almaktır.
- Derleme kapsayıcısında ayrı bir bellek sınırı varsa swap tek başına yetmeyebilir. `check` bu sınırı gösterir.
- Betik yalnız yerelde, sahte sistem komutlarıyla denendi (az disk, uygunsuz dosya sistemi, yarıda hata, tekrar çalıştırma, geri alma). Sonra gerçek sunucuda `check` ve `apply` çalıştırıldı; `rollback` sunucuda denenmedi.
