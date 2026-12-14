import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SOCIAL_STUDIO_SECTIONS, findSocialStudioLocation, resolveSocialTabHref, visibleSocialStudioSections } from './socialStudioNav'
import { ROLE_PERMISSIONS, type CmsRole } from '@/types/cms'

const accessFor = (role: CmsRole) => ({ can: (p: string) => role === 'super_admin' || (ROLE_PERMISSIONS[role] as string[]).includes(p), isSuperAdmin: role === 'super_admin' })

describe('Social Studio navigation (Faz 01.1)', () => {
  it('every tab points to an existing page (no dead links)', () => {
    for (const s of SOCIAL_STUDIO_SECTIONS)
      for (const t of s.tabs) {
        const file = join(process.cwd(), 'src/app', t.href, 'page.tsx')
        expect(existsSync(file), t.href).toBe(true)
      }
  })
  it('legacy URLs still resolve to a section', () => {
    for (const p of ['/admin/social', '/admin/social/overview', '/admin/social/accounts', '/admin/smm/queue', '/admin/smm', '/admin/hesap-merkezi', '/admin/social/inbox', '/admin/social/comments', '/admin/social/reels', '/admin/social/gorsel'])
      expect(findSocialStudioLocation(p), p).not.toBeNull()
  })
  it('super admin sees all sections; editor does not see manager-only tabs (K13)', () => {
    expect(visibleSocialStudioSections(accessFor('super_admin')).length).toBe(SOCIAL_STUDIO_SECTIONS.length)
    const editorTabs = visibleSocialStudioSections(accessFor('editor')).flatMap((s) => s.tabs.map((t) => t.href))
    expect(editorTabs).not.toContain('/admin/social/inbox')
    expect(editorTabs).not.toContain('/admin/social/health')
    expect(editorTabs).not.toContain('/admin/hesap-merkezi')
    expect(editorTabs).toContain('/admin/social/overview')
  })
  it('reels resolves to media studio when enabled', () => {
    expect(resolveSocialTabHref('/admin/social/reels', true)).toBe('/admin/media-studio/reels')
    expect(resolveSocialTabHref('/admin/social/reels', false)).toBe('/admin/social/reels')
  })
})
