import { describe, expect, it } from 'vitest'
import { SPOKEN_SCRIPT_RULES, tidyScriptPunctuation } from './spokenScriptRules'
import { directorPrompt } from './director'
import { scriptSystemPrompt, planSystemPrompt } from '@/lib/story/storyProject'

describe('SPOKEN_SCRIPT_RULES', () => {
  it('noktalama, vurgu, ritim ve ton / nükte kurallarını içerir', () => {
    for (const k of ['NOKTA', 'VİRGÜL', 'ÜNLEM KULLANMA', 'VURGU', 'RİTİM', 'TON VE NÜKTE', 'RAKAMLA']) expect(SPOKEN_SCRIPT_RULES).toContain(k)
    expect(SPOKEN_SCRIPT_RULES).toMatch(/espri, kelime oyunu, iğneleme ASLA/)
  })
  it('Reels editörü ve hikâye yazıcıları kuralı alır', () => {
    const persona = { name: 'Deniz', title: 'Spiker', writingStyle: 'net' } as never
    const p = directorPrompt({ title: 'T', summary: 'S', categoryLabel: 'Gündem' } as never, persona, false)
    expect(p.system).toContain('SESLENDİRME YAZIMI')
    expect(scriptSystemPrompt(3 as never)).toContain('SESLENDİRME YAZIMI')
    expect(scriptSystemPrompt(3 as never)).not.toContain('sayıları okunur yaz')
    expect(planSystemPrompt({})).toContain('SESLENDİRME YAZIMI')
  })
})

describe('tidyScriptPunctuation', () => {
  it('sese zarar veren tekrarları sadeleştirir', () => {
    expect(tidyScriptPunctuation('Gol geldi!!! Peki ya şimdi?! Bekleyelim..')).toBe('Gol geldi! Peki ya şimdi? Bekleyelim.')
    expect(tidyScriptPunctuation('Ekipler ulaştı ,ardından,,inceleme başladı.Sonra döndü.')).toBe('Ekipler ulaştı, ardından, inceleme başladı. Sonra döndü.')
  })
  it('üç noktaya, ondalığa, saate ve baş harflere dokunmaz', () => {
    const t = 'Saat 19.30 sularında… S.K. ve 2.5 milyon lira.'
    expect(tidyScriptPunctuation(t)).toBe(t)
  })
})
