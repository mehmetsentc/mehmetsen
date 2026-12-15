# Rol bazlı tarayıcı testi — Faz 03

**Sonuç: 20/20 PASS, art arda 4 koşu** (15 Ara 2026). Gerçek Chrome, gerçek production derlemesi, izole ortam.

## Ortam

```
Chrome ──(tüm alan adları 127.0.0.1'e yönlenir)──▶ yerel TLS kapısı ──▶ next start (production derlemesi)
                                                        ├──▶ Firebase Auth / Firestore / Storage emülatörü
                                                        └──▶ taklit platform izin sayfası
```

- İnternete istek çıkmaz; tanımsız adres kapıda reddedilir ve kaydedilir.
- Uygulama kodunda test yolu yoktur. Platform yanıtları yalnız test sürecinin `NODE_OPTIONS` ön yüklemesiyle taklit edilir.
- Gerçek içerik güvenlik politikası (CSP) kapatılmadı.
- Veriler sentetiktir: 2 müşteri alanı, 1 inceleyici alanı, 65+ hesap.

## Senaryolar

| # | Kullanıcı | Doğrulanan |
|---|---|---|
| 1 | Girişsiz | Yalnız giriş çağrısı |
| 2 | CMS editörü | CMS rolü alan kazandırmaz |
| 3 | Platform süper yöneticisi | Açık üyelik olmadan müşteri alanına giremez; `/admin` açılır |
| 4 | A Sahibi | Alan seçimi, menü, 62 hesapta sayfalama (24/24/14), platform / durum / marka / arama |
| 5 | A Sahibi | Platform durum alanları, bağlanma penceresi |
| 6 | A Sahibi | Threads bağlantısı; adres temizlenir |
| 7 | A Sahibi | Facebook sayfa seçimi |
| 8 | B Yönetici | A'nın hesabı bağlanamaz (`owned_elsewhere`) |
| 9 | A üyesi | Dönüşte rol düşürme ve üyelik kaldırma: hesap yazılmaz |
| 10 | A Sahibi | Dönüşten önce alan değiştirme: hesap doğru alana yazılır |
| 11 | İki alanlı kullanıcı | Alan değişince önceki verinin izi kalmaz |
| 12 | A İzleyici | Okur, yazamaz, rolünü yükseltemez |
| 13 | A / B | Medya yükleme, imzalı bağlantı, B'ye kapalı |
| 14 | A Sahibi | Taslak → onay → deneme; platforma istek 0 |
| 15 | B Yönetici | A'nın hesap, medya, içerik, üye kimlikleri: 404, kayıtlar değişmez |
| 16 | Davetli | Davet, kabul, üyelik kaldırma |
| 17 | İnceleyici | Yalnız kendi alanı, süreli üyelik, deneme; süre bitince kapanır |
| 18 | Mobil genişlik | 375 px taşma yok |
| 19 | Tümü | Yanıt, depo, çerez ve günlüklerde anahtar ya da yabancı veri yok |
| 20 | Bayrak kapalı | Panel ve API 404 |

## Testin bulduğu ve düzeltilen kusurlar

1. Giriş sonrası hedef adres kayboluyordu (tüm site girişleri).
2. Sayfa geçişinde yeni sayfa numarasıyla bir an eski satırlar görünüyordu.
3. Müşteri panelinden çıkış, sunucu oturum çerezini temizlemiyordu.
4. Hesap listesi açılır açılmaz ilerleyen kullanıcı ilk sayfaya geri dönüyordu (arama zamanlayıcısı).
5. Menüde iki uzun başlık kesiliyordu.

## NOT TESTED

- **Gerçek Safari / iPhone:** yapılmadı. 18. senaryo Chrome genişlik öykünmesidir.
- **Gerçek platform izin ekranları:** taklit edildi; Meta, TikTok ve Google ile canlı müşteri bağlantısı denenmedi.

## Yeniden çalıştırma

```bash
firebase emulators:start --project demo-nahaber --config firebase.emulator.json
```
```bash
(. tests/social-studio-e2e/env.sh; npm run build)
```
```bash
cd tests/social-studio-e2e && npm ci && node --test --test-force-exit studio.e2e.mjs
```

Ekran görüntüleri: [evidence/phase-03](evidence/phase-03).

## Faz 03.1 — yayın akışı

`publish.e2e.mjs`: **13/13**, yerelde ve GitHub Actions'ta. Önceki 20 test de geçiyor. **Platformlar taklittir**; gerçek gönderi oluşmadı. Gerçek Safari: NOT TESTED.

Kapsam: üç hesabı bağlama, medya, içerik, onay, yayın, başarı, ret, belirsiz ve çözümü, sekme kapanması, zamanlama ve iptal, izleyici, başka alanın hesabı ve medyası, inceleme alanı, mobil genişlik, sızıntı taraması, bayrak kapalı. Görüntüler: [evidence/phase-03.1](evidence/phase-03.1).
