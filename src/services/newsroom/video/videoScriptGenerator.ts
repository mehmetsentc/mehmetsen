/**
 * AI Video Script Generator
 * Generates 60-second video scripts from published news articles.
 * Uses GPT-4o-mini for speed and cost efficiency at high volume.
 */

import { finalRead } from '@/lib/ai/editorial/finalRead'
import { finalReadAsk } from '@/lib/ai/editorial/finalReadAsk'
import { rightVictim } from '@/lib/ai/editorial/victim'
import { recordDirectDeepSeekObservation } from '@/lib/ai/deepseekClient'
import { PRESENTER_RULES } from '@/lib/ai/editorial/followUp'
import { ROLE_FIDELITY_RULES } from '@/lib/ai/editorial/roleGuard'
import { SPOKEN_SCRIPT_RULES, pruneSpokenScript, tidyScriptPunctuation } from '@/lib/reels/spokenScriptRules'
import { spokenSourceText } from '@/lib/reels/newsBodyPlain'
import { structureForNews, toneForNews } from '@/lib/reels/voiceTones'
import { classifySensitivity } from '@/lib/social/sensitiveNews'
import { VOICE_OPTIONS_DEFAULT, detectVoiceCategory } from '@/lib/reels/voiceEditor/options'
import { voiceEditorBase, voiceEditorBrief, voiceStandard } from '@/lib/reels/voiceEditor/prompt'
import { sanitizeVoiceScript, toneSafe, withoutCall } from '@/lib/reels/voiceEditor/guard'
import { hasLoss } from '@/lib/reels/storyFlow'

/** Ölüm, ölümlü kaza, cenaze: ünlem ve çağrı okunmaz */
const isFatal = (i: VideoScriptInput): boolean => i.categoryId === 'vefat' || hasLoss({ title: i.title, summary: i.spot || i.summary || '', categoryId: i.categoryId ?? '' })

/** Reels ile aynı kurallar: kategoriye göre anlatım, sunucu dili, kulak için yazım. */
export function newsVoiceRules(input: VideoScriptInput, limit = VOICE_OPTIONS_DEFAULT.limit): string {
  const categoryId = input.categoryId ?? ''
  const summary = input.spot || input.summary || ''
  const tone = toneForNews({ categoryId, title: input.title, summary, sensitivity: classifySensitivity({ title: input.title, summary }) })
  return [
    voiceEditorBase(limit),
    voiceEditorBrief(VOICE_OPTIONS_DEFAULT, detectVoiceCategory({ categoryId, title: input.title, summary, tone })),
    structureForNews(categoryId, tone),
    PRESENTER_RULES,
    ROLE_FIDELITY_RULES,
    SPOKEN_SCRIPT_RULES,
    'KAYNAK: yalnız verilen haber. Haberde olmayan bilgi, uzman görüşü, etki ya da arka plan ekleme. Haber kısaysa metin de hedef süreden kısa olur; süre doldurmak için tekrar etme. Takip et, beğen, detaylar sitede gibi çağrı yazma.',
    voiceStandard({ limit, fatal: isFatal(input), call: false }),
  ].join('\n\n')
}

const articleOf = (i: VideoScriptInput) => [i.title, i.spot, i.summary, i.content ? spokenSourceText(i.content) : ''].filter(Boolean).join('\n')
const spoken = (t: string | undefined, i: VideoScriptInput) => (t ? toneSafe(rightVictim(tidyScriptPunctuation(pruneSpokenScript(withoutCall(sanitizeVoiceScript(t)), articleOf(i))), articleOf(i), i.title), isFatal(i)) : (t ?? ''))
/** Son okuma: metinler haberle karşılaştırılır */
const proofread = async <T extends Record<string, unknown>>(fields: T, i: VideoScriptInput): Promise<T> => (await finalRead(fields, articleOf(i), finalReadAsk('video_script_final_read'), { spoken: true })).fields

function observeVideoCall(
  operation: string,
  startedAt: number,
  res: Response,
  json?: unknown,
  raw?: string | null
) {
  recordDirectDeepSeekObservation({
    agentName: 'video_script',
    operation,
    promptVersion: 'video-script:v1',
    startedAt,
    success: Boolean(raw),
    statusCode: res.status,
    body: json,
    errorMessage: res.ok ? (raw ? undefined : 'empty_content') : `http_${res.status}`,
  })
}

export interface VideoScript {
  videoTitle: string
  videoDescription: string
  voiceText: string
  hashtags: string[]
  thumbnailPrompt: string
  durationSeconds: number
  segments: VideoSegment[]
}

export interface VideoSegment {
  label: string
  text: string
  durationSeconds: number
}

export interface VideoScriptInput {
  title: string
  spot?: string
  summary?: string
  content?: string
  categoryId?: string
}

const SYSTEM_PROMPT = `Sen Türkiye'nin en iyi dijital haber stüdyosunun yapay zeka video editörüsün.
Sana bir haber veriyorum. 60 saniyelik dikey format (TikTok/Instagram Reels) video senaryosu oluştur.

JSON formatında yanıt ver:
{
  "videoTitle": "Haberin en önemli olgusunu söyleyen başlık, 60 karakter max",
  "videoDescription": "Video açıklaması, 150 karakter, ne olduğunu anlatan tam cümle",
  "voiceText": "Spikerın okuyacağı tam metin, 60 saniyede okunabilir (~140 kelime), akıcı Türkçe, haber dili",
  "hashtags": ["#haber", "#nahaber", "#türkiye", "#kategori_etiketi"],
  "thumbnailPrompt": "İngilizce thumbnail image generation prompt, cinematic, news style, no text",
  "durationSeconds": 60,
  "segments": [
    {"label": "Giriş", "text": "Yeni gelişme ve yeri, tek cümle, soru değil", "durationSeconds": 5},
    {"label": "Ana Haber", "text": "Haberin özü, 5W+1H", "durationSeconds": 30},
    {"label": "Bağlam", "text": "Haberde yazan arka plan", "durationSeconds": 15},
    {"label": "Kapanış", "text": "Haberdeki son durum", "durationSeconds": 10}
  ]
}`

export async function generateVideoScript(input: VideoScriptInput): Promise<VideoScript | null> {
  const apiKey = process.env.DEEPSEEK_API_KEY
  if (!apiKey) {
    console.warn('[videoScript] DEEPSEEK_API_KEY not set')
    return null
  }

  const articleText = [
    `Başlık: ${input.title}`,
    input.spot ? `Spot: ${input.spot}` : '',
    input.summary ? `Özet: ${input.summary}` : '',
    input.content ? `İçerik: ${spokenSourceText(input.content).slice(0, 4000)}` : '',
  ].filter(Boolean).join('\n\n')

  const startedAt = Date.now()
  try {
    const res = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.DEEPSEEK_NEWS_MODEL || 'deepseek-v4-flash',
        messages: [
          { role: 'system', content: `${SYSTEM_PROMPT}\n\n${newsVoiceRules(input)}` },
          { role: 'user', content: articleText },
        ],
        response_format: { type: 'json_object' },
        thinking: { type: 'disabled' },
        temperature: 0.7,
        max_tokens: 1000,
      }),
    })

    if (!res.ok) {
      console.error('[videoScript] DeepSeek error:', res.status)
      observeVideoCall('generate_video_script', startedAt, res)
      return null
    }

    const json = await res.json() as { choices: Array<{ message: { content: string } }>; usage?: unknown }
    const raw = json.choices[0]?.message?.content
    observeVideoCall('generate_video_script', startedAt, res, json, raw)
    if (!raw) return null
    const content = json.choices[0]?.message?.content
    if (!content) return null

    const script = JSON.parse(content) as VideoScript
    const read = await proofread({ videoTitle: script.videoTitle, videoDescription: script.videoDescription, voiceText: script.voiceText }, input)
    return { ...script, ...read, voiceText: spoken(read.voiceText, input) }
  } catch (err) {
    observeVideoCall('generate_video_script', startedAt, { status: 0, ok: false } as Response)
    console.error('[videoScript] generation failed:', err)
    return null
  }
}

// ── Multi-length scripts ────────────────────────────────────────────────

export interface MultiLengthScripts {
  script30s: string   // Hook + core fact — 30 seconds (~65 words)
  script60s: string   // Full voiceText above — 60 seconds (~140 words)
  script90s: string   // Extended with context + CTA — 90 seconds (~210 words)
}

function buildMultiLengthSystemPrompt(): string {
  return `Sen Türkiye'nin en iyi dijital haber stüdyosunun yapay zeka video editörüsün.
Sana bir haber veriyorum. 3 farklı uzunlukta video spikerı metni oluştur.

JSON formatında yanıt ver:
{
  "script30s": "30 saniyelik (~65 kelime) metin: yeni gelişme + en önemli tek olgu.",
  "script60s": "60 saniyelik (~140 kelime) metin: yeni gelişme + olayın özü (5N1K) + haberdeki son durum.",
  "script90s": "90 saniyelik (~210 kelime) metin: yeni gelişme + ayrıntılar + haberde yazan arka plan ve açıklamalar + son durum."
}
Tüm metinler akıcı, spikerın okuduğu gibi, noktalama dahil. Haber dilinde, doğal Türkçe.`
}

/** Generate 30s/60s/90s voice scripts in one API call. */
export async function generateMultiLengthScripts(
  input: VideoScriptInput
): Promise<MultiLengthScripts | null> {
  const apiKey = process.env.DEEPSEEK_API_KEY
  if (!apiKey) return null

  const articleText = [
    `Başlık: ${input.title}`,
    input.spot ? `Spot: ${input.spot}` : '',
    input.summary ? `Özet: ${input.summary}` : '',
    input.content ? `İçerik: ${spokenSourceText(input.content).slice(0, 4000)}` : '',
  ].filter(Boolean).join('\n\n')

  try {
    const startedAt = Date.now()
    const res = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: process.env.DEEPSEEK_NEWS_MODEL || 'deepseek-v4-flash',
        messages: [
          { role: 'system', content: `${buildMultiLengthSystemPrompt()}\n\n${newsVoiceRules(input, 1260)}` },
          { role: 'user', content: articleText },
        ],
        response_format: { type: 'json_object' },
        thinking: { type: 'disabled' },
        temperature: 0.6,
        max_tokens: 800,
      }),
    })
    if (!res.ok) {
      observeVideoCall('generate_multi_length_scripts', startedAt, res)
      return null
    }
    const json = await res.json() as { choices: Array<{ message: { content: string } }>; usage?: unknown }
    const raw = json.choices[0]?.message?.content
    observeVideoCall('generate_multi_length_scripts', startedAt, res, json, raw)
    if (!raw) return null
    const parsed = JSON.parse(raw) as MultiLengthScripts
    const m = { ...parsed, ...(await proofread({ script30s: parsed.script30s, script60s: parsed.script60s, script90s: parsed.script90s }, input)) }
    return { ...m, script30s: spoken(m.script30s, input), script60s: spoken(m.script60s, input), script90s: spoken(m.script90s, input) }
  } catch {
    return null
  }
}

// ── Social media captions ────────────────────────────────────────────────

export interface SocialCaptions {
  twitter: string      // ≤280 chars, punchy, with hashtags
  instagram: string    // 150-200 chars + 5-8 hashtags
  whatsapp: string     // Plain text, 1-2 sentences, no hashtags, shareable
}

function buildSocialCaptionSystemPrompt(): string {
  return `Sen NaHaber'in sosyal medya editörüsün.
Verilen haber için 3 farklı platform için Türkçe paylaşım metni oluştur.

JSON formatında yanıt ver:
{
  "twitter": "Tweet metni ≤280 karakter, en önemli olguyla başlayan, 2-3 hashtag, nahaber.com linki için yer bırak.",
  "instagram": "Instagram açıklaması 150-200 karakter, ne olduğunu anlatan açık dil, 5-8 Türkçe hashtag. Ağır haberde emoji yok.",
  "whatsapp": "WhatsApp için paylaşılabilir 1-2 cümle, sade dil, hashtag yok, olgunun kendisi."
}
Her platform için tonunu optimize et. Hepsinde haber doğruluğunu koru; etki ve sonucu yalnız haberde yazıyorsa söyle.
${PRESENTER_RULES}
${ROLE_FIDELITY_RULES}`
}

/** Generate social media captions for Twitter, Instagram, and WhatsApp. */
export async function generateSocialCaptions(
  input: VideoScriptInput
): Promise<SocialCaptions | null> {
  const apiKey = process.env.DEEPSEEK_API_KEY
  if (!apiKey) return null

  const articleText = `Başlık: ${input.title}\n${input.spot ?? input.summary ?? ''}`

  try {
    const startedAt = Date.now()
    const res = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: process.env.DEEPSEEK_NEWS_MODEL || 'deepseek-v4-flash',
        messages: [
          { role: 'system', content: buildSocialCaptionSystemPrompt() },
          { role: 'user', content: articleText },
        ],
        response_format: { type: 'json_object' },
        thinking: { type: 'disabled' },
        temperature: 0.8,
        max_tokens: 400,
      }),
    })
    if (!res.ok) {
      observeVideoCall('generate_social_captions', startedAt, res)
      return null
    }
    const json = await res.json() as { choices: Array<{ message: { content: string } }>; usage?: unknown }
    const raw = json.choices[0]?.message?.content
    observeVideoCall('generate_social_captions', startedAt, res, json, raw)
    if (!raw) return null
    return JSON.parse(raw) as SocialCaptions
  } catch {
    return null
  }
}

/** Fallback: generate a basic script without AI for offline/test scenarios */
export function fallbackVideoScript(input: VideoScriptInput): VideoScript {
  const words = (input.spot || input.summary || input.title).slice(0, 700)
  return {
    videoTitle: input.title.slice(0, 60),
    videoDescription: (input.summary ?? input.title).slice(0, 150),
    voiceText: spoken(`${input.title.replace(/[.!?]+$/, '')}. ${words.replace(/[.!?]+$/, '')}.`, input),
    hashtags: ['#haber', '#nahaber', '#türkiye'],
    thumbnailPrompt: 'Breaking news background, Turkish flag, professional news studio lighting, cinematic',
    durationSeconds: 60,
    segments: [
      { label: 'Giriş', text: input.title, durationSeconds: 5 },
      { label: 'Ana Haber', text: words.slice(0, 400), durationSeconds: 55 },
    ],
  }
}
