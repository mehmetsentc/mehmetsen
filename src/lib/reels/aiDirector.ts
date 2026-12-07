import 'server-only'

/**
 * AI YÖNETMEN — haberi okuyup video şablonunu, müziği ve tonu seçer (kurallar: aiDirectorRules.ts).
 * Model: sistemin zaten kullandığı DeepSeek (kısa JSON yanıtı, ~300 token). Hata / zaman aşımı
 * olursa kategori kuralı uygulanır; iş durmaz. Kapatmak için REELS_AI_DIRECTOR=0.
 */
import { deepseekChatCompletion, getDeepSeekApiKey } from '@/lib/ai/deepseekClient'
import { applyDirector, directorPrompt, hardRule, type DirectorDecision, type DirectorInput } from './aiDirectorRules'
import { defaultTemplateFor } from './reelTemplates'

export function aiDirectorEnabled(): boolean {
  return process.env.REELS_AI_DIRECTOR !== '0' && !!getDeepSeekApiKey()
}

export async function directReel(s: DirectorInput & { newsId?: string }): Promise<DirectorDecision> {
  const hard = hardRule(s)
  if (hard) return hard
  if (!aiDirectorEnabled()) return { ...defaultTemplateFor(s), source: 'kural', tone: null, reason: 'Kategori kuralı (AI yönetmen kapalı)' }
  const p = directorPrompt(s)
  try {
    const text = await deepseekChatCompletion({
      messages: [
        { role: 'system', content: p.system },
        { role: 'user', content: p.user },
      ],
      temperature: 0.2,
      maxTokens: 300,
      timeoutMs: 12_000,
      jsonMode: true,
      telemetry: { agentName: 'reels_ai_director', operation: 'choose_template', ...(s.newsId ? { newsId: s.newsId } : {}) },
    })
    const m = /\{[\s\S]*\}/.exec(text)
    return applyDirector(s, m ? JSON.parse(m[0]) : null)
  } catch (err) {
    console.warn('[reels] AI yönetmen:', err instanceof Error ? err.message : err)
    return applyDirector(s, null)
  }
}
