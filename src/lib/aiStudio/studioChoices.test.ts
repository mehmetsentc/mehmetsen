import { describe, expect, it } from 'vitest'
import type { EngineKind, EngineStatus } from '@/lib/apiCenter/media'
import { SCREENS, screenFor, screenOf, stageTypes } from '@/components/media-studio/views/ai/tools'
import { providerProblem, serviceKind } from './freeCapacity'
import { AI_JOB_TYPES, isAllowedRecordPath, parseJobRequest } from './model'
import { outputPlan } from './store'
import { acceptFor } from './upload'

const none: EngineKind = { ready: false, reason: null, providers: [] }
const p = (id: string, ready: boolean, reason: string | null = null) => ({ id, name: id, models: [], ready, reason, quotas: [] })
const engine = { on: true, image: { ready: true, reason: null, providers: [p('agnes', true), p('runware', false, 'QUOTA_EXHAUSTED'), p('deapi', false, 'PROVIDER_DISABLED')] }, video: none } as unknown as EngineStatus

describe('üretim yeri seçimi', () => {
  it('servis seçimi doğrulanır; ücretli onay varsa yok sayılır', () => {
    const body = { type: 'image', text: 'bir liman' }
    expect(parseJobRequest({ ...body, provider: 'agnes' })).toMatchObject({ ok: true, input: { provider: 'agnes' } })
    expect(parseJobRequest(body)).not.toHaveProperty('input.provider')
    for (const provider of ['../a', 'A B', 7]) expect(parseJobRequest({ ...body, provider }).ok).toBe(false)
    expect(parseJobRequest({ ...body, provider: 'agnes', paid: { provider: 'openai', model: 'm', maxUsd: 1 } })).not.toHaveProperty('input.provider')
  })
  it('kullanılamayan servis seçilemez, hakkı biten sırada bekler', () => {
    expect(providerProblem(engine, 'image', 'agnes')).toBeNull()
    expect(providerProblem(engine, 'image', 'runware')).toBeNull()
    expect(providerProblem(engine, 'image', 'deapi')).toContain('kullanılamıyor')
    expect(providerProblem(engine, 'video', 'agnes')).toContain('bu araçta')
    expect(providerProblem(engine, null, 'agnes')).toContain('bu araçta')
    expect(providerProblem(engine, 'image', undefined)).toBeNull()
  })
  it('servis türü araca ve kaynağa göre bulunur', () => {
    expect(serviceKind('tts', {})).toBeNull()
    expect(serviceKind('v2v', {})).toBeNull()
    expect(serviceKind('muzik', { sfx: true })).toBe('sfx')
    expect(serviceKind('kalite', { sourceIsVideo: true })).toBe('upscaleVideo')
    expect(serviceKind('yazi', {})).toBe('stt')
  })
  it('okuma sesi yalnız Türkçe konuşulan araçlarda ve geçerli adla alınır', () => {
    const v = 'tr-TR-Chirp3-HD-Kore'
    expect(parseJobRequest({ type: 'tts', text: 'Merhaba.', speechVoice: v })).toMatchObject({ ok: true, input: { speechVoice: v } })
    expect(parseJobRequest({ type: 'tts', text: 'Merhaba.', speechVoice: 'en-US-X' }).ok).toBe(false)
    expect(parseJobRequest({ type: 'image', text: 'bir liman', speechVoice: v })).not.toHaveProperty('input.speechVoice')
  })
})

describe('yazıya dökme', () => {
  const path = 'ai-studio/uploads/abc/kayit.m4a'
  it('yalnız stüdyoya yüklenen ses ya da videoyu kabul eder', () => {
    expect(parseJobRequest({ type: 'yazi', text: 'kayit.m4a', sourcePath: path })).toMatchObject({ ok: true, input: { sourcePath: path } })
    for (const x of ['ai-studio/uploads/../x.mp3', 'baska/x.mp3', 'ai-studio/uploads/x.png', undefined]) expect(isAllowedRecordPath(x)).toBe(false)
    expect(parseJobRequest({ type: 'yazi', text: '' }).ok).toBe(false)
  })
  it('kayıt yüklemesi görseli reddeder; çıktı metin ve altyazıdır', () => {
    expect(acceptFor('record', { ext: 'jpg', type: 'image/jpeg', kind: 'image' })).toBeNull()
    expect(acceptFor('record', { ext: 'mp3', type: 'audio/mpeg', kind: 'audio' })?.kind).toBe('audio')
    expect(outputPlan({ id: 'x', type: 'yazi', input: { text: '' } } as never).map((o) => o.path.split('/').pop())).toEqual(['metin.txt', 'altyazi.srt'])
  })
})

describe('stüdyo ekranları', () => {
  const o = { musicKind: 'muzik', instrumental: false, fromImage: false } as const
  it('her iş türünün üretime açık bir ekranı vardır', () => {
    for (const t of AI_JOB_TYPES) expect(screenFor(t, o)?.tool, t).toBe(t)
    expect(new Set(SCREENS.map((s) => s.id)).size).toBe(SCREENS.length)
  })
  it('müzik ve video sekmeleri form durumundan bulunur', () => {
    expect(screenFor('muzik', o).id).toBe('sarki')
    expect(screenFor('muzik', { ...o, instrumental: true }).id).toBe('enst')
    expect(screenFor('muzik', { ...o, musicKind: 'efekt' }).id).toBe('efekt')
    expect(screenFor('video', { ...o, fromImage: true }).id).toBe('gorv')
  })
  it('servisi olmayan araç nedenini söyler, sonuç alanı bölümün türlerini gösterir', () => {
    for (const id of ['yuz', 'dudak', 'duz', 'refv', 'klon'] as const) expect(screenOf(id).planned?.length).toBeGreaterThan(20)
    expect(stageTypes(screenOf('tts'))).toEqual(['tts'])
    expect(stageTypes(screenOf('yazi'))).toEqual(['yazi'])
    expect(stageTypes(screenOf('film'))).toEqual(['film'])
  })
})
