import { describe, expect, it } from 'vitest'
import { archetypeFor, deskShape, editorProfileBlock, signatureFor, LOCAL_ARCHETYPES, toneLine } from './editorCharacter'
import { localEditorVoiceCard, formatVoiceCard } from './editorVoices'
import { buildStage1WriterPrompt } from '@/services/newsroom/editors/stage1_contentWriter'

describe('editör karakteri', () => {
  it('kayıtlı ton ve uzmanlık isteme girer', () => {
    const b = editorProfileBlock({ slug: 'deniz-x', name: 'Deniz', tone: 'data-first', shortBio: 'Ekonomi muhabiri.', specializations: ['enflasyon'] })
    expect(b).toContain('veri önce')
    expect(b).toContain('Ekonomi muhabiri.')
    expect(b).toContain('enflasyon')
    expect(toneLine('')).toBe('')
  })

  it('il editörleri farklı, ama her zaman aynı karakteri alır', () => {
    const slugs = ['yerel-canakkale', 'yerel-ankara', 'yerel-izmir', 'yerel-van', 'yerel-rize', 'yerel-mugla', 'yerel-konya', 'yerel-edirne']
    const ids = new Set(slugs.map((s) => archetypeFor(s).id))
    expect(ids.size).toBeGreaterThan(3)
    expect(archetypeFor('yerel-canakkale').id).toBe(archetypeFor('yerel-canakkale').id)
    const a = localEditorVoiceCard('Ali', 'Van', 'yerel-van')
    const b = localEditorVoiceCard('Ayşe', 'Rize', 'yerel-rize')
    expect(a).toContain(archetypeFor('yerel-van').character)
    expect(a.split('\n')[4]).not.toBe(b.split('\n')[4].replace('Ayşe', 'Ali').replace('Rize', 'Van'))
    expect(LOCAL_ARCHETYPES.length).toBeGreaterThanOrEqual(8)
  })

  it('masaya göre iskelet değişir', () => {
    expect(deskShape({ slug: 's', name: 'x', desk: 'Spor' })).toContain('skor')
    expect(deskShape({ slug: 's', name: 'x', personaType: 'breaking_editor' })).toContain('değerlendirme bölümü YAZMA')
    expect(deskShape({ slug: 's', name: 'x' }, 'ekonomi')).toContain('rakam başta')
  })

  it('ses kartı haberde değerlendirme bölümü istemez, doğruluk sınırı kalır', () => {
    const c = formatVoiceCard({ slug: 'x', character: '', presentation: '', politics: '', life: '', headline: '', forbidden: '', good: '', bad: '' })
    expect(c).toContain('değerlendirme bölümü YOKTUR')
    expect(c).toContain('kaynakta olmayan sayı')
  })

  it('personalı yazımda üslup önceliği ortak kurallardan sonra gelir', () => {
    const p = buildStage1WriterPrompt({ systemPromptOverride: 'Sen Deniz.', originalTitle: 't', originalSummary: 's', originalContent: 'c', sourceUrl: '', sourceLabel: 'x' } as never)
    expect(p.systemContent.indexOf('ÜSLUP ÖNCELİĞİ')).toBeGreaterThan(p.systemContent.indexOf('MUTLAK KURALLAR'))
  })

  it('minimal imza: tek açılış kuralı, editöre göre farklı', () => {
    const a = signatureFor({ slug: 'selin-aras', name: 'Selin' })
    const b = signatureFor({ slug: 'ece-yalin', name: 'Ece' })
    expect(a).toContain('İlk cümle')
    expect(a).not.toBe(b.replace('Ece', 'Selin'))
    expect(signatureFor({ slug: 'yerel-van', name: 'Ali' })).toContain(archetypeFor('yerel-van').opening)
    expect(signatureFor({ slug: 'nahaber-seo', name: 'SEO' })).toBe('')
  })

  it('varsayılan yazar da kulak için yazım kuralını alır', () => {
    const p = buildStage1WriterPrompt({ originalTitle: 't', originalSummary: 's', originalContent: 'c', sourceUrl: '', sourceLabel: 'x' } as never)
    expect(p.systemContent).toContain('YAPAY ZEKÂ SESİYLE')
    expect(p.systemContent).toContain('ARA BAŞLIK')
  })

})
