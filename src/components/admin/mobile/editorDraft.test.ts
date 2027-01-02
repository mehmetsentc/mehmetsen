import { describe, expect, it } from 'vitest'
import { emptyDraft, hasContent, sourceUrlProblem } from './editorDraft'

describe('editorDraft', () => {
  it('boş taslak içerik sayılmaz, tek alan yeter', () => {
    expect(hasContent(null)).toBe(false)
    expect(hasContent(emptyDraft())).toBe(false)
    expect(hasContent({ ...emptyDraft(), imageUrl: 'https://x/a.jpg' })).toBe(true)
  })
  it('kaynak bağlantısı yalnız http(s)', () => {
    expect(sourceUrlProblem('')).toBeNull()
    expect(sourceUrlProblem('https://ornek.com/haber')).toBeNull()
    expect(sourceUrlProblem('javascript:alert(1)')).toContain('http')
    expect(sourceUrlProblem('ornek')).toContain('geçerli değil')
  })
})
