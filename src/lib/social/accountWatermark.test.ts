import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const getMetadata = vi.fn()
const save = vi.fn(async () => undefined)
const del = vi.fn(async () => undefined)
const stampImage = vi.fn(async () => Buffer.from('damgali'))
vi.mock('@/lib/firebase/admin', async () => {
  const { promises: fs } = await import('node:fs')
  const file = () => ({ getMetadata, save, delete: del, makePublic: async () => undefined, download: async (o: { destination: string }) => fs.writeFile(o.destination, 'x') })
  return { getAdminStorage: () => ({ bucket: (n?: string) => ({ name: n ?? 'kova', file, upload: vi.fn() }) }), getAdminFirestore: vi.fn() }
})
vi.mock('./accountMarkImage', () => ({ stampImage }))
vi.mock('./accounts/accountStore', () => ({ getSocialAccount: async (id: string) => ({ displayName: id === 'a1' ? 'Çanakkale Haber' : '12345', username: null }) }))
vi.mock('./accounts/legacyLock', () => ({ legacyAccountId: async () => 'a1' }))

import { withAccountMark } from './accountWatermark'
import { accountMarkLabel, accountMarkMeta, markVideoArgs, parseStorageUrl } from './accountMarkRules'

const IMG = 'https://storage.googleapis.com/kova/social-images/a.jpg'
const ok = vi.fn(async (i: { imageUrl?: string }) => ({ success: true, platformId: i.imageUrl }))

beforeEach(() => { vi.stubEnv('PUBLIC_SITE_OPEN', '0'); vi.clearAllMocks() })
afterEach(() => vi.unstubAllEnvs())

describe('hesap filigranı kuralları', () => {
  it('hesabın adı, yoksa kullanıcı adı; yalnız rakamsa yazılmaz', () => {
    expect(accountMarkLabel({ displayName: ' Çanakkale  Haber ', username: 'x' })).toBe('Çanakkale Haber')
    expect(accountMarkLabel({ displayName: '178414', username: '@canakkale' })).toBe('@canakkale')
    expect(accountMarkLabel({ displayName: '178414', username: null })).toBeNull()
  })
  it('site açıkken ve çok uzun videoda damga istenmez', () => {
    expect(accountMarkMeta('dikey', 60)).toEqual({ accountmark: 'dikey' })
    expect(accountMarkMeta('dikey', 301)).toEqual({})
    vi.stubEnv('PUBLIC_SITE_OPEN', '1')
    expect(accountMarkMeta('dikey', 60)).toEqual({})
  })
  it('iki depo adresi okunur, başka adres okunmaz', () => {
    expect(parseStorageUrl('https://storage.googleapis.com/b/x/y.mp4?v=1')).toEqual({ bucket: 'b', path: 'x/y.mp4' })
    expect(parseStorageUrl('https://firebasestorage.googleapis.com/v0/b/b/o/x%2Fy.jpg?alt=media&token=t')).toEqual({ bucket: 'b', path: 'x/y.jpg' })
    expect(parseStorageUrl('https://example.com/a.mp4')).toBeNull()
  })
  it('ses yeniden sıkıştırılmaz', () => {
    expect(markVideoArgs({ input: 'i', png: 'p', out: 'o', x: 1, y: 2 }).join(' ')).toContain('-c:a copy')
  })
})

describe('withAccountMark', () => {
  it('işaretli görsele hesabın adı basılır; yayından sonra kopya silinir', async () => {
    getMetadata.mockResolvedValue([{ generation: '1', contentType: 'image/jpeg', metadata: { accountmark: 'gonderi' } }])
    const r = await withAccountMark({ imageUrl: IMG, imageUrls: [IMG] }, { accountId: 'a1', platform: 'instagram' }, ok)
    expect(stampImage).toHaveBeenCalledTimes(1)
    expect(stampImage).toHaveBeenCalledWith(expect.anything(), 'gonderi', 'Çanakkale Haber')
    expect(r.platformId).toContain('/account-mark/')
    expect(del).toHaveBeenCalledTimes(1)
  })
  it('işaretsiz dosyaya (eski video, müşteri dosyası) dokunulmaz', async () => {
    getMetadata.mockResolvedValue([{ generation: '1', contentType: 'image/jpeg', metadata: {} }])
    expect((await withAccountMark({ imageUrl: IMG }, { accountId: 'a1', platform: 'instagram' }, ok)).platformId).toBe(IMG)
    expect(stampImage).not.toHaveBeenCalled()
  })
  it('ad basılamazsa platforma gönderilmez', async () => {
    getMetadata.mockRejectedValue(new Error('depo'))
    const r = await withAccountMark({ imageUrl: IMG }, { accountId: 'a1', platform: 'instagram' }, ok)
    expect(r).toMatchObject({ success: false, code: 'account_mark_failed' })
    expect(ok).not.toHaveBeenCalled()
  })
})
