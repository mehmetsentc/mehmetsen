import { describe, expect, it, vi, afterEach } from 'vitest'
import { geminiFastChat, isThinkingByDefault } from './geminiChat'

describe('Gemini 3.x düşünme ayarı', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

  it('model sürümünü tanır', () => {
    expect(isThinkingByDefault('gemini-3.5-flash')).toBe(true)
    expect(isThinkingByDefault('gemini-3-flash-preview')).toBe(true)
    expect(isThinkingByDefault('gemini-2.5-flash')).toBe(false)
  })

  it('3.x çağrısında düşünme düşük ve çıktı sınırı pay içerir; 2.5 değişmez', async () => {
    const bodies: any[] = []
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init: any) => {
      bodies.push(JSON.parse(init.body))
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{}' }] } }] }), { status: 200 })
    }))
    vi.stubEnv('GEMINI_API_KEY', 'test')
    const call = () => geminiFastChat({ messages: [{ role: 'user', content: 'x' }], temperature: 0, maxTokens: 600, timeoutMs: 1000, jsonMode: true, skipTelemetry: true })
    vi.stubEnv('GEMINI_FAST_MODEL', 'gemini-3.5-flash')
    await call()
    vi.stubEnv('GEMINI_FAST_MODEL', 'gemini-2.5-flash')
    await call()
    expect(bodies[0].generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'low' })
    expect(bodies[0].generationConfig.maxOutputTokens).toBe(2648)
    expect(bodies[1].generationConfig.thinkingConfig).toBeUndefined()
    expect(bodies[1].generationConfig.maxOutputTokens).toBe(600)
  })
})
