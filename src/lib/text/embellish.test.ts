import { describe, expect, it } from 'vitest'
import { completeOpening } from '@/lib/reels/openingFix'
import { factProblem } from '@/lib/reels/voiceEditor/claims'
import { dropEmbellishment } from './embellish'

/** Canlı deneme, 29 Ara 2026: haber ve Sonnet'in yazdığı cümleler */
const SOURCE = "Hakkari'nin Şemdinli ilçesine bağlı Güzelkonak köyünde Hamza Demir'e ait eve yıldırım düştü. İki katlı binadaki iki ev ile tek katlı bir evde yangın çıktı. Büyük korku ve paniğe kapılan 15 kişi sağ kurtuldu. 3 evde maddi hasar meydana geldi."

describe('haberde yazmayan süs ve teselli', () => {
  it.each([
    ['Yürekleri ağza getiren olayda kimse yaralanmazken, 3 evde maddi hasar meydana geldi.', 'Olayda 3 evde maddi hasar meydana geldi.'],
    ['Bir anda neye uğradığını şaşıran ev sakinleri büyük korku yaşadı, yangın köyde de paniğe neden oldu.', 'Ev sakinleri büyük korku yaşadı, yangın köyde de paniğe neden oldu.'],
    ['Üç evde hasar oluştu ve yaralanan olmadı.', 'Üç evde hasar oluştu.'],
    ['Kimsenin yaralanmadığı olayda, yangın çıkan 3 evde maddi hasar meydana geldi.', 'Olayda, yangın çıkan 3 evde maddi hasar meydana geldi.'],
    ['Can kaybı yaşanmayan yangında, 3 ev hasar gördü.', 'Yangında, 3 ev hasar gördü.'],
    ['Can kaybı yaşanmazken, yangın söndürüldü.', 'Yangın söndürüldü.'],
  ])('%s', (bad, good) => {
    expect(dropEmbellishment(bad, SOURCE)).toBe(good)
    expect(completeOpening(['Köyde 3 eve yıldırım düştü.', bad], SOURCE)[1]).toBe(good)
  })
  it('haber yazıyorsa dokunulmaz', () => {
    const s = 'Yürekleri ağza getiren kazada kimse yaralanmazken, araç hurdaya döndü.'
    expect(dropEmbellishment(s, 'Yürekleri ağza getiren kazada yaralanan olmadı.')).toBe(s)
    const t = 'Evlerde bulunan 15 kişi büyük panik yaşasa da can kaybı yaşanmadı.'
    expect(dropEmbellishment(t, 'Olayda can kaybı yaşanmadı.')).toBe(t)
  })
  it('yaralı bildiren cümleye dokunulmaz', () => {
    for (const s of ['Kazada 3 kişi yaralandı, ölen olmadı mı sorusu yanıt bekliyor.', 'Kimse yardım etmezken, komşusu koştu.', 'Yaralılar hastaneye kaldırılırken, 2 kişi gözaltına alındı.']) expect(dropEmbellishment(s, SOURCE)).toBe(s)
  })
  it.each(['Kimsenin yaralanmadığı belirtildi.', 'Kimse yaralanmadı.', 'Kimsenin zarar görmediği öğrenildi.', 'Kimse yara almazken, ev yandı.', 'Yaralanan kimsenin olmadığı öğrenildi.', 'Can kaybı ya da yaralanma olmadığı belirlendi.', 'Olayda kimseye bir şey olmadı.'])('dayanaksızsa kapıya takılır: %s', (s) => {
    expect(factProblem(s, { title: '', summary: '', body: SOURCE })).not.toBeNull()
    expect(factProblem(s, { title: '', summary: '', body: `${SOURCE} Can kaybı ve yaralanan olmadı. Ölen ya da yaralanan olmadı.` })).toBeNull()
  })
  it('«kimse yardımcı olmadı» yaralı bilgisi sayılmaz', () => {
    expect(factProblem('Mahallede kimse yardımcı olmadı.', { title: '', summary: '', body: SOURCE })).toBeNull()
  })
  it('olgu kapısı «yaralanmazken» biçimini de tanır', () => {
    const src = { title: "Şemdinli'de 3 eve yıldırım düştü", summary: '', body: SOURCE }
    expect(factProblem('Olayda kimse yaralanmazken, evler hasar gördü.', src)).toMatch(/yaralanan olmadığını/u)
    expect(factProblem('Olayda can kaybı yaşanmazken, evler hasar gördü.', src)).toMatch(/can kaybı olmadığını/u)
    expect(factProblem('Olayda kimse yaralanmazken, evler hasar gördü.', { ...src, body: `${SOURCE} Yaralanan olmadı.` })).toBeNull()
  })
})
