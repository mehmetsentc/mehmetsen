# Migration Dry Run — canlı veri (salt okuma)

> 15 Ara 2026: teyit bekleyen 6 hesabın NaHaber'e ait olduğu proje sahibince onaylandı (D-024). Apply yapılmadı.

> 15 Ara 2026. **Hiçbir yazma yapılmadı.** `socialAccounts` koleksiyonu Firebase MCP ile okundu. Analize yalnız platform, durum, bağlantı yöntemi, sahiplik ve görünen ad alanları alındı; token alanları okunmadı ve rapora yazılmadı. Sınıflandırma, `planFrom()` motorunun üretimde kullanılacak koduyla yapıldı (`src/lib/social/workspace/migration.ts`).

## Özet

| Ölçü | Değer |
|---|---|
| Toplam hesap | 65 |
| Zaten workspaceId taşıyan | 0 |
| Kanıtla NaHaber kurumsal (`ws_nahaber`) | 65 (central=true: 20; 81 il listesinden citySlug: 45) |
| Yayıncı / kişisel | 0 / 0 |
| Karantina | **0** |
| Risk: düşük / orta / yüksek | 59 / 6 / 0 |
| Sahip teyidi isteyen (NaHaber markası adda yok) | 6 |
| Apply ile yazılacak (teyitsiz) | 59 |

**Sonuç:** Belirsiz sahiplik yok. Hiçbir hesap varsayılan olarak NaHaber'e atanmadı: her biri `central` bayrağı ya da 81 il listesindeki citySlug kanıtıyla eşleşti. Ek bir kontrol daha uygulandı: hesap adında NaHaber markası olmayan 6 kurumsal hesap, sahip teyidi olmadan yazılmaz (`--owner-confirmed=` ile tek tek onaylanır).

## Sahip teyidi isteyen 6 hesap

| Hesap ID | Platform | Mevcut sahiplik | Neden |
|---|---|---|---|
| instagram_17841400572022878 | instagram | central | Ad: "Radyo Pegai Biga". Ortak bir radyo hesabı olabilir. |
| instagram_17841415367665779 | instagram | central | Ad: "TELEVOLE · Magazin & Müzik". Tematik kanal. |
| instagram_17841462177927727 | instagram | central | Ad: "Astroloji Tivi". Tematik kanal. |
| threads_39373226298991726 | threads | il: canakkale | Ad: "Onyedi Tivi". Eski Onyeditivi markası. |
| tiktok_-000HDR4H… | tiktok | central | Ad: "MAGAZİN TİVİ". |
| tiktok_-000sG3WD… | tiktok | central | Ad: "Haber · Türkiye'nin Gündemi"; kullanıcı adı yok. |

Bu hesapların bugünkü erişimi değişmez. Merkez ve il yetkileri `ownership` alanını okumaya devam eder.

## Bugünkü çalışma zamanına etkisi

`workerTargetCheck` ve webhook yönlendirmesi, çalışma alanı çözülemeyen hesapları durdurur. Canlıdaki 65 hesabın hepsi `ws_nahaber`'e çözüldüğü için kod yayına alındığında **hiçbir mevcut iş iptal edilmez ve hiçbir webhook atlanmaz**. Bu sonuç, kod yayına alınmadan önceki son okumaya dayanır. Yayın öncesinde dry run tekrarlanmalıdır.

## Tam tablo

Yazılacak alan yalnız üst düzey `workspaceId` ve `workspaceMigration`'dır; `ownership` değişmez.

| Hesap ID | Platform | Durum | Mevcut sahiplik | Önerilen workspace | Kanıt | Güncelleme | Belirsizlik | Risk |
|---|---|---|---|---|---|---|---|---|
| facebook_167304713122153 | facebook | active | province (il canakkale) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841400572022878 | instagram | active | central (merkez) | ws_nahaber | ownership.central=true | workspaceId=ws_nahaber | Hesap adında NaHaber markası yok — kurumsal sahiplik proje sahibince teyit edilmeli | medium · teyit |
| instagram_17841410879645925 | instagram | active | province (il hatay) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841410960855808 | instagram | active | province (il trabzon) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841415075675795 | instagram | active | province (il mugla) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841415275267664 | instagram | active | central (merkez) | ws_nahaber | ownership.central=true, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841415367665779 | instagram | active | central (merkez) | ws_nahaber | ownership.central=true | workspaceId=ws_nahaber | Hesap adında NaHaber markası yok — kurumsal sahiplik proje sahibince teyit edilmeli | medium · teyit |
| instagram_17841415953997322 | instagram | active | central (merkez) | ws_nahaber | ownership.central=true, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841416019090551 | instagram | active | central (merkez) | ws_nahaber | ownership.central=true, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841416626172225 | instagram | active | province (il gaziantep) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841417110606378 | instagram | active | province (il kocaeli) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841419949992251 | instagram | active | central (merkez) | ws_nahaber | ownership.central=true, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841422243257364 | instagram | active | province (il bilecik) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841423015227560 | instagram | active | province (il malatya) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841423767915824 | instagram | active | province (il manisa) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841426820225736 | instagram | active | central (merkez) | ws_nahaber | ownership.central=true, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841435035106215 | instagram | active | province (il kayseri) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841435110587686 | instagram | active | central (merkez) | ws_nahaber | ownership.central=true, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841439307317623 | instagram | active | province (il tekirdag) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841442575643315 | instagram | active | province (il mardin) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841443757967336 | instagram | active | central (merkez) | ws_nahaber | ownership.central=true, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841449826073411 | instagram | active | province (il aksaray) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841450433573546 | instagram | active | province (il elazig) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841451205584259 | instagram | active | central (merkez) | ws_nahaber | ownership.central=true, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841451950026518 | instagram | active | province (il kutahya) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841452348539284 | instagram | active | province (il sanliurfa) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841452893495569 | instagram | active | province (il isparta) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841453839870721 | instagram | active | province (il erzurum) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841453856416041 | instagram | active | province (il osmaniye) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841453944867444 | instagram | active | province (il konya) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841455698408423 | instagram | active | province (il samsun) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841456117395487 | instagram | active | province (il ankara) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841456443665087 | instagram | active | province (il erzincan) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841456463806641 | instagram | active | province (il usak) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841456476706221 | instagram | active | province (il kahramanmaras) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841457236528552 | instagram | active | central (merkez) | ws_nahaber | ownership.central=true, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841459704015956 | instagram | active | central (merkez) | ws_nahaber | ownership.central=true, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841462177927727 | instagram | active | central (merkez) | ws_nahaber | ownership.central=true | workspaceId=ws_nahaber | Hesap adında NaHaber markası yok — kurumsal sahiplik proje sahibince teyit edilmeli | medium · teyit |
| instagram_17841462612667672 | instagram | active | province (il denizli) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841463338820645 | instagram | active | province (il istanbul) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841464311279492 | instagram | active | central (merkez) | ws_nahaber | ownership.central=true, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841464992408171 | instagram | active | province (il tokat) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841465558227699 | instagram | active | province (il adana) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841471330104119 | instagram | active | central (merkez) | ws_nahaber | ownership.central=true, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841471882616650 | instagram | active | province (il diyarbakir) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841472563880465 | instagram | active | central (merkez) | ws_nahaber | ownership.central=true, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841472584674458 | instagram | active | province (il izmir) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841472627202899 | instagram | active | province (il sakarya) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841473144072511 | instagram | active | province (il afyonkarahisar) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841473177564124 | instagram | active | province (il aydin) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841473660838987 | instagram | active | province (il balikesir) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841475425646710 | instagram | active | central (merkez) | ws_nahaber | ownership.central=true, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841475825105991 | instagram | active | province (il mersin) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841477331518718 | instagram | active | province (il canakkale) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841477644146864 | instagram | active | province (il van) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841477942402559 | instagram | active | province (il bursa) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841480219582551 | instagram | active | province (il antalya) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841480268606692 | instagram | active | province (il ordu) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841480443515757 | instagram | active | province (il eskisehir) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841480768716918 | instagram | active | province (il burdur) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| instagram_17841480819172127 | instagram | active | province (il sivas) | ws_nahaber | ownership.citySlug ∈ 81 il, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |
| threads_39373226298991726 | threads | active | province (il canakkale) | ws_nahaber | ownership.citySlug ∈ 81 il | workspaceId=ws_nahaber | Hesap adında NaHaber markası yok — kurumsal sahiplik proje sahibince teyit edilmeli | medium · teyit |
| tiktok_-000HDR4HtzNW9bwwtd2T3vzxWBk_kwCn1Gn | tiktok | active | central (merkez) | ws_nahaber | ownership.central=true | workspaceId=ws_nahaber | Hesap adında NaHaber markası yok — kurumsal sahiplik proje sahibince teyit edilmeli | medium · teyit |
| tiktok_-000sG3WDUi69TPJ8NE4W55ln8G2R7Jr_fH7 | tiktok | active | central (merkez) | ws_nahaber | ownership.central=true | workspaceId=ws_nahaber | Hesap adında NaHaber markası yok — kurumsal sahiplik proje sahibince teyit edilmeli | medium · teyit |
| youtube_UCozTixTcHw3MTU3oddjyJGQ | youtube | active | central (merkez) | ws_nahaber | ownership.central=true, hesap adında NaHaber markası | workspaceId=ws_nahaber | — | low |