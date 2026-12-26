import { describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { createElement } from 'react'
// the test runner compiles JSX with the classic runtime
;(globalThis as unknown as { React: typeof React }).React = React
import { renderToString } from 'react-dom/server'

vi.mock('@/lib/firebase/auth', () => ({ auth: { currentUser: null } }))
vi.mock('@/lib/firebase/storage', () => ({ storage: {} }))
// CMSHeader needs the auth context; the page header itself is covered elsewhere.
vi.mock('@/components/admin/CMSHeader', () => ({ CMSHeader: ({ title }: { title: string }) => createElement('h1', null, title) }))
vi.mock('firebase/storage', () => ({ getDownloadURL: vi.fn(), ref: vi.fn(), uploadBytesResumable: vi.fn() }))
const qs = vi.hoisted(() => ({ v: '' }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), useSearchParams: () => new URLSearchParams(qs.v) }))

describe('Video Merkezi (sunucu tarafı ilk çizim)', () => {
  it('MEDYA-MERKEZI ana sayfa: sekmeler, «Proje oluştur», üretim kartları, son projeler, özel stüdyolar, eski araçlar', async () => {
    qs.v = ''
    const { VideoCenter } = await import('./VideoCenter')
    const html = renderToString(createElement(VideoCenter))
    // üst sekmeler (Ana sayfa seçili)
    expect(html).toContain('aria-label="Medya stüdyosu"')
    for (const t of ['Ana sayfa', 'Projeler', 'Şablonlar', 'Hızlı Reels']) expect(html).toContain(t)
    expect(html).toContain('id="mm-tab-ana" aria-controls="mm-panel-ana" aria-selected="true"')
    // proje oluştur kartı: boş proje oranları
    for (const t of ['Proje oluştur', 'Yeni proje · 9:16', '16:9 YouTube', '1:1 Kare', '4:5 Gönderi']) expect(html).toContain(t)
    // üretim kartları
    for (const t of ['Haberden video', 'Metinden video', 'Günün bülteni', 'Skor videosu', 'YZ avatar', 'Kendi videon', 'Video kes ve böl', 'Kart / Post']) expect(html).toContain(t)
    for (const t of ['Medya Merkezi', 'Son projeler', 'Özel stüdyolar', 'Liste videosu', 'Karakter', 'Eski araçlar', 'Eski Video Merkezi']) expect(html).toContain(t)
    // eski araçlar bağlantıları ve kaldırılan eski metinler
    for (const href of ['/admin/video?start=cut', '/admin/video?start=upload', '/admin/video?eski=1', '/admin/ai-studyo', '/admin/kart-studyosu']) expect(html).toContain(href)
    expect(html).not.toContain('Ne üretmek istiyorsunuz?')
    for (const href of ['/admin/liste-studyosu', '/admin/teknoloji-studyosu', '/admin/etkinlik-studyosu', '/admin/reklam-studyosu', '/admin/karakter-studyosu']) expect(html).toContain(href)
  })
  it('KURGU editörü açılırken yükleme durumu', async () => {
    const { KurguEditor } = await import('./KurguEditor')
    const html = renderToString(createElement(KurguEditor, { projectId: 'ep0123456789abcdef', onExit: () => {} }))
    expect(html).toContain('Proje açılıyor')
  })
  it('eski giriş ekranı (?eski=1): dört başlangıç kartı ve eski stüdyo bağlantısı', async () => {
    qs.v = 'eski=1'
    const { VideoCenter } = await import('./VideoCenter')
    const html = renderToString(createElement(VideoCenter))
    qs.v = ''
    for (const t of ['Video Merkezi', 'Haberden video', 'Metinden video', 'Kendi videonu yükle', 'Günün bülteni', 'Video kes ve böl', 'Son projeler', 'Eski stüdyo']) expect(html).toContain(t)
    expect(html).toContain('/admin/media-studio/reels')
  })
  it('düzenleyici: araç şeridi, önizleme, ayrıntılar ve zaman çizelgesi', async () => {
    const { VideoEditor } = await import('./VideoEditor')
    const html = renderToString(createElement(VideoEditor, { start: { kind: 'project', id: 'st0123456789abcdef' }, onExit: () => {} }))
    for (const t of ['Medya', 'Haber', 'Anlatım', 'Ses', 'Müzik', 'Tür', 'Kapanış', 'Önizleme', 'Ayrıntılar', 'Görüntü', 'Başlık', 'Videoyu üret', 'Paylaş', 'nahaber.com']) expect(html).toContain(t)
  })
  it('eski stüdyo (yedek) ortak mantıkla hâlâ çiziliyor', async () => {
    const { StoryStudioPro } = await import('@/components/admin/social/StoryStudioPro')
    const html = renderToString(createElement(StoryStudioPro))
    for (const t of ['Video Stüdyosu', 'Haberden video', 'Konu']) expect(html).toContain(t)
  })
  it('Kendi videonu yükle / Günün bülteni yeni düzende sekmesiz açılır', async () => {
    const { ReelsStudio } = await import('@/components/admin/social/ReelsStudio')
    const up = renderToString(createElement(ReelsStudio, { lockedMode: 'upload', onBack: () => {} } as never))
    expect(up).toContain('Kendi videonu yükle')
    expect(up).toContain('1 · Video')
    expect(up).toContain('2 · Haber seç')
    const dg = renderToString(createElement(ReelsStudio, { lockedMode: 'digest', onBack: () => {} } as never))
    expect(dg).toContain('Günün bülteni')
    expect(dg).toContain('Haberleri seç (2–7)')
  })
})
