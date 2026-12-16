import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  __resetClaudeFirstForTests,
  extractJsonObject,
  isDeepSeekChatRequest,
  pauseForFailure,
  toClaudeRequest,
  tryClaude,
} from './claudeFirst'

const DS_URL = 'https://api.deepseek.com/v1/chat/completions'

function dsBody(extra: Record<string, unknown> = {}) {
  return JSON.stringify({
    model: 'deepseek-v4-flash',
    messages: [
      { role: 'system', content: 'Sen bir editörsün.' },
      { role: 'user', content: 'Haberi yaz.' },
    ],
    max_tokens: 1000,
    temperature: 1.3,
    ...extra,
  })
}

function claudeOk(text: string) {
  return new Response(
    JSON.stringify({ id: 'msg_1', content: [{ type: 'text', text }], stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 5 } }),
    { status: 200, headers: { 'content-type': 'application/json' } }
  )
}

beforeEach(() => {
  __resetClaudeFirstForTests()
  process.env.ANTHROPIC_API_KEY = 'test-key'
  delete process.env.CLAUDE_FIRST_ENABLED
  delete process.env.CLAUDE_FIRST_MODEL
})
afterEach(() => {
  delete process.env.ANTHROPIC_API_KEY
})

describe('claudeFirst', () => {
  it('only intercepts POST DeepSeek chat completions with a string body', () => {
    expect(isDeepSeekChatRequest(DS_URL, { method: 'POST', body: '{}' })).toBe(true)
    expect(isDeepSeekChatRequest(DS_URL, { method: 'GET' })).toBe(false)
    expect(isDeepSeekChatRequest('https://api.deepseek.com/v1/models', { method: 'POST', body: '{}' })).toBe(false)
    expect(isDeepSeekChatRequest('https://api.anthropic.com/v1/messages', { method: 'POST', body: '{}' })).toBe(false)
  })

  it('converts system messages, adds JSON instruction', () => {
    const r = toClaudeRequest(JSON.parse(dsBody({ response_format: { type: 'json_object' } })), 'm')!
    expect(r.json).toBe(true)
    expect(r.req.system).toContain('Sen bir editörsün.')
    expect(r.req.system).toContain('JSON')
    expect(r.req.messages).toEqual([{ role: 'user', content: 'Haberi yaz.' }])
    expect(r.req.max_tokens).toBe(1000)
  })

  it('never forwards sampling params (Claude 5.x returns HTTP 400)', () => {
    const r = toClaudeRequest(JSON.parse(dsBody({ top_p: 0.9 })), 'claude-haiku-5-5')!
    expect(r.req).not.toHaveProperty('temperature')
    expect(r.req).not.toHaveProperty('top_p')
  })

  it('turns thinking off only on Haiku 5.5', () => {
    const body = JSON.parse(dsBody())
    expect(toClaudeRequest(body, 'claude-haiku-5-5')!.req.thinking).toEqual({ type: 'disabled' })
    expect(toClaudeRequest(body, 'claude-sonnet-5-5')!.req).not.toHaveProperty('thinking')
  })

  it('passes through streaming, tools and non-string content', () => {
    expect(toClaudeRequest({ ...JSON.parse(dsBody()), stream: true }, 'm')).toBeNull()
    expect(toClaudeRequest({ ...JSON.parse(dsBody()), tools: [] }, 'm')).toBeNull()
    expect(toClaudeRequest({ messages: [{ role: 'user', content: [{ type: 'text' }] }] }, 'm')).toBeNull()
  })

  it('returns an OpenAI-shaped response from Claude', async () => {
    const f = vi.fn(async () => claudeOk('Merhaba'))
    const res = await tryClaude(dsBody(), undefined, f as unknown as typeof fetch)
    expect(res).not.toBeNull()
    const json = await res!.json()
    expect(json.choices[0].message.content).toBe('Merhaba')
    expect(json.usage.prompt_tokens).toBe(10)
    expect(res!.headers.get('x-llm-provider')).toBe('anthropic')
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(JSON.parse(init.body as string).model).toBe('claude-haiku-5-5')
  })

  it('JSON mode: extracts fenced JSON, falls back when unparseable', async () => {
    const ok = await tryClaude(dsBody({ response_format: { type: 'json_object' } }), undefined, (async () => claudeOk('```json\n{"a":1}\n```')) as unknown as typeof fetch)
    expect((await ok!.json()).choices[0].message.content).toBe('{"a":1}')
    const bad = await tryClaude(dsBody({ response_format: { type: 'json_object' } }), undefined, (async () => claudeOk('olmaz')) as unknown as typeof fetch)
    expect(bad).toBeNull()
  })

  it('repairs raw line breaks, unescaped quotes and trailing commas in long text', () => {
    const broken = '{"title":"Avukat "dekontlar sahte" dedi","content":"## Ara başlık\n\nAvukat, "Suç duyurusu yaptık", dedi.","tags":["a","b",],}'
    expect(JSON.parse(extractJsonObject(broken)!)).toEqual({
      title: 'Avukat "dekontlar sahte" dedi',
      content: '## Ara başlık\n\nAvukat, "Suç duyurusu yaptık", dedi.',
      tags: ['a', 'b'],
    })
    expect(extractJsonObject('{"title":"x","content":"yarım kal')).toBeNull()
  })

  it('asks Claude once more with more room when the JSON is cut', async () => {
    const replies = ['{"title":"x","content":"yarım', '{"title":"x","content":"tam"}']
    const f = vi.fn(async () => claudeOk(replies.shift()!))
    const res = await tryClaude(dsBody({ response_format: { type: 'json_object' } }), undefined, f as unknown as typeof fetch)
    expect((await res!.json()).choices[0].message.content).toBe('{"title":"x","content":"tam"}')
    expect(f).toHaveBeenCalledTimes(2)
    const second = (f.mock.calls[1] as unknown as [string, RequestInit])[1]
    expect(JSON.parse(second.body as string).max_tokens).toBe(2000)
  })

  it('credit exhausted: falls back and pauses Claude', async () => {
    const f = vi.fn(async () => new Response('{"error":{"message":"Your credit balance is too low"}}', { status: 400 }))
    expect(await tryClaude(dsBody(), undefined, f as unknown as typeof fetch)).toBeNull()
    expect(await tryClaude(dsBody(), undefined, f as unknown as typeof fetch)).toBeNull()
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('network error falls back without pausing', async () => {
    const f = vi.fn(async () => {
      throw new Error('boom')
    })
    expect(await tryClaude(dsBody(), undefined, f as unknown as typeof fetch)).toBeNull()
    expect(await tryClaude(dsBody(), undefined, f as unknown as typeof fetch)).toBeNull()
    expect(f).toHaveBeenCalledTimes(2)
  })

  it('inactive without key or with kill switch', async () => {
    const f = vi.fn(async () => claudeOk('x'))
    delete process.env.ANTHROPIC_API_KEY
    expect(await tryClaude(dsBody(), undefined, f as unknown as typeof fetch)).toBeNull()
    process.env.ANTHROPIC_API_KEY = 'k'
    process.env.CLAUDE_FIRST_ENABLED = '0'
    expect(await tryClaude(dsBody(), undefined, f as unknown as typeof fetch)).toBeNull()
    expect(f).not.toHaveBeenCalled()
  })

  it('pause lengths', () => {
    expect(pauseForFailure(400, 'credit balance is too low')).toBeGreaterThan(10 * 60 * 1000)
    expect(pauseForFailure(429, '')).toBe(2 * 60 * 1000)
    expect(pauseForFailure(529, 'overloaded')).toBe(2 * 60 * 1000)
    expect(pauseForFailure(400, 'invalid request')).toBe(0)
    expect(extractJsonObject('x {"b":2} y')).toBe('{"b":2}')
  })
})
