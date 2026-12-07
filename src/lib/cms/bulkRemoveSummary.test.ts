import { describe, expect, it } from 'vitest'
import { bulkRemoveSummary } from './bulkRemoveSummary'

describe('Toplu Kaldır onay metni', () => {
  it('yayındaki haberleri ve kalıcı silinecekleri ayrı sayar', () => {
    expect(bulkRemoveSummary(['published', 'published', 'draft', 'archived', 'pending'])).toBe(
      '2 yayındaki haber siteden kalkacak; bu haberlerde süren sosyal paylaşımlar durur · 2 taslak/arşiv haber kalıcı silinecek · 1 haber arşive alınacak. Emin misiniz?',
    )
  })
  it('yalnız taslak seçiliyse yayın uyarısı yok', () => {
    expect(bulkRemoveSummary(['draft'])).toBe('1 taslak/arşiv haber kalıcı silinecek. Emin misiniz?')
  })
})
