import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_THEME,
  DESKTOP_DEFAULT_THEME,
  DESKTOP_THEME_MIN_WIDTH,
  isForcedDarkPathname,
} from '@/lib/theme'

describe('theme', () => {
  it('defaults to dark on first visit; a stored choice still wins', () => {
    expect(DEFAULT_THEME).toBe('dark')
  })

  it('opens light on desktop first visit; mobile default stays dark', () => {
    expect(DESKTOP_DEFAULT_THEME).toBe('light')
    expect(DESKTOP_THEME_MIN_WIDTH).toBe(1024)
  })

  it('does not force Feed 2 dark — light, dark, and system all apply', () => {
    expect(isForcedDarkPathname('/feed-v2')).toBe(false)
    expect(isForcedDarkPathname('/feed-v2/x')).toBe(false)
    expect(isForcedDarkPathname('/')).toBe(false)
    expect(isForcedDarkPathname('/haber/ornek')).toBe(false)
  })

  it('keeps video surfaces dark', () => {
    expect(isForcedDarkPathname('/reels')).toBe(true)
    expect(isForcedDarkPathname('/video')).toBe(true)
  })

  it('boot script matches Feed 2 theme follow', () => {
    const src = readFileSync(join(process.cwd(), 'src/components/theme/ThemeScript.tsx'), 'utf8')
    expect(src).not.toContain("path === '/feed-v2'")
    expect(src).toContain("path === '/reels'")
    expect(src).toContain("pref = localStorage.getItem")
    expect(src).toContain("'system'")
    // No stored preference → desktop light, otherwise DEFAULT_THEME (dark); never the device setting.
    expect(src).toContain("? '${DESKTOP_DEFAULT_THEME}' : '${DEFAULT_THEME}'")
  })

  it('Medya Stüdyosu da kullanıcının temasını izler', () => {
    for (const p of ['/admin/video', '/admin/videos/queue', '/admin/media-studio/reels', '/admin/ai-studyo', '/admin']) expect(isForcedDarkPathname(p), p).toBe(false)
    expect(readFileSync(join(process.cwd(), 'src/components/theme/ThemeScript.tsx'), 'utf8')).not.toContain('studio')
  })

  it('yönetim paneli ve stüdyo iki temada da aynı paleti kullanır; okur sitesinin paleti ayrıdır ve değişmez', () => {
    const block = (file: string, selector: string) => {
      const css = readFileSync(join(process.cwd(), 'src/styles/tokens', file), 'utf8')
      const at = css.indexOf(`${selector} {`)
      expect(at, `${file} ${selector}`).toBeGreaterThan(-1)
      return css.slice(at, css.indexOf('}', at))
    }
    const value = (b: string, name: string) => new RegExp(`--${name}:\\s*(\\d[\\d ]*)`).exec(b)?.[1]?.trim().replace(/\s+/g, ' ')
    const site = block('colors.css', '.dark')
    const admin = block('admin.css', '.dark .admin-shell')
    const studio = block('studio.css', 'html.dark[data-studio-v2] :is(.admin-shell, body)')
    for (const name of ['bg-base', 'bg-subtle', 'bg-muted', 'bg-card', 'border-subtle', 'border-default', 'text-primary', 'text-muted']) {
      const v = value(studio, name)
      expect(v, name).toMatch(/^\d+ \d+ \d+$/)
      expect(value(admin, name), `admin ${name}`).toBe(v)
    }
    const lightSite = block('colors.css', ':root')
    const lightAdmin = block('admin.css', '\n.admin-shell')
    const lightStudio = block('studio.css', '\nhtml[data-studio-v2] :is(.admin-shell, body)')
    for (const name of ['bg-muted', 'bg-card', 'border-subtle', 'border-default', 'text-primary', 'text-body', 'text-muted']) {
      const v = value(lightStudio, name)
      expect(v, name).toMatch(/^\d+ \d+ \d+$/)
      expect(value(lightAdmin, name), `admin ${name}`).toBe(v)
    }
    // Master Talimat s.47: panel paleti yenilenirken okur sitesinin renkleri sessizce değişmez.
    for (const [name, v] of Object.entries({ 'bg-base': '11 11 13', 'bg-card': '24 25 28', 'text-primary': '242 243 245', 'text-muted': '156 160 168' })) expect(value(site, name), `site ${name}`).toBe(v)
    for (const [name, v] of Object.entries({ 'bg-card': '255 255 255', 'text-primary': '18 19 22', 'text-muted': '98 101 109' })) expect(value(lightSite, name), `açık site ${name}`).toBe(v)
  })
})
