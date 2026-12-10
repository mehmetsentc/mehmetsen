import { describe, expect, it } from 'vitest'
import { isSpelledLetters, sanitizeLexicon, toSpokenTurkish } from './ttsNormalize'
import { acronymsIn, pronunciationPrompt } from './pronunciation'
import { spokenForm } from './director'

describe('KISALTMA OKUNUŞU: CHP «Se Ha Pe» olmasın', () => {
  it('Google sesleri: Türkçe harf adlarıyla', () => {
    expect(toSpokenTurkish("CHP'nin önerisi TBMM'de")).toBe('Cehepenin önerisi Tebememede.')
  })
  it('Gemini sesi: kısaltma yazıldığı gibi gider, ek ayrı kalır', () => {
    expect(toSpokenTurkish("CHP'nin önerisi, Yılmaz'ın açıklaması", null, { keepAcronyms: true })).toBe("CHP'nin önerisi, Yılmazın açıklaması.")
  })
  it('Gemini yönergesi Türkçe harf adlarını söyler', () => {
    expect(acronymsIn('CHP ve NATO ile BBC')).toEqual([
      { word: 'CHP', say: 'Cehepe' },
      { word: 'BBC', say: 'Bi Bi Si' },
    ])
    expect(pronunciationPrompt('CHP açıkladı')).toContain('CHP = "Cehepe"')
    expect(pronunciationPrompt('Bugün hava güzel')).toBe('')
  })
  it('telaffuz sözlüğü harf harf yazılmış öbeğe İngilizce okunuş veremez', () => {
    expect(isSpelledLetters('Ce He Pe')).toBe(true)
    expect(isSpelledLetters('Cehepe')).toBe(true)
    expect(isSpelledLetters('Tebememe')).toBe(true)
    expect(isSpelledLetters('Manisa')).toBe(false)
    expect(isSpelledLetters('Bebek')).toBe(false)
    expect(isSpelledLetters('Phu Quoc')).toBe(false)
    const text = 'Ce He Pe ve Phu Quoc'
    expect(sanitizeLexicon({ items: [{ w: 'Ce He Pe', s: 'Si Eyç Pi' }, { w: 'Phu Quoc', s: 'Fu Kuok' }] }, text)).toEqual({ 'Phu Quoc': 'Fu Kuok' })
    expect(sanitizeLexicon({ items: [{ w: 'CHP', s: 'Si Eyç Pi' }] }, 'CHP açıkladı')).toEqual({})
  })
  it('seslendirme metni altyazıya yazıldığı gibi geçer', () => {
    expect(spokenForm('CHP Genel Başkanı açıklama yaptı.')).toBe('CHP Genel Başkanı açıklama yaptı.')
  })
})
