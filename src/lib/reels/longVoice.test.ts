/** Uzun seslendirme: parça parça okunur, hiçbir sözcük kaybolmaz, ses ortada değişmez (22 Ara 2026) */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ api: [] as string[], google: [] as Array<{ text: string; voice: string }>, failAt: -1 }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: () => { throw new Error('yok') } }))
vi.mock('./apiVoices', async (orig) => ({ ...(await orig<object>()), synthesizeApiVoice: async (t: string) => {
  h.api.push(t)
  if (h.api.length - 1 === h.failAt) throw new Error('kota')
  return tone(1)
} }))
vi.mock('./ttsQuota', async (orig) => ({ ...(await orig<object>()), reserveTtsChars: async () => null, refundTtsChars: async () => undefined }))
import { readWav, writeWav } from './audio'
import { synthesizeLongReelVoice, voiceChunks } from './voice'

const tone = (sec: number) => writeWav({ sampleRate: 24000, data: new Float32Array(24000 * sec).fill(0.1) })
const TEXT = Array.from({ length: 40 }, (_, i) => `Bu haberin ${i + 1}. cümlesi izleyiciye yeni bir bilgi verir ve akışı sürdürür.`).join(' ')
const VOICE = 'api:inworld|m1|ada'

beforeEach(() => {
  h.api.length = 0
  h.google.length = 0
  h.failAt = -1
  vi.stubEnv('GOOGLE_TTS_API_KEY', 'x')
  vi.stubGlobal('fetch', async (_u: string, o: { body: string }) => {
    const b = JSON.parse(o.body) as { input: { text?: string; ssml?: string }; voice: { name: string } }
    h.google.push({ text: b.input.text ?? b.input.ssml ?? '', voice: b.voice.name })
    return new Response(JSON.stringify({ audioContent: tone(2).toString('base64') }), { status: 200 })
  })
})

describe('uzun seslendirme', () => {
  it('parçalar sınırı aşmaz ve birleşince metnin aynısıdır', () => {
    const parts = voiceChunks(TEXT)
    expect(parts.length).toBeGreaterThan(2)
    expect(parts.every((p) => p.length <= 900)).toBe(true)
    expect(parts.join(' ')).toBe(TEXT)
    expect(voiceChunks('Kısa metin.')).toEqual(['Kısa metin.'])
  })
  it('bütün parçalar okunur, tek ses dosyası olur', async () => {
    const n = voiceChunks(TEXT).length
    const r = await synthesizeLongReelVoice(TEXT, 5000, { voice: VOICE, exact: true })
    expect(r.engine).toBe('api')
    expect(h.api).toHaveLength(n)
    const w = readWav(r.wav)
    expect(w.data.length / w.sampleRate).toBeCloseTo(n + (n - 1) * 0.25, 1)
  })
  it.each([0, 1])('%i. parça okunamazsa metnin tamamı aynı yedek sesle okunur', async (at) => {
    h.failAt = at
    const n = voiceChunks(TEXT).length
    const r = await synthesizeLongReelVoice(TEXT, 5000, { voice: VOICE, fallbackVoice: 'tr-TR-Wavenet-D', exact: true })
    expect(r).toMatchObject({ engine: 'google', voice: 'tr-TR-Wavenet-D' })
    expect(r.note).toContain('yedek ses')
    expect(new Set(h.google.map((g) => g.voice))).toEqual(new Set(['tr-TR-Wavenet-D']))
    const w = readWav(r.wav)
    expect(w.data.length / w.sampleRate).toBeCloseTo(n * 2 + (n - 1) * 0.25, 1)
  })
})
