# Firestore / Storage kural testi — Faz 03

**Sonuç: 19/19 PASS** (15 Ara 2026, yeni koleksiyonlardan sonra yeniden koşuldu).

- Firebase Emulator (`firebase.emulator.json`), proje `demo-nahaber`. Yalnız 127.0.0.1; production kimliği yok.
- İstekler **gerçek istemci SDK'sı** ile yapılır. Admin SDK yalnız tohum verisi yazar.
- Koleksiyon listesi kaynaktan (`collections.ts`) okunur: yeni eklenen sosyal koleksiyon testten kaçamaz.

```bash
firebase emulators:start --project demo-nahaber --config firebase.emulator.json
```
```bash
cd tests/social-studio-e2e && npm ci && node --test rules.test.mjs
```

## Doğrulananlar

- Tüm sunucu koleksiyonlarında okuma, sorgu, yazma, güncelleme ve silme dokuz kullanıcı türünün hepsine kapalı (girişsiz, kullanıcı, CMS editörü, yönetici, süper yönetici, alan üyeleri, inceleyici).
- Çakışan `allow` kuralı yok: genel bir eşleşme bu koleksiyonları açmıyor.
- Meşru erişimler korunuyor (haber okuma, kullanıcının kendi belgesi vb.).
- Depo: müşteri alanı öneki istemciye tamamen kapalı.
- Admin SDK kuralları atlar; bu yüzden sunucu yetkisi ayrıca `studio.test.ts` ve tarayıcı testleriyle doğrulanır.

## Canlıya alınmadı

`firestore.rules` değişikliği (iki yeni koleksiyona açık ret) yayınlanmadı; onay ister. Bu koleksiyonlar canlıda boş ve bayraklar kapalı.
