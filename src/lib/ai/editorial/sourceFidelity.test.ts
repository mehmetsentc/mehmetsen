import { describe, expect, it, vi } from 'vitest'

vi.mock('./aiEditorService', () => ({ getActivePrompt: vi.fn(async () => null) }))
vi.mock('./editorPastNews', () => ({ fetchEditorPastNews: vi.fn(async () => []), formatPastNewsForPrompt: () => '' }))

import { buildEditorPrompt } from './promptBuilder'
import { getActivePrompt } from './aiEditorService'
import { NEWS_PRESENTATION_RULES, stripEditorialSection } from './newsPresentation'
import { rewriteLengthRule, sourceLengthRule, SOURCE_FIDELITY_RULES } from './sourceFidelity'

const OLD_CARD = 'SES KARTI: x\nBu kart manşeti, üslubu ve değerlendirme bölümünün bakışını belirler; eski "yorum yapma" cümlesi bunu kapsamaz. Sondaki değerlendirme bölümünde görünür.\nKARAKTER: y'

const KAZA =
  "Balıkesir'in Gönen ilçesinde otomobilin kamyona arkadan çarpması sonucu ağır yaralanan 39 yaşındaki kadın, hastanede 10 gündür sürdürdüğü hayat mücadelesini kaybetti."
const LONG = 'Belediye meclisi yeni ulaşım planını oy çokluğuyla kabul etti ve takvimi açıkladı. '.repeat(30)
const editor = { id: 'e1', slug: 'yerel-canakkale', name: 'Test', title: 'Editör', version: 1, citySlug: 'canakkale' } as never

describe('kaynağa sadakat', () => {
  it('kısa kaynakta uzun metin istenmez', () => {
    expect(sourceLengthRule(KAZA)).toContain('90-220 kelime')
    expect(sourceLengthRule(LONG)).not.toContain('90-220')
  })

  it('hiçbir haber promptu değerlendirme bölümü istemez; sadakat bölümü sonda', async () => {
    vi.mocked(getActivePrompt).mockResolvedValue({ version: 1, content: OLD_CARD } as never)
    for (const [title, body] of [['Kaza', KAZA], ['Ulaşım planı', LONG]] as const) {
      const p = await buildEditorPrompt({ editor, task: 'news', sourceTitle: title, sourceBody: body })
      expect(p.system).not.toContain('değerlendirme bölümünün bakışını')
      expect(p.system).not.toMatch(/değerlendirmede |değerlendirme bölümünde/)
      expect(p.system).toContain(NEWS_PRESENTATION_RULES)
      expect(p.system.endsWith(SOURCE_FIDELITY_RULES)).toBe(true)
      expect(p.user).toContain('Değerlendirme ve yorum bölümü YAZMA')
    }
  })

  it('köşe yazısı yorum kalır', async () => {
    const p = await buildEditorPrompt({ editor, task: 'column', sourceTitle: 'Köşe', sourceBody: LONG })
    expect(p.system).not.toContain('HABER SUNUMU (bütün')
  })
})

describe('editör değerlendirmesi bölümünü silme', () => {
  const haber = '## Yasaklı haklar geri verildi\n\nMahkeme kararını açıkladı.\n\n## Kayyım çağrısı\n\nZeydan konuştu.'
  it('«Editörün Değerlendirmesi» ve benzeri kapanışlar silinir', () => {
    for (const h of ['## Editörün Değerlendirmesi', '### Editörün Yorumu:', '**Editörün Değerlendirmesi**', 'Editörün Değerlendirmesi', '## Değerlendirme', '## Bu Karar Ne Anlama Geliyor?', '## Açık Kalan Soru']) {
      expect(stripEditorialSection(`${haber}\n\n${h}\n\nKarar tartışılacağını gösteriyor.`), h).toBe(haber)
    }
  })
  it('ortadaki editör bölümü silinir, sonraki olgu kalır', () => {
    const out = stripEditorialSection('## A olgusu\n\nBir.\n\n## Editörün Notu\n\nYorum.\n\n## B olgusu\n\nİki.')
    expect(out).not.toContain('Yorum.')
    expect(out).toContain('İki.')
  })
  it('kişi ve kurumun değerlendirmesi ile sıradan haber değişmez', () => {
    for (const t of [haber, `${haber}\n\n## Bakanın Değerlendirmesi\n\nBakan konuştu.`, `${haber}\n\n## Zeydan'ın Açıklaması\n\nSöz.`, '## Sonuç\n\nTek bölüm.']) {
      expect(stripEditorialSection(t)).toBe(t)
    }
  })
})

describe('rewriteLengthRule', () => {
  const src = Array.from({ length: 200 }, () => 'kelime').join(' ')
  it('istek yoksa ya da mod yeniden yazım değilse kaynak kuralı aynen kalır', () => {
    expect(rewriteLengthRule('rewrite', undefined, src)).toBe(sourceLengthRule(src))
    expect(rewriteLengthRule('publish-ready', 'kisalt', src)).toBe(sourceLengthRule(src))
  })
  it('kısalt: üst sınır kaynağın %60ı, uzatan kural yok', () => {
    const r = rewriteLengthRule('rewrite', 'kisalt', src)
    expect(r).toContain('en çok 120 kelime')
    expect(r).not.toContain('ara başlık')
  })
  it('daha açık: uzunluk kuralı kalır, anlatım isteği eklenir', () => {
    const r = rewriteLengthRule('rewrite', 'sade', src)
    expect(r.startsWith(sourceLengthRule(src))).toBe(true)
    expect(r).toContain('daha açık yaz')
  })
})
