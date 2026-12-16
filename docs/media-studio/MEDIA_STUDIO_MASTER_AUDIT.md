# Medya Stüdyosu — ana denetim (PHASE 00)

Tarih: 16 Aralık 2026 · Sürüm: `3899b68` · Kapsam: yalnız inceleme ve belge

## Sonuç

Medya Stüdyosu'nun üretim gücü geniş, ama dağınık. Altyapıyı baştan kurmak gerekmiyor. Üç konu öncelikli:

1. **Veri kaybı.** Kurgu'da son değişiklik ve başka pencerenin çalışması kaybolabiliyor; Reklam'da başarısız kayıt "Kaydedildi" görünüyor. Üçü de yerelde kanıtlandı.
2. **Dağınık gezinme.** Beş katman, iki farklı kabuk, aynı ekrana üç giriş.
3. **Denetimsiz GPU harcaması.** Dolar tavanı, tahmin ve onay yok.

## Belgeler

| Belge | Konu |
|---|---|
| [Envanter](MEDIA_STUDIO_FEATURE_INVENTORY.md) | Özellikler ve gerçek durumları |
| [Kullanılabilirlik](MEDIA_STUDIO_UX_AUDIT.md) | Tarayıcı bulguları ve kanıtlar |
| [Route haritası](MEDIA_STUDIO_ROUTE_MAP.md) | Adresler ve bilgi mimarisi |
| [Editör](MEDIA_STUDIO_EDITOR_CAPABILITIES.md) | Yetenekler, Quick ve Pro |
| [AI ve GPU](MEDIA_STUDIO_AI_GPU_AUDIT.md) | Modeller, kuyruk, riskler |
| [Arka uç](MEDIA_STUDIO_BACKEND_ARCHITECTURE.md) | Veri, motorlar, marka, yayın |
| [Maliyet](MEDIA_STUDIO_COST_ANALYSIS.md) | Gerçek harcama ve senaryolar |
| [Tasarım](MEDIA_STUDIO_DESIGN_PROPOSAL.md) | Özgün öneri |
| [Yol haritası](MEDIA_STUDIO_MASTER_ROADMAP.md) | 00.5 ve PHASE 01–10 |

## Sürüm ve güvenlik kontrolü

| Kontrol | Sonuç |
|---|---|
| Çalışma dalı | `claude/nahaber-media-studio-audit-fed246`, başlangıçta temiz |
| Denetim başında yerel, uzak canlı dal, canlı site | Üçü de `3899b68` |
| Denetim sonunda canlı site | `9ee4098` (aşağıya bakın) |
| `/api/health` | `ok` |
| Worktree | 29; 15'i kilitli veya eski oturum klasörü |
| Etkin oturum | Başında NaHaber'de çalışan başka Claude oturumu görülmedi; sonradan `claude/sorun-nedir-e4c86a` dalından canlıya yayın yapıldı. Cursor ve Codex süreci görülmedi |
| Çakışma | Belge fazı için yok |

### Denetim sırasında canlıya çıkan sürüm

Başka bir çalışma, 16 Aralık'ta üç commit'i canlıya aldı (`a94f137`, `77b9c0e`, `9ee4098`): il/ilçe seçimi, AI yazımında kaynağa sadakat ve belirsiz Reels kaydının açılması. Medya Stüdyosu ekranları, editör ve üretim kodu bu farkta yok. Fark okundu, yeni sürüm ayrıca denenmedi.

- Bulguların hiçbiri kapanmadı; B4 haber dışı içerikler için sürüyor.
- `ai-assist/route.ts` satır numaraları `3899b68` içindir.
- PHASE 01 dalı güncel canlı daldan açılmalı.

**Medya Stüdyosu bayrakları:** ekranlar canlıda açık ve Video Kütüphanesi'nin yeni sürümü görünüyor; yani iki özellik de etkin. Sunucu ayar değerleri okunmadı. `SOCIAL_WORKSPACES_ENABLED`, proje notlarına göre kapalı; bu denetimde yeniden doğrulanmadı.

### PHASE 01 ile çakışabilecek işler

| Yer | Durum |
|---|---|
| `claude/screen-recordings-audio-effects-9473a3` | Canlıdan 2 commit ileride (`reelService`, sahneler, seslendirme); 5 kaydedilmemiş dosya |
| `medya-merkezi-ui-0a5697` worktree'si | 8 kaydedilmemiş dosya (Reels stilleri) |
| `social-studio` worktree'si | 5 commit ileride; yayını Meta kararını bekliyor |
| `dev-continuation` | 1 commit ileride |
| Ana klasör | 320 kaydedilmemiş kayıt; ikisi medya dosyası |

Hiçbirine dokunulmadı. PHASE 01'den önce bu işlerin sırası belirlenmeli.

## Yöntem

- Kod incelemesi: dört alanda ayrı tarama, kritik iddiaların kaynakta yeniden kontrolü.
- Canlı panel: salt okunur 22 görünüm.
- Yerel deneme: aynı sürüm, yapay veri, kapalı dış ağ.
- RunPod: yalnız listeleme ve fatura okuma.

## Doğrulanmayanlar

- Gerçek AI/GPU üretimi ve çıktı kalitesi, gerçek paylaşım.
- Video klipli, sesli, geçişli Kurgu üretimi; yerelde yalnız fotoğraf denendi.
- Canlı ortam ayarları, `reel_jobs_owner` değeri, Coolify zamanlanmış görevleri, uygulanmış Firestore kuralları.
- Canlı yüklenme süresi, depolama boyutu, PWA'ya özgü davranış.
- `editor`, `video_editor` ve il sorumlusu hesaplarıyla ekran denemesi; yalnız kod okundu.

## Bu fazda değişmeyenler

Uygulama kodu, tasarım, bayrak, veri, bütçe ve canlı yayın değişmedi. Yalnız `docs/media-studio` eklendi.
