# AI sağlayıcıları: tek rapor (NH-AI-PROVIDER-2027)

Fiyat ve kota okuma tarihi: 30 Ara 2026, resmî sayfalar. Durum: kod yerelde hazır; commit, yayın, bayrak ve gerçek anahtarla deneme **yok**. Hiçbir ücretli çağrı yapılmadı.

Panel: Sistem → API Merkezi → **AI servisleri**.

## 1. Uygulanan sağlayıcılar

| Servis | Ne için | Hak türü | Ücretsiz hak | Kart | Hak bitince | Veri eğitimde | Canlıda bugün |
|---|---|---|---|---|---|---|---|
| Google Gemini | Metin, özet, sınıflandırma, görsel analiz, senaryo; ücretli olarak görsel, video ve müzik | Yenilenen günlük hak | Metin ve ses modellerinde ücretsiz katman; günlük sınır yalnız AI Studio hesabında yazar. Görsel, Omni video ve Lyria’da ücretsiz katman yok. | İstemez | Faturalama bağlı değilse durur. Projeye faturalama bağlanırsa bütün çağrılar ücretlenir. | Kullanılabilir | Kasada; anahtar «Erişim reddedildi», sağlayıcı kapalı |
| Anthropic Claude | MERCEK araştırması, kaynak karşılaştırma, uzun metin | Ücretsiz hak yok | Opus 5.6: 4/20 $, Sonnet 5.6: 2/10 $, Haiku 5.5: 0,10/0,50 $ (1 milyon giriş/çıkış jetonu). | İster | Bakiye bitince servis isteği reddeder. | Kullanılmaz | MERCEK ayarlarında, kendi bütçesiyle |
| OpenAI | Metin ve GPT Image görsel | Ücretsiz hak yok | Ücretsiz hakkı yok. | İster | Bakiye bitince durur; otomatik yükleme açıksa karttan çeker. | Kullanılmaz | Bağlı değil |
| Groq | Hızlı metin, Whisper ile yazıya dökme | Yenilenen günlük hak | Model başına günde 100 istek ve 200.000 jeton; günde 2 saat ses. | İstemez | Durur; ertesi gün yenilenir. | Bilinmiyor | Bağlı değil |
| DeepSeek | Metin ve belge okuma | Ücretsiz hak yok | Ücretsiz hakkı yok. | Bilinmiyor | Bakiye bitince servis isteği reddeder. | Kullanılabilir | Bağlı değil |
| Mistral | Metin, belge okuma, Voxtral yazıya dökme | Ücretsiz hak yok | OCR 4.1: 1.000 sayfa 4 $. Ücretsiz deneme planının API sınırı yayımlanmamış. | Bilinmiyor | Bilinmiyor. | Bilinmiyor | Bağlı değil |
| OpenRouter | Yalnız doğrulanmış ücretsiz metin uçları | Yenilenen günlük hak | Günde 50, dakikada 20 istek. | İstemez | Durur; ertesi gün yenilenir. | Kullanılabilir | Bağlı değil |
| Cloudflare Workers AI | Metin, FLUX görsel, Whisper; kişisel veri içeren metin için tek ücretsiz seçenek | Yenilenen günlük hak | Her gün 10.000 neuron. | İstemez | Workers Free planında durur; ücretli planda ücret yazar. | Kullanılmaz | Bağlı değil |
| Black Forest Labs | FLUX görsel ve video | Ücretsiz hak yok | Ücretsiz hakkı yok. | İster | Bakiye bitince servis isteği reddeder. | Bilinmiyor | Bağlı değil |
| Recraft | İllüstrasyon, afiş ve haber görseli | Ücretsiz hak yok | API’de ücretsiz hak yok. Flash 0,007 $, V4.1 0,035 $ (görsel başına). | İster | Bakiye bitince servis isteği reddeder. | Bilinmiyor | Bağlı değil |
| fal.ai | FLUX görsel, Wan 2.7 video | Ücretsiz hak yok | Ücretsiz hakkı yok. | İster | Bakiye bitince servis isteği reddeder. | Bilinmiyor | Bağlı değil |
| Replicate | FLUX görsel | Ücretsiz hak yok | Ücretsiz hakkı yok. | İster | Karttan aylık tahsil edilir. | Bilinmiyor | Bağlı değil |
| Runware | Düşük maliyetli görsel ve video | Tek seferlik kredi | İş e-postasıyla 2 $ kredi. | İstemez | Bakiye bitince servis isteği reddeder. | Bilinmiyor | Bağlı değil |
| Runway | Gen-4, Wan 3, Kling, Hailuo, Seedance video | Ücretsiz hak yok | Başlamak için en az 10 $ kredi satın alınır. | İster | Bakiye bitince servis isteği reddeder. | Bilinmiyor | Bağlı değil |
| Google Cloud Veo | Veo 3.1 video | Ücretsiz hak yok | Ücretsiz hakkı yok. | İster | Faturaya yazılır. | Kullanılmaz | Bağlı değil |
| PixVerse | PixVerse V7 ve V6 video | Tek seferlik kredi | AWS Activate üyelerine 3.000 kredi. V6 720p sessiz 0,04 $/sn. | Bilinmiyor | Bakiye bitince servis isteği reddeder. | Bilinmiyor | Bağlı değil |
| Alibaba Model Studio | Wan 3.0 video, Wan ve Qwen görsel | Tek seferlik kredi | Singapur bölgesinde bir kez 30 saniye video, 120 görsel; 90 gün. | Bilinmiyor | «Free Quota Only» açık değilse ücret yazar. | Bilinmiyor | Bağlı değil |
| Luma | Ray 3.2 video, Uni-1 görsel | Ücretsiz hak yok | Fiyat kredi olarak yayımlanıyor; dolar karşılığı plana bağlı. | İster | Bakiye bitince servis isteği reddeder. | Bilinmiyor | Bağlı değil |
| Agnes AI | Kampanyada ücretsiz görsel ve 720p video | Ücretsiz | Şu an 0 $; bitiş tarihi yayımlanmamış. | İstemez | Bakiye yoksa durur. | Bilinmiyor | Bağlı değil |
| deAPI | Konuşan avatar, müzik, kalite artırma | Tek seferlik kredi | 5 $ kredi, 30 gün. | İster | Bakiye bitince servis isteği reddeder. | Bilinmiyor | Bağlı değil |
| Google Cloud TTS | Türkçe seslendirme (çalışan bağlantı) | Yenilenen aylık hak | Standard ve WaveNet 4’er milyon, Chirp 3 HD 1 milyon karakter. | İster | Faturaya yazılır; bu yüzden yerel kota kilidi şart. | Kullanılmaz | Yayındaki ayarlarla çalışıyor |
| Microsoft Azure Speech | Türkçe seslendirme ve 60 saniyeye kadar yazıya dökme | Yenilenen aylık hak | 500.000 karakter ve 5 saat gerçek zamanlı döküm; toplu döküm F0’da yok. | Bilinmiyor | F0 katmanında durur. | Kullanılmaz | Kasada, yalnız ses |
| Deepgram | Seslendirme ve Nova-3 yazıya dökme | Tek seferlik kredi | 200 $ kredi. | İstemez | Kart yoksa durur. | Ayardan kapatılır | Kasada, yalnız ses |
| AssemblyAI | Uzun konuşmaları yazıya dökme | Tek seferlik kredi | 50 $ kredi (yaklaşık 185 saat kayıt). | İstemez | Kart yoksa durur. | Ayardan kapatılır | Bağlı değil |
| ElevenLabs | Seslendirme; ücretli planda müzik, efekt ve yazıya dökme | Yenilenen aylık hak | Ayda 10.000 kredi yalnız kişisel kullanım; ticari yayın hakkı Starter planla başlar. | İstemez | Durur. | Bilinmiyor | Kasada, yalnız ses |
| Suno | Şarkı ve jingle | Ücretsiz hak yok | Fiyat ve kota hesap içinde. | Bilinmiyor | Bilinmiyor. | Bilinmiyor | Beklemede |
| Tavily | MERCEK için web araması | Yenilenen aylık hak | Ayda 1.000 kredi. | İstemez | Durur; ay başında yenilenir. | Bilinmiyor | Bağlı değil |
| Firecrawl | Seçilen sayfayı temiz metne çevirme | Yenilenen aylık hak | Ayda 1.000 kredi. | İstemez | Durur; ay başında yenilenir. | Bilinmiyor | Bağlı değil |
| Brave Search | Bağımsız web araması | Yenilenen aylık hak | Ayda 5 $ kredi (1.000 arama). | İster | Karttan çekilir. | Bilinmiyor | Bağlı değil |
| Google Fact Check Tools | İddia sorgusu | Ücretsiz | Ücretsiz. | Bilinmiyor | Ücretli sürümü yok. | Bilinmiyor | Bağlı değil |
| Pixabay | Hazır fotoğraf ve video | Ücretsiz | Dakikada 100 arama. | İstemez | Ücretli sürümü yok. | Bilinmiyor | Bağlı değil |
| Wikimedia Commons | Özgür lisanslı fotoğraf | Ücretsiz | Ücretsiz. | İstemez | Ücretli sürümü yok. | Bilinmiyor | Bağlı değil |
| Pexels | Hazır fotoğraf ve video | Ücretsiz | Ücretsiz. | İstemez | Ücretli sürümü yok. | Bilinmiyor | Beklemede |

Kasada ayrıca Murf, Fish Audio, Cartesia, Ditfa, Voice RSS, Sonex, Onysoft, PatientDesk, Speechify ve Inworld sesleri var; bunlara dokunulmadı. Haber hattının Groq, DeepSeek ve Gemini kullanımı da kendi yolunda aynen çalışır; bu harcama panelde görünmez.

## 2. Alınacak anahtarlar

Önerilen sıra: Cloudflare, Groq, Tavily, Agnes, Pixabay, OpenRouter, Google Fact Check, Firecrawl, AssemblyAI. Hepsi ücretsiz. Wikimedia Commons anahtar istemez; panelde «Bağla» yeterlidir.

| Servis | Alınacak anahtar | Kayıt | Anahtar sayfası |
|---|---|---|---|
| Google Gemini | Gemini API anahtarı | [Kayıt](https://aistudio.google.com) | [Anahtar](https://aistudio.google.com) |
| OpenAI (ücretli) | OpenAI API anahtarı | [Kayıt](https://platform.openai.com/api-keys) | [Anahtar](https://platform.openai.com/api-keys) |
| Groq | Groq API anahtarı | [Kayıt](https://console.groq.com/keys) | [Anahtar](https://console.groq.com/keys) |
| DeepSeek (ücretli) | DeepSeek API anahtarı | [Kayıt](https://platform.deepseek.com) | [Anahtar](https://platform.deepseek.com) |
| Mistral (ücretli) | Mistral API anahtarı | [Kayıt](https://console.mistral.ai) | [Anahtar](https://console.mistral.ai) |
| OpenRouter | OpenRouter anahtarı | [Kayıt](https://openrouter.ai/keys) | [Anahtar](https://openrouter.ai/keys) |
| Cloudflare Workers AI | Workers AI jetonu ve hesap kimliği | [Kayıt](https://dash.cloudflare.com) | [Anahtar](https://dash.cloudflare.com) |
| Black Forest Labs (ücretli) | BFL API anahtarı | [Kayıt](https://dashboard.bfl.ai) | [Anahtar](https://dashboard.bfl.ai) |
| Recraft (ücretli) | Recraft API anahtarı | [Kayıt](https://www.recraft.ai/profile/api) | [Anahtar](https://www.recraft.ai/profile/api) |
| fal.ai (ücretli) | fal API anahtarı | [Kayıt](https://fal.ai/dashboard/keys) | [Anahtar](https://fal.ai/dashboard/keys) |
| Replicate (ücretli) | Replicate jetonu | [Kayıt](https://replicate.com/account/api-tokens) | [Anahtar](https://replicate.com/account/api-tokens) |
| Runware | Runware API anahtarı | [Kayıt](https://my.runware.ai/) | [Anahtar](https://my.runware.ai/) |
| Runway (ücretli) | Runway API anahtarı | [Kayıt](https://dev.runwayml.com) | [Anahtar](https://dev.runwayml.com) |
| Google Cloud Veo (ücretli) | Hizmet hesabı JSON dosyası | [Kayıt](https://console.cloud.google.com) | [Anahtar](https://console.cloud.google.com) |
| PixVerse | PixVerse API anahtarı | [Kayıt](https://platform.pixverse.ai/) | [Anahtar](https://platform.pixverse.ai/) |
| Alibaba Model Studio | Model Studio anahtarı ve Workspace ID | [Kayıt](https://modelstudio.console.alibabacloud.com/) | [Anahtar](https://modelstudio.console.alibabacloud.com/) |
| Luma (ücretli) | Luma API anahtarı | [Kayıt](https://platform.lumalabs.ai) | [Anahtar](https://platform.lumalabs.ai) |
| Agnes AI | Agnes API anahtarı | [Kayıt](https://platform.agnes-ai.com/) | [Anahtar](https://platform.agnes-ai.com/) |
| deAPI | deAPI anahtarı | [Kayıt](https://app.deapi.ai/settings/api-keys) | [Anahtar](https://app.deapi.ai/settings/api-keys) |
| Microsoft Azure Speech | Azure Speech F0 anahtarı | [Kayıt](https://portal.azure.com) | [Anahtar](https://portal.azure.com) |
| Deepgram | Deepgram anahtarı | [Kayıt](https://console.deepgram.com/) | [Anahtar](https://console.deepgram.com/) |
| AssemblyAI | AssemblyAI anahtarı | [Kayıt](https://www.assemblyai.com/dashboard) | [Anahtar](https://www.assemblyai.com/dashboard) |
| ElevenLabs | ElevenLabs anahtarı | [Kayıt](https://elevenlabs.io/app) | [Anahtar](https://elevenlabs.io/app) |
| Tavily | Tavily anahtarı | [Kayıt](https://app.tavily.com) | [Anahtar](https://app.tavily.com) |
| Firecrawl | Firecrawl anahtarı | [Kayıt](https://www.firecrawl.dev/app/api-keys) | [Anahtar](https://www.firecrawl.dev/app/api-keys) |
| Brave Search | Brave Search anahtarı | [Kayıt](https://api-dashboard.search.brave.com) | [Anahtar](https://api-dashboard.search.brave.com) |
| Google Fact Check Tools | Google Cloud API anahtarı | [Kayıt](https://console.cloud.google.com/apis/library/factchecktools.googleapis.com) | [Anahtar](https://console.cloud.google.com/apis/library/factchecktools.googleapis.com) |
| Pixabay | Pixabay anahtarı | [Kayıt](https://pixabay.com/api/docs/) | [Anahtar](https://pixabay.com/api/docs/) |

Beklemede: **Suno**: Resmî API belgesi yalnız girişten sonra açılıyor. Hesabınızla girip belge sayfasını paylaşırsanız bağdaştırıcı yazılır; gayriresmî köprü kullanılmaz. **Pexels**: Pexels yeni anahtar vermeyi geçici olarak durdurdu ve sistemde kayıtlı Pexels anahtarı yok. Yeniden açılınca eklenecek.

## 3. Güncel liste fiyatları

Fiyatı okunamayan model yazılmadı ve kapalıdır.

| Servis | Fiyatlar |
|---|---|
| [Google Gemini](https://aistudio.google.com/docs/pricing) | `gemini-3.8-flash-tts` 9 $/1M çıktı; `gemini-3.8-flash-lite-tts` 6 $/1M çıktı; `gemini-2.5-flash-preview-tts` 10 $/1M çıktı; `gemini-2.5-pro-preview-tts` 20 $/1M çıktı; `gemini-3.8-flash` 0,75 $/1M girdi; `gemini-3.8-flash` 3,75 $/1M çıktı; `gemini-3.8-flash` 1,5 $/1M girdi; `gemini-3.8-flash` 7,5 $/1M çıktı; `gemini-3.5-flash-lite` 0,3 $/1M girdi; `gemini-3.5-flash-lite` 2,5 $/1M çıktı; `gemini-nano-banana-3` 0,035 $/görsel; `gemini-nano-banana-2.1` 0,035 $/görsel; `gemini-3-pro-image` 0,137 $/görsel; `gemini-omni-1.2-flash` 0,07 $/sn; `lyria-4` 0,1 $/istek; `lyria-3.5` 0,08 $/istek; `lyria-3-clip-preview` 0,04 $/istek |
| [OpenAI](https://developers.openai.com/api/docs/pricing) | `gpt-6-luna` 0,1 $/1M girdi; `gpt-6-luna` 0,5 $/1M çıktı; `gpt-6.1-terra` 1 $/1M girdi; `gpt-6.1-terra` 5 $/1M çıktı; `gpt-6.2-sol` 2 $/1M girdi; `gpt-6.2-sol` 10 $/1M çıktı; `gpt-image-2.6-flare` 0,045 $/görsel |
| [DeepSeek](https://api-docs.deepseek.com/quick_start/pricing/) | `deepseek-flash` 0,3 $/1M girdi; `deepseek-flash` 1,2 $/1M çıktı; `deepseek-v4-pro` 1,32 $/1M girdi; `deepseek-v4-pro` 3,96 $/1M çıktı; `deepseek-ocr` 0,000225 $/görsel |
| [Mistral](https://mistral.ai/pricing) | `mistral-large-2512` 0,5 $/1M girdi; `mistral-large-2512` 1,5 $/1M çıktı; `mistral-ocr-4-1` 0,004 $/görsel |
| [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/) | `None` 0,000011 $/NEURON |
| [Recraft](https://www.recraft.ai/pricing?tab=api) | `recraftv4_1_flash_v2` 0,007 $/görsel; `recraftv4_1` 0,035 $/görsel |
| [fal.ai](https://fal.ai/pricing) | `fal-ai/flux-2/klein/4b` 0,015 $/görsel; `fal-ai/wan/v2.7/text-to-video` 0,1 $/sn |
| [Replicate](https://replicate.com/pricing) | `black-forest-labs/flux-1.1-pro` 0,04 $/görsel; `black-forest-labs/flux-dev` 0,025 $/görsel |
| [Runware](https://runware.ai/pricing) | `runware:400@4` 0,0011 $/görsel; `prunaai:p-video@0` 0,02 $/sn |
| [Runway](https://docs.dev.runwayml.com/guides/pricing/) | `gen4_turbo` 0,05 $/sn; `gen4.5` 0,12 $/sn; `wan3` 0,1 $/sn; `kling3.0_standard` 0,09 $/sn; `hailuo3` 0,104 $/sn; `seedance2_mini` 0,15 $/sn |
| [Google Cloud Veo](https://cloud.google.com/model-garden/pricing) | `veo-3.1-lite-generate-001` 0,05 $/sn; `veo-3.1-fast-generate-001` 0,1 $/sn; `veo-3.1-generate-001` 0,2 $/sn |
| [deAPI](https://docs.deapi.ai/pricing) | `Flux_2_Klein_4B_BF16` 0,008 $/görsel; `Ltx2_5_22B_Dist_INT8` 0,018 $/sn; `Ltx2_5_22B_Dist_INT8@ses` 0,02 $/sn; `AceStep_1_5_XL_Turbo_INT8` 0,00005 $/ses sn; `RealESRGAN_x4` 0,008 $/görsel; `RealESRGAN_Vid_x2` 0,02 $/sn |
| [Google Cloud TTS](https://cloud.google.com/text-to-speech/pricing) | `standard` 4 $/1M karakter; `wavenet` 4 $/1M karakter; `chirp3-hd` 30 $/1M karakter |
| [Microsoft Azure Speech](https://azure.microsoft.com/en-us/pricing/details/speech/) | `neural` 15 $/1M karakter |
| [Deepgram](https://deepgram.com/pricing) | `flux` 45 $/1M karakter; `nova-3` 0,000097 $/ses sn |
| [AssemblyAI](https://www.assemblyai.com/pricing) | `universal-2` 0,000042 $/ses sn |
| [ElevenLabs](https://elevenlabs.io/pricing/api) | `music_v2_5` 0,0025 $/ses sn; `eleven_text_to_sound_v2` 0,002 $/ses sn; `scribe_v3` 0,000056 $/ses sn |
| [Brave Search](https://brave.com/search/api/) | `brave-web` 0,005 $/istek |

### Video modelleri

| Aile | Servis | Model | Metinden | Görselden | Süre | Çözünürlük | $/sn | 10 dakikanın tamamı | Bağlı |
|---|---|---|---|---|---|---|---|---|---|
| Wan | Alibaba | `wan3.0-video` | Var | Var | ? | 720p | ? | ? | Evet |
| Wan | Runway | `wan3` | Var | Var | 2–30 | 480p–1080p | 0,1 | 60 $ | Evet |
| Wan | fal.ai | `fal-ai/wan/v2.7/text-to-video` | Var | ? | 2–15 | 720p–1080p | 0,1 | 60 $ | Evet |
| Kling | Runway | `kling3.0_standard` | Var | Var | 3–15 | 720p | 0,09 | 54 $ | Evet |
| Veo | Google Cloud | `veo-3.1-lite-generate-001` | Var | Var | 4, 6, 8 | 720p–1080p | 0,05 | 30 $ | Evet |
| Veo | Google Cloud | `veo-3.1-fast-generate-001` | Var | Var | 4, 6, 8 | 720p–1080p | 0,1 | 60 $ | Evet |
| Veo | Runway | `veo3.1_fast` | Var | Var | 4, 6, 8 | 720p–1080p | 0,1 | 60 $ | Bilgi |
| Seedance | Runway | `seedance2_mini` | Var | Var | ? | 480p–720p | 0,15 | 90 $ | Evet |
| PixVerse | PixVerse | `v7` | Var | Var | ? | 720p | 0,0711 | 42,67 $ | Evet |
| PixVerse | PixVerse | `v6` | Var | Var | ? | 540p–1080p | 0,04 | 24 $ | Evet |
| Hailuo | Runway | `hailuo3` | Var | Var | 5–15 | 768p–2K | 0,1 | 60 $ | Evet |
| Luma | Luma | `ray-3.2` | Var | Var | 5, 10 | 360p–1080p | ? | ? | Evet |
| Runway | Runway | `gen4_turbo` | Yok | Var | 2–10 | 720p | 0,05 | 30 $ | Evet |
| Runway | Runway | `gen4.5` | Var | Var | 2–10 | 720p | 0,12 | 72 $ | Evet |
| Gemini Omni | Google Gemini | `gemini-omni-1.2-flash` | Var | Var | 3–15 | 360p–1080p | 0,07 | 42 $ | Evet |
| FLUX | Black Forest Labs | `flux-3.1-video` | Var | Var | 5–20 | 720p–4K | ? | ? | Evet |
| Agnes | Agnes AI | `agnes-video-2.5-flash` | Var | Var | 4–12 | 720p | 0 | 0 $ | Evet |
| LTX | deAPI | `Ltx2_5_22B_Dist_INT8` | Var | Var | 2–10 | 576p | 0,018 | 10,8 $ | Evet |
| P-Video | Runware | `prunaai:p-video@0` | Var | Var | ? | 720p | 0,02 | 12 $ | Evet |

Uzun videonun tamamı AI videoyla üretilmez. Örnek: 10 dakikalık videoda 6 AI sahnesi (30 sn), saniyesi 0,10 $ olan modelle 3 $ tutar; gerisi 0 $.

## 4. Kurallar kodda nasıl uygulanıyor

- **Ücretli çağrı dört onay ister:** `API_PAID_ROUTING_ENABLED` bayrağı, o servis için günlük ve aylık bütçe, işte ücretli modelin elle seçilmesi, gösterilen toplam tutarın onayı. Biri eksikse istek çıkmaz.
- **Bütçe** çağrıdan önce veritabanında tek işlemde ayrılır; paralel istekler sınırı aşamaz.
- **Yedek servis** yalnız «yedek olarak kullanılsın» işaretliyse ve ücretsiz haktan devreye girer.
- **Kişisel veri** (T.C. kimlik, telefon, e-posta, IBAN, kart) içeren ya da gizli işaretlenen metin, eğitimde kullanmadığı doğrulanmamış servise gitmez. Ücretsiz seçenek yalnız Cloudflare'dir.
- **Fiyat** artarsa eski onayla üretim başlamaz. Servisin kaldırdığı model kendiliğinden kapanır.
- **MERCEK** araması yalnız editörün yazdığı sorguyu gönderir. Bulunan sayfa kaynak olarak eklenir, editör onayı bekler; iddia doğrulanmış sayılmaz.
- **Stok ve AI dosyaları** lisans, eser sahibi, kaynak, servis ve model bilgisiyle saklanır. AI ses efekti müzik deposuna kapalı eklenir.

## 5. Resmî belgelerin talimattan ayrıldığı yerler

- Google Cloud TTS: aylık 1 milyon hak Chirp 3 HD içindir; WaveNet hakkı 4 milyondur.
- Veo, Gemini API'de 22 Eki 2026'da kapandı; yalnız Google Cloud üzerinden bağlandı.
- Gemini'nin görsel, video ve müzik modellerinde ücretsiz katman yok.
- Gemini'de ücretli kullanım onaylanırsa aynı projedeki ücretsiz kullanım da ücretli olur. Panel bunu onaydan önce söyler.
- Azure F0'da toplu döküm yok; kısa döküm adresi hesapta doğrulanmalı.
- OpenAI'nin eski ses modelleri kapanıyor, yeni döküm modeli zaman damgası vermiyor; ses tarafı bağlanmadı.
- fal.ai'de Wan 3.0 sayfası bulunamadı; Wan 2.7 bağlandı. Replicate'te Wan 2.1 doğrulanamadı.
- Luma'nın kredi fiyatının dolar karşılığı plana bağlı; BFL ve Mistral Voxtral fiyatı okunamadı. Bu modeller kapalı.
- Suno'nun resmî belgesi giriş arkasında, Pexels yeni anahtar vermiyor: ikisi beklemede.
- ElevenLabs'in 10.000 ücretsiz kredisi hesap genelidir; müzik ve efektte kaç kredi gideceği önceden hesaplanamadığı için bu işler kapalıdır.

## 6. Test sonuçları (30 Ara 2026)

Servis yanıtları taklittir; veritabanı gerçek yerel Postgres'tir. Gerçek anahtarla deneme: **NOT TESTED**.

| Zorunlu senaryo | Beklenen davranış | Sonuç |
|---|---|---|
| Kota dolması | Üretim bekler; ücretliye geçmez | PASS |
| Kredi bitmesi | Çağrı çıkmaz | PASS |
| Geçersiz anahtar | «Hata veriyor»; başka servise gidilmez | PASS |
| Modelin kaldırılması | Model kapanır; geri gelirse açılır, elle kapatılan açılmaz | PASS |
| Fiyat değişikliği | Eski onayla başlamaz | PASS |
| Zaman aşımı | Ücretli iş durur, ikinci istek çıkmaz | PASS |
| Aynı işin tekrar ücretlendirilmesi | Tek çağrı, tek kayıt | PASS |
| Paralel kota tüketimi | Bütçe aşılmaz | PASS |
| Ücretli yedeğe geçiş girişimi | Engellenir | PASS |
| Ticari lisans yokluğu | Sorumluluk kabul edilmeden kullanılmaz | PASS |
| Hassas verinin uygunsuz servise gitmesi | İstek çıkmaz | PASS |
| Başarısız render ve yeniden başlatma | Biten parça korunur; ücretli iş yeni onay ister | PASS |

| Denetim | Sonuç |
|---|---|
| API Merkezi birim ve entegrasyon | 162/162 PASS |
| Stüdyo, panel ve ekran bileşenleri | PASS; tek kırmızı `cityFeedChrome.p18` bu işten önce de kırmızıydı |
| Gerçek ffmpeg ile film, uzun video, müzik kurgusu | 8/8 PASS |
| MERCEK, kurgu, müzik | PASS; `ffmpeg-static` ve `@napi-rs/canvas` isteyen kurgu testleri (89) tam kurulu kopyada çalıştırıldı |
| Production derlemesi ve tip denetimi | PASS; bu işin dosyalarında tip hatası yok |
| Tarayıcı, masaüstü ve telefon | AI servisleri 5/5, API Merkezi 13/13, Görsel ve video 5/5 PASS |
| Gerçek anahtarla üretim | NOT TESTED |

Testler sırasında bulunup düzeltilenler: «Tümünü seç» 40 sağlayıcıyı aşınca çalışmıyordu; fiyat artınca yeni tutar gösterilmiyordu; anahtar kaydedilince Esc pencereyi kapatmıyordu; reddedilen anahtar «Doğrulama gerekiyor» görünüyordu.

## 7. Bilinen sınırlar

- Video dönüştürme (videodan videoya) için ücretsiz servis yok.
- Stüdyodaki «Uzun video» stok fotoğraf ve AI görsel kullanır. Haber ve belge görseli, harita ve grafik sırasını MERCEK'teki «Eksikleri hazırla» uygular.
- Sayaçların çoğu bizim ölçümümüzdür; servis kalan hakkını bildirmiyorsa ekranda böyle yazar.

## 8. Yayında gerekenler

`API_GATEWAY_MEDIA_ENABLED=true` ücretsiz motoru açar. `API_PAID_ROUTING_ENABLED` kapalı kaldıkça ücretli çağrı yapılmaz. Veritabanı değişikliği yoktur.
