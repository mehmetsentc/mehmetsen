# WhatsApp Business Onboarding — Ön İnceleme

Tarih: 14 Ara 2026, Faz 00.4. Salt okunur inceleme.

## Panel

- NaHaber uygulamasında WhatsApp kullanım durumu yok.
- "Add use cases" listesinde **"Connect with customers through WhatsApp"** seçilebilir durumda. Açıklama: "Business portfolio required".
- NaHaber'in bir business portföyü var: Nahaber.com, Business ID 2336971783509609.
- Kullanım durumu **eklenmedi**. Ekleme bir ayar değişikliğidir ve gerekirse WhatsApp şartlarının kabulünü getirir; direktif §5 gereği onaya bağlıdır.

## Müşteri hesabı bağlama modeli (Faz 08'de resmî belgelerle doğrulanacak)

- **Embedded Signup:** Müşteri kendi WhatsApp Business hesabını (WABA) ve telefon numarasını NaHaber üzerinden bağlar. Bu akış Tech Provider statüsü gerektirir (bkz. `TECH_PROVIDER_STATUS.md`).
- **İzinler:** `whatsapp_business_management`, `whatsapp_business_messaging`. Gerekirse `business_management`.
- **Ücretlendirme:** Ücret, şablon mesaj kategorisine göre müşterinin veya NaHaber'in faturasına yazılır. Faturalama modeli (müşteri kendi kartı mı, NaHaber mi) proje sahibinin kararıdır.
- **Kurallar:**
  - 24 saatlik müşteri hizmeti penceresi.
  - Pencere dışında yalnız onaylı şablon gönderilir.
  - Opt-in zorunludur.
- **Yasak:** Kişisel WhatsApp hesabı, Status ve Kanallar yönetilmez. QR veya WhatsApp Web otomasyonu yapılmaz.

## Sonraki adım

1. Faz 08 başında resmî belgelerden güncel izin adları, Embedded Signup sürümü ve fiyatlar doğrulanır.
2. Kullanım durumunun eklenmesi ve test numarası için proje sahibinden onay alınır.
