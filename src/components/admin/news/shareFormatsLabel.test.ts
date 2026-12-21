import { describe, expect, it } from 'vitest'
import { sharedFormatsLabel } from './shareFormatsLabel'

describe('sharedFormatsLabel', () => {
  it('biçimleri sabit sırayla ve tekrarsız verir', () => {
    const e = (format: string) => ({ platform: 'instagram', format, account: null, at: null })
    expect(sharedFormatsLabel({ shared: [e('post'), e('reel'), e('post'), e('story')], videos: 0 })).toBe('Reels · Gönderi · Hikâye')
    expect(sharedFormatsLabel({ shared: [e('post')], videos: 0 })).toBe('Gönderi')
    expect(sharedFormatsLabel({ shared: [e('bilinmeyen')], videos: 0 })).toBe('')
  })
})
