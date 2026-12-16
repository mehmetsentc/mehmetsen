# Medya Stüdyosu — AI ve GPU denetimi (Görev G)

Hiçbir üretim ya da GPU başlatılmadı, ücretli çağrı yapılmadı. Fiyatlar RunPod hesabındaki salt okunur kayıttan (kart A100 SXM, **$2,19/saat**) ve koddaki süre tahmininden hesaplandı. Süre tahminleri canlı ölçümle doğrulanmadı.

## Üretim türleri

| Üretim türü | Model | Sağlayıcı | GPU/API | Tahmini maliyet | Kuyruk | Çıktı | Durum |
|---|---|---|---|---|---|---|---|
| Görsel (1 adet) | Z-Image-Turbo | RunPod | GPU | ~$0,01 | `aiStudioJobs` | JPG | NOT VERIFIED |
| AI video (~5 sn) | Wan2.2-TI2V-5B | RunPod | GPU | ~$0,18; iyi kalite ~$0,24 | aynı | MP4 | NOT VERIFIED |
| Film (8 sahne) | Wan2.2 + TTS | RunPod | GPU | ~$1,03 | aynı | MP4 | NOT VERIFIED |
| Videodan video | Wan2.2 | RunPod | GPU | ~$0,33 | aynı | MP4 | NOT VERIFIED |
| Konuşan avatar (10 sn) | InfiniteTalk / Wan2.1-14B | RunPod | GPU | ~$0,21 (belirsiz, aşağıya bakın) | aynı | MP4 | NOT VERIFIED |
| Spikerli haber (~50 sn) | görsel + avatar + birleştirme | RunPod | GPU | ~$0,71 | aynı | MP4 | NOT VERIFIED, risk G1 |
| Çizgi skeç | görsel + TTS + birleştirme | RunPod | GPU | plana bağlı | aynı | MP4 | NOT VERIFIED, risk G1 |
| Uzun video (8 dk) | görsel + anlatım | RunPod | GPU | ~$0,55 | aynı | MP4 + altyazı | NOT VERIFIED |
| Video çevirisi | Whisper + LLM + TTS | RunPod | GPU + LLM | ~$0,15 + LLM | aynı | MP4; dudak eşleme yok | NOT VERIFIED |
| Seslendirme (1.000 karakter) | Trendyol-TTS, VoxCPM2 | RunPod | GPU | ~$0,06 | aynı | ses | NOT VERIFIED |
| Müzik (60 sn) | ACE-Step 1.5 XL | RunPod | GPU | ~$0,09 | aynı | ses | NOT VERIFIED |
| Kalite artırma | Real-ESRGAN | RunPod | GPU | ~$0,05 | aynı | MP4 | NOT VERIFIED |
| Haber sesi | Google Cloud TTS | Google | API | ücretsiz kota, %95'te durur | iş içinde | ses | Canlıda kota görünüyor |
| İfadeli ses, reklam, liste | Gemini 2.5 Flash TTS | Google | API | $0,5 / $10 (1M giriş / çıkış); varsayılan tavan $10/ay | iş içinde | ses | NOT VERIFIED |
| Karakter, hikâye görseli | FLUX.1-schnell, yoksa Gemini | Cloudflare / Google | API | $0 ya da $0,039–0,07; tavan $15/ay | istek içinde | görsel | Canlıda Cloudflare kapalı, Gemini kullanılıyor |
| Sahne canlandırma | pruna/p-video | Cloudflare | API | $0,02/sn, taslak $0,005/sn; tavan $5/ay | iş içinde | MP4 | NOT VERIFIED |
| Metin | Claude Haiku → DeepSeek → (kapalıysa yok) Gemini | çeşitli | API | fiyat ayarlanmadıysa yalnız token sayılır | istek içinde | metin | Canlıda 402 hatası görüldü |

Kodda iş türü bulunmayanlar: yönergeyle görsel düzenleme, AI ses efekti.

**Gerçek oturum maliyeti daha yüksektir.** Ekrana göre açılış 5–10 dakika sürer, iş bitince GPU 10 dakika daha açık kalır. Bu tek başına **$0,55–0,73** eder. $0,18'lik tek bir video gerçekte ~$0,75–0,90 tutar. Arka arkaya gönderilen işler bu payı bölüşür.

**Avatar tahmini tutarsız:** hesap formülü 10 sn için ~340 sn verir, ekran metni "1 sn ≈ 70 sn GPU" der (700 sn, ~$0,43), L40S ölçümü 6,7 sn için 1.009 sn'dir. Bütçe ekranından önce gerçek ölçüm gerekir.

## GPU yaşam döngüsü

| Konu | Bugün |
|---|---|
| Açılış | İş gönderilince otomatik. Sıra: A100 SXM, A100 PCIe, H100, L40S |
| Kapanış | 10 dk boşta; en çok 4 saat, iş sürerken 10 saat |
| Takılma | Açılış 25 dk, sinyal kesilmesi 6 dk, model yükleme 35 dk |
| Model önbelleği | Kalıcı disk |
| Kuyruk | FIFO, tek işçi, aynı anda tek iş |
| İptal | Yalnız sıradaki iş; çalışan iş iptal edilemez |
| Tekrar deneme | Elle, yeni iş olarak |

## Bulgular

| # | Öncelik | Bulgu | Kaynak |
|---|---|---|---|
| G1 | Yüksek | Spikerli haber ve Çizgi skeç `compose.py` ister; sunucuya gönderilen listede bu dosya, fontlar ve logo yok. Diske elle kopyalanmadıysa çalışmaz | `ai-studio/worker/route.ts:37`, `worker.py:914-919` |
| G2 | Yüksek | GPU için günlük/aylık dolar tavanı, kullanıcı sınırı ve kapatma anahtarı yok. Tek tık GPU açar; dolar tahmini ve onay gösterilmez | `admin/ai-studio/route.ts:107-177` |
| G3 | Yüksek | GPU bekçisi zamanlanmış görevde değil; yalnız panel açıkken ya da işçi sinyal verince çalışır. Sunucunun kendi güvenlikleri var, ama silme 6 denemede başarısız olursa açık kalır | `store.ts:139`, `start.sh:40-49` |
| G4 | Orta | Çöken iş sayaç olmadan yeniden sıraya girer; sonsuz döngü riski | `store.ts:112-133` |
| G5 | Orta | DeepSeek 402 hatası zincirin son halkası: önce Claude denenir, olmazsa DeepSeek. Hatayı almak için Claude'un da cevap vermemiş olması gerekir. `3899b68` Claude isteklerindeki bir hatayı düzeltti; 402'nin hâlâ sürüp sürmediği NOT VERIFIED | `claudeFirst.ts`, `ai-assist/route.ts` |
| G6 | Orta | Çıktılar için saklama süresi ya da otomatik temizlik yok | `store.ts:233` |
| G7 | Orta | Klon ses rızası kendi beyanı; yükleyen kendi sesini onaylayabilir. Çeviride konuşanın sesini kullanma rızası kaydedilmiyor | `voices.ts:84-106`, `model.ts:533` |
| G8 | Orta | Fotoğraflı karakterde yüz kullanım rızası sorulmuyor, fotoğraf herkese açık oluyor | `characterStore.ts:83-95` |
| G9 | Orta | Hassas haberde B-roll üretilebiliyor, ama Reels'te kullanımı engelli: ücretli klip boşa gidebilir | `ai-studio/route.ts:259` |
| G10 | Düşük | Sağlayıcı anahtarları adres parametresinde gidiyor; kayıtlara düşebilir | `ai-assist/route.ts:258` |

## Kullanıcı ekranı ile GPU yönetiminin ayrılması

Bugün içerik üretmek ve GPU'yu yönetmek aynı izne bağlı: `system:settings` (süper admin, genel yayın yönetmeni).

**Üretici görür:** hazır / hazırlanıyor / sıradaki yeri, tahmini dakika, tahmini dolar, kalan aylık hak.

**Yönetici görür:** kart türü, saat ücreti, bakiye, açma-kapama, sıcak tutma, günlük, modeller, tavanlar.

`AiStudio.tsx:337-384` bağımsız bir bloktur ve taşınabilir. Arayüzü gizlemek yetmez: GET yanıtı bakiyeyi ve günlüğü de gönderdiği için API de ayrılmalıdır.

## Hedef akış

İstek → yetki → tavan denetimi → dolar tahmini ve onay → ücretin ayrılması → kuyruk → GPU → çıktı denetimi → gerçek ücretin yazılması → temizlik. Mevcut ses ve görsel bütçe defterlerindeki "ayır, sonra iade et" yöntemi GPU'ya genişletilir (EXTEND); ikinci sistem kurulmaz.
