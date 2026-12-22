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

/** JSON shape the director parses: {"style": ..., "script": ...}. */
const SCRIPT_SCHEMA = {
  type: 'object',
  properties: {
    style: { type: 'string', enum: ['haber', 'spor', 'magazin', 'analiz'] },
    script: { type: 'string' },
  },
  required: ['style', 'script'],
  additionalProperties: false,
} as const

let anthropic: Anthropic | null = null
function anthropicClient(): Anthropic {
  // 2 SDK retries on 429/5xx; one attempt may take up to 45 s.
  anthropic ??= new Anthropic({ timeout: 45_000, maxRetries: 2 })
  return anthropic
}

export function claudeEditorModel(): string {
  return (process.env.REELS_CLAUDE_MODEL ?? '').trim() || 'claude-haiku-5-5'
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
        format: { type: 'json_schema', schema: SCRIPT_SCHEMA },
      },
      system,
      messages: [{ role: 'user', content: user }],
    })
    if (msg.stop_reason === 'refusal') throw new Error('claude_refusal')
    if (msg.stop_reason === 'max_tokens') throw new Error('claude_max_tokens')
    const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('').trim()
    if (!text) throw new Error('claude_empty')
    return text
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
