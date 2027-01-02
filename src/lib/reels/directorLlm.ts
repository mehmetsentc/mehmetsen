import 'server-only'

/**
 * LLM adapter for the Reels editor (null when no provider is configured).
 *
 * Provider order (REELS_AI_EDITOR_PROVIDER = claude | gemini | auto, default auto):
 *   auto → Claude when ANTHROPIC_API_KEY is set, otherwise Gemini.
 * When Claude fails (network, quota, refusal, bad output) and a Gemini key exists,
 * the same prompt is retried on Gemini; only then does the director fall back to rules.
 */
import Anthropic from '@anthropic-ai/sdk'
import { geminiFastChat } from '@/lib/ai/providers/geminiChat'
import { getGeminiApiKey } from '@/lib/ai/router/policy'

type EditorLlm = (system: string, user: string) => Promise<string>

const text = { type: 'string' } as const
const list = { type: 'array', items: text } as const
const shape = (properties: Record<string, object>): Record<string, unknown> => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const style = { type: 'string', enum: ['haber', 'spor', 'magazin', 'analiz'] } as const

/**
 * Yanıt biçimi istemin istediği alanlarla AYNI olmalı (25 Ara 2026). Tek kalıp {style, script} idi: model önce olguları
 * («facts») çıkaramıyor, kancayı («hook») veremiyor, kanca çağrısı («hooks») da hep boş dönüyordu. Alan sırası yazım
 * sırasıdır: önce olgular, sonra kanca, sonra metin.
 */
export function editorSchema(system: string): Record<string, unknown> {
  if (system.includes('{"duzeltmeler":')) {
    const duzeltmeler = { type: 'array', items: shape({ yanlis: text, kanit: text, dogru: text }) }
    // Seslendirmede geçmişte kalan olayın zaman eki aynı çağrıda sorulur
    return shape(system.includes('"gecmis":') ? { duzeltmeler, gecmis: { type: 'array', items: shape({ cumle: text, dogru: text }) } } : { duzeltmeler })
  }
  // GELİŞME HABERİ: bütün bölümler tek yanıtta (developmentWriter)
  if (system.includes('"gelismeler":[')) return shape({ baslik: text, gelismeler: { type: 'array', items: shape({ haber: text, zaman: text, metin: text }) } })
  if (system.includes('{"hooks":')) return shape({ hooks: list })
  if (system.includes('"facts":{')) return shape({ style, facts: shape({ son_gelisme: text, kisiler: text, sira: list }), hook: text, script: text })
  return shape({ style, script: text })
}

let anthropic: Anthropic | null = null
function anthropicClient(): Anthropic {
  // 2 SDK retries on 429/5xx; one attempt may take up to 45 s.
  anthropic ??= new Anthropic({ timeout: 45_000, maxRetries: 2 })
  return anthropic
}

/** 29 Ara 2026, kullanıcı onayı: metni küçük model (Haiku) haberin cümlelerini sıralayarak yazıyordu */
export function claudeEditorModel(): string {
  return (process.env.REELS_CLAUDE_MODEL ?? '').trim() || 'claude-sonnet-5-6'
}

function claudeEditor(): EditorLlm {
  return async (system, user) => {
    const model = claudeEditorModel()
    // Server-side refusal fallbacks exist for Opus/Sonnet/Fable, not for Haiku.
    const withFallback = !model.startsWith('claude-haiku')
    const msg = await anthropicClient().beta.messages.create({
      model,
      // Adaptive thinking is on by default and counts toward max_tokens.
      max_tokens: 8000,
      ...(withFallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      output_config: {
        effort: 'low',
        format: { type: 'json_schema', schema: editorSchema(system) },
      },
      system,
      messages: [{ role: 'user', content: user }],
    })
    if (msg.stop_reason === 'refusal') throw new Error('claude_refusal')
    if (msg.stop_reason === 'max_tokens') throw new Error('claude_max_tokens')
    const answer = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('').trim()
    if (!answer) throw new Error('claude_empty')
    return answer
  }
}

function geminiEditor(): EditorLlm {
  return async (system, user) => {
    const r = await geminiFastChat({
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      temperature: 0.4,
      // REELS-13: a 40–60 s anchor script (≈ 800 characters) needs room.
      // 3000 karakterlik sınırda metin + olgu listesi yaklaşık 2.500 jeton
      maxTokens: 4000,
      timeoutMs: 40_000,
      jsonMode: true,
      skipTelemetry: true,
    })
    return r.text
  }
}

/** Which provider the editor will use right now ('none' → rule scripts only). */
export function reelsEditorProvider(): 'claude' | 'gemini' | 'none' {
  if ((process.env.REELS_AI_EDITOR ?? 'on').toLowerCase() === 'off') return 'none'
  const want = (process.env.REELS_AI_EDITOR_PROVIDER ?? 'auto').toLowerCase()
  const hasClaude = !!process.env.ANTHROPIC_API_KEY?.trim()
  const hasGemini = !!getGeminiApiKey()
  if (want === 'gemini') return hasGemini ? 'gemini' : hasClaude ? 'claude' : 'none'
  if (hasClaude) return 'claude'
  return hasGemini ? 'gemini' : 'none'
}

export function reelsEditorLlm(): EditorLlm | null {
  const provider = reelsEditorProvider()
  if (provider === 'none') return null
  const hasGemini = !!getGeminiApiKey()
  if (provider === 'gemini') return geminiEditor()
  const claude = claudeEditor()
  if (!hasGemini) return claude
  const gemini = geminiEditor()
  return async (system, user) => {
    try {
      return await claude(system, user)
    } catch (err) {
      console.warn('[reels-editor] claude failed, trying gemini:', err instanceof Error ? err.message.slice(0, 120) : err)
      return gemini(system, user)
    }
  }
}
