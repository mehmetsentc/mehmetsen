import { describe, expect, it, vi } from 'vitest'

vi.mock('./aiEditorService', () => ({ getActivePrompt: vi.fn(async () => null) }))
vi.mock('./editorPastNews', () => ({ fetchEditorPastNews: vi.fn(async () => []), formatPastNewsForPrompt: () => '' }))

import { buildEditorPrompt } from './promptBuilder'
import { allowsEditorialLens, isCasualtyStory, manualLengthRule, SOURCE_FIDELITY_RULES } from './sourceFidelity'

const KAZA =
  "Balıkesir'in Gönen ilçesinde otomobilin kamyona arkadan çarpması sonucu ağır yaralanan 39 yaşındaki kadın, hastanede 10 gündür sürdürdüğü hayat mücadelesini kaybetti."
const LONG = 'Belediye meclisi yeni ulaşım planını oy çokluğuyla kabul etti ve takvimi açıkladı. '.repeat(30)
const editor = { id: 'e1', slug: 'yerel-canakkale', name: 'Test', title: 'Editör', version: 1, citySlug: 'canakkale' } as never

describe('kaynağa sadakat', () => {
  it('kaza/ölüm haberini tanır, «kazandı» ile karıştırmaz', () => {
    expect(isCasualtyStory(KAZA)).toBe(true)
    expect(isCasualtyStory('Trafik kazasında 5 kişi yaralandı')).toBe(true)
    expect(isCasualtyStory('Takım maçı 3-1 kazandı, kazanç arttı')).toBe(false)
    expect(isCasualtyStory('Metin', 'yerel-asayis')).toBe(true)
  })

  it('değerlendirme yalnız dolu ve acısız kaynakta istenir', () => {
    expect(allowsEditorialLens(KAZA)).toBe(false)
    expect(allowsEditorialLens(`${KAZA} ${LONG}`)).toBe(false)
    expect(allowsEditorialLens(LONG)).toBe(true)
  })

  it('kısa kaynakta uzun metin istenmez', () => {
    expect(manualLengthRule(KAZA)).toContain('90-220 kelime')
    expect(manualLengthRule(LONG)).not.toContain('90-220')
  })

  it('kaza haberi promptunda yorum bölümü yok, sadakat bölümü sonda', async () => {
    const p = await buildEditorPrompt({ editor, task: 'news', sourceTitle: 'Kaza', sourceBody: KAZA })
    expect(p.system).not.toContain('EDİTÖRÜN DEĞERLENDİRMESİ (karakterin')
    expect(p.system.endsWith(SOURCE_FIDELITY_RULES)).toBe(true)
    expect(p.user).toContain('Değerlendirme ve yorum bölümü YAZMA')
  })

  it('dolu kaynakta değerlendirme bölümü sürer', async () => {
    const p = await buildEditorPrompt({ editor, task: 'news', sourceTitle: 'Ulaşım planı', sourceBody: LONG })
    expect(p.system).toContain('EDİTÖRÜN DEĞERLENDİRMESİ (karakterin')
  })
})
