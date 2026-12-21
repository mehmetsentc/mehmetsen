import { describe, it, expect } from 'vitest'
import { pruneSpokenScript } from '@/lib/reels/spokenScriptRules'
describe('ekli baş harf', () => {
  it('olan kişinin', () => {
    expect(pruneSpokenScript("Başsavcılık, 7 Aralık 2011'den bu yana kayıp olan G.A.'nın bulunması için çalışıyor.")).toBe("Başsavcılık, 7 Aralık 2011'den bu yana kayıp olan kişinin bulunması için çalışıyor.")
    expect(pruneSpokenScript("Ekipler sürücü M.K.'ya ulaştı.")).toBe("Ekipler sürücüye ulaştı.")
    expect(pruneSpokenScript("Kaza oldu. A.T.'nin durumu iyi.")).toBe("Kaza oldu. Bu kişinin durumu iyi.")
    expect(pruneSpokenScript("Konya'da facianın eşiğinden dönüldü! Peki sizce bu aşk mı?")).toBe("Konya'da facianın eşiğinden dönüldü! Peki sizce bu aşk mı?")
  })
})

import { SPOKEN_SCRIPT_RULES } from '@/lib/reels/spokenScriptRules'
import { directorPrompt, scriptTarget, NAHABER_VOICE_STYLE } from '@/lib/reels/director'
import { SOURCE_FIDELITY_RULES } from '@/lib/ai/editorial/sourceFidelity'
import { NAHABER_HEADLINE_STYLE } from '@/lib/ai/editorial/headlineStyle'

describe('NaHaber sunumu (22 Ara 2026)', () => {
  it('seslendirme: kanca, ünlem sınırı, kapanış sorusu ve kullanıcının uzunluğu', () => {
    expect(SPOKEN_SCRIPT_RULES).not.toContain('ÜNLEM KULLANMA')
    expect(SPOKEN_SCRIPT_RULES).toContain('kapanışta izleyiciye tek soru')
    expect(NAHABER_VOICE_STYLE).toContain('GİRİŞ KANCASI')
    expect(scriptTarget({ summary: '', body: 'x'.repeat(2000) })).toMatchObject({ lo: 640, hi: 820, sentences: '7-10' })
    const p = directorPrompt({ title: 'T', summary: 'S', body: 'b '.repeat(600), categoryId: 'son-dakika', categoryLabel: 'Son Dakika' } as never, { name: 'A', title: 'B', writingStyle: 'x' } as never, false)
    expect(p.system).not.toContain('duygu sömürüsü ve abartı yok')
    expect(p.system).not.toContain('BİLGİ cümlesi (soru değil)')
  })
  it('haber: ana tema ve hafta özeti kuralı her editöre gider', () => {
    expect(SOURCE_FIDELITY_RULES.startsWith('ANA TEMA VE KAPSAM')).toBe(true)
    expect(SOURCE_FIDELITY_RULES).toContain('TOPLU / ÖZET HABER')
    expect(SOURCE_FIDELITY_RULES).toContain('GELİŞME HABERİ')
    expect(NAHABER_HEADLINE_STYLE).toContain('Beşiktaş\'tan üç gol')
  })
})
