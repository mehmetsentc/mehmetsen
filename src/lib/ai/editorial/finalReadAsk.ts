/** Son okumanın sunucu çağrısı. Tarayıcı paketine girmemeli: `finalRead.ts` bu dosyayı içe aktarmaz. */
import { deepseekChatCompletion } from '@/lib/ai/deepseekClient'
import type { FinalReadAsk } from './finalRead'

/** Panel, otomatik hat ve video metinleri için ortak çağrı (sistemin kullandığı modelle). */
export function finalReadAsk(agentName: string, timeoutMs = 25_000): FinalReadAsk {
  return async (system, user) => {
    const raw = await deepseekChatCompletion({
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      temperature: 0.1,
      maxTokens: 1500,
      timeoutMs,
      disableThinking: true,
      jsonMode: true,
      telemetry: { agentName, operation: 'final_read', attempt: 1, promptVersion: 'final-read:v1' },
    })
    return JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] ?? raw) as Record<string, unknown>
  }
}
