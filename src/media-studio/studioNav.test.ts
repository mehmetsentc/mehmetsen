import { existsSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CmsPermission } from '@/types/cms'
import { ADMIN_SECTIONS } from '@/components/admin/AdminSectionTabs'
import { AI_JOB_LABEL } from '@/lib/aiStudio/model'
import { isStudioV2ShellEnabled } from './featureFlag'
import { STUDIO_CREATE_GROUPS, STUDIO_HOME, STUDIO_REELS_HREF, STUDIO_SAVED_REELS_HREF, STUDIO_SECTIONS, centerTarget, isStudioHandoff, isStudioWork, studioBack, studioCanonical, studioCreateGroup, studioLocation, visibleCreateGroups, visibleStudioSections, visibleStudioTabs } from './studioNav'

vi.mock('@/hooks/useCmsAuth', () => ({ useCmsAuth: () => ({ can: () => true }) }))
afterEach(() => vi.unstubAllEnvs())

const all = () => true
const only = (...ps: CmsPermission[]) => (p: CmsPermission) => ps.includes(p)
const split = (href: string) => [href.split('?')[0]!, href.split('?')[1] ?? ''] as const
const pageExists = (href: string) => existsSync(`src/app${split(href)[0]}/page.tsx`)

describe('V2 kabuk bayrağı', () => {
  it('varsayılan kapalı; yalnız açıkça açılınca açılır', () => {
    vi.stubEnv('NEXT_PUBLIC_MEDIA_STUDIO_V2_SHELL_ENABLED', '')
    expect(isStudioV2ShellEnabled()).toBe(false)
    for (const v of ['0', 'false', 'off', 'evet']) {
      vi.stubEnv('NEXT_PUBLIC_MEDIA_STUDIO_V2_SHELL_ENABLED', v)
      expect(isStudioV2ShellEnabled()).toBe(false)
    }
    vi.stubEnv('NEXT_PUBLIC_MEDIA_STUDIO_V2_SHELL_ENABLED', 'true')
    expect(isStudioV2ShellEnabled()).toBe(true)
  })
})

describe('menü ve «+ Yeni proje»', () => {
  it('beş ana bölüm (Master Talimat s.4); kalan ekranlar silinmez, «Diğer» menüsünde durur', () => {
    expect(STUDIO_SECTIONS.filter((s) => !s.more).map((s) => s.label)).toEqual(['Başlangıç', 'Projeler', 'Kütüphane', 'Şablonlar', 'Üretimler'])
    expect(STUDIO_SECTIONS.filter((s) => s.more).map((s) => s.label)).toEqual(['AI üretim masası', 'Kaydedilen Reels', 'Haber Yayın Planı', 'Ayarlar'])
  })
  it('Kaydedilen Reels tek tıkla Reels › Kaydedilenler sekmesini açar; ekran düzeni Reels ile aynı kalır', () => {
    const l = studioLocation('/admin/media-studio/reels', '?mode=library')
    expect(l).toMatchObject({ section: 'kaydedilenler', create: 'reels', title: 'Kaydedilen Reels' })
    expect(isStudioWork(l)).toBe(true)
    expect(studioLocation('/admin/media-studio/reels', '')?.section).toBeNull()
  })
  it('her bağlantı var olan bir sayfaya gider ve kendi bölümünü yakar', () => {
    for (const s of STUDIO_SECTIONS) {
      expect(pageExists(s.href), s.href).toBe(true)
      expect(studioLocation(...split(s.href))?.section).toBe(s.id)
      for (const t of s.tabs ?? []) {
        expect(pageExists(t.href), t.href).toBe(true)
        expect(studioLocation(...split(t.href))).toMatchObject({ section: s.id, tab: t.href })
      }
    }
    for (const i of STUDIO_CREATE_GROUPS.flatMap((g) => g.items)) expect(pageExists(i.href), i.href).toBe(true)
  })
  it('üretim öğeleri tektir; /admin/video hedefleri gerçek bir ekran açar; AI türleri vardır', () => {
    const items = STUDIO_CREATE_GROUPS.flatMap((g) => g.items)
    expect(new Set(items.map((i) => i.href)).size).toBe(items.length)
    for (const i of items) {
      const [path, q] = split(i.href)
      if (path === '/admin/video') expect(centerTarget(q).kind).not.toBe('hub')
      const tur = new URLSearchParams(q).get('tur')
      if (tur) expect(AI_JOB_LABEL).toHaveProperty(tur)
    }
  })
  it('izin süzgeci: yetkisiz bölüm, sekme ve üretim görünmez', () => {
    expect(visibleStudioSections(only())).toEqual([])
    expect(visibleCreateGroups(only())).toEqual([])
    expect(visibleStudioSections(only('video:read')).map((s) => s.id)).toEqual(['genel', 'kutuphane', 'ayarlar'])
    expect(visibleCreateGroups(only('social:view')).flatMap((g) => g.items.map((i) => i.id))).not.toContain('post-karti')
  })
  it('Media Studio kapalıyken açılmayan sayfalar (404) gösterilmez', () => {
    vi.stubEnv('MEDIA_STUDIO_ENABLED', 'false')
    expect(visibleStudioTabs('kutuphane', all).map((t) => t.href)).toEqual(['/admin/videos'])
    expect(visibleCreateGroups(all).flatMap((g) => g.items.map((i) => i.id))).not.toContain('reels')
    expect(studioCanonical('/admin/social/reels', '')).toBeNull()
  })
})

describe('etkin menü ve geri dönüş', () => {
  it('Genel Bakış yalnız kendi sayfasında yanar', () => {
    expect(studioLocation('/admin/video', '')).toEqual({ section: 'genel', title: 'Üretim merkeziniz' })
    const others = ['start=news', 'start=text', 'start=digest', 'start=skor', 'start=upload', 'start=cut', 'news=n1', 'editNewsVideo=n1', 'e=ep1', 'p=s1', 'eski=1', 'sekme=projeler', 'sekme=sablonlar']
    for (const q of others) expect(studioLocation('/admin/video', q)?.section, q).not.toBe('genel')
    for (const p of [STUDIO_REELS_HREF, '/admin/liste-studyosu', '/admin/teknoloji-studyosu', '/admin/etkinlik-studyosu', '/admin/reklam-studyosu']) {
      const l = studioLocation(p, '')!
      expect(l.section, p).toBeNull()
      expect(studioCreateGroup(l.create!), p).not.toBe('')
    }
    expect(studioLocation('/admin/video', 'start=toString')?.section).toBe('genel')
  })
  it('stüdyodaki her üretim öğesi ya kendi bölümünü ya da kendi üretim satırını gösterir', () => {
    for (const i of STUDIO_CREATE_GROUPS.flatMap((g) => g.items)) {
      if (i.external) {
        expect(isStudioHandoff(...split(i.href))).toBe(true)
        continue
      }
      const l = studioLocation(...split(i.href))!
      if (i.id === 'kurgu') continue // boş projeyle editörü açar; kalıcı ekranı yoktur
      expect(l.section ?? l.create, i.id).toBe(l.section ?? i.id)
      expect(l.section, i.id).not.toBe('genel')
    }
  })
  it('geri: üretimden gelinen bölüme, alt sekmeden bölüme, bölümden Genel Bakış’a', () => {
    const at = (href: string) => studioLocation(...split(href))
    const last = { href: '/admin/video?sekme=projeler', label: 'Projeler' }
    expect(studioBack(at('/admin/liste-studyosu'), last)).toEqual(last)
    expect(studioBack(at(STUDIO_REELS_HREF), null)).toEqual(STUDIO_HOME)
    expect(studioBack(at('/admin/media-studio/jobs'), last)).toEqual({ href: '/admin/videos', label: 'Kütüphane' })
    expect(studioBack(at('/admin/videos'), last)).toEqual(STUDIO_HOME)
    expect(studioBack(at('/admin/video?e=ep1'), null)?.href).toBe('/admin/video?sekme=projeler')
    expect(studioBack(at('/admin/video'), last)).toBeNull()
  })
  it('Sosyal Medya geçişi yalnız stüdyodan gelince dönüş şeridi gösterir', () => {
    expect(isStudioHandoff('/admin/social/gorsel', '')).toBe(false)
    expect(isStudioHandoff('/admin/social/calendar', 'donus=studyo')).toBe(false)
    expect(studioLocation('/admin/social/gorsel', 'donus=studyo')).toBeNull()
  })
})

describe('route uyumluluğu', () => {
  it('eski medya sekmelerinin ve stüdyoların tamamı kabukta bir yere düşer', () => {
    const media = ADMIN_SECTIONS.find((s) => s.id === 'media')!
    for (const p of media.tabs.flatMap((t) => [t.href, ...(t.matches ?? [])])) expect(studioLocation(p, ''), p).not.toBeNull()
    expect(studioLocation('/admin/media-studio/workspaces/ws_1', '')?.section).toBe('kutuphane')
    expect(studioLocation('/admin/videos/queue', '')?.section).toBe('kutuphane')
  })
  it('Üretimler stüdyonun içinde açılır; eski Görev Merkezi adresi de aynı bölümdür', () => {
    expect(studioLocation('/admin/video', 'sekme=uretimler')?.section).toBe('uretimler')
    expect(studioLocation('/admin/gorev-merkezi', 'is=x')?.section).toBe('uretimler')
    expect(centerTarget('sekme=uretimler')).toEqual({ kind: 'hub' })
  })
  it('stüdyo dışı sayfalara dokunmaz', () => {
    for (const p of ['/admin', '/admin/news', '/admin/ads', '/admin/social', '/admin/social/reels', '/admin/social/gorsel', '/admin/social/calendar', '/admin/analytics', '/social-studio', '/admin/videosu']) expect(studioLocation(p, ''), p).toBeNull()
    expect(studioLocation('/admin/planlananlar', '')).toBeNull()
    expect(studioLocation('/admin/planlananlar', 'studyo=1')?.section).toBe('takvim')
  })
  it('aynı Reels ekranının iki eski adresi tek adrese, parametreleriyle gider', () => {
    expect(studioCanonical('/admin/video', 'sekme=reels')).toBe(STUDIO_REELS_HREF)
    expect(studioCanonical('/admin/kaydedilen-reels', '')).toBe(STUDIO_SAVED_REELS_HREF)
    expect(studioCanonical('/admin/video', 'sekme=reels&newsId=a%2Fb')).toBe(`${STUDIO_REELS_HREF}?newsId=a%2Fb`)
    expect(studioCanonical('/admin/social/reels', 'mode=digest&newsIds=1%2C2')).toBe(`${STUDIO_REELS_HREF}?mode=digest&newsIds=1%2C2`)
    for (const [p, q] of [['/admin/video', ''], ['/admin/video', 'sekme=projeler'], [STUDIO_REELS_HREF, 'newsId=1'], ['/social-studio', 'sekme=reels']] as const) expect(studioCanonical(p, q)).toBeNull()
  })
  it('/admin/video derin bağlantıları eski öncelik sırasıyla çözülür', () => {
    expect(centerTarget('e=ep1&p=x')).toEqual({ kind: 'edit', id: 'ep1' })
    expect(centerTarget('p=s1&news=n')).toEqual({ kind: 'story', id: 's1' })
    expect(centerTarget('news=n1&start=text')).toEqual({ kind: 'start', src: 'news', news: 'n1' })
    expect(centerTarget('start=text')).toEqual({ kind: 'start', src: 'text', news: null })
    for (const view of ['upload', 'digest', 'cut', 'skor'] as const) expect(centerTarget(`start=${view}`)).toEqual({ kind: 'view', view })
    expect(centerTarget('olustur=cihaz')).toEqual({ kind: 'create' })
    for (const q of ['', 'sekme=projeler', 'eski=1', 'start=yok']) expect(centerTarget(q)).toEqual({ kind: 'hub' })
  })
})
