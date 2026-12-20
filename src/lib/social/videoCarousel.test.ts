/** KAYDIRMALI VİDEO GÖNDERİ — Instagram: kare kapsayıcıları → FINISHED → CAROUSEL → media_publish. */
import { afterEach, describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
import { publishInstagramMediaCarousel } from './reelAdapters'
import { apiBaseFor } from './accounts/apiHosts'
import type { InstagramPublishTarget } from './accounts/targetTypes'
import { overlayArgs } from '@/lib/reels/originalOverlay'

const raw = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } })
const target = () => {
  const t = { platform: 'instagram', accountId: 'ig_1784', connectionMethod: 'facebook_login', apiBase: apiBaseFor('instagram', 'facebook_login')!, igUserId: '17841400000000001' } as InstagramPublishTarget
  Object.defineProperty(t, 'accessToken', { value: 'IG_TOKEN', enumerable: false })
  return t
}
const slides = [{ kind: 'video' as const, url: 'https://storage.googleapis.com/b/0.mp4' }, { kind: 'video' as const, url: 'https://storage.googleapis.com/b/1.mp4' }, { kind: 'image' as const, url: 'https://storage.googleapis.com/b/2.jpg' }]

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Instagram kaydırmalı video gönderi', () => {
  it('video kareleri VIDEO + is_carousel_item, fotoğraf image_url; hepsi hazır olunca CAROUSEL ve yayın', async () => {
    vi.useFakeTimers()
    const calls: Array<{ url: string; body: URLSearchParams }> = []
    let n = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: new URLSearchParams(String(init?.body ?? '')) })
      if (url.endsWith('/17841400000000001/media')) return raw({ id: `c${n++}` })
      if (url.includes('?fields=status_code')) return raw({ status_code: 'FINISHED' })
      if (url.endsWith('/media_publish')) return raw({ id: 'm42' })
      return raw({ error: { code: 100 } }, 400)
    }))
    const p = publishInstagramMediaCarousel({ newsId: 'n1', slides, caption: 'Başlık' }, target())
    await vi.advanceTimersByTimeAsync(60_000)
    await expect(p).resolves.toEqual({ success: true, platformId: 'm42' })
    const creates = calls.filter((c) => c.url.endsWith('/media'))
    expect(creates[0]!.body.get('media_type')).toBe('VIDEO')
    expect(creates[0]!.body.get('video_url')).toBe(slides[0]!.url)
    expect(creates[0]!.body.get('is_carousel_item')).toBe('true')
    expect(creates[0]!.body.get('caption')).toBeNull()
    expect(creates[2]!.body.get('image_url')).toBe(slides[2]!.url)
    expect(creates[2]!.body.get('media_type')).toBeNull()
    expect(creates[3]!.body.get('media_type')).toBe('CAROUSEL')
    expect(creates[3]!.body.get('children')).toBe('c0,c1,c2')
    expect(creates[3]!.body.get('caption')).toBe('Başlık')
    expect(new URLSearchParams(calls.at(-1)!.body).get('creation_id')).toBe('c3')
  })

  it('bir kare işlenemezse gönderi yapılmaz (eksik kareyle ya da tek kareye düşerek yayın yok)', async () => {
    vi.useFakeTimers()
    const urls: string[] = []
    let n = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      urls.push(url)
      if (url.endsWith('/media')) return raw({ id: `c${n++}` })
      if (url.includes('/c1?fields=status_code')) return raw({ status_code: 'ERROR' })
      if (url.includes('?fields=status_code')) return raw({ status_code: 'FINISHED' })
      return raw({ id: 'x' })
    }))
    const p = publishInstagramMediaCarousel({ newsId: 'n1', slides, caption: 'c' }, target())
    await vi.advanceTimersByTimeAsync(60_000)
    const r = await p
    expect(r.success).toBe(false)
    expect(urls.some((u) => u.endsWith('/media_publish'))).toBe(false)
  })

  it('yayınlama isteğinin cevabı kaybolursa hata yukarı atılır (defter «belirsiz»; kendiliğinden tekrar yok)', async () => {
    vi.useFakeTimers()
    let n = 0
    let publishes = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.endsWith('/media')) return raw({ id: `c${n++}` })
      if (url.includes('?fields=status_code')) return raw({ status_code: 'FINISHED' })
      if (url.endsWith('/media_publish')) { publishes++; throw new TypeError('fetch failed') }
      return raw({})
    }))
    const p = publishInstagramMediaCarousel({ newsId: 'n1', slides, caption: 'c' }, target())
    const caught = p.catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(await caught).toBeInstanceOf(TypeError)
    expect(publishes).toBe(1)
  })

  it('tek kare, http adres ve geçersiz hedef Meta çağrısı yapmadan reddedilir', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    expect((await publishInstagramMediaCarousel({ newsId: 'n1', slides: slides.slice(0, 1), caption: 'c' }, target())).success).toBe(false)
    expect((await publishInstagramMediaCarousel({ newsId: 'n1', slides: [slides[0]!, { kind: 'video', url: 'http://x/v.mp4' }], caption: 'c' }, target())).success).toBe(false)
    expect((await publishInstagramMediaCarousel({ newsId: 'n1', slides, caption: 'c' }, { ...target(), igUserId: '' } as InstagramPublishTarget)).success).toBe(false)
    expect(f).not.toHaveBeenCalled()
  })
})

describe('kaydırmalı kare çizimi (ffmpeg argümanları)', () => {
  it('video kırpılıp 4:5 çerçeveyi doldurur (boşluk ve bulanık zemin yok), en çok 60 sn', () => {
    const a = overlayArgs({ input: 'in.mp4', out: 'o.mp4', W: 1080, H: 1350, seconds: 60, fps: 30, fill: true, maxSeconds: 60, cutAt: 80 })
    const f = a[a.indexOf('-filter_complex') + 1]!
    expect(f).toContain('force_original_aspect_ratio=increase:flags=bicubic,crop=1080:1350')
    expect(f).not.toContain('drawbox')
    expect(f).not.toContain('boxblur')
    expect(f).not.toContain('force_original_aspect_ratio=decrease')
    expect(a[a.indexOf('-t') + 1]).toBe('60.00')
    expect(a).toContain('0:a:0?')
  })
  it('fotoğraf tek kare JPEG; yazı solmadan görünür', () => {
    const a = overlayArgs({ input: 'in.jpg', out: 'o.jpg', W: 1080, H: 1350, seconds: 1, fps: 30, fill: true, still: true, intro: { path: 't.png', x: 0, y: 0, seconds: 1 } })
    expect(a.slice(-5)).toEqual(['-frames:v', '1', '-q:v', '3', 'o.jpg'])
    expect(a.join(' ')).not.toContain('fade=')
    expect(a).not.toContain('libx264')
  })
})

describe('K80: kaydırmalı gönderi sürüm geçişinde', () => {
  it('kapsayıcı kimliği yayından önce deftere yazılır, «gönderiliyor» işaretlenir', async () => {
    const notes: Array<Record<string, unknown>> = []
    const calls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      calls.push(String(url))
      const u = String(url)
      return raw(u.includes('status_code') ? { status_code: 'FINISHED' } : u.endsWith('/media_publish') ? { id: 'M1' } : { id: `C${calls.length}` })
    }))
    vi.useFakeTimers()
    const p = publishInstagramMediaCarousel(
      { newsId: 'n1', caption: 'x', slides },
      target(),
      { note: async (n: Record<string, unknown>) => { notes.push(n); return true } },
    )
    await vi.runAllTimersAsync()
    const r = await p
    vi.useRealTimers()
    vi.unstubAllGlobals()
    expect(r.success).toBe(true)
    expect(notes[0]).toHaveProperty('containerId')
    expect(notes[1]).toHaveProperty('publishSentAt')
  })
  it('defter yazılamazsa yayın çağrısı yapılmaz', async () => {
    const calls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      calls.push(String(url))
      return raw(String(url).includes('status_code') ? { status_code: 'FINISHED' } : { id: 'C' + calls.length })
    }))
    vi.useFakeTimers()
    const p = publishInstagramMediaCarousel(
      { newsId: 'n1', caption: 'x', slides },
      target(),
      { note: async () => false },
    )
    await vi.runAllTimersAsync()
    const r = await p
    vi.useRealTimers()
    vi.unstubAllGlobals()
    expect(r.success).toBe(false)
    expect(calls.some((u) => u.includes('media_publish'))).toBe(false)
  })
})
