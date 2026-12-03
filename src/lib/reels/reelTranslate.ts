import 'server-only'
/**
 * YABANCI DİL HABER VİDEOSU (3 Ara 2026) — Türkçe haber videosu planının metinlerini seçilen dile
 * çevirir (başlık, özet, kategori, seslendirme metni). Gemini hızlı model; hata olursa video
 * Türkçe metinle ÜRETİLMEZ (hata döner). Ses: o dilin Google WaveNet sesi (Türkçeyle aynı fiyat).
 */
import { geminiFastChat } from '@/lib/ai/providers/geminiChat'

export const REEL_LANGS = ['en', 'ru', 'de'] as const
export type ReelLang = (typeof REEL_LANGS)[number]
export const isReelLang = (v: unknown): v is ReelLang => typeof v === 'string' && (REEL_LANGS as readonly string[]).includes(v)
const NAME: Record<ReelLang, string> = { en: 'English', ru: 'Russian', de: 'German' }
/** lively = kadın, calm = erkek ses */
export const LANG_VOICE: Record<ReelLang, { lively: string; calm: string; locale: string; breaking: string }> = {
  en: { lively: 'en-US-Wavenet-F', calm: 'en-US-Wavenet-D', locale: 'en-GB', breaking: 'BREAKING' },
  ru: { lively: 'ru-RU-Wavenet-C', calm: 'ru-RU-Wavenet-D', locale: 'ru-RU', breaking: 'СРОЧНО' },
  de: { lively: 'de-DE-Wavenet-C', calm: 'de-DE-Wavenet-B', locale: 'de-DE', breaking: 'EILMELDUNG' },
}

const capCache = new Map<string, string>()
/** Paylaşım açıklaması (caption) o dilde; bağlantılar ve #etiketler korunur. */
export async function translateCaption(lang: ReelLang, caption: string): Promise<string> {
  const key = `${lang}:${caption}`
  const hit = capCache.get(key)
  if (hit) return hit
  const r = await geminiFastChat({
    messages: [
      { role: 'system', content: `Translate this Turkish social-media news caption into natural ${NAME[lang]}. Keep URLs exactly, keep @mentions, translate hashtags into fitting ${NAME[lang]} hashtags. Answer only JSON: {"caption":""}.` },
      { role: 'user', content: JSON.stringify({ caption }) },
    ],
    temperature: 0.2,
    maxTokens: 1500,
    timeoutMs: 30_000,
    jsonMode: true,
    telemetry: { agentName: 'reel_translate', operation: 'caption_translate' },
  })
  const out = (JSON.parse(r.text.replace(/^```(?:json)?|```$/g, '').trim()) as { caption?: string }).caption?.trim()
  if (!out) throw new Error('Açıklama çevrilemedi')
  capCache.set(key, out)
  return out
}

export async function translateReelTexts(lang: ReelLang, t: { headline: string; summary: string; category: string; voiceText: string }): Promise<typeof t> {
  const r = await geminiFastChat({
    messages: [
      { role: 'system', content: `You translate Turkish news-video texts into natural, broadcast-style ${NAME[lang]} for an international audience. Keep names, places, numbers and quotes accurate; add nothing. "voiceText" is read aloud by a news anchor: short, flowing sentences. "category" is a 1–2 word section label. Answer only JSON with the same keys.` },
      { role: 'user', content: JSON.stringify(t) },
    ],
    temperature: 0.2,
    maxTokens: 3000,
    timeoutMs: 40_000,
    jsonMode: true,
    telemetry: { agentName: 'reel_translate', operation: 'reel_translate' },
  })
  const j = JSON.parse(r.text.replace(/^```(?:json)?|```$/g, '').trim()) as Partial<typeof t>
  if (!j.headline?.trim() || !j.voiceText?.trim()) throw new Error('Çeviri boş döndü')
  return { headline: j.headline.trim(), summary: (j.summary ?? '').trim(), category: (j.category ?? t.category).trim(), voiceText: j.voiceText.trim() }
}
