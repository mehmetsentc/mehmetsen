# Sonraki Görev

**Durum (14 Ara 2026):**
- Faz 00, 00.1 ve 00.2 canlıda (`d5f4220`).
- Faz 00.3 raporlandı: READY WITH LIMITATIONS ([rapor](reports/PHASE-00.3.md)).
- Sıradaki faz **00.4 — Meta Public Access Readiness**. Ayrı onayla başlar; kendiliğinden başlatılmaz.

## Proje sahibinden beklenenler

1. **CRON_SECRET rotasyonu (S11):** Uygulama planı [PHASE-00.3 §26](reports/PHASE-00.3.md) içinde. Rotasyon "uygula" denildiği an yapılır. Bu faz için yazılı Faz 00.3 talimatı oturumda yok; bu yüzden kapsamı teyit edilmeden production secret değiştirilmedi.
2. **`SOCIAL_META_WEBHOOK_VERIFY_TOKEN`:** Coolify'da tanımlı değil. Meta webhook doğrulaması (GET) şu an 403 dönüyor. Bu bir ortam değişkeni değişikliği; 00.4'te webhook incelemesiyle birlikte yapılabilir.
3. **K18:** Eski yol otomasyonlarının açık kalması bilinçli mi?
4. **Kullanıcının yapacakları:**
   - 46 belirsiz Instagram kaydını platformda elle kontrol etmek.
   - TikTok "Haber | Türkiye'nin Gündemi" hesabını yeniden bağlamak.
   - Railway `crawler-tick` servisini güncel commit'e almak.
   - Hetzner 2FA'yı açmak.

## Faz 00.4 — Meta Public Access Readiness (önerilen kapsam)

- **Meta Developer paneli (salt okunur):**
  - Dört kullanım durumunun Özelleştir ekranlarında izin başına Standard/Advanced, App Review uygunluğu, bağımlılıklar ve test çağrısı gereksinimi.
  - Facebook Login for Business: Configurations, scope ve redirect'lerin kodla karşılaştırılması.
  - WhatsApp kullanım durumunun eklenebilirliği; yalnız inceleme, ekleme yapılmaz.
  - Tech Provider ve Access Verification gereksinimi.
  - Data Use Checkup, Privacy, Data Deletion ve Uninstall alanları.
- **Belgeler:**
  - `META_PUBLIC_ACCESS_PLAN.md`
  - `META_PERMISSION_MATRIX.md` (izin başına 12 sütun)
  - `META_APP_REVIEW_PACK.md` (İngilizce + Türkçe)
  - `TECH_PROVIDER_STATUS.md`
  - `OAUTH_PUBLIC_FLOW.md`
  - `DATA_DELETION_COMPLIANCE.md`
  - `WHATSAPP_ONBOARDING.md`
- **Eksik callback'lerin tasarımı:** Data Deletion, Deauthorize ve Threads Uninstall/Delete. İmza doğrulamalı uygulama Faz 04'te.
- **Kabul:**
  - Panel ekran görüntüleri maskelenmiş olarak `evidence/phase-00.4/` altında.
  - Her izin için kaynaklı durum.
  - Hiçbir başvuru gönderilmez, hiçbir ayar değiştirilmez.

## Sonra: Faz 01 — Profesyonel admin paneli

- Plan: [ADMIN_REDESIGN.md](ADMIN_REDESIGN.md).
- Direktif §16'daki 14 öğeli navigasyon esas alınır.

**Çalışma dalı:** `claude/nahaber-social-studio-32cc1c` (worktree).
