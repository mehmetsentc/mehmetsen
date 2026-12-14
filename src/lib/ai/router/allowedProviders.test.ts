/** K40: runAI `allowedProviders` — hassas ajanlar yalnız izinli sağlayıcıya gider; diğer çağrılar değişmez. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ gemini: 0, deepseek: 0, groq: 0, openrouter: 0, chain: ['groq', 'gemini', 'deepseek'] as string[] }))

vi.mock('@/services/crawler/automatedAiPolicy', () => ({ mayAutomatedCrawlerUseAi: () => true, isManualEditorAiEnabled: () => true }))
vi.mock('@/lib/ai/router/policy', () => ({
  resolveProviderChain: () => calls.chain,
  maxTokensForTask: () => 300,
  temperatureForTask: () => 0.3,
  timeoutForTask: () => 1000,
}))
vi.mock('@/lib/ai/usage/telemetry', () => ({ recordAiRequestUsage: () => undefined }))
vi.mock('@/lib/ai/providers/geminiChat', () => ({
  geminiFastChat: vi.fn(async () => {
    calls.gemini++
    return { content: '{"ok":true}', usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 }, model: 'g', latencyMs: 1 }
  }),
}))
vi.mock('@/lib/ai/providers/deepseekOneShot', () => ({
  deepseekOneShotChat: vi.fn(async () => {
    calls.deepseek++
    return { content: '{"ok":true}', usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 }, model: 'd', latencyMs: 1 }
  }),
}))
vi.mock('@/lib/ai/providers/openrouter', () => ({
  openRouterFastChat: vi.fn(async () => {
    calls.openrouter++
    return { content: '{"ok":true}', usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 }, model: 'o', latencyMs: 1 }
  }),
}))
vi.mock('@/lib/ai/groqClient', () => ({
  groqChatCompletionDetailed: vi.fn(async () => {
    calls.groq++
    return { content: '{"ok":true}', usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 }, model: 'q', latencyMs: 1 }
  }),
}))

import { runAI } from './aiRouter'

const base = {
  agent: 'social_inbox',
  operation: 'draft_reply',
  promptVersion: 't',
  taskType: 'social' as const,
  messages: [{ role: 'user', content: 'x' }],
}

beforeEach(() => {
  calls.gemini = calls.deepseek = calls.groq = calls.openrouter = 0
  calls.chain = ['groq', 'gemini', 'deepseek']
})

describe('runAI allowedProviders (K40)', () => {
  it('chain is filtered to the allowlist: groq and deepseek are never called', async () => {
    const r = await runAI({ ...base, allowedProviders: ['gemini'] })
    expect(r.provider).toBe('gemini')
    expect(calls.groq).toBe(0)
    expect(calls.deepseek).toBe(0)
    expect(calls.gemini).toBe(1)
  })

  it('no allowed provider in the chain → no AI call, no value (template fallback upstream)', async () => {
    calls.chain = ['deepseek']
    const r = await runAI({ ...base, allowedProviders: ['gemini'] })
    expect(r).toEqual({ value: null, provider: null, fallback: false })
    expect(calls.deepseek).toBe(0)
  })

  it('without allowedProviders the existing chain is unchanged (haber AI etkilenmez)', async () => {
    const r = await runAI(base)
    expect(r.provider).toBe('groq')
    expect(calls.groq).toBe(1)
  })
})
