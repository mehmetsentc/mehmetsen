import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ target: vi.fn(), igStory: vi.fn(), fbStory: vi.fn(), ig: vi.fn(), fb: vi.fn(), urls: ['https://x/1.jpg'], meta: null as null | { aspect: string }, unresolved: false }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/social/accounts/targetedPublish', () => ({ publishToTarget: h.target }))
vi.mock('@/lib/social/instagram', () => ({ publishToInstagram: h.ig, publishInstagramStory: h.igStory }))
vi.mock('@/lib/social/facebook', () => ({ publishToFacebook: h.fb, publishFacebookStory: h.fbStory }))
vi.mock('@/lib/social/reelPublish', () => ({ buildReelCaption: () => 'haberden', reelSeoHashtags: () => [] }))
vi.mock('@/lib/social/articleUrl', () => ({ buildPublicArticleUrl: () => 'https://n/h' }))
vi.mock('@/lib/social/utm', () => ({ withSocialUtm: (u: string, p: { format: string }) => `${u}?f=${p.format}` }))
vi.mock('./newsCardStore', () => ({ loadNewsForCards: async () => ({ doc: {}, input: { title: 'T' }, status: 'published' }), storedCardSet: async () => ({ urls: h.urls, meta: h.meta }) }))
vi.mock('@/lib/social/accounts/cardLedger', () => ({ unresolvedCardShare: async () => h.unresolved }))

import { applyCardEdits, buildCardContent, coverRect, parseFocus } from './newsCardModel'
import { publishStoredCards } from './newsCardShare'
import { CARD_THEME_CHOICES, editedCaption } from './newsCardText'

describe('kadraj', () => {
  it('varsayılan kadraj yazılmaz; sınır dışı değer kırpılır', () => {
    expect(parseFocus({ x: 0.5, y: 0.5, zoom: 1 })).toBeNull()
    expect(parseFocus({ x: -3, y: 9, zoom: 99 })).toEqual({ x: 0, y: 1, zoom: 3 })
    expect(parseFocus({ x: 'a', zoom: Number.NaN })).toBeNull()
    const base = buildCardContent('manset', { title: 'Kar' })
    expect(JSON.stringify(applyCardEdits(base, { focus: { x: 0.5, y: 0.5, zoom: 1 } }))).toBe(JSON.stringify(base))
  })
  it('verilmezse eskisi gibi ortadan kırpar; uçlarda görselin dışına taşmaz', () => {
    expect(coverRect(1600, 900, 1080, 1350)).toEqual({ sx: 440, sy: 0, sw: 720, sh: 900 })
    for (const f of [{ x: 0, y: 0, zoom: 2 }, { x: 1, y: 1, zoom: 3 }]) {
      const r = coverRect(1600, 900, 1080, 1350, f)
      expect(r.sx).toBeGreaterThanOrEqual(0)
      expect(r.sx + r.sw).toBeLessThanOrEqual(1600.001)
      expect(r.sy + r.sh).toBeLessThanOrEqual(900.001)
    }
  })
  it('renk seçenekleri çizimde tanımlı temalardır', () => {
    const src = readFileSync('src/lib/newsCards/newsCardDraw.ts', 'utf8')
    for (const t of CARD_THEME_CHOICES) expect(src).toMatch(new RegExp(`${t.id.includes('-') ? `'${t.id}'` : t.id}:\\s+\\{[^\\n]*accent: '${t.color}'`))
  })
})

describe('açıklama', () => {
  it('boşsa haberden hazırlanan kullanılır; bağlantı hesabın ölçüm bağlantısı olur', () => {
    expect(editedCaption('  ', 'https://n/h', 'https://n/h?f=post')).toBeNull()
    expect(editedCaption(undefined, null, null)).toBeNull()
    expect(editedCaption('Oku: https://n/h', 'https://n/h', 'https://n/h?f=post')).toBe('Oku: https://n/h?f=post')
    expect(editedCaption('a'.repeat(3000), null, null)).toHaveLength(2200)
  })
})

describe('hazır kartın gönderimi', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    h.urls = ['https://x/1.jpg']
    h.meta = null
    h.unresolved = false
    h.target.mockImplementation(async (i: { publish: (t: unknown) => unknown }) => (await i.publish({}), { success: true }))
  })
  const base = { newsId: 'n1', key: 'k', platform: 'instagram' as const, accountId: 'instagram_1', actorUid: 'u', trigger: 'scheduled' }
  it('varsayılan post olarak ve haberden açıklamayla gider', async () => {
    await publishStoredCards(base)
    expect(h.target.mock.calls[0]![0]).toMatchObject({ format: 'post', mode: 'post' })
    expect(h.ig.mock.calls[0]![0]).toMatchObject({ exactCaption: 'haberden' })
    expect(h.igStory).not.toHaveBeenCalled()
  })
  it('hikâye yalnız hikâye ucuna gider; kaydırmalı reddedilir', async () => {
    await publishStoredCards({ ...base, format: 'story' })
    await publishStoredCards({ ...base, format: 'story', platform: 'facebook' })
    expect(h.target.mock.calls[0]![0]).toMatchObject({ format: 'story', mode: 'story' })
    expect([h.igStory, h.fbStory, h.ig, h.fb].map((f) => f.mock.calls.length)).toEqual([1, 1, 0, 0])
    h.urls = ['a', 'b']
    expect(await publishStoredCards({ ...base, format: 'story' })).toMatchObject({ success: false, code: 'no_carousel' })
  })
  it('oranı biçime uymayan kart ve sonucu belirsiz önceki gönderim platforma gitmez', async () => {
    h.meta = { aspect: '4:5' }
    expect(await publishStoredCards({ ...base, format: 'story' })).toMatchObject({ success: false, code: 'format_mismatch' })
    h.meta = { aspect: '9:16' }
    expect(await publishStoredCards(base)).toMatchObject({ success: false, code: 'format_mismatch' })
    h.unresolved = true
    expect(await publishStoredCards({ ...base, format: 'story' })).toMatchObject({ success: false, code: 'uncertain_previous_attempt' })
    expect(h.target).not.toHaveBeenCalled()
  })
  it('editörün açıklaması aynen gider', async () => {
    await publishStoredCards({ ...base, caption: 'Benim metnim https://n/h' })
    expect(h.ig.mock.calls[0]![0]).toMatchObject({ exactCaption: 'Benim metnim https://n/h?f=post' })
  })
})
