import 'server-only'

/**
 * AI STÜDYO — film sahne planı ve video çevirisi için metin işleri (sitede, DeepSeek).
 *  - planFilm: hikâye → karakter tarifi + sahneler (görüntü tarifi İngilizce, seslendirme Türkçe).
 *    Karakter devamlılığı için her sahne tarifine aynı karakter tarifi eklenir; GPU'da her sahne bir
 *    önceki sahnenin son karesinden başlar.
 *  - translateLines: çeviri işinde Whisper'ın çıkardığı cümleler → hedef dil (sıra ve sayı korunur).
 */
import { deepseekChatCompletion as rawChat, getDeepSeekApiKey } from '@/lib/ai/deepseekClient'
import { runWithAiUsageContext } from '@/lib/ai/usage/context'
import { AI_LIMITS, TRANSLATE_LANGS, parseScenes, type FilmScene, type TranslateLang } from './model'

/** AI Stüdyo işleri editörün başlattığı işlerdir: «editör» hattında çalışır (otomatik tarayıcı AI kapısı değil). */
const deepseekChatCompletion = (opts: Parameters<typeof rawChat>[0]) => runWithAiUsageContext({ ingestionLane: 'manual_editor' }, () => rawChat(opts))

function jsonOf(text: string): unknown {
  const m = /\{[\s\S]*\}/.exec(text)
  return m ? JSON.parse(m[0]) : null
}

export async function planFilm(story: string, opts: { character?: string | null; scenes?: number } = {}): Promise<{ character: string; scenes: FilmScene[] }> {
  if (!getDeepSeekApiKey()) throw new Error('Metin modeli bağlı değil')
  const want = Math.max(3, Math.min(AI_LIMITS.filmScenes, opts.scenes ?? Math.round(story.length / 90) + 4))
  const text = await deepseekChatCompletion({
    messages: [
      {
        role: 'system',
        content:
          'You are a film director planning a short video made of 5-second AI-generated shots (Wan 2.2 text/image-to-video). ' +
          'Keep ONE consistent main character across shots. Characters must be original (no real people, no Marvel/DC or other existing franchise characters). ' +
          'Return ONLY JSON: {"character": "<fixed English visual description of the main character: age, face, hair, clothes, colors>", ' +
          '"scenes": [{"prompt": "<English shot description: action, setting, camera move, light; do not repeat the character description>", "narration": "<Turkish narration for this shot, max 14 words>"}]}',
      },
      {
        role: 'user',
        content: `Story (Turkish):\n${story.slice(0, AI_LIMITS.filmStory)}\n\n${opts.character ? `Main character (keep exactly): ${opts.character}\n` : ''}Number of shots: ${want}`,
      },
    ],
    temperature: 0.5,
    maxTokens: 6000,
    timeoutMs: 50_000,
    jsonMode: true,
    telemetry: { agentName: 'ai_studio_film_plan', operation: 'plan_scenes' },
  })
  const raw = jsonOf(text) as { character?: unknown; scenes?: unknown } | null
  const scenes = parseScenes(raw?.scenes)
  if (!scenes) throw new Error('AI sahne planı çıkaramadı; hikâyeyi biraz daha açık yazıp yeniden deneyin')
  const character = (opts.character || (typeof raw?.character === 'string' ? raw.character : '')).replace(/\s+/g, ' ').trim().slice(0, 300)
  return { character, scenes }
}

export async function translateLines(lines: string[], lang: TranslateLang): Promise<string[]> {
  if (!lines.length) return []
  if (!getDeepSeekApiKey()) throw new Error('Metin modeli bağlı değil')
  const out: string[] = []
  // uzun videoda parça parça (her istekte en çok 60 cümle)
  for (let i = 0; i < lines.length; i += 60) {
    const part = lines.slice(i, i + 60)
    const text = await deepseekChatCompletion({
      messages: [
        {
          role: 'system',
          content:
            `Translate each line into ${TRANSLATE_LANGS[lang]} (${lang}) for dubbing: natural spoken language, similar length, keep names and numbers. ` +
            'Return ONLY JSON {"lines": ["..."]} with exactly the same number of lines in the same order.',
        },
        { role: 'user', content: JSON.stringify({ lines: part }) },
      ],
      temperature: 0.2,
      maxTokens: 6000,
      timeoutMs: 50_000,
      jsonMode: true,
      telemetry: { agentName: 'ai_studio_translate', operation: 'dub_lines' },
    })
    const raw = jsonOf(text) as { lines?: unknown } | null
    const got = Array.isArray(raw?.lines) ? raw!.lines.map((x) => (typeof x === 'string' ? x.trim() : '')) : []
    // sayı tutmazsa eksikler boş kalmasın: özgün cümle kullanılır
    for (let k = 0; k < part.length; k++) out.push((got[k] || part[k] || '').slice(0, 500))
  }
  return out
}
