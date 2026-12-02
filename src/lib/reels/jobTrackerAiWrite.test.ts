import { describe, expect, it } from 'vitest'
import { aiWriteItemOf, jobLabel, parseAiWriteProgress, trackedFrom } from './jobTracker'

describe('arka plan AI yazımı takibi', () => {
  it('aiwrite işleri etiketlenir ve onay bekleyenlere bağlanır', () => {
    expect(jobLabel('aiwrite_abc123')).toEqual({ label: 'AI haber yazımı', href: '/admin/approvals' })
  })
  it('biten haber başlık ve düzenleme bağlantısıyla özetlenir', () => {
    expect(aiWriteItemOf({ rawArticleId: 'r1', outcome: 'draft', editPath: '/admin/news/n1/edit' }, 'Başlık')).toEqual({
      id: 'r1', title: 'Başlık', ok: true, note: 'onay bekliyor', href: '/admin/news/n1/edit',
    })
    const bad = aiWriteItemOf({ rawArticleId: 'r2', outcome: 'error', error: 'AI hatası' }, null)
    expect(bad.ok).toBe(false)
    expect(bad.note).toBe('AI hatası')
  })
  it('ilerleme işten okunur, bozuk JSON yok sayılır', () => {
    const progressJson = JSON.stringify({ total: 3, items: [aiWriteItemOf({ rawArticleId: 'r1', outcome: 'published' }, 'A')] })
    const t = trackedFrom('aiwrite_x1y2z3', { status: 'running', startedAt: 1000, progressJson }, 2000, 60_000)
    expect(t?.progress?.total).toBe(3)
    expect(t?.progress?.items[0]?.ok).toBe(true)
    expect(parseAiWriteProgress('{bozuk')).toBeNull()
  })
})
