import { readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { WORKSPACES, visibleWorkspaces, workspaceForPath, workspaceHome } from './workspaces'

function pageRoutes(root: string, base: string): string[] {
  const out: string[] = []
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      if (statSync(full).isDirectory()) walk(full)
      else if (name === 'page.tsx') out.push('/' + relative(base, dir).split(sep).join('/'))
    }
  }
  walk(root)
  return out.sort()
}

const APP = join(process.cwd(), 'src/app')
const ROUTES = [...pageRoutes(join(APP, 'admin'), APP), ...pageRoutes(join(APP, 'social-studio'), APP)]

describe('UI-OS-1 çalışma alanları — route regresyonu', () => {
  it('envanterdeki 138 yönetim sayfası taranır', () => {
    expect(ROUTES.length).toBe(138)
  })

  it('her yönetim sayfası tam bir çalışma alanına düşer', () => {
    const orphans = ROUTES.filter((r) => !workspaceForPath(r.replace(/\[\[?\.{0,3}[^\]]+\]\]?/g, 'x')))
    expect(orphans).toEqual([])
  })

  it('9 çalışma alanı, sabit sırada', () => {
    expect(WORKSPACES.map((w) => w.label)).toEqual([
      'Operasyon Merkezi', 'Haber Masası', 'Medya Stüdyosu', 'Sosyal Medya', 'Şehir Rehberi', 'AI Yönetimi', 'NaHaber MERCEK', 'Yayıncı ve İl Ağı', 'Sistem Yönetimi',
    ])
  })

  it('en uzun önek kazanır; benzer adlar karışmaz', () => {
    expect(workspaceForPath('/admin')?.id).toBe('operasyon')
    expect(workspaceForPath('/admin/news?filter=pending')?.id).toBe('haber')
    expect(workspaceForPath('/admin/social/reels')?.id).toBe('medya')
    expect(workspaceForPath('/admin/social/inbox')?.id).toBe('sosyal')
    expect(workspaceForPath('/admin/ai-studyo')?.id).toBe('medya')
    expect(workspaceForPath('/admin/ai-usage')?.id).toBe('kaynak')
    expect(workspaceForPath('/admin/ai/video')?.id).toBe('medya')
    expect(workspaceForPath('/admin/ai/news')?.id).toBe('haber')
    expect(workspaceForPath('/admin/newsroom')?.id).toBe('operasyon')
    expect(workspaceForPath('/admin/canonical-drafts/rights')?.id).toBe('organizasyon')
    for (const p of ['/admin/events', '/admin/eczaneler', '/admin/is-ilanlari', '/admin/job-classifieds']) expect(workspaceForPath(p)?.id).toBe('rehber')
    expect(workspaceForPath('/admin/ads')?.id).toBe('sistem')
    expect(workspaceForPath('/social-studio/accounts')?.id).toBe('sosyal')
    expect(workspaceForPath('/feed')).toBeNull()
  })

  it('her çalışma alanının giriş sayfası gerçekten var ve kendi alanına düşer', () => {
    for (const w of WORKSPACES) {
      for (const home of [workspaceHome(w), workspaceHome(w, { socialV3: true })]) {
        const route = ['/admin/sosyal', '/admin/mercek'].includes(home) ? `${home}/[[...path]]` : home
        expect(ROUTES, home).toContain(route)
        expect(workspaceForPath(home)?.id).toBe(w.id)
      }
    }
  })

  it('görünürlük yetkiyle süzülür; yetkisiz kullanıcı yalnız Operasyon Merkezi görür', () => {
    expect(visibleWorkspaces(() => false).map((w) => w.id)).toEqual(['operasyon'])
    expect(visibleWorkspaces(() => true)).toHaveLength(9)
    expect(visibleWorkspaces((p) => p === 'news:read').map((w) => w.id)).toEqual(['operasyon', 'haber', 'rehber', 'kaynak'])
  })
})
