import { describe, expect, it } from 'vitest'
import { bodyToBlocks, isMobileRoot, isPlainParagraphBody, isTabActive, newsDeskTab, shouldHideChrome, imageProblem } from './mobileAdminRules'

describe('MOBILE-ADMIN-1 rules', () => {
  it('keeps header + bottom bar on the approvals list, hides them in full-screen flows', () => {
    expect(shouldHideChrome('/admin/approvals')).toBe(false)
    expect(shouldHideChrome('/admin/approvals/')).toBe(false)
    expect(shouldHideChrome('/admin/approvals/abc123')).toBe(true)
    expect(shouldHideChrome('/admin/news/create')).toBe(true)
    expect(shouldHideChrome('/admin/news/abc/edit')).toBe(true)
    expect(shouldHideChrome('/admin/quick')).toBe(true)
    expect(shouldHideChrome('/admin/news')).toBe(false)
    expect(shouldHideChrome('/admin/social/shares')).toBe(false)
    expect(shouldHideChrome('/admin/editors')).toBe(false)
  })
  it('Haberler tab is active for the news list and approvals', () => {
    const news = { href: '/admin/news', also: ['/admin/approvals'] }
    expect(isTabActive('/admin/news', news)).toBe(true)
    expect(isTabActive('/admin/approvals', news)).toBe(true)
    expect(isTabActive('/admin/newsroom', news)).toBe(false)
    expect(isTabActive('/admin/menu', { href: '/admin', exact: true })).toBe(false)
    expect(isTabActive('/admin', { href: '/admin', exact: true })).toBe(true)
  })
  it('body text → paragraph blocks', () => {
    expect(bodyToBlocks('Bir.\nDevam\n\n  İki  \n\n\n')).toEqual([
      { id: 'm1', type: 'paragraph', text: 'Bir. Devam' },
      { id: 'm2', type: 'paragraph', text: 'İki' },
    ])
    expect(bodyToBlocks('   ')).toEqual([])
  })
  it('only plain-paragraph bodies are editable on the phone', () => {
    expect(isPlainParagraphBody({ bodyBlocks: [{ id: 'a', type: 'paragraph', text: 'x' }] })).toBe(true)
    expect(isPlainParagraphBody({ bodyBlocks: [{ id: 'a', type: 'image', url: 'https://x/y.jpg' }] })).toBe(false)
    expect(isPlainParagraphBody({ content: 'düz metin' })).toBe(true)
    expect(isPlainParagraphBody({ content: '<p>a</p><img src="x">' })).toBe(false)
  })
  it('paylaşım akışı tam ekrandır; Oluştur kökü çubuğu korur', () => {
    expect(shouldHideChrome('/admin/news/abc/paylas')).toBe(true)
    expect(shouldHideChrome('/admin/olustur')).toBe(false)
  })
  it('beş sekme ve yönetim kökü geri düğmesi göstermez, alt ekranlar gösterir', () => {
    for (const p of ['/admin', '/admin/news', '/admin/olustur', '/admin/video', '/admin/social/shares']) expect(isMobileRoot(p), p).toBe(true)
    for (const p of ['/admin/gorev-merkezi', '/admin/planlananlar', '/admin/news/abc/paylas']) expect(isMobileRoot(p), p).toBe(false)
  })
  it('haber masası sekmesi adresten okunur', () => {
    expect(newsDeskTab('raw', null)).toBe('raw')
    expect(newsDeskTab('raw', 'ai_queue')).toBe('ai')
    expect(newsDeskTab('pending', null)).toBe('pending')
    expect(newsDeskTab('published', null)).toBe('published')
    expect(newsDeskTab('draft', null)).toBe('other')
    expect(newsDeskTab('removed', null)).toBe('other')
  })
})

describe('fotoğraf denetimi', () => {
  it('açılmayacak, boş ve çok büyük dosyayı yüklemeden geri çevirir', () => {
    expect(imageProblem({ type: 'image/jpeg', size: 2_400_000 })).toBeNull()
    expect(imageProblem({ type: 'image/heic', size: 2_400_000 })).toContain('JPG')
    expect(imageProblem({ type: 'application/pdf', size: 10 })).toContain('JPG')
    expect(imageProblem({ type: 'image/png', size: 0 })).toContain('boş')
    expect(imageProblem({ type: 'image/png', size: 50 * 1024 * 1024 })).toContain('50 MB')
  })
})
