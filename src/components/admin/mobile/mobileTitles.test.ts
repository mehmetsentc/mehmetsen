import { describe, expect, it } from 'vitest'
import { mobileTitle } from './mobileTitles'

describe('mobileTitle', () => {
  it('haber listesi süzgece göre adlandırılır', () => {
    expect(mobileTitle('/admin/news', '')).toBe('Ham haberler')
    expect(mobileTitle('/admin/news', 'filter=raw&queue=ai_queue')).toBe('AI iş ön kontrolü ve ilerleme')
    expect(mobileTitle('/admin/news', 'filter=pending')).toBe('Onay bekleyenler')
    expect(mobileTitle('/admin/news', 'filter=draft')).toBe('Taslaklar, planlananlar ve arşiv')
  })
  it('stüdyo ve yönetim bölümleri; tanımsız adres null döner', () => {
    expect(mobileTitle('/admin/video', 'sekme=projeler')).toContain('Projeler')
    expect(mobileTitle('/admin/menu', 'bolum=sistem')).toContain('Sistem')
    expect(mobileTitle('/admin/seo', '')).toBeNull()
  })
})
