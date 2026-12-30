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
import { SPOKEN_SCRIPT_RULES } from '@/lib/reels/spokenScriptRules'
import { PRESENTATION_LIMITS, SKEC_EXPRESSIONS, parseSkecPlan, parseSunumPlan, type SkecCast, type SkecPlan, type SunumPlan } from './presentation'
import { AI_LIMITS, MUSIC_LANGS, TRANSLATE_LANGS, parseLongPlan, parseScenes, type FilmScene, type LongPlan, type MusicLang, type TranslateLang } from './model'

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
          '"scenes": [{"prompt": "<English shot description: action, setting, camera move, light; do not repeat the character description>", "narration": "<Turkish narration for this shot, max 14 words>"}]}\n' +
          'The Turkish narration is read by an AI voice. Follow these Turkish voice-writing rules for every narration:\n' +
          SPOKEN_SCRIPT_RULES,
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

/**
 * HABERE AI GÖRÜNTÜ (b-roll): haberin konusuna uygun TEMSİLİ çekim tarifleri (İngilizce, Wan 2.2).
 * Olayın kendisi canlandırılmaz; gerçek kişi, marka, yazı, şiddet / kaza / yaralı gösterilmez.
 */
export async function planBroll(news: { headline: string; summary: string; category: string; place?: string | null }, n = 2): Promise<string[]> {
  if (!getDeepSeekApiKey()) throw new Error('Metin modeli bağlı değil')
  const want = Math.max(1, Math.min(3, n))
  const text = await deepseekChatCompletion({
    messages: [
      {
        role: 'system',
        content:
          'You write prompts for 5-second AI-generated REPRESENTATIVE b-roll shots for a news video (Wan 2.2 text-to-video). ' +
          'Show the general topic or setting (e.g. city street in rain, stock exchange floor, wheat field, hospital corridor from outside, football stadium stands), ' +
          'NEVER recreate the specific event itself. Strict rules: no real or identifiable people, no politicians or celebrities, faces only at a distance or from behind; ' +
          'no injuries, blood, violence, weapons, accidents, fire victims or crime scenes; no logos, brands, flags with text, readable text, signs or screens with words; ' +
          'no children in danger. Prefer Turkish settings when the story is in Türkiye. Each prompt: one sentence of 25-45 words with subject, setting, light, camera move, cinematic news b-roll. ' +
          'Return ONLY JSON {"shots": ["...", "..."]}.',
      },
      {
        role: 'user',
        content: `Headline: ${news.headline.slice(0, 200)}\nSummary: ${news.summary.slice(0, 700)}\nCategory: ${news.category}${news.place ? `\nPlace: ${news.place}` : ''}\nNumber of shots: ${want}`,
      },
    ],
    temperature: 0.6,
    maxTokens: 900,
    timeoutMs: 30_000,
    jsonMode: true,
    telemetry: { agentName: 'ai_studio_broll', operation: 'plan_broll' },
  })
  const raw = jsonOf(text) as { shots?: unknown } | null
  const shots = Array.isArray(raw?.shots) ? raw!.shots.filter((x): x is string => typeof x === 'string').map((x) => x.replace(/\s+/g, ' ').trim().slice(0, AI_LIMITS.videoPrompt)).filter((x) => x.length >= 20) : []
  if (!shots.length) throw new Error('AI bu haber için görüntü tarifi çıkaramadı')
  return shots.slice(0, want)
}

/**
 * UZUN VİDEO (YouTube): konu → bölüm planı → her bölüm için seslendirme parçaları + görsel tarifleri.
 * Türkçe konuşma ≈ 14 karakter/sn → hedef karakter = dakika × 60 × 14. Parça başı ~8–12 sn (bir görsel).
 * Bölümler paralel yazılır (uzun videoda tek istekte çıktı sınırına takılmamak için).
 */
export async function planLong(topic: string, minutes: number, opts: { look?: 'gercekci' | 'illustrasyon' } = {}): Promise<LongPlan> {
  if (!getDeepSeekApiKey()) throw new Error('Metin modeli bağlı değil')
  const mins = Math.max(AI_LIMITS.longMinMinutes, Math.min(AI_LIMITS.longMaxMinutes, Math.round(minutes)))
  const nChapters = Math.max(3, Math.min(12, Math.round(mins / 2.5) + 1))
  const segsTotal = Math.min(AI_LIMITS.longSegments, Math.round((mins * 60) / 10))
  const perChapter = Math.max(3, Math.round(segsTotal / nChapters))
  const lookHint =
    opts.look === 'illustrasyon'
      ? 'Visual style for every prompt: detailed digital illustration, documentary infographic feel, no text.'
      : 'Visual style for every prompt: photorealistic documentary photograph, natural light, no text.'
  const outlineRaw = await deepseekChatCompletion({
    messages: [
      {
        role: 'system',
        content:
          'You plan long-form Turkish YouTube explainer/documentary videos. Factual, neutral, no invented statistics or quotes; if unsure, speak generally. ' +
          'Return ONLY JSON {"title": "<catchy but honest Turkish YouTube title, max 90 chars>", "description": "<Turkish YouTube description, 2-3 short paragraphs, no hashtags spam>", ' +
          '"thumbnail": "<English prompt for a striking 16:9 thumbnail image, no text, no real people>", "chapters": [{"title": "<Turkish chapter title>", "brief": "<Turkish: what this chapter covers, 2 sentences>"}]}',
      },
      { role: 'user', content: `Konu:\n${topic.slice(0, AI_LIMITS.longTopic)}\n\nHedef süre: ${mins} dakika. Bölüm sayısı: ${nChapters} (ilki giriş, sonuncusu kapanış).` },
    ],
    temperature: 0.5,
    maxTokens: 3000,
    timeoutMs: 60_000,
    jsonMode: true,
    telemetry: { agentName: 'ai_studio_long_video', operation: 'outline' },
  })
  const outline = jsonOf(outlineRaw) as { title?: unknown; description?: unknown; thumbnail?: unknown; chapters?: Array<{ title?: unknown; brief?: unknown }> } | null
  const chapters = Array.isArray(outline?.chapters) ? outline!.chapters.slice(0, nChapters) : []
  if (!chapters.length) throw new Error('AI bölüm planı çıkaramadı; konuyu biraz daha açık yazıp yeniden deneyin')
  const titles = chapters.map((c, i) => (typeof c?.title === 'string' ? c.title : `Bölüm ${i + 1}`))
  const bodies = await Promise.all(
    chapters.map(async (c, i) => {
      const raw = await deepseekChatCompletion({
        messages: [
          {
            role: 'system',
            content:
              'You write the narration of ONE chapter of a Turkish YouTube video, split into short segments. Each segment is spoken over one still image (8-12 seconds). ' +
              'Narration: natural spoken Turkish, 110-170 characters per segment, flows from the previous segment, factual and neutral, no invented numbers. ' +
              `Prompt: English description of the image for that segment (subject, setting, light, composition), no text, no logos, no real or identifiable people, original characters only. ${lookHint} ` +
              'Search: 1-3 plain English words to find a generic stock photo for that segment ("fishing harbor"); use "" when only a specific person, event or document would fit. ' +
              'Return ONLY JSON {"segments": [{"narration": "...", "prompt": "...", "search": "..."}]}\n' +
              'The Turkish narration is read by an AI voice. Follow these Turkish voice-writing rules for every narration (a greeting / thank-you is allowed only where the user message asks for it):\n' +
              SPOKEN_SCRIPT_RULES,
          },
          {
            role: 'user',
            content: `Video konusu: ${topic.slice(0, 600)}\nTüm bölümler: ${titles.join(' | ')}\nBu bölüm (${i + 1}/${titles.length}): ${titles[i]}\nİçerik: ${typeof c?.brief === 'string' ? c.brief : ''}\nParça sayısı: ${perChapter}${i === 0 ? '\n(Giriş: izleyiciyi selamla, konuyu tanıt.)' : ''}${i === titles.length - 1 ? '\n(Kapanış: özetle, izlediğiniz için teşekkür et.)' : ''}`,
          },
        ],
        temperature: 0.6,
        maxTokens: 6000,
        timeoutMs: 90_000,
        jsonMode: true,
        telemetry: { agentName: 'ai_studio_long_video', operation: 'chapter' },
      })
      const j = jsonOf(raw) as { segments?: unknown } | null
      return { title: titles[i], segments: Array.isArray(j?.segments) ? j!.segments : [] }
    }),
  )
  const plan = parseLongPlan({ title: outline?.title, description: outline?.description, thumbnail: outline?.thumbnail, chapters: bodies })
  if (!plan) throw new Error('AI bölüm metinlerini yazamadı; yeniden deneyin')
  return plan
}

/** ŞARKI SÖZÜ: tarz + fikir → [verse]/[chorus] etiketli özgün sözler (ACE-Step biçimi). */
export async function writeLyrics(style: string, idea: string, lang: MusicLang, seconds: number): Promise<string> {
  if (!getDeepSeekApiKey()) throw new Error('Metin modeli bağlı değil')
  const lines = Math.max(6, Math.min(40, Math.round(seconds / 4)))
  const raw = await deepseekChatCompletion({
    messages: [
      {
        role: 'system',
        content:
          `Write ORIGINAL song lyrics in ${MUSIC_LANGS[lang]} (${lang}). Never copy or imitate existing songs or artists. Singable, rhythmic, short lines. ` +
          'Use structure tags on their own lines: [verse], [chorus], [bridge], [outro]. Return ONLY JSON {"lyrics": "..."} (lines separated by \\n).',
      },
      { role: 'user', content: `Tarz: ${style.slice(0, 300)}\nKonu / fikir: ${idea.slice(0, 600) || 'serbest'}\nYaklaşık ${lines} satır (şarkı ~${seconds} sn).` },
    ],
    temperature: 0.8,
    maxTokens: 1500,
    timeoutMs: 40_000,
    jsonMode: true,
    telemetry: { agentName: 'ai_studio_music', operation: 'lyrics' },
  })
  const j = jsonOf(raw) as { lyrics?: unknown } | null
  const lyrics = typeof j?.lyrics === 'string' ? j.lyrics.replace(/\r/g, '').trim().slice(0, AI_LIMITS.lyrics) : ''
  if (lyrics.length < 20) throw new Error('AI söz yazamadı; yeniden deneyin')
  return lyrics
}

/**
 * SPİKERLİ HABER SUNUMU: haber → cümle cümle sunum planı (düzen + görsel).
 * Spikerin göründüğü cümleler avatarla üretilir (pahalı): ~%40'ı spiker / bölünmüş, gerisi görsel.
 */
export async function planSunum(
  news: { headline: string; summary: string; body?: string; category?: string; place?: string | null; history?: string },
  opts: { photoCount: number; name: string; tag?: string; accent?: string },
): Promise<SunumPlan> {
  if (!getDeepSeekApiKey()) throw new Error('Metin modeli bağlı değil')
  const photos = Math.max(0, Math.min(PRESENTATION_LIMITS.sunumPhotos, opts.photoCount))
  const raw = await deepseekChatCompletion({
    messages: [
      {
        role: 'system',
        content:
          'You plan a vertical (9:16) Turkish news video presented by an AI news anchor. Write 6-9 short beats (sentences) that tell the story factually and neutrally, ' +
          `total 450-900 characters, each beat 50-200 characters. Use ONLY facts in the given news; no invented numbers, names or quotes. ` +
          'Each beat has a layout: "spiker" (anchor full screen), "bolunmus" (anchor on top, image below), "gorsel" (full-screen image with captions). ' +
          'First and last beats are "spiker" (first: short greeting + the main fact; last: one-sentence wrap-up). About 40% of beats show the anchor (spiker/bolunmus), the rest "gorsel". ' +
          `There are ${photos} news photos numbered 0..${Math.max(0, photos - 1)}. For "gorsel"/"bolunmus" set "image" to a photo number when photos exist (spread them, reuse allowed), ` +
          'otherwise null and write "prompt": English description of a REPRESENTATIVE still image (general setting, no real or identifiable people, no injuries, no text or logos). Always write a prompt as fallback. ' +
          'Also "headline": a short Turkish headline for the band (max 60 chars). ' +
          'Return ONLY JSON {"headline": "...", "beats": [{"text": "...", "layout": "spiker|bolunmus|gorsel", "image": 0, "prompt": "..."}]}\n' +
          'The Turkish text is read by an AI voice. Follow these Turkish voice-writing rules:\n' +
          SPOKEN_SCRIPT_RULES,
      },
      {
        role: 'user',
        content: `Başlık: ${news.headline.slice(0, 200)}\nÖzet: ${news.summary.slice(0, 800)}\n${news.body ? `Metin: ${news.body.slice(0, 2500)}\n` : ''}${news.category ? `Kategori: ${news.category}\n` : ''}${news.place ? `Yer: ${news.place}\n` : ''}Spikerin adı: ${opts.name}${
          // OLAYIN GEÇMİŞİ: gelişme haberinde önceki haberlerimiz — spiker yeni gelişmeyi anlatır, olayı tek cümleyle hatırlatır
          news.history ? `\n\n${news.history.slice(0, 1500)}` : ''
        }`,
      },
    ],
    temperature: 0.4,
    maxTokens: 3000,
    timeoutMs: 50_000,
    jsonMode: true,
    telemetry: { agentName: 'ai_studio_sunum', operation: 'plan_beats' },
  })
  const j = jsonOf(raw) as Record<string, unknown> | null
  const plan = parseSunumPlan({ ...(j ?? {}), name: opts.name, role: 'NaHaber', tag: opts.tag ?? '', accent: opts.accent }, photos)
  if (!plan || plan.beats.length < 3) throw new Error('AI sunum planı çıkaramadı; yeniden deneyin')
  return plan
}

/** ÇİZGİ SKEÇ: fikir + karakterler → başlık, zemin tarifi, replikler (konuşan + yüz ifadesi). */
export async function planSkec(idea: string, cast: SkecCast[]): Promise<SkecPlan> {
  if (!getDeepSeekApiKey()) throw new Error('Metin modeli bağlı değil')
  const who = cast.map((c, i) => `${i}: ${c.name} (${c.look})`).join('\n')
  const raw = await deepseekChatCompletion({
    messages: [
      {
        role: 'system',
        content:
          'You write a short, funny, ORIGINAL Turkish comic sketch (dialogue) for a vertical cartoon video with simple doodle characters. ' +
          '6-14 lines, each line max 14 words, natural everyday spoken Turkish, a clear punchline at the end. No insults toward real people or groups, no politics, no profanity. ' +
          `Characters are numbered; use only these speakers:\n${who}\n` +
          `Each line has "expression": one of ${SKEC_EXPRESSIONS.join(', ')}. ` +
          'Also "title": short Turkish title (max 40 chars), and "scene": English description of a simple background setting (no people, no text). ' +
          'Return ONLY JSON {"title": "...", "scene": "...", "lines": [{"speaker": 0, "text": "...", "expression": "normal"}]}\n' +
          'The Turkish lines are read by AI voices. Follow these Turkish voice-writing rules:\n' +
          SPOKEN_SCRIPT_RULES,
      },
      { role: 'user', content: `Skeç fikri:\n${idea.slice(0, PRESENTATION_LIMITS.skecIdea)}` },
    ],
    temperature: 0.8,
    maxTokens: 2500,
    timeoutMs: 45_000,
    jsonMode: true,
    telemetry: { agentName: 'ai_studio_skec', operation: 'plan_lines' },
  })
  const plan = parseSkecPlan(jsonOf(raw), cast.length)
  if (!plan) throw new Error('AI skeç yazamadı; fikri biraz daha açık yazıp yeniden deneyin')
  return plan
}
