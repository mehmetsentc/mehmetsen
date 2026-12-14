import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
import { dropHeadings, newsBodyText } from './reelService'

describe('ara başlıklar seslendirmeye girmez', () => {
  it('HTML h2 düşer', () => {
    expect(dropHeadings('<p>Açıklama yapılmadı.</p><h2 id="x">Downdetector Verileri Ne Gösteriyor</h2><p>Downdetector bir platform.</p>')).not.toContain('Ne Gösteriyor')
  })
  it('newsBodyText: html ve blok', () => {
    const t = newsBodyText({ content: '<p>Bir.</p><h2>Ne oldu</h2><p>İki.</p>' })
    expect(t).toBe('Bir. İki.')
    const b = newsBodyText({ bodyBlocks: [{ id: 'a', type: 'paragraph', text: 'Bir.' }, { id: 'b', type: 'heading', text: 'Ne oldu', level: 2 }, { id: 'c', type: 'paragraph', text: 'İki.' }] })
    expect(b).not.toContain('Ne oldu')
  })
})
