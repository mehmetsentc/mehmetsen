import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: vi.fn(), getAdminStorage: vi.fn() }))
vi.mock('./renderReel', () => ({ renderReel: vi.fn() }))
import { needsVideoRebuild, reelSourceFromDoc, videoSourceKey } from './reelService'

const URL = 'https://storage.googleapis.com/b/v.mp4'
const src = { videoUrl: URL, mediaAllowed: true, videoTrim: null }

describe('HABERDE VİDEO VARSA ÖNCE VİDEO (10 Ara 2026)', () => {
  it('video zamanında çizilemeyip fotoğrafla üretildiyse bir kez daha video denenir', () => {
    expect(needsVideoRebuild(src, { media: 'image', videoSource: videoSourceKey(src), videoFallback: '1' })).toBe(true)
  })
  it('ikinci kez de olmadıysa her paylaşımda yeniden üretilmez', () => {
    expect(needsVideoRebuild(src, { media: 'image', videoSource: videoSourceKey(src), videoFallback: '2' })).toBe(false)
  })
  it('video ile üretilmiş olan yeniden üretilmez; kırpma değişince üretilir', () => {
    expect(needsVideoRebuild(src, { media: 'video', videoSource: videoSourceKey(src) })).toBe(false)
    const trimmed = { ...src, videoTrim: { startMs: 3000, endMs: 15000 } }
    expect(needsVideoRebuild(trimmed, { media: 'video', videoSource: videoSourceKey(src) })).toBe(true)
    expect(needsVideoRebuild(trimmed, { media: 'video', videoSource: videoSourceKey(trimmed) })).toBe(false)
  })
  it('yeni video eklenen haber yeniden üretilir', () => {
    expect(needsVideoRebuild(src, { media: 'image', videoSource: '' })).toBe(true)
  })
})

describe('ÇOKLU VİDEO (27 Ara 2026): anahtar bütün videoları ve fotoğraf karışımını tanır', () => {
  const two = { ...src, videoFiles: [{ url: URL, origin: 'nahaber' as const, hls: false }, { url: 'https://storage.googleapis.com/b/w.mp4', origin: 'nahaber' as const, hls: false }] }
  it('ikinci video eklenince anahtar değişir ve video ile üretilmiş reel yeniden üretilir', () => {
    expect(videoSourceKey(two)).not.toBe(videoSourceKey(src))
    expect(videoSourceKey(two).length).toBeLessThanOrEqual(500)
    expect(needsVideoRebuild(two, { media: 'video', videoSource: videoSourceKey(src) })).toBe(true)
    expect(needsVideoRebuild(two, { media: 'video', videoSource: videoSourceKey(two) })).toBe(false)
  })
  it('tek video: videoFiles ile ya da videoFiles olmadan aynı anahtar (eski kayıtlar yeniden üretilmez)', () => {
    expect(videoSourceKey({ ...src, videoFiles: [{ url: URL, origin: 'nahaber', hls: false }] })).toBe(videoSourceKey(src))
  })
  it('«fotoğrafları da kullan» açılınca anahtar değişir', () => {
    expect(videoSourceKey({ ...two, mixPhotos: true })).not.toBe(videoSourceKey(two))
    expect(videoSourceKey({ ...two, mixPhotos: true })).toContain('#mix')
    expect(needsVideoRebuild({ ...two, mixPhotos: true }, { media: 'video', videoSource: videoSourceKey(two) })).toBe(true)
  })
  it('reelSourceFromDoc: reelMixPhotos okunur, YouTube adresi videoFiles’a girmez', () => {
    const base = { status: 'published', title: 'Başlık', summary: 'Özet.', categoryId: 'gundem', coverImageUrl: 'https://cdn.example/a.jpg', sourceUrl: '' }
    const d = { ...base, reelMixPhotos: true, mediaItems: [{ type: 'video', url: URL }, { type: 'video', url: 'https://www.youtube.com/watch?v=abc' }, { type: 'video', url: 'https://storage.googleapis.com/b/w.mp4' }] }
    const s = reelSourceFromDoc(d)
    expect(s.mixPhotos).toBe(true)
    expect(s.videoFiles?.map((v) => v.url)).toEqual([URL, 'https://storage.googleapis.com/b/w.mp4'])
    expect(reelSourceFromDoc(base).mixPhotos).toBe(false)
  })
})

describe('DÜZELTME TURU (27 Ara 2026): video değişince eski reel kullanılmaz; ana video editörün sırasıdır', () => {
  const W = 'https://storage.googleapis.com/b/w.mp4'
  it('tek video başka videoyla değiştirilince video ile üretilmiş reel yeniden üretilir', () => {
    expect(needsVideoRebuild({ ...src, videoUrl: W }, { media: 'video', videoSource: videoSourceKey(src) })).toBe(true)
  })
  it('bütün videolar kaldırılınca video ile üretilmiş reel yeniden üretilir; fotoğraflı reel üretilmez', () => {
    const none = { videoUrl: null, mediaAllowed: true, videoTrim: null }
    expect(needsVideoRebuild(none, { media: 'video', videoSource: videoSourceKey(src) })).toBe(true)
    expect(needsVideoRebuild(none, { media: 'image', videoSource: '' })).toBe(false)
  })
  it('mediaItems sırası ana videoyu belirler: dış kaynaklı 1. video, NaHaber depolu 2. videonun önündedir', () => {
    const base = { status: 'published', title: 'Başlık', summary: 'Özet.', categoryId: 'gundem', coverImageUrl: 'https://cdn.example/a.jpg', sourceUrl: '' }
    const ext = 'https://cdn.kaynak.com/dis.mp4'
    const s = reelSourceFromDoc({ ...base, playbackUrl: 'https://cdn.kaynak.com/eski.m3u8', mediaItems: [{ type: 'video', url: ext }, { type: 'video', url: W }] })
    expect(s.videoUrl).toBe(ext)
    expect(s.videoOrigin).toBe('external')
    expect(s.videoFiles?.map((v) => v.url)).toEqual([ext, W])
  })
  it('tarayıcı kaydı (videoUrl + mediaItems ayrı videolar): iki video da kullanılır, eski davranış korunur', () => {
    const base = { status: 'published', title: 'Başlık', summary: 'Özet.', categoryId: 'gundem', coverImageUrl: 'https://cdn.example/a.jpg', sourceUrl: '' }
    const V1 = 'https://storage.googleapis.com/b/v1.mp4'
    const s = reelSourceFromDoc({ ...base, videoUrl: V1, mediaItems: [{ type: 'video', url: W }] })
    expect(s.videoUrl).toBe(V1)
    expect(s.videoFiles?.map((v) => v.url)).toEqual([V1, W])
  })
})
