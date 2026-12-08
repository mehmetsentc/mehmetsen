import { describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { createElement } from 'react'
;(globalThis as unknown as { React: typeof React }).React = React
import { renderToString } from 'react-dom/server'

vi.mock('@/lib/firebase/auth', () => ({ auth: { currentUser: null } }))
import { CustomTemplateBuilder } from './CustomTemplateBuilder'

describe('Kendin şablon oluştur (ilk çizim)', () => {
  it('öge ekleme, katmanlar, tuval, kaydet ve kullan düğmeleri', () => {
    const html = renderToString(createElement(CustomTemplateBuilder, {
      sample: { headline: 'Sağanak yağış caddeleri göle çevirdi', caption: 'Ekipler çalışıyor.', category: 'GÜNDEM', place: 'Gaziantep', dateLabel: '9 Aralık 2026', imageUrl: null },
      activeId: null, onUse: () => {}, onClose: () => {},
    })).replace(/<!-- -->/g, '')
    for (const t of ['Kendin şablon oluştur', 'Öge ekle', 'Fotoğraf / video', 'Başlık', 'Altyazı', 'Etiket', 'Şekil / bant', 'Katmanlar', 'Güvenli alan', 'Kaydet', 'Bu şablonla video hazırla', 'Seslendirme + altyazı', 'Sağanak yağış']) expect(html).toContain(t)
    expect(html).not.toContain('confirm(')
  })
})
