# Gerçek OAuth Testleri — Faz 04B

**Durum (15 Ara 2026):**

| Kapsam | Sonuç |
|---|---|
| Mevcut kurumsal hesaplarda gerçek OAuth yeniden bağlama (canlı panel, `783b720`) | PASS, üç platform |
| İnceleme alanında gerçek OAuth | Facebook PASS (16 Ara, Marmara Nahaber, 5 izin verildi; bağlanan kişi uygulamada rol sahibi). Instagram ve Threads NOT TESTED: boşta hesap yok |

## Canlı yeniden bağlama sonuçları

Proje sahibi yeni hesap açamadı (Meta sınırı) ve bu üç mevcut hesabı seçti; yeniden bağlamayı açıkça onayladı.

| | Facebook Sayfası | Instagram | Threads |
|---|---|---|---|
| Hesap | Çanakkale NaHaber | canakkale.nahaber | onyeditivi |
| Resmî giriş ekranı, doğru hesap | PASS | PASS | PASS |
| Yayın izinleri yeniden doğrulandı | 22:58 | 23:00 | 23:01 |
| Yeni anahtarla platform okuması | PASS | PASS | PASS |
| Yeni bitiş | Süresiz | 13.02.2027 | 13.02.2027 |
| Sahiplik (İl ekibi · Çanakkale) | Aynı | Aynı | Aynı |

Toplam hesap 65 / hazır 65, öncesi ve sonrası aynı. Yayın yapılmadı. Giriş ekranları "daha önce bağladınız" ekranıydı; ilk kez izin verme ekranı görülmedi. Bu hesaplar kurumsal kayıtta olduğu için inceleme alanına bağlanamaz ve Meta inceleyicisine açılamaz. Facebook için yedek aday: Marmara Nahaber Sayfası (panelde kayıtlı değil).

## Gerekli test hesapları (proje sahibi açar)

| | Facebook Sayfası | Instagram | Threads |
|---|---|---|---|
| Tür | Yeni, sıradan Sayfa | Profesyonel (İşletme ya da İçerik Üretici) | Herkese açık profil |
| Öneri ad | "NaHaber Social Studio Test" | Aynı | Aynı (Instagram hesabından açılır) |
| Kim yönetir | Proje sahibinin kendi Facebook hesabı | Proje sahibi | Proje sahibi |
| Meta uygulama rolü | Gerekmez; yönetici zaten rol sahibi | Instagram Tester daveti + kabul | Threads Tester daveti + kabul |
| İzinler | pages_show_list, pages_read_engagement, pages_manage_posts | instagram_business_basic, instagram_business_content_publish | threads_basic, threads_content_publish |
| Görünürlük | Herkese açık, takipçisiz | Herkese açık, takipçisiz | Herkese açık, takipçisiz |
| Alan | Yalnız inceleme alanı | Aynı | Aynı |
| Gönderi | Metin, tek görsel | JPEG | Metin, tek görsel |

Kurallar: sahte kişi profili açılmaz. Sayfa ve profil adında "Test" geçer. Müşteri ya da haber hesabı kullanılmaz. Facebook'ta test kullanıcısı oluşturma belgede geçici olarak kapalı; gerçek kişi üzerinden Sayfa bu engele takılmaz. Instagram ve Threads için Meta'nın test kullanıcısı sistemi belgelerde bulunamadı.

Not: mevcut FB Login yapılandırması `business_management` iznini de istiyor. Yedi iznin içinde değil; başvuru kaydında görünmemesi için yapılandırmadan çıkarılıp çıkarılmayacağı testte değerlendirilecek (ayar değişikliği, onay ister).

## Denenecekler

| Adım | Facebook | Instagram | Threads |
|---|---|---|---|
| Resmî giriş ekranı | Login for Business, yapılandırma kimliğiyle | Instagram Login (bugünkü yol) | Threads OAuth |
| Verilen izinlerin platformdan okunması | ✔ | ✔ | ✔ |
| Hesap keşfi ve seçimi | Sayfa listesi | Hesap türü profesyonel mi | Profil |
| Anahtar şifreli kayıt, alan sahipliği | ✔ | ✔ | ✔ |
| Anahtar sağlığı | ✔ | ✔ | ✔ |
| Listede olmayan hesabın reddi | ✔ | ✔ | ✔ |

## Instagram Unified Login

Panel hem "Unified login" hem "Instagram login" kurulumunu gösteriyor. Mevcut 60 hesabın yolu değiştirilmedi, toplu yeniden yetkilendirme yok. Yedi izin bugünkü Instagram login yoluna ait. Ayrıntı: [INSTAGRAM_UNIFIED_LOGIN_PLAN](INSTAGRAM_UNIFIED_LOGIN_PLAN.md).

---

## Faz 04B.2 — kullanılabilir varlıklar (16 Ara 2026, salt okunur)

| Platform | Panelde | NaHaber'de | Boşta |
|---|---|---|---|
| Facebook | 19 yönetilen Sayfa | 1 (Çanakkale) | 18. Öneri: **Marmara Nahaber**, 20 takipçi, "Nahaber.com" portföyünde değil |
| Instagram | 60 test kullanıcısı | 60 | **0** |
| Threads | 1 test kullanıcısı | 1 | **0** |

"Nahaber.com" portföyünde yalnız NaHaber İstanbul Sayfası ve istanbul.nahaber var, Threads hesabı yok. Facebook test kullanıcısı oluşturma belgede kapalı.

Instagram ve Threads testi, proje sahibinin 65 hesabın dışında bir hesap göstermesine bağlı. Mevcut hesap inceleme alanına taşınmaz.
