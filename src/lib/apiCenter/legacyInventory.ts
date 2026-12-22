/** Kodda kullanılan eski ortam değişkenleri. Yalnız AD ve "tanımlı mı" bilgisi; değer okunup döndürülmez. */
import 'server-only'

const ENTRIES: Array<[name: string, area: string, plan: 'AŞAMALI' | 'TAŞINMAZ']> = [
  ['GOOGLE_TTS_API_KEY', 'Reels ve haber seslendirme', 'AŞAMALI'],
  ['GEMINI_API_KEY', 'AI / Gemini TTS', 'AŞAMALI'],
  ['GOOGLE_GENERATIVE_AI_API_KEY', 'AI', 'AŞAMALI'],
  ['DEEPSEEK_API_KEY', 'AI metin', 'AŞAMALI'],
  ['ANTHROPIC_API_KEY', 'AI metin', 'AŞAMALI'],
  ['OPENAI_API_KEY', 'İçerik denetimi', 'AŞAMALI'],
  ['GROQ_API_KEY', 'AI metin', 'AŞAMALI'],
  ['OPENROUTER_API_KEY', 'AI metin', 'AŞAMALI'],
  ['META_LLAMA_API_KEY', 'AI metin', 'AŞAMALI'],
  ['CLOUDFLARE_AI_TOKEN', 'AI / görsel', 'AŞAMALI'],
  ['JINA_API_KEY', 'Embedding', 'AŞAMALI'],
  ['SERPER_API_KEY', 'Arama', 'AŞAMALI'],
  ['BRAVE_SEARCH_API_KEY', 'Arama', 'AŞAMALI'],
  ['APIFY_TOKEN', 'Haber toplama', 'AŞAMALI'],
  ['FREENEWS_API_KEY', 'Haber', 'AŞAMALI'],
  ['WEATHER_API_KEY', 'Hava durumu', 'AŞAMALI'],
  ['FOOTBALL_API_KEY', 'Spor', 'AŞAMALI'],
  ['FOOTBALL_RAPIDAPI_KEY', 'Spor', 'AŞAMALI'],
  ['NOSYAPI_KEY', 'Yerel veri', 'AŞAMALI'],
  ['ECZANELER_API_KEY', 'Nöbetçi eczane', 'AŞAMALI'],
  ['RUNPOD_API_KEY', 'GPU', 'TAŞINMAZ'],
  ['R2_ACCESS_KEY_ID', 'Depolama', 'TAŞINMAZ'],
  ['R2_SECRET_ACCESS_KEY', 'Depolama', 'TAŞINMAZ'],
  ['ONESIGNAL_REST_API_KEY', 'Bildirim', 'TAŞINMAZ'],
  ['FIREBASE_ADMIN_PRIVATE_KEY', 'Kimlik / veri', 'TAŞINMAZ'],
  ['DATABASE_URL', 'Veritabanı', 'TAŞINMAZ'],
  ['SECRET_ENCRYPTION_KEY', 'Sosyal hesap şifrelemesi', 'TAŞINMAZ'],
  ['SOCIAL_FB_APP_SECRET', 'Sosyal OAuth', 'TAŞINMAZ'],
  ['SOCIAL_IG_APP_SECRET', 'Sosyal OAuth', 'TAŞINMAZ'],
  ['SOCIAL_THREADS_APP_SECRET', 'Sosyal OAuth', 'TAŞINMAZ'],
  ['SOCIAL_YT_CLIENT_SECRET', 'Sosyal OAuth', 'TAŞINMAZ'],
  ['GMAIL_CLIENT_SECRET', 'E-posta', 'TAŞINMAZ'],
]

export const legacyInventory = () => ENTRIES.map(([name, area, plan]) => ({ name, area, plan, configured: Boolean(process.env[name]?.trim()) }))
