import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ call: vi.fn() }))
vi.mock('@/lib/firebase/auth', () => ({ auth: { currentUser: null } }))
vi.mock('./reelsApi', () => ({ reelsCall: h.call, runReelJob: vi.fn() }))

import { POST_STYLE_THEME, postCardRequest, sendPostCards, unsupportedTargetRows } from './ManualShareFlow'
import { isSafelyRetryable } from '@/lib/social/shareResultText'
import { CARD_THEMES } from '@/lib/newsCards/newsCardDraw'

const sel = (p: Partial<Record<'facebook' | 'instagram' | 'threads' | 'youtube', string[]>>) => ({ facebook: [], instagram: [], threads: [], youtube: [], ...p })
const job = (status: string, result?: object) => ({ ok: true, data: { job: { jobId: 'j1', status, result: result ? { result } : null } } })
const names = new Map([['i1', 'İl']])

describe('toplu kart gönderiminin sonucu', () => {
  beforeEach(() => h.call.mockReset())
  const reply = (share: unknown) => h.call.mockImplementation(async (_m: string, _p: string, b?: { action?: string }) => (b?.action === 'render' ? { ok: true, data: { key: 'k' } } : share))

  it('iş başlatıldı yanıtı yayımlandı sayılmaz; platform reddederse başarısızdır', async () => {
    reply(job('done', { success: false, error: 'Platform reddetti', code: 'rejected' }))
    const r = await sendPostCards('n', 'klasik', '4:5', sel({ instagram: ['i1'] }), names)
    expect(r).toMatchObject({ ok: false, overall: 'failed' })
    expect(r.rows[0]).toMatchObject({ success: false, error: 'Platform reddetti', accountName: 'İl' })
  })
  it('sunucu hatası belirsizdir ve yeniden denenmez; kesin başarı yayımlandıdır', async () => {
    reply({ ok: false, error: 'HTTP 502', status: 502 })
    const r = await sendPostCards('n', 'klasik', '4:5', sel({ instagram: ['i1'] }), names)
    expect(r.overall).toBe('uncertain')
    expect(isSafelyRetryable(r.rows[0]!)).toBe(false)
    reply(job('done', { success: true, platformId: 'p1' }))
    expect((await sendPostCards('n', 'klasik', '4:5', sel({ facebook: ['f1'] }), names)).overall).toBe('published')
  })
  it('Threads hedefi sessizce atlanmaz: nedeniyle satır olur, ona istek gitmez', async () => {
    reply(job('done', { success: true }))
    const r = await sendPostCards('n', 'klasik', '4:5', sel({ instagram: ['i1'], threads: ['t1'] }), names)
    expect(r.overall).toBe('partial')
    expect(r.rows.find((x) => x.platform === 'threads')).toMatchObject({ success: false, code: 'format_unsupported' })
    expect(h.call.mock.calls.filter((c) => c[2]?.accountId === 't1')).toHaveLength(0)
    expect(isSafelyRetryable(r.rows.find((x) => x.platform === 'threads')!)).toBe(false)
    expect(unsupportedTargetRows({ mode: 'story', targets: sel({ threads: ['t1'] }) })).toHaveLength(1)
    expect(unsupportedTargetRows({ mode: 'post', targets: sel({ threads: ['t1'] }) })).toHaveLength(0)
  })
  it('beş stil sunucuya beş ayrı tema gönderir ve hepsi çizimde vardır', () => {
    const themes = Object.keys(POST_STYLE_THEME).map((s) => postCardRequest(s as keyof typeof POST_STYLE_THEME, '4:5').edits.theme)
    expect(new Set(themes).size).toBe(5)
    for (const t of themes) expect(CARD_THEMES).toHaveProperty(t)
  })
})
