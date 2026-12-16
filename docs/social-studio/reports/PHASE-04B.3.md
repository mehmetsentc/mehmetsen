# FAZ 04B.3 — Production Stabilization & Meta App Review Readiness — Rapor

> 16 Ara 2026 · Dal `claude/nahaber-social-studio-32cc1c` · Canlı `4fe8927`
> App Review gönderilmedi. Genel müşteri erişimi kapalı. Sonraki faz başlatılmadı.

**Genel sonuç: READY WITH LIMITATIONS. App Review gönderimi: BLOCKED.**

| # | Başlık | Durum |
|---|---|---|
| 1 | Production SHA ve deployment | PASS |
| 2 | K75 gerçek platform sonucu | PASS |
| 3 | Facebook App Review hazırlığı | PARTIAL |
| 4 | Instagram ve Threads test çözümü | BLOCKED |
| 5 | Yedi izin matrisi | PARTIAL |
| 6 | Ekran kayıtları | BLOCKED |
| 7 | Tech Provider | BLOCKED |
| 8 | Compliance | PARTIAL |
| 9 | Güvenlik | PARTIAL |
| 10 | 65 hesap önce/sonra | PASS |
| 11 | TypeScript ve testler | PASS (yeni hata 0) |
| 12 | Yeni maliyet | PASS (0) |
| 13 | Rollback planı | Hazır, NOT TESTED |
| 14 | Proje sahibinin işleri | Aşağıda |
| 15 | Gönderime hazır mı | Hayır |

## 1. Production — PASS
- Direktifteki `584cc84` başlangıçta canlı değildi: üzerine başka bir işin `0aa2825` commit'i (haber videosu) yayınlanmıştı. Dala birleştirildi, değiştirilmedi.
- `4fe8927` ileri sarma ile canlı dala gönderildi. Coolify kaydı: aynı SHA, "Finished", rolling update tamam. Ana sayfa, gizlilik, Social Studio, `/api/health` ve site haritası 200.
- `/api/health` içindeki `version` alanı hâlâ yanlış (K14); kanıt olarak Coolify kullanıldı.

## 2. K75 — PASS
- Silme, üç koşul birlikte sağlanırsa kanıtlanmış sayılır: istek gönderilmiş, platform nesneyi bulamıyor, Sayfanın akışı okunabiliyor ve gönderi içinde yok. Erişim ya da yetki kaybında kayıt "Yayınlandı" kalır (test: `access_lost`).
- Canlıda Facebook'tan silinmiş gönderi (…21540989) "Silindi" oldu; yenileme sonrası da öyle.
- Yayın defteri: deneme sayısı 1, geçmiş duruyor, silinme zamanı yazılı, yeni yayın kaydı yok. Kuyrukta "Yayınla" düğmesi yok. Yeniden yayın isteğinin reddi (409) otomatik testle doğrulandı, canlıda denenmedi.

## 3. Facebook App Review — PARTIAL
- Müşteri girişi yalnız üç izin istiyor. Canlı Facebook penceresinin adresinde görüldü: `pages_show_list, pages_read_engagement, pages_manage_posts`. Onay verilmedi; yeni akışla uçtan uca bağlama NOT TESTED.
- Ayrı configuration gerekmedi; mevcut olana dokunulmadı.
- Kısıt: portföye bağlı Sayfalar bu akışta listelenmez (K76).
- Forma yapıştırılacak İngilizce metinler: [META_APP_REVIEW_SUBMISSION_FB](../META_APP_REVIEW_SUBMISSION_FB.md).

## 4. Instagram ve Threads — BLOCKED
- Uygulamada 60 Instagram testerı ve 1 Threads testerı var; bağlı hesap sayısı da 60 ve 1. 39 Instagram adı birebir aynı, 19 adın yalnız yazımı farklı (aynı il ya da konu), 2 ad (Radyo Pega, Televole) benzer. Bu 21 eşleşme ada dayanır, hesap kimliğiyle doğrulanmadı. Boşta bir test hesabı görünmüyor.
- Bağlı bir hesaba ikinci kez izin vermenin mevcut anahtarı etkilemediğine dair resmî açıklama bulunamadı; denenmedi.
- En az müdahale: proje sahibi bir yeni herkese açık profesyonel Instagram hesabı ve ona bağlı Threads profili açar, tester olarak eklenir.

## 5. Yedi izin — PARTIAL

| İzin | Erişim | Gerçek müşteri akışı | Metin | Kayıt |
|---|---|---|---|---|
| `pages_show_list` | Standard | PASS | Hazır | Yok |
| `pages_read_engagement` | Standard | PASS | Hazır | Yok |
| `pages_manage_posts` | Standard | PASS (oluşturma, düzenleme, silme) | Hazır | Yok |
| `instagram_business_basic` | Standard | BLOCKED | Önceki paket | Yok |
| `instagram_business_content_publish` | Standard | BLOCKED | Önceki paket | Yok |
| `threads_basic` | Standard | BLOCKED | Önceki paket | Yok |
| `threads_content_publish` | Standard | BLOCKED | Önceki paket | Yok |

Facebook testleri, uygulamada rolü olan kullanıcıyla ve eski izin kümesiyle yapıldı. Rolü olmayanların bağlanabildiğini kanıtlamaz.

## 6. Ekran kayıtları — BLOCKED
Kayıt yok. Üç ayrı videonun sahneleri ve İngilizce altyazıları hazır. Kayıt, proje sahibinin giriş yapmasını, Facebook onayını ve deneme gönderisi için izin gerektirir.

## 7. Tech Provider — BLOCKED
Beyan yapılmadı. Proje sahibinin kararı.

## 8. Compliance — PARTIAL
- Altı uç canlıda: GET 405, bozuk imza 400. Instagram ve Threads adresleri panelde boştu, yazıldı. Gerçek platform çağrısı: NOT TESTED.
- Eksik: uygulama simgesi (K77), veri koruma görevlisi alanı (K77), yasal metin uyuşmazlıkları (K69, K78). Metinler yayınlanmadı.

## 9. Güvenlik — PARTIAL
- Çalışma ağacında gizli değer bulunmadı. Depo hâlâ herkese açık; [geçiş planı](../PRIVATE_REPOSITORY_MIGRATION.md) onay bekliyor. Ayrıntılı bulgular bu herkese açık belgeye yazılmadı.
- Canlıda inceleme kullanıcısı: kurumsal hesap sayfası "Hesap bulunamadı", yönetim paneli kapalı, listede yalnız kendi hesabı.

## 10. 65 hesap — PASS
Önce 65, sonra 65; hepsi etkin. Hesap kayıtlarının tüm alanları aynı. Ek tek kayıt inceleme alanının Sayfası. Anahtarların kendisi okunmadı.

## 11. Testler — PASS
- TypeScript: 7 eski hata, yeni 0 (ilgisiz test dosyaları).
- K75 sonrası 853/853; izin değişikliği sonrası sosyal testler 845/845.
- CI (`4fe8927`): gizli değer taraması, test, imaj ve tarayıcı işleri başarılı.

| Gerçek senaryo | Durum |
|---|---|
| Bağlama, yayın, görselli yayın, düzenleme, silme | PASS |
| Medya adresinin süresi | PASS (önce 200, 411 sn sonra 400) |
| Çalışma alanı izolasyonu, inceleme alanı | PASS |
| Zamanlama ve iptal, anahtar geçersizliği, mobil görünüm | Taklit platformda PASS; gerçekte NOT TESTED |
| Ayırma ve yeniden bağlama (müşteri alanı) | NOT TESTED (onay gerekir) |
| Safari | NOT TESTED (Xcode kurulu değil) |

## 12. Maliyet — 0
Yeni hizmet ya da abonelik yok.

## 13. Rollback
1. `4fe8927`, `edba9a5` ve `e723d73` için geri alma commit'i, canlı dala normal push. `0aa2825` korunur.
2. Acil durumda Coolify'da önceki imaja dönüş.
3. Panel: yazılan dört adresi boşaltmak.
4. İnceleme alanı: `SOCIAL_REVIEWER_ACCESS` kapatılır.

Veri geçişi yapılmadı. Prova edilmedi.

## 14. Proje sahibinin işleri
1. Facebook ekran kaydı için ortak oturum ve üç deneme gönderisi onayı.
2. Yeni Instagram ve Threads test hesabı.
3. Yasal metin onayı; veri koruma görevlisi kararı.
4. Uygulama simgesinin yüklenmesine onay.
5. Deponun özele alınması kararı.
6. Tech Provider beyanı, en son App Review gönderimi.

## 15. Gönderime hazır mı?
**Hayır.** Üç kayıt, simge, yasal metinler ve Tech Provider beyanı eksik. Facebook, Instagram ve Threads'ten önce ayrı paket olarak gönderilebilir.
