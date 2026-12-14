# Sonraki Görev

**Durum (14 Ara 2026):**
- Faz 00, 00.1 ve 00.2 canlıda (`d5f4220`).
- Faz 00.3 raporlandı: READY WITH LIMITATIONS ([rapor](reports/PHASE-00.3.md)).
- Faz 00.4 raporlandı. Sıradaki faz proje sahibinin seçimine bağlı: 04A (önerilen) veya 01.

## Proje sahibinden beklenenler

1. ~~CRON_SECRET rotasyonu (S11)~~ — ✅ 14 Ara 17:25'te uygulandı ve doğrulandı.
2. **`SOCIAL_META_WEBHOOK_VERIFY_TOKEN`:** Coolify'da tanımlı değil. Meta webhook doğrulaması (GET) şu an 403 dönüyor. Bu bir ortam değişkeni değişikliği; 00.4'te webhook incelemesiyle birlikte yapılabilir.
3. **K18:** Eski yol otomasyonlarının açık kalması bilinçli mi?
4. **Kullanıcının yapacakları:**
   - 46 belirsiz Instagram kaydını platformda elle kontrol etmek.
   - TikTok "Haber | Türkiye'nin Gündemi" hesabını yeniden bağlamak.
   - Railway `crawler-tick` servisini güncel commit'e almak.
   - Hetzner 2FA'yı açmak.

## Faz 00.4 — tamamlandı ([rapor](reports/PHASE-00.4.md), READY WITH LIMITATIONS)

Bulgular:
- Advanced Access 0.
- App Review'ın ön koşulu Tech Provider beyanı; beyan geri alınamaz.
- Silme ve deauthorize callback'leri yok.
- FB Login configuration'ı yok.
- `instagram_content_publish` izni eklenmemiş.

## Önerilen sıradaki iş: Faz 04A — Meta compliance endpoint'leri (Faz 01'den önce)

Gerekçe ve kapsam: [PHASE-00.4 §29](reports/PHASE-00.4.md). Proje sahibinin seçimi bekleniyor: 04A önce mi, yoksa plandaki sırayla Faz 01 mi?

## Sonra: Faz 01 — Profesyonel admin paneli

- Plan: [ADMIN_REDESIGN.md](ADMIN_REDESIGN.md).
- Direktif §16'daki 14 öğeli navigasyon esas alınır.

**Çalışma dalı:** `claude/nahaber-social-studio-32cc1c` (worktree).
