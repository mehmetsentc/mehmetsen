import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const create = vi.fn()
vi.mock('@anthropic-ai/sdk', () => ({ default: class { beta = { messages: { create } } } }))
const geminiFastChat = vi.fn()
vi.mock('@/lib/ai/providers/geminiChat', () => ({ geminiFastChat: (...a: unknown[]) => geminiFastChat(...a) }))
let geminiKey = ''
vi.mock('@/lib/ai/router/policy', () => ({ getGeminiApiKey: () => geminiKey }))

import { FINAL_READ_SYSTEM, FINAL_READ_VOICE_SYSTEM } from '@/lib/ai/editorial/finalRead'
import { directorPrompt } from './director'
import { HOOK_SYSTEM } from './voiceEditor/prompt'
import { claudeEditorModel, editorSchema, reelsEditorLlm, reelsEditorProvider } from './directorLlm'

const KEYS = ['ANTHROPIC_API_KEY', 'REELS_AI_EDITOR', 'REELS_AI_EDITOR_PROVIDER', 'REELS_CLAUDE_MODEL'] as const
const saved: Record<string, string | undefined> = {}

beforeEach(() => {
  for (const k of KEYS) { saved[k] = process.env[k]; delete process.env[k] }
  geminiKey = ''
  create.mockReset()
  geminiFastChat.mockReset()
})
afterEach(() => {
  for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k] }
})

describe('Reels AI editör sağlayıcısı', () => {
  it('anahtar yoksa AI editör yok (kural metni)', () => {
    expect(reelsEditorProvider()).toBe('none')
    expect(reelsEditorLlm()).toBeNull()
  })

  it('Claude anahtarı varsa Claude seçilir, Gemini yedekte kalır', () => {
    process.env.ANTHROPIC_API_KEY = 'x'
    geminiKey = 'g'
    expect(reelsEditorProvider()).toBe('claude')
    process.env.REELS_AI_EDITOR_PROVIDER = 'gemini'
    expect(reelsEditorProvider()).toBe('gemini')
    process.env.REELS_AI_EDITOR = 'off'
    expect(reelsEditorProvider()).toBe('none')
  })

  it('varsayılan model claude-sonnet-5-6, ortam değişkeniyle değişir', () => {
    expect(claudeEditorModel()).toBe('claude-sonnet-5-6')
    process.env.REELS_CLAUDE_MODEL = 'claude-opus-5-5'
    expect(claudeEditorModel()).toBe('claude-opus-5-5')
  })

  it('Claude yanıtındaki JSON metni döner; istek şema ve düşük çaba ile gider', async () => {
    process.env.ANTHROPIC_API_KEY = 'x'
    create.mockResolvedValue({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '{"style":"haber","script":"Metin."}' }] })
    const out = await reelsEditorLlm()!('SYS', 'USER')
    expect(out).toBe('{"style":"haber","script":"Metin."}')
    const req = create.mock.calls[0][0]
    expect(req.system).toBe('SYS')
    expect(req.messages).toEqual([{ role: 'user', content: 'USER' }])
    expect(req.output_config.effort).toBe('low')
    expect(req.output_config.format.type).toBe('json_schema')
    expect(req.model).toBe('claude-sonnet-5-6')
    expect(req.fallbacks).toBe('default')
  })

  it('Haiku seçilirse sunucu tarafı yedek model istenmez', async () => {
    process.env.ANTHROPIC_API_KEY = 'x'
    process.env.REELS_CLAUDE_MODEL = 'claude-haiku-5-5'
    create.mockResolvedValue({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{}' }] })
    await reelsEditorLlm()!('S', 'U')
    expect(create.mock.calls[0][0].fallbacks).toBeUndefined()
  })

  it('Claude hata verirse aynı istem Gemini ile denenir', async () => {
    process.env.ANTHROPIC_API_KEY = 'x'
    geminiKey = 'g'
    create.mockResolvedValue({ stop_reason: 'refusal', content: [] })
    geminiFastChat.mockResolvedValue({ text: '{"style":"spor","script":"G."}' })
    const out = await reelsEditorLlm()!('SYS', 'USER')
    expect(out).toBe('{"style":"spor","script":"G."}')
    expect(geminiFastChat).toHaveBeenCalledOnce()
  })

  it('yanıt kalıbı istemin istediği alanlarla aynıdır (olgular ve kanca yasaklanmaz)', () => {
    const keys = (system: string) => Object.keys((editorSchema(system) as { properties: object }).properties)
    const i = { title: 'Başlık', summary: 'Özet', body: 'Metin.', categoryId: 'gundem', categoryLabel: 'Gündem' }
    const persona = { name: 'Ada', title: 'Sunucu', writingStyle: 'yalın' } as never
    expect(keys(directorPrompt(i, persona, false).system)).toEqual(['style', 'facts', 'hook', 'script'])
    expect(keys(directorPrompt(i, persona, true).system)).toEqual(['style', 'script'])
    expect(keys(HOOK_SYSTEM)).toEqual(['hooks'])
    expect(keys(FINAL_READ_SYSTEM)).toEqual(['duzeltmeler'])
    expect(keys(FINAL_READ_VOICE_SYSTEM)).toEqual(['duzeltmeler', 'gecmis'])
  })
})
