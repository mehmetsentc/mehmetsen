import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

function read(rel: string) {
  return readFileSync(join(process.cwd(), rel), 'utf8')
}

describe('CMS Genelde öne çıkan tab', () => {
  it('lists featured pins without createdAt pagination dropping older stars', () => {
    const service = read('src/services/adminNewsService.ts')
    expect(service).toContain("filter === 'featured'")
    expect(service).toContain('pinTab && !limitOverride ? 500')
    expect(service).toContain('No orderBy — missing featuredAt/createdAt must not drop a just-pinned story.')
    expect(service).toContain('featured: data.featured === true')
    expect(service).toContain('featuredAtMs')

    const page = read('src/app/admin/news/page.tsx')
    // 31 Ara 2026: gazete kapalı; haber listesinde öne çıkarma, son dakika ve siteye gitme yok
    for (const gone of ['local-featured', 'onFeaturedChange', 'onBreakingChange', 'NEWS_DETAIL', 'viewsCount', 'Google Önizlemesi']) expect(page, gone).not.toContain(gone)
    for (const kept of ['<InlineCategoryChanger', '<InlineCityChanger', '<ShareBadge', '<AiToolbar']) expect(page).toContain(kept)
  })
})
