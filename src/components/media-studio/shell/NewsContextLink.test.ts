import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isNewsDocId, newsEditHref, newsToolLinks } from './NewsContextLink'
import { reelsLinkFor } from '@/components/admin/video/TemplateGallerySection'

const root = join(__dirname, '..', '..', '..', '..')
const read = (p: string) => readFileSync(join(root, p), 'utf8')

describe('editörden kaynak habere dönüş', () => {
  it('adres var olan düzenleme sayfasına gider', () => {
    expect(newsEditHref('abc123XYZ')).toBe('/admin/news/abc123XYZ/edit')
    expect(existsSync(join(root, 'src/app/admin/news/[id]/edit/page.tsx'))).toBe(true)
    // `/admin/news/<id>` telefonun haber ayrıntısıdır; editörler yine düzenleme sayfasına bağlanır.
    expect(existsSync(join(root, 'src/app/admin/news/[id]/page.tsx'))).toBe(true)
  })

  it('kimlik adrese kaçışlı yazılır', () => {
    expect(newsEditHref('a/b?c')).toBe('/admin/news/a%2Fb%3Fc/edit')
  })

  it('haber olmayan anahtarlar haber sayılmaz', () => {
    expect(isNewsDocId('fx-news-001')).toBe(true)
    expect(isNewsDocId('Ab3dE9_xZ-12')).toBe(true)
    for (const bad of ['', null, undefined, 'abc', 'card_123456', 'list_abcdef', 'digest_20261223', 'story_abcdef', 'a b c d e f', '../../etc/passwd', 'x'.repeat(129)]) expect(isNewsDocId(bad)).toBe(false)
  })

  it('hiçbir editör var olmayan /admin/news/<id> adresine bağlanmaz', () => {
    const files = [
      'src/components/media-studio/views/metin/StartV2.tsx',
      'src/components/media-studio/views/metin/CutEditorV2.tsx',
      'src/components/media-studio/views/metin/StoryTools.tsx',
      'src/components/admin/video/VideoEditor.tsx',
      'src/components/admin/video/VideoCutEditor.tsx',
      'src/components/media-studio/views/kurgu/KurguEditorV2.tsx',
      'src/components/media-studio/views/kurgu/Dialogs.tsx',
      'src/components/media-studio/views/reels/ReelsStudioV2.tsx',
      'src/components/media-studio/views/kutuphane/CardStudioV2.tsx',
    ]
    for (const f of files) {
      const s = read(f)
      expect(s, f).not.toMatch(/href=\{`\/admin\/news\/\$\{[^}]+\}`\}/)
      expect(s, f).toMatch(/newsEditHref|NewsContextLink/)
    }
  })

  it('«Bu haberle» menüsü: bulunulan ekran dışında hepsi aynı haberi taşır ve sayfası vardır', () => {
    const links = newsToolLinks('fx-news-001', 'reels')
    expect(links.map((l) => l.id)).toEqual(['haber', 'video', 'kart', 'paylas', 'isler'])
    for (const l of links.filter((x) => x.id !== 'isler')) expect(l.href).toContain('fx-news-001')
    for (const p of ['media-studio/reels', 'video', 'kart-studyosu', 'gorev-merkezi']) expect(existsSync(join(root, `src/app/admin/${p}/page.tsx`)), p).toBe(true)
    expect(read('src/components/admin/sosyal/screens/ComposeScreen.tsx')).toContain("sp?.get('haber')")
  })

  it('şablonla Reels bağlantısı kaynak haberi taşır', () => {
    expect(reelsLinkFor('breaking' as never)).toBe('/admin/media-studio/reels?template=breaking')
    expect(reelsLinkFor('breaking' as never, null)).toBe('/admin/media-studio/reels?template=breaking')
    expect(reelsLinkFor('breaking' as never, 'fx-news-001')).toBe('/admin/media-studio/reels?template=breaking&newsId=fx-news-001')
  })
})
