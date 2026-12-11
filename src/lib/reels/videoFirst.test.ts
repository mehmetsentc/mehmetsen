import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: vi.fn(), getAdminStorage: vi.fn() }))
vi.mock('./renderReel', () => ({ renderReel: vi.fn() }))
import { needsVideoRebuild, videoSourceKey } from './reelService'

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
