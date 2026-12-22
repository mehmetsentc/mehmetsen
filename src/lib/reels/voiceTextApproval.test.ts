/** «En son onayladığım seslendirme metninde hiçbir değişiklik yapılmaması kesin talimat» (20 Ara 2026) */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const h = vi.hoisted(() => ({ ai: vi.fn(), tts: [] as string[] }))
vi.mock('./voiceSettings', () => ({ getReelVoiceSettings: async () => ({}) }))
vi.mock('./foreignLexicon', async () => {
  const { toSpokenTurkish } = await import('./ttsNormalize')
  return { spokenTurkish: async (t: string, o = {}) => toSpokenTurkish(t, null, o) }
})
vi.mock('./ttsQuota', async (orig) => ({ ...(await orig<object>()), reserveTtsChars: async () => ({}), refundTtsChars: async () => undefined }))

import { NEWS_SCRIPT_MAX } from './director'
import { planReel, type ReelSource } from './reelService'
import { approvalDraft } from './approvalDraft'
import { toSpokenTurkish } from './ttsNormalize'
import { synthesizeReelVoiceEx } from './voice'
import { tidyVoiceText, voiceTextKind, voiceTextProblem, VOICE_TEXT_MAX, voiceTextCeiling } from './voiceTextRules'

const src = { headline: 'Serik’te arama sürüyor', summary: 'Dereye düşen kişi aranıyor.', body: 'Ekipler sekizinci günde aramayı sürdürüyor.', category: 'Gündem', categoryId: 'gundem', breaking: false, mediaAllowed: false, mediaBasis: '' } as unknown as ReelSource
// nötr dil, parti tam adı, yaş ve parantezli kısaltma kurallarının hepsine takılan metin; yinelenen cümle de var
const APPROVED = 'Benim girişim böyle başlar. CHP’li Ali Veli Kaya (25) kazada öldü. Kazada öldü diyorum, tekrar ediyorum. Afet ve Acil Durum Yönetimi Başkanlığı (AFAD) 99 kişiyle geldi.'

beforeEach(() => {
  h.tts.length = 0
  vi.stubEnv('GOOGLE_TTS_API_KEY', 'x')
  vi.stubGlobal('fetch', async (_u: string, o: { body: string }) => {
    h.tts.push(o.body)
    return new Response(JSON.stringify({ audioContent: Buffer.from('RIFF').toString('base64') }), { status: 200 })
  })
})

describe('onaylanan metin', () => {
  it('plana harfi harfine girer', async () => {
    const p = await planReel(src, { voiceText: APPROVED })
    expect(p.voiceText).toBe(APPROVED)
    expect(p.editor).toBe('studio')
  })
  it('kullanılamayan metin yapay zekâ metniyle değiştirilmez, iş nedeniyle durur', async () => {
    await expect(planReel(src, { voiceText: 'Bak: https://ornek.com adresinde ayrıntılar var.' })).rejects.toThrow('Seslendirme metni geçersiz. Metinde bağlantı')
    await expect(planReel(src, { voiceText: 'a'.repeat(voiceTextCeiling('spoken') + 1) })).rejects.toThrow('çok uzun')
  })
  it('seste sözcük değişmez, yalnız okunuş çevrilir', async () => {
    const said = toSpokenTurkish(APPROVED, null, { exact: true })
    expect(said).toContain('kazada öldü')
    expect(said).not.toMatch(/hayatını kaybetti|Cumhuriyet Halk|yaşındaki/)
    expect(said).toContain('Başkanlığı')
    expect(said).toContain('doksan dokuz')
    // onaysız (otomatik) metinde eski kurallar sürer
    expect(toSpokenTurkish(APPROVED)).not.toContain('kazada öldü')
    await synthesizeReelVoiceEx(APPROVED, undefined, { voice: 'tr-TR-Chirp3-HD-Kore', exact: true })
    expect(h.tts.join()).toContain('kazada öldü')
  })
  it('onaya sunulan metin seste yapılacak sözcük değişikliklerini önceden gösterir', () => {
    const draft = approvalDraft('CHP’li Ali Veli Kaya (25) kazada öldü. Arama sürüyor.')
    expect(draft).toMatch(/Cumhuriyet Halk/)
    expect(draft).toContain('25 yaşındaki')
    expect(draft).not.toContain('öldü')
    expect(approvalDraft(draft)).toBe(draft)
  })
})

describe('metin kuralları', () => {
  it('sunucudaki sınırla aynı', () => expect(VOICE_TEXT_MAX).toBe(NEWS_SCRIPT_MAX))
  it('tarza göre metnin türü', () => {
    expect(['kart', 'auto', null, 'd_gundem', 'standart'].map(voiceTextKind)).toEqual(Array(5).fill('spoken'))
    expect(['altyazili', 'altyazili_orijinal'].map(voiceTextKind)).toEqual(['screen', 'screen'])
    expect(['orijinal', 'temiz_orijinal', 'orijinal_video', 'kayitli'].map(voiceTextKind)).toEqual(Array(4).fill('none'))
    expect(voiceTextKind('orijinal_filigran')).toBe('intro')
  })
  it('boş ve kısa metin onaylanmaz; giriş yazısında satır sonu korunur', () => {
    expect(voiceTextProblem('  ')).toContain('boş')
    expect(voiceTextProblem('kısa')).toContain('çok kısa')
    expect(voiceTextProblem('kısa', 'intro')).toBeNull()
    expect(tidyVoiceText('Başlık\nAçıklama  metni ', 'intro')).toBe('Başlık\nAçıklama metni')
  })
})
