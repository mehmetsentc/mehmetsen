import { execFileSync } from 'node:child_process'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const google = vi.fn()
const gateway = vi.fn()
vi.mock('./ttsQuota', () => ({ reserveTtsChars: async () => ({}), refundTtsChars: async () => undefined, reserveGeminiUsd: vi.fn(), adjustGeminiUsd: vi.fn(), estimateGeminiUsd: () => 0 }))
vi.mock('./foreignLexicon', () => ({ spokenTurkish: async (t: string) => t }))
vi.mock('@/lib/apiCenter/gateway', () => ({ synthesize: (...a: unknown[]) => gateway(...a) }))

import { wavSeconds } from './audio'
import { apiVoiceName, parseApiVoice, voiceReason } from './apiVoiceRules'
import { fixedCategoryVoice } from './categoryVoice'
import { isValidVoiceName, parseVoiceSettings, resolveReelVoice } from './voiceRules'
import { synthesizeReelVoiceEx } from './voice'
import { resolveFfmpegPath } from './reelTheme'

const EMA = apiVoiceName({ provider: 'onysoft', model: 'ema/ema-lightning', voice: 'default' })
const tone = async (format: string, rate: number) =>
  execFileSync(await resolveFfmpegPath(), ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=300:duration=2', '-ac', '2', '-ar', String(rate), '-f', format, 'pipe:1'], { maxBuffer: 1e7 })

beforeEach(() => {
  vi.unstubAllEnvs()
  google.mockReset()
  gateway.mockReset()
  vi.stubEnv('GOOGLE_TTS_API_KEY', 'test')
  vi.stubEnv('API_CENTER_KEK', 'k1:test')
  vi.stubGlobal('fetch', google)
})

describe('API Merkezi ses adı', () => {
  it('kategoriye ve genel sese atanır, kaydedilir ve zincirde bulunur; diğer ses alanlarına girmez', () => {
    const s = parseVoiceSettings({ defaultVoice: EMA, categoryVoices: { spor: EMA, gundem: 'tr-TR-Wavenet-D', siyaset: 'api:kötü' } })
    expect(s.categoryVoices).toEqual({ spor: EMA, gundem: 'tr-TR-Wavenet-D' })
    expect(s.defaultVoice).toBe(EMA)
    expect(parseVoiceSettings({ defaultVoice: 'api:kötü' }).defaultVoice).toBeNull()
    expect(resolveReelVoice({ settings: s, env: {} })).toMatchObject({ voice: EMA, source: 'default' })
    expect(fixedCategoryVoice('futbol', s.categoryVoices)).toEqual({ voice: EMA, from: 'spor' })
    expect(isValidVoiceName(EMA)).toBe(false)
  })
  it('bozuk adları reddeder', () => {
    for (const v of ['api:x|y', 'api:Onysoft|m|v', 'api:a-b|m|v|x', 'api:onysoft|m|<b>', null, 5]) expect(parseApiVoice(v)).toBeNull()
  })
})

describe('haber videosu seslendirmesi', () => {
  it.each([['mp3', 44100], ['wav', 22050], ['ogg', 48000]])('%s yanıtı 24 kHz mono WAV olur, Google çağrılmaz', async (format, rate) => {
    gateway.mockResolvedValue({ audioBase64: (await tone(format, rate)).toString('base64') })
    const r = await synthesizeReelVoiceEx('Merhaba', undefined, { voice: EMA, rate: 1.1 })
    expect(r.engine).toBe('api')
    expect(r.wav.readUInt32LE(24)).toBe(24000)
    expect(r.wav.readUInt16LE(22)).toBe(1)
    expect(wavSeconds(r.wav)).toBeCloseTo(2, 0)
    expect(google).not.toHaveBeenCalled()
    const [req, caller] = gateway.mock.calls[0] as [Record<string, unknown>, Record<string, unknown>]
    expect(req).toMatchObject({ provider: 'onysoft', model: 'ema/ema-lightning', voice: 'default', speed: 1.1, allowVoiceChange: false })
    expect(caller).toMatchObject({ isTest: false })
  })
  it.each([
    ['kota biterse', { code: 'QUOTA_EXHAUSTED' }, 'QUOTA_EXHAUSTED'],
    ['izin yoksa', { code: 'NO_ELIGIBLE_PROVIDER', details: { reasons: ['azure-speech:LICENSE_RESTRICTED'] } }, 'LICENSE_RESTRICTED'],
  ])('%s tarzın Google sesi okur ve nedeni yazılır', async (_n, err, code) => {
    gateway.mockRejectedValue(Object.assign(new Error('x'), err))
    google.mockResolvedValue(new Response(JSON.stringify({ audioContent: (await tone('wav', 24000)).toString('base64') })))
    const r = await synthesizeReelVoiceEx('Merhaba', undefined, { voice: EMA, fallbackVoice: 'tr-TR-Wavenet-B' })
    expect(r).toMatchObject({ engine: 'google', voice: 'tr-TR-Wavenet-B' })
    expect(r.note).toContain(voiceReason(code))
    expect(JSON.parse(google.mock.calls[0][1].body).voice.name).toBe('tr-TR-Wavenet-B')
  })
  it('ilk isteğin süresi dolmuşsa da yedek ses okur', async () => {
    gateway.mockReturnValue(new Promise(() => undefined))
    google.mockResolvedValue(new Response(JSON.stringify({ audioContent: (await tone('wav', 24000)).toString('base64') })))
    const r = await synthesizeReelVoiceEx('Merhaba', AbortSignal.timeout(30), { voice: EMA })
    expect(r.engine).toBe('google')
    expect(google.mock.calls[0][1].signal.aborted).toBe(false)
  })
  it('kasa anahtarı ve gateway bağlantısı olmayan işçi yedek sese döner', async () => {
    vi.stubEnv('API_CENTER_KEK', '')
    google.mockResolvedValue(new Response(JSON.stringify({ audioContent: (await tone('wav', 24000)).toString('base64') })))
    const r = await synthesizeReelVoiceEx('Merhaba', undefined, { voice: EMA })
    expect(r.note).toContain(voiceReason('NOT_CONNECTED'))
    expect(gateway).not.toHaveBeenCalled()
  })
  it('video işçisi gateway ret gerekçesini aynen yazar', async () => {
    vi.stubEnv('API_CENTER_KEK', '')
    vi.stubEnv('API_GATEWAY_URL', 'https://site.test')
    vi.stubEnv('API_GATEWAY_SERVICE_ID', 'svc_test')
    vi.stubEnv('API_GATEWAY_SERVICE_SECRET', 'x'.repeat(32))
    google
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: 'NO_ELIGIBLE_PROVIDER', details: { reasons: ['azure-speech:SERVICE_SCOPE'] } }), { status: 409 }))
      .mockResolvedValue(new Response(JSON.stringify({ audioContent: (await tone('wav', 24000)).toString('base64') })))
    const r = await synthesizeReelVoiceEx('Merhaba', undefined, { voice: EMA })
    expect(r.engine).toBe('google')
    expect(r.note).toContain('izin verilmemiş')
  })
})
