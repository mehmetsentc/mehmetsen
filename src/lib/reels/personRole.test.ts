import { describe, expect, it } from 'vitest'
import { pruneSpokenScript, SPOKEN_SCRIPT_RULES } from './spokenScriptRules'
import { personRoles } from './personRole'

// 25 Ara 2026: «evde bulunan 36 yaşındaki arkadaşı» yerine «36 yaşındaki kişi» okunuyordu
const OZGE = "Aksaray'da 4'üncü kattaki evin penceresinden düşen Özge Koca'nın ölümüne ilişkin olay sırasında evde bulunan arkadaşı E.A. (36) gözaltına alındı. E.A.'nın doğum günü nedeniyle eve geldiği öne sürüldü."

describe('kişi kaynaktaki yeriyle anılır', () => {
  it.each([
    ['Olay sırasında evde bulunan E.A. (36) gözaltına alındı.', 'Olay sırasında evde bulunan 36 yaşındaki arkadaşı gözaltına alındı.'],
    ['Olay sırasında evde bulunan 36 yaşındaki kişi gözaltına alındı.', 'Olay sırasında evde bulunan 36 yaşındaki arkadaşı gözaltına alındı.'],
    ['Evde bulunan 36 yaşındaki bir kişinin ifadesi alındı.', 'Evde bulunan 36 yaşındaki arkadaşının ifadesi alındı.'],
    ['Genç kız düştü. E.A. gözaltına alındı.', 'Genç kız düştü. Arkadaşı gözaltına alındı.'],
    ["Genç kız düştü. E.A.'nın ifadesi alındı.", 'Genç kız düştü. Arkadaşının ifadesi alındı.'],
    ["Polis evde bulunan E.A.'ya ulaştı.", 'Polis evde bulunan arkadaşına ulaştı.'],
    ['Evde bulunan arkadaşı E.A. gözaltına alındı.', 'Evde bulunan arkadaşı gözaltına alındı.'],
  ])('%s', (given, want) => expect(pruneSpokenScript(given, OZGE)).toBe(want))

  it('sürücü, şüpheli, eski eş', () => {
    expect(pruneSpokenScript('Tırı kullanan A.O. (61) yaralandı.', 'Kazada tır sürücüsü A.O. (61) yaralandı.')).toBe('Tırı kullanan 61 yaşındaki sürücü yaralandı.')
    expect(pruneSpokenScript('Kaçan 42 yaşındaki kişi yakalandı.', 'Kadının eski eşi M.K. (42) kaçtı. M.K. yakalandı.')).toBe('Kaçan 42 yaşındaki eski eşi yakalandı.')
    expect(pruneSpokenScript('Olay yerinden kaçan R.T. yakalandı.', 'Şüpheli R.T. (30) kaçtı.')).toBe('Olay yerinden kaçan şüpheli yakalandı.')
  })
  it('kaynakta yazmıyorsa uydurulmaz; aynı yaşta iki kişi varsa karıştırılmaz', () => {
    expect(pruneSpokenScript('Tırı kullanan A.O. (61) yaralandı.', 'A.O. (61) yaralandı.')).toBe('Tırı kullanan 61 yaşındaki kişi yaralandı.')
    const two = 'Eşi A.B. (40) ve komşusu C.D. (40) yaralandı.'
    expect(personRoles(two).length).toBe(2)
    expect(pruneSpokenScript('40 yaşındaki kişi yaralandı.', two)).toBe('40 yaşındaki kişi yaralandı.')
  })
  it('yazara da söylenir', () => expect(SPOKEN_SCRIPT_RULES).toContain('36 yaşındaki arkadaşı'))
})
