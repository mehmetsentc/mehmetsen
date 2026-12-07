import { describe, expect, it } from 'vitest'
import { isAllowedSamplePath, parseVoiceCreate, sniffAudio, testText, DEFAULT_VOICE_TEST_TEXT } from './voices'
import { parseJobRequest } from './model'

const bytes = (head: number[] | string, len = 64) => {
  const a = new Uint8Array(len)
  const h = typeof head === 'string' ? Array.from(head).map((c) => c.charCodeAt(0)) : head
  a.set(h)
  return a
}

describe('ses klonlama — doğrulama', () => {
  it('ses türünü dosya başından tanır', () => {
    const wav = bytes('RIFF')
    wav.set(Array.from('WAVE').map((c) => c.charCodeAt(0)), 8)
    expect(sniffAudio(wav)?.ext).toBe('wav')
    expect(sniffAudio(bytes('ID3'))?.ext).toBe('mp3')
    expect(sniffAudio(bytes([0xff, 0xfb]))?.ext).toBe('mp3')
    expect(sniffAudio(bytes('OggS'))?.ext).toBe('ogg')
    expect(sniffAudio(bytes([0x1a, 0x45, 0xdf, 0xa3]))?.ext).toBe('webm')
    const m4a = bytes([0, 0, 0, 0x20])
    m4a.set(Array.from('ftyp').map((c) => c.charCodeAt(0)), 4)
    expect(sniffAudio(m4a)?.ext).toBe('m4a')
    expect(sniffAudio(bytes('<html>'))).toBeNull()
  })

  it('yalnız kendi yükleme yolunu kabul eder', () => {
    expect(isAllowedSamplePath('ai-studio/voices/1765000000000-abcdef12.webm')).toBe(true)
    expect(isAllowedSamplePath('ai-studio/voices/../x.wav')).toBe(false)
    expect(isAllowedSamplePath('characters/a.wav')).toBe(false)
  })

  it('izin beyanı olmadan ses eklenmez', () => {
    const base = { name: 'Spiker', gender: 'kadin', owner: 'Ayşe Y.', samplePath: 'ai-studio/voices/1765000000000-abcdef12.wav' }
    expect(parseVoiceCreate({ ...base }).ok).toBe(false)
    expect(parseVoiceCreate({ ...base, consent: 'true' }).ok).toBe(false)
    const ok = parseVoiceCreate({ ...base, consent: true, sampleText: '  merhaba   dünya ' })
    expect(ok).toEqual({ ok: true, name: 'Spiker', gender: 'kadin', owner: 'Ayşe Y.', samplePath: base.samplePath, sampleText: 'merhaba dünya' })
    expect(parseVoiceCreate({ ...base, consent: true, gender: 'x' }).ok).toBe(false)
    expect(parseVoiceCreate({ ...base, consent: true, owner: '' }).ok).toBe(false)
  })

  it('test metni boşsa varsayılan kullanılır', () => {
    expect(testText('')).toBe(DEFAULT_VOICE_TEST_TEXT)
    expect(testText('x'.repeat(500)).length).toBe(300)
  })

  it('iş isteği klon ses kimliğini doğrular', () => {
    const a = parseJobRequest({ type: 'tts', text: 'Merhaba', voiceId: 'vc0123456789abcdef' })
    expect(a.ok && a.input.voiceId).toBe('vc0123456789abcdef')
    expect(parseJobRequest({ type: 'tts', text: 'Merhaba', voiceId: 'kotu' }).ok).toBe(false)
    const b = parseJobRequest({ type: 'avatar', text: 'Merhaba' })
    expect(b.ok && b.input.voiceId).toBe(null)
  })
})
