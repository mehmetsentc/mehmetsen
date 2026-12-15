# Anahtar envanteri — Faz 03.1

> Değer, dosya adı ve commit yazılmaz (depo herkese açık). Kimlikler proje sahibine verilen listeyle eşleşir.

| Kimlik | Tür | Sınıf | Etkilenen | 65 hesaba etkisi |
|---|---|---|---|---|
| S-01 | Bulut hizmet hesabı özel anahtarı | HISTORICAL_REVOKED | Yok: Google'daki etkin anahtarlar arasında değil | Yok |
| S-02 | Mobil dağıtım özel anahtarı | POTENTIALLY_EXPOSED → önlem olarak ROTATION_REQUIRED | Yayındaki pakette kullanılan sertifikayla eşleşmiyor; portaldaki durumu bilinmiyor | Yok |
| S-03 | Mobil imza deposu parolası | CONFIRMED_EXPOSED, ROTATION_REQUIRED | İmza deposunun kendisi hiç yüklenmemiş; parola tek başına imza atmaya yetmez | Yok |
| S-04 | Eski zamanlanmış görev sırrı | ROTATED_AND_REVOKED (14 Ara) | Yok | Yok |
| S-05 | Geçici veri taşıma anahtarı | HISTORICAL_REVOKED | Yok | Yok |
| S-06 | Firebase istemci anahtarı | PUBLIC_CONFIGURATION | Uygulamayla zaten dağıtılır; uygulama kısıtı eklenmesi önerilir | Yok |
| — | Kalan bulgular | FALSE_POSITIVE | Kimlik, örnek ve sabit adları | Yok |

Toplam: 25 bulgu grubu. Riskli: 2 (S-02, S-03). Geçerli olduğu kanıtlanan üretim erişim anahtarı: 0.

S-03'ün hâlâ geçerli olup olmadığı **denenmedi**; geçerli sayılmalı.
