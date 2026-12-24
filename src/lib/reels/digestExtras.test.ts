import { beforeEach, describe, expect, it, vi } from 'vitest'

const saved: Array<{ path: string; type: string }> = []
const tracks = [
  { id: 'mu0123456789abcdef', name: 'Depo müziği', url: 'https://x.invalid/a.m4a', active: true, updatedAt: 1, volume: 1, categories: ['spor'] },
  { id: 'mufedcba9876543210', name: 'Kapalı müzik', url: 'https://x.invalid/b.m4a', active: false, updatedAt: 1, volume: 1, categories: ['spor'] },
]
const libraryMusicFor = vi.fn()
vi.mock('server-only', () => ({}))
vi.mock('./musicLibrary', () => ({ listTracks: async () => tracks, libraryMusicFor }))
vi.mock('@/lib/firebase/admin', () => ({
  getAdminStorage: () => ({ bucket: () => ({ file: (path: string) => ({ save: async (_: Buffer, o: { metadata: { contentType: string } }) => void saved.push({ path, type: o.metadata.contentType }), makePublic: async () => undefined }) }) }),
}))

import { digestCoverVariant, digestLibraryMusic, saveDigestCover } from './digestExtras'

beforeEach(() => {
  saved.length = 0
  libraryMusicFor.mockReset()
  libraryMusicFor.mockResolvedValue({ file: '/tmp/m.m4a', volume: 0.9, track: tracks[0] })
})

describe('bülten ve skor: müzik deposu', () => {
  it('hazır müzik seçilince depoya gidilmez', async () => {
    for (const m of ['modern', 'none', 'auto', null, undefined]) expect(await digestLibraryMusic(m, 'spor', 's')).toBeNull()
    expect(libraryMusicFor).not.toHaveBeenCalled()
  })
  it('depodan seçilen müzik aynen kullanılır', async () => {
    expect(await digestLibraryMusic(tracks[0]!.id, 'spor', 's')).toEqual({ file: '/tmp/m.m4a', volume: 0.9 })
    expect(libraryMusicFor).toHaveBeenCalledWith('spor', 's', tracks[0]!.id)
  })
  it('kapalı ya da silinmiş müzik sessizce değiştirilmez, üretim durur', async () => {
    await expect(digestLibraryMusic(tracks[1]!.id, 'spor', 's')).rejects.toMatchObject({ name: 'MusicChoiceError' })
    await expect(digestLibraryMusic('muaaaaaaaaaaaaaaaa', 'spor', 's')).rejects.toMatchObject({ name: 'MusicChoiceError' })
    expect(libraryMusicFor).not.toHaveBeenCalled()
  })
  it('indirilemeyen müzikte de durur', async () => {
    libraryMusicFor.mockResolvedValue(null)
    await expect(digestLibraryMusic(tracks[0]!.id, 'spor', 's')).rejects.toMatchObject({ name: 'MusicChoiceError' })
  })
})

describe('bülten ve skor: kapak', () => {
  it('bilinmeyen değer Manşet, «yok» kapaksız', () => {
    expect(digestCoverVariant(undefined)).toBe('manset')
    expect(digestCoverVariant('panel')).toBe('panel')
    expect(digestCoverVariant('yok')).toBeNull()
  })
  it('gerçek kapağı çizer ve videonun yanına yazar', async () => {
    const url = await saveDigestCover('abc123', { headline: 'Haftanın Skorları', category: 'Süper Lig', variant: 'manset', style: 'spor' })
    expect(url).toMatch(/videos\/reels\/digest_abc123\.jpg$/)
    expect(saved).toEqual([{ path: 'videos/reels/digest_abc123.jpg', type: 'image/jpeg' }])
  }, 60_000)
  it('kapaksız seçimde, imzasız ve özel imzalı videoda NaHaber logolu kapak üretilmez', async () => {
    const o = { headline: 'Bülten', category: 'Bugün' }
    expect(await saveDigestCover('a1', { ...o, variant: null })).toBeNull()
    expect(await saveDigestCover('a1', { ...o, variant: 'manset', signature: { mode: 'none' } })).toBeNull()
    expect(await saveDigestCover('a1', { ...o, variant: 'manset', signature: { mode: 'custom', name: 'X' } })).toBeNull()
    expect(saved).toHaveLength(0)
  })
})
