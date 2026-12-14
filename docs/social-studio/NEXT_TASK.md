# Sonraki Görev

**Durum:** Faz 00 bitti. Kullanıcının talimatı bekleniyor — sonraki faz kendiliğinden başlatılmaz.

## Kullanıcının karar vermesi gerekenler

1. Faz sıralaması önerisi (D-004): "Faz 00.1 Kritik bakım" eklensin mi, Faz 04 öne alınsın mı?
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
