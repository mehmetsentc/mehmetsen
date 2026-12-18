import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ rec: {} as Record<string, unknown>, legacy: null as string | null, saved: null as string | null, publish: vi.fn(), check: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/firebase/admin', () => ({
  getAdminFirestore: () => ({ collection: () => ({ doc: () => ({ get: async () => ({ exists: !!h.saved, data: () => ({ url: h.saved }) }) }) }) }),
}))
vi.mock('./publishLedger', () => ({ listOpenUncertain: vi.fn(), readLedgerById: async () => h.rec }))
vi.mock('./accountStore', () => ({ loadSocialAccount: async () => ({ state: 'ok', account: { status: 'active', displayName: 'X' } }) }))
vi.mock('./legacyLock', () => ({ legacyAccountId: async () => h.legacy }))
vi.mock('./targetedPublish', () => ({ preflightTargets: async () => ({ ok: true }) }))
vi.mock('./reconcileVideo', () => ({ checkVideoRecord: h.check }))
vi.mock('./audit', () => ({ writeSocialAudit: async () => undefined }))
vi.mock('../publishOneSocial', () => ({ publishOneSocial: h.publish }))

import { formatLabel, platformLabel } from '@/components/admin/social/uncertainLabels'
import { republishUncertainRecord } from './uncertainRecords'

const run = (platform: string, format: string) => {
  const accountId = `${platform}_1`
  h.rec = { newsId: 'n1', accountId, platform, format, status: 'publishing', leaseUntil: 1, attemptId: 'a1' }
  return republishUncertainRecord({ recordId: `n1__${accountId}__${format}`, attemptId: 'a1', actorUid: 'u', now: 10 })
}

describe('belirsiz Reels kaydı', () => {
  beforeEach(() => {
    h.legacy = null
    h.saved = 'https://x/v.mp4'
    h.check.mockReset().mockResolvedValue({ ok: true, state: 'unknown', code: 'not_found', permalink: null, message: 'm' })
    h.publish.mockReset().mockResolvedValue({ ok: true, skipped: false, reel: { instagram: { success: true, platformId: 'p1' } } })
  })

  it('hazır video, kaydın kendi hesabına gider', async () => {
    expect(await run('instagram', 'reel')).toMatchObject({ ok: true, result: { success: true, platformId: 'p1' } })
    expect(h.publish.mock.calls[0]![1]).toMatchObject({ mode: 'reel', targets: { instagram: 'instagram_1' }, reelTemplate: 'kayitli', ledgerForce: false, acknowledgeUncertainAttemptId: 'a1' })
  })
  it('ana hesabın Reels kaydında da hedef gönderilir; gönderide eski yol sürer', async () => {
    h.legacy = 'instagram_1'
    await run('instagram', 'reel')
    expect(h.publish.mock.calls[0]![1].targets).toEqual({ instagram: 'instagram_1' })
    await run('instagram', 'post')
    expect(h.publish.mock.calls[1]![1].targets).toBeUndefined()
    expect(h.publish.mock.calls[1]![1].reelTemplate).toBeUndefined()
  })
  it('kayıtlı video yoksa olağan üretim yolu kullanılır', async () => {
    h.saved = null
    await run('instagram', 'reel')
    expect(h.publish.mock.calls[0]![1].reelTemplate).toBeUndefined()
  })
  it('gönderimden önce platform okunur: yayınlanmış, işlenen ya da okunamayan video gönderilmez', async () => {
    for (const c of [{ state: 'published', code: null }, { state: 'unknown', code: 'published_id_unknown' }, { state: 'unknown', code: 'too_early' }, { state: 'unknown', code: 'read_failed' }]) {
      h.check.mockResolvedValueOnce({ ok: true, permalink: null, message: 'm', ...c })
      expect(await run('instagram', 'reel')).toMatchObject({ ok: false, status: 409 })
    }
    h.check.mockResolvedValueOnce({ ok: false, status: 409, code: 'stale_record', message: 'm' })
    expect(await run('instagram', 'reel')).toMatchObject({ ok: false, code: 'stale_record' })
    expect(h.publish).not.toHaveBeenCalled()
  })
  it('yayınlanmadığı kanıtlanan video gönderilir', async () => {
    h.check.mockResolvedValueOnce({ ok: true, state: 'not_published', code: 'not_sent', permalink: null, message: 'm' })
    expect(await run('instagram', 'reel')).toMatchObject({ ok: true })
    expect(h.publish).toHaveBeenCalledTimes(1)
  })
  it('TikTok buradan gönderilmez', async () => {
    expect(await run('tiktok', 'reel')).toMatchObject({ ok: false, status: 409 })
    expect(h.publish).not.toHaveBeenCalled()
  })
})

describe('ekran metinleri', () => {
  it('bütün türlerin adı var; bilinmeyen tür ekranı çökertmez', () => {
    expect(['post', 'story', 'reel', 'video_story'].map(formatLabel)).toEqual(['Gönderi', 'Hikâye', 'Reels', 'Video hikâye'])
    expect(platformLabel('youtube')).toBe('YouTube')
    expect(formatLabel('yeni')).toBe('yeni')
  })
})

describe('kayıt kimliği okuma (gerçek işlev)', () => {
  it('listelenen her türün kaydı bulunur; bozuk kimlik sorgulanmaz', async () => {
    const { readLedgerById } = await vi.importActual<typeof import('./publishLedger')>('./publishLedger')
    h.saved = 'var'
    for (const f of ['post', 'story', 'reel', 'video_story']) {
      expect(await readLedgerById(`n1__instagram_17841__${f}`), f).not.toBeNull()
    }
    expect(await readLedgerById('n1__instagram_17841__baska')).toBeNull()
    expect(await readLedgerById('n1/x__instagram_17841__reel')).toBeNull()
  })
})
