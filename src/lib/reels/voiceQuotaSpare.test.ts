/** Bir Google ses türünün ücretsiz hakkı bitince video sessiz kalmaz, hakkı kalan ses okur (25 Ara 2026) */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ full: new Set<string>(), left: Infinity, read: [] as string[], api: [] as string[], apiFull: new Set<string>(), google429: false }))
const ADA = 'api:inworld|m1|ada'
const EMA = 'api:onysoft|m|ema'
vi.mock('./voiceSettings', () => ({ getReelVoiceSettings: async () => ({ defaultVoice: null, categoryVoices: { spor: ADA, futbol: 'api:inworld|m1|can', magazin: EMA, gundem: 'tr-TR-Wavenet-D' } }) }))
vi.mock('./apiVoices', () => ({ synthesizeApiVoice: async (_t: string, v: string) => {
  h.api.push(v)
  if (h.apiFull.has(v)) throw new Error('Kota bitti')
  return Buffer.from(wav, 'base64')
} }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: () => { throw new Error('yok') } }))
vi.mock('./ttsQuota', async (orig) => {
  const real = await orig<typeof import('./ttsQuota')>()
  const { tierForVoice } = await import('./ttsQuotaRules')
  return { ...real, refundTtsChars: async () => undefined, reserveTtsChars: async (text: string, voice: string) => {
    const tier = tierForVoice(voice)
    if (h.full.has(tier) || (tier === 'chirp' && (h.left -= text.length) < 0)) throw new real.TtsQuotaError(1, 1, tier)
    return null
  } }
})
import { writeWav } from './audio'
import { readSameVoice, synthesizeLongReelVoice, synthesizeReelVoice, synthesizeReelVoiceEx, voiceChunks } from './voice'
import { spareFreeVoices } from './voiceRules'

const wav = writeWav({ sampleRate: 24000, data: new Float32Array(2400).fill(0.1) }).toString('base64')
const KORE = 'tr-TR-Chirp3-HD-Kore'
const ORUS = 'tr-TR-Chirp3-HD-Orus'
beforeEach(() => {
  h.full = new Set()
  h.left = Infinity
  h.read.length = 0
  h.api.length = 0
  h.apiFull = new Set()
  h.google429 = false
  vi.stubEnv('GOOGLE_TTS_API_KEY', 'x')
  vi.stubGlobal('fetch', async (_u: string, o: { body: string }) => {
    const name = (JSON.parse(o.body) as { voice: { name: string } }).voice.name
    if (h.google429 && /Chirp/.test(name)) return new Response('quota', { status: 429 })
    h.read.push(name)
    return new Response(JSON.stringify({ audioContent: wav }), { status: 200 })
  })
})

describe('ses hakkı dolunca', () => {
  it('aynı cinsiyette, hakkı kalan ses okur ve not düşülür', async () => {
    h.full = new Set(['chirp'])
    expect(await synthesizeReelVoiceEx('Merhaba.', undefined, { voice: KORE, fallbackVoice: 'tr-TR-Wavenet-C', exact: true })).toMatchObject({ engine: 'google', voice: 'tr-TR-Wavenet-C' })
    expect(await synthesizeReelVoiceEx('Merhaba.', undefined, { voice: ORUS, fallbackVoice: 'tr-TR-Wavenet-C', exact: true })).toMatchObject({ voice: 'tr-TR-Wavenet-B' })
    h.full.add('wavenet')
    const r = await synthesizeReelVoiceEx('Merhaba.', undefined, { voice: KORE, exact: true })
    expect(r.voice).toBe('tr-TR-Standard-A')
    expect(r.note).toContain('ücretsiz hakkı doldu')
  })
  it('Google hakları da bitince kategorilere atanmış API sesleri sırayla denenir', async () => {
    h.full = new Set(['chirp', 'wavenet', 'standard'])
    h.apiFull = new Set([ADA])
    expect(await synthesizeReelVoiceEx('Merhaba.', undefined, { voice: KORE, exact: true })).toMatchObject({ engine: 'api', voice: EMA })
    expect(h.api).toEqual([ADA, EMA])
  })
  it('API sesinin limiti bitince Google, o da bitince başka sağlayıcı okur; biten sağlayıcı yeniden denenmez', async () => {
    h.apiFull = new Set([ADA])
    expect(await synthesizeReelVoiceEx('Merhaba.', undefined, { voice: ADA, fallbackVoice: 'tr-TR-Wavenet-B', exact: true })).toMatchObject({ engine: 'google', voice: 'tr-TR-Wavenet-B' })
    h.full = new Set(['wavenet'])
    expect(await synthesizeReelVoiceEx('Merhaba.', undefined, { voice: ADA, fallbackVoice: 'tr-TR-Wavenet-B', exact: true })).toMatchObject({ voice: 'tr-TR-Standard-B' })
    h.full = new Set(['chirp', 'wavenet', 'standard'])
    h.api.length = 0
    expect(await synthesizeReelVoiceEx('Merhaba.', undefined, { voice: ADA, exact: true })).toMatchObject({ engine: 'api', voice: EMA })
    expect(h.api).toEqual([ADA, EMA])
  })
  it('sınırı Google bildirirse (429) de yedeğe geçilir', async () => {
    h.google429 = true
    expect((await synthesizeReelVoiceEx('Merhaba.', undefined, { voice: KORE, exact: true })).voice).toBe('tr-TR-Wavenet-A')
  })
  it('bültende limit ortada biterse bütün bölümler aynı yedek sesle okunur', async () => {
    h.left = 60
    const r = await readSameVoice(['Birinci haberin metni burada.', 'İkinci haberin metni burada.', 'Üçüncü haberin metni burada.'].map((text) => ({ text, timeoutMs: 5000, choice: { voice: KORE, exact: true } })))
    expect(r.map((x) => x.voice)).toEqual(Array(3).fill('tr-TR-Wavenet-A'))
    expect(h.read.slice(-3)).toEqual(Array(3).fill('tr-TR-Wavenet-A'))
  })
  it('hak varken seçilen ses değişmez; bütün haklar bittiyse kota hatası sürer', async () => {
    expect((await synthesizeReelVoiceEx('Merhaba.', undefined, { voice: KORE, exact: true })).voice).toBeUndefined()
    expect(h.read).toEqual([KORE])
    h.full = new Set(['chirp', 'wavenet', 'standard'])
    h.apiFull = new Set([ADA, EMA])
    await expect(synthesizeReelVoiceEx('Merhaba.', undefined, { voice: KORE, exact: true })).rejects.toMatchObject({ name: 'TtsQuotaError' })
  })
  it('hak metnin ortasında biterse bütün metin yeni sesle baştan okunur', async () => {
    const text = Array.from({ length: 30 }, (_, i) => `Bu haberin ${i + 1}. cümlesi izleyiciye yeni bir bilgi verir ve akışı sürdürür.`).join(' ')
    const n = voiceChunks(text).length
    h.left = 1000
    expect(await synthesizeLongReelVoice(text, 5000, { voice: KORE, exact: true })).toMatchObject({ engine: 'google', voice: 'tr-TR-Wavenet-A' })
    expect(h.read.slice(-n)).toEqual(Array(n).fill('tr-TR-Wavenet-A'))
  })
  it('ses önizlemesi başka sese geçmez', async () => {
    h.full = new Set(['chirp'])
    await expect(synthesizeReelVoice('Merhaba.', undefined, { voice: KORE })).rejects.toMatchObject({ name: 'TtsQuotaError' })
  })
  it('yabancı dil sesi Türkçe sesle değişmez', () => {
    for (const n of ['Achird', 'Algenib', 'Orus']) expect(spareFreeVoices(`tr-TR-Chirp3-HD-${n}`)).toEqual(['tr-TR-Wavenet-B', 'tr-TR-Standard-B'])
    expect(spareFreeVoices('tr-TR-Chirp3-HD-Achernar')).toEqual(['tr-TR-Wavenet-A', 'tr-TR-Standard-A'])
    expect(spareFreeVoices('en-US-Wavenet-D')).toEqual(['en-US-Standard-D'])
    expect(spareFreeVoices('tr-TR-Wavenet-E')).toEqual(['tr-TR-Standard-B', 'tr-TR-Chirp3-HD-Charon'])
  })
})
