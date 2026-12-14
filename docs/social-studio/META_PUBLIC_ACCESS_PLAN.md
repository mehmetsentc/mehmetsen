# Meta Public Access Planı

**Hedef:** Rolsüz (tester olmayan) kullanıcıların kendi Facebook, Instagram ve Threads hesaplarını NaHaber'e bağlayabilmesi.

**Durum (14 Ara 2026):** Onaylı (Advanced) izin sayısı **0**. Tüm izinler "Ready for testing" durumunda.

## Kavramlar (karıştırılmamalı)

| Kavram | NaHaber durumu | Anlamı |
|---|---|---|
| Published | ✅ | Uygulama yayında, ama izinler yalnız rol sahiplerine açık |
| Business Verification | Önceki denetime göre ✅ | İşletme doğrulandı (Tech Provider akışının ilk adımı) |
| Tech Provider | ❌ Beyan yok | App Review için ön koşul. **Geri alınamaz.** |
| App Review | ❌ Başvuru yok | İzin başına inceleme |
| Advanced Access | ❌ 0 izin | Rolsüz kullanıcı erişimi |
| Test çağrısı | 7 çekirdek izinde var, diğerlerinde yok | Başvurudan önce son 30 gün içinde ≥1 başarılı çağrı |

## Faz 04A sonrası durum (14 Ara 2026)

Adım 1 (endpoint'ler) kodda tamam; adım 2 (panel URL) canlıya alımdan sonra; adım 3 (configuration) oluşturuldu, bayrak kapalı; adım 4 (`instagram_content_publish`) eklendi; adım 5 (test çağrıları) yapılmadı (üretim token'ı kullanmak gerekir); Access Verification artık yok (Meta, Eki 2026).

## Yol

| Adım | İş | Faz | Onay gerektirir mi |
|---|---|---|---|
| 1 | Deauthorize, data deletion ve Threads uninstall/delete endpoint'leri (imza doğrulamalı) | 04 (01–02'den bağımsız, öne alınabilir) | Canlıya alma onayı |
| 2 | Endpoint URL'lerini panele yazmak | 04 | Ayar değişikliği; geri alınabilir |
| 3 | FB Login for Business configuration'ı ve `SOCIAL_FB_LOGIN_CONFIG_ID` | 04 | Ayar ve env |
| 4 | `instagram_content_publish` iznini IG kullanım durumuna eklemek | 04 | Ayar |
| 5 | Eksik test çağrılarını rol sahibi hesapla tamamlamak (yalnız okuma çağrıları; yorum ve mesaj gönderimi yok) | 04 | Salt okunur çağrılar serbest; yazma çağrıları onaylı |
| 6 | Reviewer workspace + test hesapları | 02 / 04 | Test hesabı oluşturma onayı |
| 7 | Ekran kayıtları (gerçek akış) | 04 (01 arayüzünden sonra) | — |
| 8 | **Tech Provider beyanı** | 04 | **Proje sahibi, geri alınamaz** |
| 9 | Veri kullanım soruları ve ilk paket (7 izin) gönderimi | 04 | **Proje sahibi son onayı** |
| 10 | İkinci paket: yorum, mesaj, insights | 13–15 sonrası | Son onay |

## Bağımlılık notu (faz sırası önerisi)

- Adım 1–5 kod ve ayar işidir; Faz 01 (UI) ile bağımsızdır.
- App Review'ın birkaç hafta sürdüğü düşünülürse, **Faz 04'ün callback kısmının Faz 01'den önce veya paralel yapılması** önerilir.
- Ekran kayıtları ise Faz 01 arayüzünü bekler.

## Faz 04A.1 (14 Ara 2026)
- Access Verification: blog kaldırıldı diyor, docs sayfası hâlâ anlatıyor (K44) — zorunlu sayılmadı.
- Uyum callback'leri: FB data deletion etkin; diğer 5 kayıt modunda (D-014).
- Public OAuth erişimi kapalı kalır (tenant izolasyonu yok).
