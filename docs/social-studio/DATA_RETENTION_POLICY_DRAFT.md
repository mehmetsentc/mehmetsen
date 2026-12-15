# Veri Saklama Politikası — TASLAK

Kontrol tarihi: 14 Ara 2026. **Hukuki onay yok; yayına alınmadı.** KVKK/GDPR değerlendirmesi hukukçu gerektirir.

| Veri | Kaynak | Platform yetkisi kaldırılınca (bugün) | Önerilen saklama |
|---|---|---|---|
| Şifreli erişim token'ı | `socialAccountSecrets` | **Silinir** (otomatik) | Bağlantı süresince |
| Hesap profili (ad, kullanıcı adı, izinler) | `socialAccounts` | **Temizlenir**, kayıt `disabled` | Kimlik + sahiplik: tekrarlı yayını önlemek için 12 ay, sonra sil |
| Yayın defteri | `socialPublishRecords` | Korunur | 24 ay, sonra hesap kimliği anonimleştirilir |
| Audit log | `cmsAuditLogs` | Korunur (kişisel alan yok) | 24 ay |
| DM'ler | `socialMessages` | Korunur (90 gün mevcut kuralı) | 90 gün (mevcut) — yetki kaldırılınca hemen silinmeli (Faz 09 işi) |
| Konuşmalar | `socialConversations` | Korunur | DM ile aynı |
| Yorumlar | `socialComments` | Korunur | Onaylı ve sitede yayınlanmış olanlar hariç 90 gün; yetki kaldırılınca silinmeli |
| Etkileşim sayıları | `socialEngagement*` | Korunur | Toplu sayılar kişisel değil; 24 ay |
| Webhook olayları | `socialWebhookEvents` | 4 gün sonra düşer | 4 gün (mevcut) |
| Otomasyon işleri | `socialAutomation*` | Kuyruktakiler iptal | 90 gün |
| Medya meta verisi | storage | Etkilenmez (NaHaber içeriği) | NaHaber içerik politikası |
| Uyum talepleri | `socialComplianceRequests` | Hash'li kimlik + durum | 3 yıl (talebin karşılandığının kanıtı) |
| Postgres (Neon) | sosyal tablo yok (Faz 00 denetimi) | — | — |
| Önbellek | süreç içi | Yeniden başlatmada düşer | — |

## Açık işler

- DM/yorum için otomatik silme işi (`platform_deauthorized` sonrası) — Faz 09/13.
- Anonimleştirme işi — Faz 02 sonrası.
- `completed` durumunu yazan yönetici işlemi — Faz 04B.

## Gizlilik politikası taslak eklemeleri (yayına alınmadı)

Mevcut `/gizlilik` metninde eksikler: YouTube, yapay zekâ ile metin işleme (sağlayıcılar), barındırma/altyapı sağlayıcıları (Hetzner, Cloudflare, Firebase, Neon), sosyal hesap verisi saklama süreleri, DM ve yorum işleme, GDPR hakları, otomatik platform silme talepleri. Önerilen bölüm başlıkları:

1. Bağlanan sosyal hesaplar ve resmî OAuth (şifre alınmaz).
2. İşlenen platform verileri (profil, izinler, yayın sonuçları, yorum/mesaj — yalnız etkin özelliklerde).
3. Token güvenliği (AES-256-GCM, yalnız sunucu).
4. Yapay zekâ kullanımı (hangi veriler, hangi sağlayıcılar — proje sahibi listeyi doğrulamalı).
5. Saklama süreleri (yukarıdaki tablo onaylanınca).
6. Bağlantı kaldırma ve platform üzerinden silme (onay kodu, durum sayfası).
7. Hizmet sağlayıcılar.
8. Kullanıcı hakları (KVKK m.11, GDPR) ve başvuru adresi.

Gerçekte uygulanmamış özellik (ör. DM'nin anında silinmesi) metinde vaat edilmemeli.

## Faz 04B (15 Ara 2026)

Süreler hâlâ öneri; otomatik silme işi yok. Bu yüzden gizlilik metni taslağında yalnız bugün uygulanan süreler yazıldı. Metin: [PRIVACY_TEXT_DRAFT](PRIVACY_TEXT_DRAFT.md).
