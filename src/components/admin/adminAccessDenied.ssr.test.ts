import { afterEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { uid: 'u1', email: 'yanlis@example.test' }, refreshUser: vi.fn(), logout: vi.fn() }),
}))

import { AdminAccessDenied } from '@/components/admin/AdminAccessDenied'

// vitest JSX'i klasik biçimde derler; bileşen global React bekler.
;(globalThis as Record<string, unknown>).React = React

const render = (hostname: string) => {
  vi.stubGlobal('window', { location: { hostname } })
  return renderToStaticMarkup(React.createElement(AdminAccessDenied, { uid: 'u1' }))
}

describe('AdminAccessDenied', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('panel adresinde giriş yapılan hesabı ve hesap değiştirme düğmesini gösterir', () => {
    const html = render('admin.nahaber.com')
    expect(html).toContain('yanlis@example.test')
    expect(html).toContain('Başka hesapla giriş yap')
  })

  it('panel dışındaki adreste yönlendirme metni kalır', () => {
    const html = render('www.nahaber.com')
    expect(html).toContain('Ana sayfaya yönlendiriliyorsunuz')
    expect(html).not.toContain('Başka hesapla giriş yap')
  })
})
