import { describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { createElement } from 'react'
;(globalThis as unknown as { React: typeof React }).React = React
import { renderToString } from 'react-dom/server'

vi.mock('@/lib/firebase/auth', () => ({ auth: { currentUser: null } }))

describe('Olayın önceki haberleri seçicisi (sunucu tarafı ilk çizim)', () => {
  it('iliştirilen haberler tarihleriyle, öneri kutusu ve arama alanı çizilir', async () => {
    const { RelatedNewsPicker } = await import('./RelatedNewsPicker')
    const html = renderToString(
      createElement(RelatedNewsPicker, {
        selfId: 'yeni',
        value: [{ id: 'eski', title: 'Küçükçekmece’de kaza: sürücü yaralandı', slug: 'kaza', publishedAt: Date.parse('2026-12-01T09:00:00Z') }],
        onChange: () => {},
        context: { title: 'Kazada sürücü tutuklandı', body: 'Sürücü tutuklandı.', categoryId: 'asayis' },
      }),
    )
    expect(html).toContain('Olayın önceki haberleri')
    expect(html).toContain('1 Aralık 2026')
    expect(html).toContain('sürücü yaralandı')
    expect(html).toContain('Aynı olayla ilgili olabilecek haberler')
    expect(html).toContain('Önceki haberi başlıktan ara')
  })
})
