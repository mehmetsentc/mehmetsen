/**
 * KİRALIK EKRAN KARTI (Vast.ai): kart türleri, fiyat hesabı ve kapanma kararı. Saf modül; istemci ve sunucu birlikte kullanır.
 * Her üretim türünün kendi kartı ve kendi modeli vardır: güçlü (pahalı) kart yalnız video için açılır.
 */
import type { AiJobInput, AiJobType } from './model'

export const CARD_KINDS = ['ses', 'gorsel', 'muzik', 'video'] as const
export type CardKind = (typeof CARD_KINDS)[number]
export const isCardKind = (v: unknown): v is CardKind => typeof v === 'string' && (CARD_KINDS as readonly string[]).includes(v)

const MIN = 60_000
export type CardSpec = {
  name: string
  model: string
  tier: 'Hafif kart' | 'Güçlü kart'
  /** Vast.ai'deki kart adları */
  gpus: string[]
  minGpuRamMb: number
  minCpuRamMb: number
  diskGb: number
  /** Açılışta inen sistem, paket ve model; trafik ücreti bundan hesaplanır (tahmin, yukarı yuvarlı) */
  downloadGb: number
  /** Bu saatlik ücretin üstündeki ilan hiç gösterilmez */
  maxUsdPerHr: number
  /** Kişisel ses kaydı taşıyan kart yalnız veri merkezinden kiralanır */
  datacenter: boolean
  /** Tahmini hazırlanma süresi */
  setupMs: number
  /** Kartın kalan süresi bundan azsa yeni iş başlatılmaz */
  jobMs: number
}
const LIGHT = ['RTX 3090', 'RTX 3090 Ti', 'RTX A5000', 'RTX 4090']
export const CARDS: Record<CardKind, CardSpec> = {
  ses: { name: 'Ses kartı', model: 'Trendyol-TTS', tier: 'Hafif kart', gpus: LIGHT, minGpuRamMb: 23_000, minCpuRamMb: 24_000, diskGb: 40, downloadGb: 15, maxUsdPerHr: 0.6, datacenter: true, setupMs: 10 * MIN, jobMs: 3 * MIN },
  gorsel: { name: 'Görsel kartı', model: 'FLUX.2 klein 4B', tier: 'Hafif kart', gpus: LIGHT, minGpuRamMb: 23_000, minCpuRamMb: 32_000, diskGb: 50, downloadGb: 24, maxUsdPerHr: 0.6, datacenter: false, setupMs: 12 * MIN, jobMs: 3 * MIN },
  muzik: { name: 'Müzik kartı', model: 'ACE-Step 1.5', tier: 'Hafif kart', gpus: LIGHT, minGpuRamMb: 23_000, minCpuRamMb: 32_000, diskGb: 50, downloadGb: 20, maxUsdPerHr: 0.6, datacenter: false, setupMs: 12 * MIN, jobMs: 5 * MIN },
  video: { name: 'Video kartı', model: 'Wan 2.2 5B', tier: 'Güçlü kart', gpus: ['RTX 5090', 'RTX 4090'], minGpuRamMb: 23_000, minCpuRamMb: 48_000, diskGb: 80, downloadGb: 42, maxUsdPerHr: 1.2, datacenter: false, setupMs: 18 * MIN, jobMs: 12 * MIN },
}

/** İşin gideceği kart; kartta üretilemeyen araçta null. */
export function cardKindOf(type: AiJobType, input: Pick<AiJobInput, 'musicKind'> = {}): CardKind | null {
  if (type === 'tts') return 'ses'
  if (type === 'image') return 'gorsel'
  if (type === 'video') return 'video'
  return type === 'muzik' && input.musicKind !== 'efekt' ? 'muzik' : null
}

export const IDLE_CHOICES = [5, 10, 15, 30] as const
export type IdleMinutes = (typeof IDLE_CHOICES)[number]
export const isIdleMinutes = (v: unknown): v is IdleMinutes => (IDLE_CHOICES as readonly unknown[]).includes(v)
/** Bir kart için onaylanabilecek en yüksek tutar */
export const CARD_USD = { min: 0.1, max: 10 }
export const MAX_LIFE_MS = 6 * 60 * MIN
/** Bekçi 5 dakikada bir çalışır; süre, gecikse de onaylanan tutar aşılmasın diye bu kadar erken biter. */
export const CLOSE_MARGIN_MS = 6 * MIN
/** Yanıtı belirsiz kiralama bu süre boyunca etiketinden aranır. */
export const RENT_LOOKUP_MS = 10 * MIN
const BOOT_MS = 35 * MIN
const FIRST_SIGNAL_MS = 20 * MIN
/** Kart Vast.ai'de çalışıyor görünüp siteye bu sürede ulaşamazsa ağı bozuktur; boşuna para yazmasın. */
const NO_NETWORK_MS = 4 * MIN
const SIGNAL_MS = 5 * MIN
const JOB_STUCK_MS = 25 * MIN
const HOUR = 60 * MIN

export type CardStatus = 'kapali' | 'kiralaniyor' | 'aciliyor' | 'hazir' | 'kapaniyor'
export type CardState = {
  status: CardStatus
  rentalId: string | null
  label: string | null
  instanceId: number | null
  tokenHash: string | null
  gpuName: string | null
  usdPerHr: number
  trafficUsd: number
  /** Kullanıcının onayladığı en yüksek tutar */
  maxUsd: number
  startedAt: number
  /** Bu anda kart, iş sürse de silinir */
  endsAt: number
  /** Vast.ai kartı ilk kez «çalışıyor» gösterdiğinde */
  runningAt?: number | null
  readyAt: number | null
  lastSeenAt: number | null
  lastActivityAt: number | null
  idleMinutes: IdleMinutes
  closeAfterJob: boolean
  jobsDone: number
  /** Kartın bildirdiği hazırlık adımı */
  stage: string | null
  closeReason: string | null
  closeTries: number
  error: string | null
  eventId: string | null
  rentedBy: string | null
  /** Kapanmış son kart */
  last: { reason: string; usd: number; at: number } | null
}
export const EMPTY_CARD: CardState = {
  status: 'kapali', rentalId: null, label: null, instanceId: null, tokenHash: null, gpuName: null, usdPerHr: 0, trafficUsd: 0, maxUsd: 0, startedAt: 0, endsAt: 0, runningAt: null, readyAt: null, lastSeenAt: null, lastActivityAt: null,
  idleMinutes: 10, closeAfterJob: false, jobsDone: 0, stage: null, closeReason: null, closeTries: 0, error: null, eventId: null, rentedBy: null, last: null,
}
/** İş kabul eder mi? */
export const isCardOn = (s: Pick<CardState, 'status'>) => s.status === 'kiralaniyor' || s.status === 'aciliyor' || s.status === 'hazir'

export type Offer = {
  id: number; gpuName: string; gpuRamMb: number; cpuRamMb: number; numGpus: number; usdPerHr: number; downUsdPerGb: number; upUsdPerGb: number; downMbps: number
  reliability: number; verified: boolean; datacenter: boolean; rentable: boolean; cuda: number; diskGb: number; durationSec: number; place: string
}
export type PlannedOffer = { offerId: number; gpuName: string; gpuRamGb: number; usdPerHr: number; trafficUsd: number; downMbps: number; reliability: number; place: string; lifeMs: number; /** Bu kartın tahmini hazırlanma süresi */ setupMs: number }

/** İndirme dışındaki hazırlık: kartın açılması ve modelin belleğe alınması */
const SETUP_BASE_MS = 4 * MIN
/** İlandaki hızın gerçekte görülen payı ve üst sınırı (30-31 Ara 2026'daki dört gerçek kiralamadan; kaba tahmin) */
const REAL_SPEED = 0.45
const MAX_REAL_MBPS = 2_000
/** Kart kaç dakikada hazır olur? Tam dakikaya yukarı yuvarlanır. */
export const setupFor = (kind: CardKind, downMbps: number) =>
  Math.ceil((SETUP_BASE_MS + ((CARDS[kind].downloadGb * 8_000) / Math.min(downMbps * REAL_SPEED, MAX_REAL_MBPS)) * 1_000) / MIN) * MIN

/** İlan bu iş için uygun mu ve tutar kaç dakikaya yetiyor? Uygun değilse null. Bilinmeyen fiyat uygun sayılmaz. */
export function planOffer(kind: CardKind, o: Offer, maxUsd: number): PlannedOffer | null {
  const c = CARDS[kind]
  const numbers = [o.id, o.usdPerHr, o.downUsdPerGb, o.upUsdPerGb, o.gpuRamMb, o.cpuRamMb, o.diskGb, o.reliability, o.cuda, o.durationSec, o.downMbps]
  if (!numbers.every(Number.isFinite) || o.usdPerHr <= 0 || o.downMbps <= 0 || o.usdPerHr > c.maxUsdPerHr || o.downUsdPerGb < 0 || o.upUsdPerGb < 0) return null
  if (!o.verified || !o.rentable || o.numGpus !== 1 || !c.gpus.includes(o.gpuName) || o.gpuRamMb < c.minGpuRamMb || o.cpuRamMb < c.minCpuRamMb || o.diskGb < c.diskGb || o.reliability < 0.98 || o.cuda < 12.8) return null
  if (c.datacenter && !o.datacenter) return null
  const trafficUsd = c.downloadGb * o.downUsdPerGb + 2 * o.upUsdPerGb
  const lifeMs = lifeFor(o.usdPerHr, trafficUsd, maxUsd)
  const setupMs = setupFor(kind, o.downMbps)
  if (lifeMs < Math.max(c.setupMs, setupMs) + c.jobMs || o.durationSec * 1000 < lifeMs) return null
  return { offerId: o.id, gpuName: o.gpuName, gpuRamGb: Math.round(o.gpuRamMb / 1024), usdPerHr: o.usdPerHr, trafficUsd, downMbps: o.downMbps, reliability: o.reliability, place: o.place, lifeMs, setupMs }
}
const OFFERS_SHOWN = 5
const SPEED_STEP_MS = 5 * MIN
/** Hızlı hazırlanan önce; aynı 5 dakikalık dilimde ucuz olan önce. En ucuz kart, yavaş olsa da listede kalır. */
export function rankOffers(offers: PlannedOffer[]): PlannedOffer[] {
  // Trafik ücreti saatlik ücretin birkaç katı olabilir; ucuzluk ilk saatin toplamına göredir.
  const cost = (o: PlannedOffer) => o.usdPerHr + o.trafficUsd
  const step = (o: PlannedOffer) => Math.ceil(o.setupMs / SPEED_STEP_MS)
  const sorted = [...offers].sort((a, b) => step(a) - step(b) || cost(a) - cost(b))
  const shown = sorted.slice(0, OFFERS_SHOWN)
  const cheapest = [...sorted].sort((a, b) => cost(a) - cost(b))[0]
  return cheapest && !shown.includes(cheapest) ? [...shown.slice(0, -1), cheapest] : shown
}
export const lifeFor = (usdPerHr: number, trafficUsd: number, maxUsd: number) => Math.floor(Math.min(((maxUsd - trafficUsd) / usdPerHr) * HOUR, MAX_LIFE_MS) - CLOSE_MARGIN_MS)

/** Bugüne kadarki yaklaşık tutar; Vast.ai faturası esastır. */
export const spentUsd = (s: Pick<CardState, 'startedAt' | 'usdPerHr' | 'trafficUsd'>, now: number) => Math.round((Math.max(0, now - s.startedAt) / HOUR * s.usdPerHr + s.trafficUsd) * 10_000) / 10_000

export type CardWork = { waiting: number; /** Süren işin başlangıcı */ runningSince: number | null }
/** Kart kapanmalı mı? Neden döner. `kiralaniyor` ve `kapaniyor` ayrıca ele alınır. */
export function closeReason(kind: CardKind, s: CardState, now: number, work: CardWork): string | null {
  if (s.status !== 'aciliyor' && s.status !== 'hazir') return null
  if (now >= s.endsAt) return 'Harcama sınırına ulaşıldı'
  if (s.status === 'aciliyor') {
    if (!s.lastSeenAt && s.runningAt && now - s.runningAt > NO_NETWORK_MS) return 'Kart siteye bağlanamadı; başka bir kart seçin'
    if (!s.lastSeenAt) return now - s.startedAt > FIRST_SIGNAL_MS ? 'Kart açılmadı' : null
    if (now - s.lastSeenAt > SIGNAL_MS) return 'Karttan yanıt gelmiyor'
    return now - s.startedAt > BOOT_MS ? 'Kart zamanında hazırlanamadı' : null
  }
  if (now - (s.lastSeenAt ?? s.startedAt) > SIGNAL_MS) return 'Karttan yanıt gelmiyor'
  if (work.runningSince !== null) return now - work.runningSince > JOB_STUCK_MS ? 'İş takıldı' : null
  if (work.waiting) return s.endsAt - now < CARDS[kind].jobMs ? 'Kalan süre bekleyen işe yetmiyor' : null
  if (s.closeAfterJob && s.jobsDone > 0) return 'İş bitti'
  return now - Math.max(s.lastActivityAt ?? 0, s.readyAt ?? 0, s.startedAt) > s.idleMinutes * MIN ? `${s.idleMinutes} dakika boşta kaldı` : null
}

/** Panele giden kart bilgisi; kimlik ve belirteç taşımaz. */
export type CardInfo = Pick<CardState, 'status' | 'gpuName' | 'usdPerHr' | 'maxUsd' | 'startedAt' | 'endsAt' | 'idleMinutes' | 'closeAfterJob' | 'stage' | 'closeReason' | 'error' | 'last' | 'jobsDone'> & { spentUsd: number; /** Silme birkaç denemede doğrulanamadı */ stuck: boolean }
export type CardView = { /** Kiralanamıyorsa nedeni */ block: string | null; cards: Record<CardKind, CardInfo> }
export const cardInfo = (s: CardState, now: number): CardInfo => ({
  status: s.status, gpuName: s.gpuName, usdPerHr: s.usdPerHr, maxUsd: s.maxUsd, startedAt: s.startedAt, endsAt: s.endsAt, idleMinutes: s.idleMinutes, closeAfterJob: s.closeAfterJob, stage: s.stage, closeReason: s.closeReason, error: s.error, last: s.last, jobsDone: s.jobsDone,
  spentUsd: s.status === 'kapali' ? 0 : spentUsd(s, now), stuck: s.status === 'kapaniyor' && s.closeTries >= 3,
})
