# Sonraki Görev

**Durum:** Faz 00 ve Faz 00.1 (lokal) bitti. Kullanıcının talimatı bekleniyor — sonraki faz kendiliğinden başlatılmaz.

## Kullanıcının karar vermesi gerekenler

0. Faz 00.1'in canlıya alınması (21 Oca 2027'den önce şart) ve `CRON_SECRET` rotasyonu (S11) — ikisi de onay ister. Bkz. [reports/PHASE-00.1.md](reports/PHASE-00.1.md).
1. Faz 04'ün öne alınması (D-004).
2. Kullanıcı işi: TikTok "Haber | Türkiye'nin Gündemi" hesabını CMS'den yeniden bağlamak.
3. Kullanıcı işi (önceden bilinen): Railway `crawler-tick` güncel commit'e alınması; Hetzner 2FA.

## Önerilen sonraki faz: Faz 01 — Profesyonel admin paneli ve navigasyon

Kapsam önerisi:
- Hootsuite, Buffer, Metricool, Sprout Social, Later, SocialPilot, Agorapulse, Publer'in herkese açık ürün sayfaları/belgeleri tarayıcıyla incelenir (abonelik satın alınmaz) → güçlü yönler notu.
- Tek "Social Studio" bilgi mimarisi: Overview · Hesaplar · Composer · Takvim · Gelen Kutusu · Topluluk · Analitik · Otomasyon · Sistem Sağlığı.
- Üç ayrı menünün (CMSSidebar Sosyal grubu, SocialAdminNav, mobil) tek kaynaktan üretilmesi; tekrar eden rotalar yönlendirme ile birleştirilir (eski URL'ler çalışmaya devam eder).
- Hesap Merkezi yeniden adlandırma (D-005), koyu tema eksikleri (K10), menü/yetki uyumsuzluğu (K13).
- Loading/empty/error durumları, mobil Safari/Chrome taşma testleri.
- Kabul: mevcut tüm sosyal sayfalar yeni navigasyondan erişilebilir, eski URL'ler 200/yönlendirme, testler + tsc yeni hata yok, mobil ekran görüntüleri.

Çalışma dalı: `claude/nahaber-social-studio-32cc1c` (worktree). Production deploy yok.
