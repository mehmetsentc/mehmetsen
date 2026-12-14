# NaHaber — ajan kuralları

Bu dosya `.cursor/rules/deploy-cost-local-first.mdc` ile aynı kuralları Claude oturumları için tekrarlar.


# Deploy cost gate (local-first)

## Workflow (zorunlu)

1. **Lokal:** Tüm değişiklikler, izleme ve doğrulama önce lokalde yapılır. Gün içinde production deploy yok.
2. **Onay:** Kullanıcı açıkça deploy onaylamadan `[deploy]` / `[force-deploy]` commit veya push yapma.
3. **Batch:** Onay gelince biriken iş **tek commit + tek push** ile gider (`[deploy]` mesajında).

## Agent kuralları

- Kullanıcı “deploy et / push [deploy] / canlıya al” demeden **asla** `[deploy]` veya `[force-deploy]` kullanma.
- Ara commit’lerde `[deploy]` yazma; local accumulation varsayılanıdır.
- Onay sonrası: `npm run deploy:allowed` (slot varsa) → tek batch commit → push.
- Acil override yalnızca kullanıcı isterse: `[force-deploy]` veya `FORCE_DEPLOY=1`.

## Vercel

- `ignoreCommand` → `node scripts/vercel-ignored-build.mjs`
- `[deploy]` yoksa build atlanır; günde en fazla ~2 prod build (24s pencere).
- Docs/markdown-only değişiklikler build tetiklemez.

## SEO etkisi (SEO-10, 7 Eki 2026)

- `[force-deploy]` da günde **en fazla 1** olmalı. Her deploy JS dosya hash'lerini değiştiriyor; Googlebot taramasının ~%70'i JS dosyalarına gidiyor ve yeni haber HTML'ine az bütçe kalıyor (GSC Tarama istatistikleri). 3–6 Eki'de ~12 force-deploy oldu.
- Finops/SEO düzeltmeleri acil değilse biriktirilip tek batch commit ile çıkılsın.

## Deploy etiketleri ve maliyet (FinOps 21–25 Kas 2026)

Her production deploy ISR ve süreç içi önbellekleri sıfırlar. 17–25 Kas'ta günde 10+ deploy, Vercel'i ≈$4 → ≈$6/gün'e çıkardı.

| Etiket | Ne zaman | Sınır |
|---|---|---|
| `[deploy]` | Normal toplu yayın | 24 saatte 1 |
| `[force-deploy]` | Onaylı, acil olmayan yayın | 24 saatte 2 |
| `[hotfix]` | Kullanıcıların gördüğü bir hata (bozuk sayfa, yanlış içerik) | 24 saatte 6 |
| `[hotfix-urgent]` | **Yalnız site ya da kritik akış çöktüğünde** (500, boş sayfa, yayın durdu) | sınırsız |
| `[preview]` | Preview deploy gerekiyorsa (production dışı dal) | etiketsiz Preview build alınmaz |

- Tasarım, metin ve yeni özellik düzeltmeleri `[hotfix-urgent]` değildir. Biriktirilip tek commit ile çıkılmalıdır.
- Aynı commit'i hem production dalına hem feature dalına push etmeyin. Feature dalı yalnız `[preview]` ile build alır.

---

# Çalışma kuralları (NaHaber_Smm / Cowork geçiş — 4 Ara 2026)

## Genel davranış

- Kullanıcıyla her zaman Türkçe konuş. Açık ve kısa ol.
- "Tamamlandı" yalnız doğrulanmış sonuç için kullanılır; doğrulanmamış şeyi doğrulandı gibi gösterme. Mock ekranı gerçek entegrasyon gibi sunma.
- Her işin sonunda bildir: incelenen/değiştirilen yerler, tamamlanan davranış, yapılan doğrulamalar ve sonuçları, kalan engeller, sonraki somut adım.
- Token, uygulama sırrı, imzalı URL veya kişisel bilgiyi çıktıda ve loglarda gösterme. `.env.local` içindeki üretim bilgilerini kullanma.

## Sosyal medya / içerik kısıtları

- Instagram, Facebook, Threads, TikTok, YouTube hesaplarında **ASLA** paylaşım yapma. Canlıda yalnız okuma ve iç deneme videosu üretimi serbesttir.
- TikTok: gizlilik her gönderide elle seçilir (varsayılan yok); kullanıcı onayı şart; tek tuşla gönderime dahil değil.
- Kaynak sitelerden alınan videolar yayın hakkı ister; kaynak başına video ayarı varsayılan kapalı.
- YouTube videosu indirme.
- Tarayıcıda onay penceresi (confirm dialog) tetikleme.
- Karakterler ve süper kahramanlar özgün olmalı (Marvel/DC yok).

## Onay gerektiren işlemler

- Ücretli servis kullanımı.
- Hesap/ayar değişikliği.
- Railway CPU, owner flag, crawler sıklık/limit ortam değişkenleri.
- Yeni ücretli TTS kullanımı.

## Depo ve dallar

- **Çalışma worktree:** `~/nahaber/.worktrees/etkinlik-video` — dal: `feat/etkinlik-video`
- **Canlı dal:** `claude/nahabber-project-architecture-NZhLO` (Vercel bu daldan yayınlar)
- **Yayına alma komutu:** `bash ~/nahaber/.worktrees/push_etkinlik_video.command`
  (feat/etkinlik-video'yu hem kendi dalına hem canlı dala gönderir — önce kullanıcıya sor)
- Ana checkout'taki commit edilmemiş değişikliklere dokunma.
- Commit mesajları `[hotfix-urgent]` ile başlar.

## Kontrol komutları (worktree içinden)

```bash
# Tip denetimi
../../node_modules/.bin/tsc -p tsconfig.json --noEmit --incremental false

# Testler
../../node_modules/.bin/vitest run --config .tmpv/vitest.src.mts <yollar>
```

**Bilinen bozuk testler (yeni hata sayma):** reels12 (2), reels16, reelsT2 (2), aiPublish concurrency, p17_14a Evrensel, urlMemory TEST 7, phase4e vercel.json cron.

## Canlı ortam

- **Site:** https://www.nahaber.com — canlı sürüm: `/api/health` → `"version"` alanı
- Canlıda kontrol: Chrome ile yönetici oturumunda, yalnız okuma
- **Vercel:** takım `shenteam1`, proje `nahaber`
- **Railway:** proje `nahaber-workers`; `crawler-tick` servisi eski commit'te çalışıyor (kullanıcı "Deploy Latest Commit" yapacak)

## Yayında olmayan son commit

`450120c` — Video tarzları: "Altyazılı Haber" ve "Orijinal Ses + Altyazı".
- Dosyalar: `src/lib/reels/renderScenes.ts`, `scenePlan.ts`, `reelTemplates.ts`, `reelService.ts`
- Yayına alındıktan sonra: birden fazla video+fotoğraflı gerçek haberle iç deneme videosu üret, sonucu göster (paylaşım yok)

## Bekleyen işler

1. `450120c` yayına alınması + canlı denemesi
2. Railway `crawler-tick` → güncel commit (kullanıcı işi; hatırlat)
3. Crawler kapasitesi: A) daha sık tur, B) tur başına sınır artırıp paralel çekme, C) ikisi — onay bekliyor (ücret/ayar değişikliği)
4. Videolarda trend renkler (yapılmadı)
5. İsteğe bağlı: hesaplara dil etiketi; Kürtçe TTS araştırması (ücretli, önce sor)
6. Metinden Video editöründeki müzik seçimi müzik deposuna bağlı değil

## Son yapılanlar (ayrıntı: git log)

Toplu onay düzeltmesi, kategori sesleri (sabit ses, Stüdyo ayarları), müzik deposunda varsayılan müzik, onayda düzenlemelerin korunması, çok görselli slayt ve oran bazlı görsel yerleşimi, Reels Stüdyosu yeni düzeni, kaynaklarda "Şimdi dene" canlı testi, ham haber görsel temizliği, ses türü başına kota sayaçları.

---

# Social Studio — güncel ana direktif (14 Ara 2026)

Tam metin: `docs/social-studio/MASTER_DIRECTIVE.md`. Faz durumu: `docs/social-studio/MASTER_PLAN.md`, sıradaki iş: `docs/social-studio/NEXT_TASK.md`. Önceki kurallar geçerli; çelişkide bu bölüm önceliklidir.

- **Hedef:** NaHaber içinde Hootsuite/Metricool/Buffer/Sprout seviyesinde, çok kiracılı Social Studio. Yeni repo yok, ikinci yayın motoru yok, mevcut sistemler korunur.
- **Kesin hedef:** Kullanıcı hesap bağlamak için Meta'da tester olmak zorunda kalmamalı. Yalnız resmî OAuth, SDK ve API kullanılır; şifre toplanmaz.
- **Operasyon yetkisi:** Chrome, MCP, terminal, kod, test, feature branch commit/push, staging, developer panellerini inceleme, form hazırlama. Küçük işler için onay istenmez; tarayıcıda yapılabilen iş kullanıcıya yaptırılmaz. CAPTCHA/2FA atlatılmaz, şifre ve 2FA kodu istenmez.
- **Son onay gerekenler** (hazırlığı yap, son adımı bırak):
  - bağlayıcı sözleşme kabulü
  - App Review son gönderimi
  - ücretli paket alımı veya ücretli WhatsApp mesajı
  - gerçek müşteriye mesaj
  - hesap bağlantısı kaldırma veya token iptali
  - production veri silme ya da toplu migration
  - yetkilendirilmiş kapsam dışı production release
  - Meta uygulaması veya tester silme
  - geri alınamaz altyapı değişikliği
- **Koruma:** 65 hesap, tester hesapları ve mevcut Meta uygulaması (App ID 1854667422370044) korunur. İkinci Meta uygulaması açılmaz. Eski Onyeditivi bağlantıları ve tokenların okunabilirliği korunur. Haber otomasyonları izinsiz değişmez. YouTube desteği bozulmaz.
- **Kavram ayrımı:** Published ≠ Business Verification ≠ App Review ≠ Advanced Access. Published durumu public erişimin kanıtı sayılmaz. İzin "tanımlı" ile "onaylı" ayrı raporlanır.
- **Yayın:** Belirsiz yayın otomatik tekrar gönderilmez. API'nin başarılı dönmesi tek başına yayın kanıtı değildir. Desteklenmeyen özellik destekleniyor gibi gösterilmez. Olmayan metrik 0 değil NOT_AVAILABLE / PERMISSION_REQUIRED / NOT_SYNCED gösterilir.
- **Faz sırası:**
  - 00.3 Production Stabilization
  - 00.4 Meta Public Access Readiness
  - 01 Admin UI
  - 02 Multi-Tenant
  - 03 Account Center
  - 04 Meta App Review
  - 05–10 FB / IG / Threads / WhatsApp / TikTok / X
  - 11–19 Composer → Launch
  - Her faz sonunda durulur, 29 başlıklı Türkçe rapor verilir (PASS / FAIL / NOT TESTED / BLOCKED; READY / READY WITH LIMITATIONS / BLOCKED).
- **Canlı altyapı notu (bu dosyadaki Vercel bölümünü günceller):**
  - Site 13 Ara 2026'dan beri Hetzner + Coolify'da.
  - Canlı dala push edildiğinde Coolify webhook ile derler. Canlı commit Coolify → Deployments'tan okunur.
  - Vercel `[deploy]` etiket kuralları artık derlemeyi belirlemez, ama deploy onayı kuralı aynen geçerlidir.
