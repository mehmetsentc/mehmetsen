import { describe, expect, it } from 'vitest'
import * as React from 'react'
import { createElement } from 'react'
// test çalıştırıcısı JSX'i klasik çalışma zamanıyla derler
;(globalThis as unknown as { React: typeof React }).React = React
import { renderToStaticMarkup } from 'react-dom/server'
import { CategoryFilterPicker } from './CategoryFilterPicker'
import { adminCategoryFilterGroups, hasSubcategories } from '@/lib/news/adminCategoryTree'

describe('Haberler kategori seçici', () => {
  it('seçili kategorinin adını gösterir', () => {
    const html = renderToStaticMarkup(createElement(CategoryFilterPicker, { value: 'yerel-asayis', onChange: () => {}, groups: adminCategoryFilterGroups(), hasChildren: hasSubcategories }))
    expect(html).toContain('Yerel Asayiş')
    expect(html).toContain('Kategori filtresini kaldır')
  })
  it('boşken Tüm kategoriler', () => {
    const html = renderToStaticMarkup(createElement(CategoryFilterPicker, { value: '', onChange: () => {}, groups: adminCategoryFilterGroups(), hasChildren: hasSubcategories }))
    expect(html).toContain('Tüm kategoriler')
  })
})
