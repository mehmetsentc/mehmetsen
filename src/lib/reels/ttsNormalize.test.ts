import { describe, expect, it } from 'vitest'
import { sanitizeLexicon, toSpokenTurkish } from './ttsNormalize'

describe('seslendirmede ölüm / intihar dili (26.11.2026)', () => {
  it('ölü bulunan, ölüm ve intihar söylenmez', () => {
    const out = toSpokenTurkish('Evinde ölü bulunan adamın ölümü araştırılıyor. Genç kız intihar etti.')
    expect(out).toContain('hayatını kaybetmiş olarak bulunan')
    expect(out).toContain('vefatı')
    expect(out).toContain('yaşamına son verdi')
    expect(/(?<![\p{L}])(?:öl(?:ü|d|m|e)|intihar)/iu.test(out)).toBe(false)
  })
})

describe('yabancı kısaltma ve adlar (26.11.2026)', () => {
  it('BBC, CNN İngilizce harf adlarıyla, ek uyumlu', () => {
    expect(toSpokenTurkish("BBC'nin haberine göre")).toBe('Bi Bi Sinin haberine göre.')
    expect(toSpokenTurkish("CNN'e konuşan yetkili")).toBe('Si En Ene konuşan yetkili.')
    expect(toSpokenTurkish('CNN Türk ve BBC Türkçe')).toBe('Si En En Türk ve Bi Bi Si Türkçe.')
  })
  it('Türkçe kısaltmalar eskisi gibi', () => {
    expect(toSpokenTurkish('CHP açıklama yaptı')).toBe('Cumhuriyet Halk Partisi açıklama yaptı.')
    expect(toSpokenTurkish('CHP açıkladı, CHP lideri konuştu')).toBe('Cumhuriyet Halk Partisi açıkladı, Cehepe lideri konuştu.')
    expect(toSpokenTurkish('MİT operasyonu')).toBe('Mit operasyonu.')
  })
  it('Phu Quoc ve ph/q içeren adlar', () => {
    expect(toSpokenTurkish("Phu Quoc'ta tatil")).toBe('Fu Kuokta tatil.')
    expect(toSpokenTurkish('Philadelphia ve Qatar')).toBe('Filadelfia ve Katar.')
    expect(toSpokenTurkish("Reuters'a göre Washington'da")).toBe('Roytırsa göre Vaşingtonda.')
  })
})

describe('genel yabancı ad sözlüğü (yapay zekâ çıktısı süzgeci)', () => {
  const text = "Elon Musk, Tesla'nın Shanghai fabrikasını ziyaret etti. CHP ve MİT açıklama yaptı. Kalem."
  it('geçerli kayıtları alır, Türkiye kısaltmalarını ve uydurmaları atar', () => {
    const lex = sanitizeLexicon({ items: [
      { w: 'Elon Musk', s: 'İlon Mask' },
      { w: 'Tesla', s: 'Tesla' },
      { w: 'MİT', s: 'Em Ay Ti' },
      { w: 'Kalem', s: 'Kelem' },
      { w: 'kalem', s: 'x' },
      { w: 'Netflix', s: 'Netfliks' },
      { w: 'Shanghai', s: '<b>Şanghay</b>' },
      { w: 'CHP', s: 'Si Eyç Pi' },
    ] }, text)
    expect(lex).toEqual({ 'Elon Musk': 'İlon Mask', Kalem: 'Kelem' })
  })
  it('sözlük seste uygulanır, Türkçe ek korunur', () => {
    const out = toSpokenTurkish("Elon Musk'ın açıklaması Wall Street'i salladı", { 'Elon Musk': 'İlon Mask' })
    expect(out).toBe('İlon Maskın açıklaması Vol Striti salladı.')
  })
})

describe('PARTİ ADLARI ilk geçişte tam ad (10 Ara 2026)', () => {
  it('ekler uyumlu', () => {
    expect(toSpokenTurkish("CHP'li vekil")).toBe('Cumhuriyet Halk Partili vekil.')
    expect(toSpokenTurkish("CHP'nin önerisi")).toBe('Cumhuriyet Halk Partisinin önerisi.')
    expect(toSpokenTurkish("MHP'ye göre")).toBe('Milliyetçi Hareket Partisine göre.')
    expect(toSpokenTurkish("AKP'den açıklama")).toBe('Ak Partiden açıklama.')
    expect(toSpokenTurkish("CHP'de ve AKP'de")).toBe('Cumhuriyet Halk Partisinde ve Ak Partide.')
  })
})

describe('parti adı her geçişte (Gemini, 15 Ara 2026)', () => {
  it('partyFullEvery: sonraki MHP geçişleri de tam adıyla gider', () => {
    const s = "MHP Genel Başkanı Devlet Bahçeli açıklama yaptı. Bahçeli, MHP'nin tutumunu anlattı. MHP'li vekiller de katıldı."
    const out = toSpokenTurkish(s, null, { partyFullEvery: true })
    expect(out).not.toMatch(/MHP|Mehepe/)
    expect(out).toContain('Milliyetçi Hareket Partisinin tutumunu')
    expect(out).toContain('Milliyetçi Hareket Partili vekiller')
  })
  it('varsayılan: ilk geçiş açılır, sonrakiler kısaltma okunuşu', () => {
    const out = toSpokenTurkish("CHP açıklama yaptı. CHP'ye tepki geldi.", null, {})
    expect(out).toContain('Cumhuriyet Halk Partisi açıklama')
    expect(out).not.toContain('Cumhuriyet Halk Partisine')
  })
})
