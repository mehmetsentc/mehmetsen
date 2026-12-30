import { describe, expect, it } from 'vitest'
import { CARD_KINDS, CARDS, cardKindOf, CLOSE_MARGIN_MS, closeReason, EMPTY_CARD, MAX_LIFE_MS, planOffer, rankOffers, setupFor, spentUsd, type PlannedOffer, type CardState, type Offer } from './cardRules'
import { AI_JOB_TYPES, parseJobRequest } from './model'

const MIN = 60_000
const NOW = 1_800_000_000_000
const offer = (o: Partial<Offer> = {}): Offer => ({ id: 7, gpuName: 'RTX 3090', gpuRamMb: 24576, cpuRamMb: 64000, numGpus: 1, usdPerHr: 0.25, downUsdPerGb: 0.003, upUsdPerGb: 0.003, downMbps: 900, reliability: 0.995, verified: true, datacenter: false, rentable: true, cuda: 13, diskGb: 200, durationSec: 30 * 86400, place: 'Belgium, BE', ...o })
const card = (o: Partial<CardState> = {}): CardState => ({ ...EMPTY_CARD, status: 'hazir', startedAt: NOW - 30 * MIN, readyAt: NOW - 20 * MIN, lastSeenAt: NOW, lastActivityAt: NOW - MIN, endsAt: NOW + 60 * MIN, usdPerHr: 0.3, trafficUsd: 0.1, maxUsd: 1, ...o })
const idle = { waiting: 0, runningSince: null }

describe('kart türleri', () => {
  it('her üretim türünün kendi kartı vardır; güçlü kart yalnız videoda', () => {
    expect([cardKindOf('tts'), cardKindOf('image'), cardKindOf('muzik'), cardKindOf('video')]).toEqual(['ses', 'gorsel', 'muzik', 'video'])
    expect(cardKindOf('muzik', { musicKind: 'efekt' })).toBeNull()
    expect(AI_JOB_TYPES.filter((t) => cardKindOf(t)).sort()).toEqual(['image', 'muzik', 'tts', 'video'])
    expect(CARD_KINDS.filter((k) => CARDS[k].tier === 'Güçlü kart')).toEqual(['video'])
    expect(CARD_KINDS.filter((k) => CARDS[k].gpus.includes('RTX 5090'))).toEqual(['video'])
    expect(new Set(CARD_KINDS.map((k) => CARDS[k].model)).size).toBe(4)
  })
  it('iş isteği kart ile ücretli servisi birlikte kabul etmez', () => {
    const b = { type: 'image', text: 'bir liman', place: 'kart' }
    expect(parseJobRequest(b)).toMatchObject({ ok: true, input: { place: 'kart' } })
    expect(parseJobRequest({ ...b, paid: { provider: 'openai', model: 'm', maxUsd: 1 } }).ok).toBe(false)
    expect(parseJobRequest({ type: 'image', text: 'bir liman' })).not.toHaveProperty('input.place')
  })
})

describe('ilan ve harcama sınırı', () => {
  it('açık kalma süresi, indirme payı düşülmüş tutarı hiçbir ilanda aşmaz', () => {
    for (const usd of [0.5, 1, 2, 5, 10]) for (const usdPerHr of [0.1, 0.25, 0.6]) for (const downUsdPerGb of [0, 0.004, 0.02]) {
      const p = planOffer('gorsel', offer({ usdPerHr, downUsdPerGb }), usd)
      if (!p) continue
      expect(((p.lifeMs + CLOSE_MARGIN_MS) / 3_600_000) * usdPerHr + p.trafficUsd).toBeLessThanOrEqual(usd + 1e-9)
      expect(p.lifeMs).toBeLessThanOrEqual(MAX_LIFE_MS)
    }
  })
  it('uygun olmayan ya da fiyatı bilinmeyen ilan elenir', () => {
    expect(planOffer('gorsel', offer(), 1)).toMatchObject({ offerId: 7, gpuRamGb: 24 })
    const bad: Array<Partial<Offer>> = [{ usdPerHr: NaN }, { usdPerHr: 0 }, { usdPerHr: 0.9 }, { downUsdPerGb: NaN }, { downMbps: NaN }, { downMbps: 0 }, { downUsdPerGb: 0.05 }, { verified: false }, { rentable: false }, { numGpus: 2 }, { gpuName: 'RTX 5090' }, { gpuRamMb: 16000 }, { cpuRamMb: 16000 }, { reliability: 0.9 }, { cuda: 12.4 }, { diskGb: 20 }, { durationSec: 1200 }]
    for (const o of bad) expect(planOffer('gorsel', offer(o), 1), JSON.stringify(o)).toBeNull()
    expect(planOffer('gorsel', offer(), 0.1)).toBeNull()
    expect(planOffer('ses', offer(), 1)).toBeNull()
    expect(planOffer('ses', offer({ datacenter: true }), 1)).not.toBeNull()
  })
  it('hazırlık tahmini gerçek kiralamalarla uyuşur; hız arttıkça kısalır', () => {
    // Gerçek: video 740 Mbps yaklaşık 23 dk, ses 716 Mbps 9 dakikadan kısa (üretim dahil)
    expect(setupFor('video', 740) / MIN).toBeGreaterThanOrEqual(18)
    expect(setupFor('video', 740) / MIN).toBeLessThanOrEqual(25)
    expect(setupFor('ses', 716) / MIN).toBeLessThanOrEqual(11)
    expect(setupFor('video', 3000)).toBeLessThan(setupFor('video', 740))
    expect(setupFor('video', 50_000)).toBe(setupFor('video', 10_000))
  })
  it('indirmesi süreye sığmayan yavaş kart elenir', () => {
    const o = { gpuName: 'RTX 4090', usdPerHr: 0.45 }
    expect(planOffer('video', offer({ ...o, downMbps: 300 }), 0.5)).toBeNull()
    expect(planOffer('video', offer({ ...o, downMbps: 2000 }), 0.5)).not.toBeNull()
  })
  it('hızlı hazırlanan önce, aynı dilimde ucuz önce; en ucuz kart listede kalır', () => {
    const p = (offerId: number, min: number, usdPerHr: number) => ({ offerId, setupMs: min * MIN, usdPerHr, trafficUsd: 0 }) as PlannedOffer
    const ids = (l: PlannedOffer[]) => rankOffers(l).map((o) => o.offerId)
    expect(ids([p(1, 22, 0.3), p(2, 9, 0.5), p(3, 7, 0.6)])).toEqual([2, 3, 1])
    expect(ids([p(1, 30, 0.1), p(2, 8, 0.5), p(3, 8, 0.51), p(4, 8, 0.52), p(5, 8, 0.53), p(6, 8, 0.54)])).toEqual([2, 3, 4, 5, 1])
    expect(ids([])).toEqual([])
  })
  it('harcanan tutar süre ve indirme ile hesaplanır', () => expect(spentUsd({ startedAt: NOW - 60 * MIN, usdPerHr: 0.3, trafficUsd: 0.1 }, NOW)).toBe(0.4))
})

describe('kapanma kararı', () => {
  it('sınır dolunca iş sürse de kapanır', () => expect(closeReason('video', card({ endsAt: NOW }), NOW, { waiting: 3, runningSince: NOW - MIN })).toContain('Harcama sınırı'))
  it('boşta kalma süresi seçime göredir; iş varken işlemez', () => {
    for (const m of [5, 10, 15, 30] as const) {
      const at = (min: number) => closeReason('ses', card({ idleMinutes: m, startedAt: NOW - 90 * MIN, readyAt: NOW - 80 * MIN, lastActivityAt: NOW - min * MIN }), NOW, idle)
      expect(at(m - 0.5)).toBeNull()
      expect(at(m + 0.5)).toContain(`${m} dakika boşta`)
    }
    const old = card({ lastActivityAt: NOW - 40 * MIN })
    expect(closeReason('ses', old, NOW, { waiting: 1, runningSince: null })).toBeNull()
    expect(closeReason('ses', old, NOW, { waiting: 0, runningSince: NOW - 5 * MIN })).toBeNull()
  })
  it('hazır olduktan sonra iş gelmezse de kapanır', () => expect(closeReason('ses', card({ readyAt: NOW - 11 * MIN, lastActivityAt: null }), NOW, idle)).toContain('boşta'))
  it('«işler bitince kapat» ilk işten sonra ve sıra boşken çalışır', () => {
    expect(closeReason('gorsel', card({ closeAfterJob: true }), NOW, idle)).toBeNull()
    expect(closeReason('gorsel', card({ closeAfterJob: true, jobsDone: 1 }), NOW, { waiting: 1, runningSince: null })).toBeNull()
    expect(closeReason('gorsel', card({ closeAfterJob: true, jobsDone: 1 }), NOW, idle)).toBe('İş bitti')
  })
  it('açılmayan, susan ve takılan kart kapanır', () => {
    const boot = (o: Partial<CardState>) => closeReason('video', card({ status: 'aciliyor', readyAt: null, ...o }), NOW, idle)
    expect(boot({ startedAt: NOW - 21 * MIN, lastSeenAt: null })).toBe('Kart açılmadı')
    // 30 Ara 2026 ilk gerçek deneme: kart çalışıyordu, siteye hiç ulaşamadı.
    expect(boot({ startedAt: NOW - 8 * MIN, runningAt: NOW - 5 * MIN, lastSeenAt: null })).toBe('Kart siteye bağlanamadı; başka bir kart seçin')
    expect(boot({ startedAt: NOW - 8 * MIN, runningAt: NOW - 3 * MIN, lastSeenAt: null })).toBeNull()
    expect(boot({ startedAt: NOW - 12 * MIN, runningAt: NOW - 9 * MIN, lastSeenAt: NOW - MIN })).toBeNull()
    expect(boot({ startedAt: NOW - 10 * MIN, lastSeenAt: null })).toBeNull()
    expect(boot({ startedAt: NOW - 36 * MIN })).toContain('hazırlanamadı')
    expect(boot({ lastSeenAt: NOW - 6 * MIN })).toContain('yanıt')
    expect(closeReason('video', card({ lastSeenAt: NOW - 6 * MIN }), NOW, { waiting: 1, runningSince: null })).toContain('yanıt')
    expect(closeReason('video', card(), NOW, { waiting: 0, runningSince: NOW - 26 * MIN })).toBe('İş takıldı')
  })
  it('kalan süre yetmeyince bekleyen iş kartı açık tutmaz', () => expect(closeReason('video', card({ endsAt: NOW + 5 * MIN }), NOW, { waiting: 2, runningSince: null })).toContain('yetmiyor'))
  it('kapalı kartta karar yoktur', () => expect(closeReason('ses', { ...EMPTY_CARD }, NOW, idle)).toBeNull())
})
