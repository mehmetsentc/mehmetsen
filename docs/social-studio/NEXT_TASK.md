# Sonraki Görev

**Durum:** Faz 00 (genişletilmiş 2. tur) ve Faz 00.1 (lokal) bitti. Kullanıcının talimatı bekleniyor — sonraki faz kendiliğinden başlatılmaz.

## Kullanıcının karar vermesi gerekenler

0. Faz 00.1'in canlıya alınması (21 Oca 2027'den önce şart) ve `CRON_SECRET` rotasyonu (S11) — ikisi de onay ister.
1. **Faz 00.2 — Acil güvenlik** (aşağıda) önce mi yapılsın?
2. Coolify'da `SOCIAL_META_WEBHOOK_VERIFY_TOKEN` tanımlanması (ortam değişkeni — onay).
3. Eski yol otomasyonlarının (Otomatik Post / Hikâye / Yayında anlık) açık kalması bilerek mi? (K18)
4. 46 belirsiz Instagram kaydının platformda elle kontrolü (kullanıcı işi; otomatik tekrar yapılmaz).
5. Kullanıcı işi: TikTok "Haber | Türkiye'nin Gündemi" yeniden bağlama; Railway `crawler-tick` güncel commit; Hetzner 2FA.

## Önerilen: Faz 00.2 — Acil güvenlik ve veri doğruluğu (lokal)

- S12: yayın yapan rotalarda (`test-facebook`, `cron/social`, `cron/social-automation`, benzerleri) GET kaldırılır veya yalnız cron sırrıyla çalışır; `ai:use` yayın için yetki sayılmaz. Regresyon testi: `author` rolü GET → 401/405.
- S4: `update-token` ve `token` uçları düz metin yazmayı bırakır (şifreli depoya yazar ya da kapatılır), sır karşılaştırması `secretsEqual`, denetim kaydı.
- S15: kalan `===` CRON_SECRET karşılaştırmaları; OAuth callback sonrası bağlama çerezi silinir.
- K3: kuyruk ekranı `orderBy(createdAt desc)` ile okur. K17: belirsiz sayacı tek kaynaktan.
- Kabul: yeni testler + mevcut sosyal suite geçer, tsc yeni hata yok, canlı deploy yok.

## Sonra: Faz 01 — Profesyonel admin paneli ve navigasyon

Kapsam önerisi:
- Uygulanacak plan: [ADMIN_REDESIGN.md](ADMIN_REDESIGN.md) (rakip analizi Faz 00'da tamamlandı).
- Tek "Social Studio" bilgi mimarisi: Overview · Hesaplar · Composer · Takvim · Gelen Kutusu · Topluluk · Analitik · Otomasyon · Sistem Sağlığı.
- Üç ayrı menünün (CMSSidebar Sosyal grubu, SocialAdminNav, mobil) tek kaynaktan üretilmesi; tekrar eden rotalar yönlendirme ile birleştirilir (eski URL'ler çalışmaya devam eder).
- Hesap Merkezi yeniden adlandırma (D-005), koyu tema eksikleri (K10), menü/yetki uyumsuzluğu (K13).
- Loading/empty/error durumları, mobil Safari/Chrome taşma testleri.
- Kabul: mevcut tüm sosyal sayfalar yeni navigasyondan erişilebilir, eski URL'ler 200/yönlendirme, testler + tsc yeni hata yok, mobil ekran görüntüleri.

Çalışma dalı: `claude/nahaber-social-studio-32cc1c` (worktree). Production deploy yok.
