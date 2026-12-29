/** Uzun anlatım: cümle bitince biter, bölüm dönünce nefes alınır, süreler sesin kendisinden okunur (29 Ara 2026) */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ sent: [] as Array<{ text?: string; ssml?: string; voice: string }>, reserved: [] as string[] }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: () => { throw new Error('yok') } }))
vi.mock('./ttsQuota', async (orig) => ({ ...(await orig<object>()), reserveTtsChars: async (t: string) => { h.reserved.push(t); return null }, refundTtsChars: async () => undefined }))
import { readWav, writeWav } from './audio'
import { storyPauseMs, storySsml } from './newsProsody'
import { STORY_GAP_MS, synthesizeStory } from './voice'

const tone = (sec: number) => writeWav({ sampleRate: 24000, data: new Float32Array(24000 * sec).fill(0.1) })
const BODY = ['İki kişi tutuklandı. Para mı istendi? Bilmiyoruz. Ama soruşturma sürüyor ve ayrıntılar henüz açıklanmadı.', 'Peki o sabah ne oldu? Evden çıktı.']

beforeEach(() => {
  h.sent.length = 0
  h.reserved.length = 0
  vi.stubEnv('GOOGLE_TTS_API_KEY', 'x')
  vi.stubGlobal('fetch', async (_u: string, o: { body: string }) => {
    const b = JSON.parse(o.body) as { input: { text?: string; ssml?: string }; voice: { name: string } }
    h.sent.push({ ...b.input, voice: b.voice.name })
    return new Response(JSON.stringify({ audioContent: tone(2).toString('base64') }), { status: 200 })
  })
})

describe('cümle sonu durağı', () => {
  it('soru, düz cümleden; düz cümle, virgülden uzun durur', () => {
    const plain = storyPauseMs('Bir süre sonra telefonu kapandı ve bir daha açılmadı.', 'Kayıp başvurusu yapıldı.')
    expect(plain).toBeGreaterThanOrEqual(450)
    expect(storyPauseMs('Peki o sabah ne oldu?', 'Evden çıktı.')).toBeGreaterThan(plain)
    expect(storyPauseMs('Bir süre sonra telefonu kapandı ve bir daha açılmadı.', 'Ama hikâye o sabah başlamadı.')).toBeGreaterThan(plain)
    expect(storyPauseMs('Bilmiyoruz.', 'Savcılık açıkladı.')).toBeGreaterThan(plain)
  })
  it('uzun cümlenin ardından durak kısalmaz: sesin kendi nefesi 0,7 sn idi (Pendik ölçümü)', () => {
    expect(storyPauseMs('Altmış dört yaşında bir okul müdürü, eşine tehdit edildiğini anlattı, işe gitmek üzere evden çıktı ve okuluna hiç varmadı.', 'Aynı gün cansız bedeni bulundu.')).toBeGreaterThanOrEqual(700)
  })
  it('her cümle ayrı işaretlenir, metin değişmez, son cümleden sonra durak yok', () => {
    const s = storySsml(BODY[0]!)
    expect(s.match(/<s>/g)).toHaveLength(4)
    expect(s.match(/<break /g)).toHaveLength(3)
    expect(s.endsWith('</s></speak>')).toBe(true)
    expect(s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).toBe(BODY[0])
  })
  it('özel işaret SSML’i bozmaz', () => expect(storySsml('A & B <x>. Bitti.')).toContain('A &amp; B &lt;x&gt;.'))
})

describe('uzun anlatım', () => {
  it.each(['tr-TR-Wavenet-B', 'tr-TR-Chirp3-HD-Charon'])('%s: paragraflar ayrı okunur, aralarında bölüm nefesi var, başlangıçları ölçülür', async (voice) => {
    const r = await synthesizeStory(BODY, 5000, { voice, exact: true })
    expect(h.sent).toHaveLength(2)
    expect(h.sent.every((x) => x.ssml?.includes('<break '))).toBe(true)
    expect(h.reserved[0]).toBe(h.sent[0]!.ssml)
    expect(r.marks).toEqual([0, 2000 + STORY_GAP_MS])
    const w = readWav(r.wav)
    expect(w.data.length / w.sampleRate).toBeCloseTo(4 + STORY_GAP_MS / 1000, 2)
  })
  it('uzun paragraf bölünür ama bölüm başlangıcı sayısı değişmez', async () => {
    const long = Array.from({ length: 30 }, (_, i) => `Bu uzun paragrafın ${i + 1}. cümlesi yeni bir bilgi verir.`).join(' ')
    const r = await synthesizeStory([long, 'Son bölüm.'], 5000, { voice: 'tr-TR-Wavenet-B', exact: true })
    expect(h.sent.length).toBeGreaterThan(2)
    expect(r.marks).toHaveLength(2)
    expect(r.marks[1]).toBeGreaterThan(2000 + STORY_GAP_MS)
  })
})
