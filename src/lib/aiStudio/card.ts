import 'server-only'
/**
 * KİRALIK EKRAN KARTI (Vast.ai) — kiralama, harcama sınırı, iş dağıtımı ve silme.
 *
 * Kurallar:
 *  - Kart yalnız kullanıcı ilanı, saatlik ücreti ve en yüksek tutarı onaylayınca açılır; hiçbir iş kendiliğinden kart açmaz.
 *  - Tutar önce API Merkezi'ndeki günlük/aylık bütçeden ayrılır, silinince gerçek süreyle kapatılır.
 *  - Yanıtı belirsiz kiralama yinelenmez; kart kendine özgü etiketinden bulunur.
 *  - «Kapandı» yalnız Vast.ai kartın yok olduğunu bildirince yazılır. Bekçi (cardWatchdog) kiralama bayrağından bağımsızdır.
 *  - Yalnız bizim etiketimizi taşıyan kartlara dokunulur.
 *  - Vast.ai hesap anahtarı karta gönderilmez; kart siteye tek kullanımlık belirteçle bağlanır.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { mediaEnvironment } from '@/lib/apiCenter/media'
import { isCardRentalEnabled, isMeteringEnabled } from '@/lib/apiCenter/flags'
import { looksSensitive } from '@/lib/apiCenter/privacy'
import { applicablePolicies, PAID_OK } from '@/lib/apiCenter/router'
import * as ledger from '@/lib/apiCenter/store'
import { destroyInstance, getInstance, listInstances, rentOffer, searchOffers, vastCredit } from '@/lib/apiCenter/vast'
import {
  CARD_KINDS, CARD_USD, CARDS, cardInfo, cardKindOf, closeReason, EMPTY_CARD, isCardOn, isIdleMinutes, lifeFor, planOffer, RENT_LOOKUP_MS, spentUsd,
  type CardKind, type CardState, type CardView, type CardWork, type PlannedOffer,
} from './cardRules'
import { checkedImage, englishPrompt, isPlayableMp4, startFrame } from './apiEngine'
import { IMAGE_SIZES, isAiJobId, VIDEO_SIZES, type AiJob, type AiJobInput, type AiJobOutput, type AiJobType } from './model'
import { attachBroll, bucket, createJob, getVoice, jobsCol, outputPlan, readUrl, sha256, writeUrl } from './store'

const IMAGE = 'pytorch/pytorch:2.10.0-cuda12.8-cudnn9-runtime'
const PROGRAM_DIR = path.join(process.cwd(), 'services', 'card')
const DEAD = ['exited', 'offline', 'unknown']
const VAST = 'vast-ai'
/** Kapanan kartın hesabında unutulmuş kart kalmadığına bu süre boyunca bakılır. */
const ORPHAN_WINDOW_MS = 48 * 60 * 60_000

export class CardError extends Error {
  constructor(readonly code: string, message: string, readonly status = 409, readonly extra: Record<string, unknown> = {}) { super(message) }
}

const db = () => getAdminFirestore()
const cardRef = (kind: CardKind) => db().doc(`aiStudio/card-${kind}`)
const withDefaults = (d: unknown): CardState => ({ ...EMPTY_CARD, ...((d as Partial<CardState> | undefined) ?? {}) })
export async function readCard(kind: CardKind): Promise<CardState> {
  const s = await cardRef(kind).get()
  return withDefaults(s.exists ? s.data() : undefined)
}
/** Kaydı yalnız aynı kiralama sürüyorsa değiştirir; `change` null dönerse dokunmaz. */
async function patchCard(kind: CardKind, rentalId: string | null, change: (s: CardState) => Partial<CardState> | null): Promise<CardState | null> {
  return db().runTransaction(async (tx) => {
    const doc = await tx.get(cardRef(kind))
    const s = withDefaults(doc.exists ? doc.data() : undefined)
    if (s.rentalId !== rentalId) return null
    const p = change(s)
    if (!p) return null
    const next = { ...s, ...p }
    tx.set(cardRef(kind), next)
    return next
  })
}

const prefix = () => `nahaber-kart-${mediaEnvironment() === 'production' ? 'p' : 'd'}-`

// ── Hesap ve bütçe ────────────────────────────────────────────────────────
type Account = { accountId: string; credentialId: string; open: boolean; paid: boolean; budget: Array<{ policyId: string; period: string }> }
async function vastAccount(): Promise<Account | null> {
  const s = await ledger.loadSnapshot(mediaEnvironment(), 'gpu.rent')
  const accounts = s.accounts.filter((a) => a.providerId === VAST)
  for (const a of accounts) {
    const c = s.credentials.find((x) => x.accountId === a.id && x.status === 'ACTIVE' && x.activeVersionId)
    if (!c) continue
    const budget = applicablePolicies(s.policies, { providerId: VAST, accountId: a.id, credentialId: c.id, modelId: '' }).filter((p) => p.hard && p.metric === 'USD').map((p) => ({ policyId: p.id, period: p.period }))
    return { accountId: a.id, credentialId: c.id, open: a.enabled && Boolean(s.providers.find((p) => p.id === VAST)?.enabled), paid: a.config.paid === PAID_OK, budget }
  }
  return null
}
/** Silme ve denetim için anahtar yeterlidir: hesap kapatılmış ya da bütçe geri alınmış olsa da kart silinebilmelidir. */
async function vastSecret(a?: Account | null): Promise<string> {
  const account = a ?? (await vastAccount())
  if (!account) throw new CardError('no_key', 'Vast.ai anahtarı bulunamadı.')
  return (await ledger.openCredential(account.credentialId, mediaEnvironment(), 'ACTIVE')).secret
}
function rentalBlock(a: Account | null): string | null {
  if (!a) return 'Vast.ai hesabı bağlı değil: API Merkezi → AI servisleri.'
  if (!a.open) return 'Vast.ai servisi kapalı: API Merkezi → AI servisleri.'
  if (!isCardRentalEnabled() || !isMeteringEnabled()) return 'Kart kiralama sunucu ayarında kapalı.'
  if (!a.paid || !['DAY', 'MONTH'].every((p) => a.budget.some((b) => b.period === p))) return 'Vast.ai için günlük ve aylık bütçe onaylanmamış: API Merkezi → AI servisleri.'
  return null
}

const readAll = async () => Object.fromEntries(await Promise.all(CARD_KINDS.map(async (k) => [k, await readCard(k)] as const))) as Record<CardKind, CardState>
export async function cardView(): Promise<CardView> {
  const [cards, account] = await Promise.all([readAll(), vastAccount().catch(() => null)])
  const now = Date.now()
  return { block: rentalBlock(account), cards: Object.fromEntries(CARD_KINDS.map((k) => [k, cardInfo(cards[k], now)])) as CardView['cards'] }
}

const checkedUsd = (v: unknown): number => {
  const n = Number(v)
  if (!Number.isFinite(n) || n < CARD_USD.min || n > CARD_USD.max) throw new CardError('invalid', `En yüksek tutar ${String(CARD_USD.min).replace('.', ',')} ile ${CARD_USD.max} $ arasında olmalı.`, 400)
  return Math.round(n * 100) / 100
}
const findOffers = (secret: string, kind: CardKind) => searchOffers(secret, kind).catch(() => { throw new CardError('vast', 'Vast.ai ilanları okunamadı; biraz sonra yeniden deneyin.', 502) })

/** Uygun ilanlar, ucuzdan pahalıya. Arama ücretsizdir ve kart açmaz. */
export async function cardOffers(kind: CardKind, maxUsd: unknown): Promise<{ offers: PlannedOffer[]; credit: number | null }> {
  const usd = checkedUsd(maxUsd)
  const secret = await vastSecret()
  const [offers, credit] = await Promise.all([findOffers(secret, kind), vastCredit(secret).catch(() => null)])
  // Trafik ücreti saatlik ücretin birkaç katı olabilir; sıralama ilk saatin toplamına göredir.
  return { offers: offers.map((o) => planOffer(kind, o, usd)).filter((o): o is PlannedOffer => !!o).sort((a, b) => a.usdPerHr + a.trafficUsd - b.usdPerHr - b.trafficUsd).slice(0, 5), credit }
}

/** Kart siteye bu adresten döner; yerel ya da şifresiz adresle kart açılmaz. */
export function publicBase(request: Request): string | null {
  const host = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '').split(',')[0]!.trim()
  for (const c of [process.env.AI_STUDIO_SITE_BASE, /(^|\.)nahaber\.com$/.test(host) ? `https://${host}` : '', process.env.NEXT_PUBLIC_APP_URL]) {
    try {
      const u = new URL(c?.trim() ?? '')
      if (u.protocol === 'https:' && u.hostname.includes('.') && !/^[\d.]+$|\.(local|localhost|test|internal)$/.test(u.hostname)) return u.origin
    } catch { /* sıradaki aday */ }
  }
  return null
}

// ── Kiralama ──────────────────────────────────────────────────────────────
export async function rentCard(uid: string, base: string | null, req: { kind: CardKind; offerId: unknown; usdPerHr: unknown; maxUsd: unknown; idleMinutes: unknown; closeAfterJob: unknown }): Promise<void> {
  const { kind } = req
  const maxUsd = checkedUsd(req.maxUsd)
  const approved = Number(req.usdPerHr)
  if (!Number.isInteger(req.offerId) || !(approved > 0) || !isIdleMinutes(req.idleMinutes)) throw new CardError('invalid', 'Kart seçimi geçersiz.', 400)
  if (!base) throw new CardError('invalid', 'Sitenin dış adresi bilinmiyor; kart siteye bağlanamaz.')
  const account = await vastAccount()
  const block = rentalBlock(account)
  if (block) throw new CardError('blocked', block)
  const boot = await readFile(path.join(PROGRAM_DIR, 'boot.py')).catch(() => null)
  if (!boot) throw new CardError('program', 'Kart programı sunucuda bulunamadı; kart açılmadı.', 500)
  const secret = await vastSecret(account)

  const [offers, credit, cards] = await Promise.all([findOffers(secret, kind), vastCredit(secret).catch(() => null), readAll()])
  const raw = offers.find((o) => o.id === req.offerId)
  const offer = raw ? planOffer(kind, raw, maxUsd) : null
  if (!offer) throw new CardError('offer_gone', 'Bu kart artık uygun değil; listeyi yenileyip yeniden seçin.')
  if (offer.usdPerHr > approved * 1.001) throw new CardError('price_changed', 'Kartın saatlik ücreti değişti; yeni ücreti onaylayın.', 409, { usdPerHr: offer.usdPerHr })
  if (credit === null) throw new CardError('credit', 'Vast.ai bakiyesi okunamadı; kart açılmadı.', 502)
  // Açık kartların henüz harcanmamış payı da bakiyeden düşülür.
  const held = CARD_KINDS.reduce((n, k) => n + (cards[k].status === 'kapali' ? 0 : cards[k].maxUsd), 0)
  if (credit < maxUsd + held) throw new CardError('credit', `Vast.ai bakiyesi (${credit.toFixed(2).replace('.', ',')} $) bu tutara yetmiyor.`)

  const now = Date.now()
  const rentalId = randomBytes(8).toString('hex')
  const token = randomBytes(32).toString('hex')
  const label = `${prefix()}${kind}-${rentalId}`
  const eventId = ledger.newId('evt')
  const lifeMs = offer.lifeMs
  const last = cards[kind].last
  const started: CardState = {
    ...EMPTY_CARD, status: 'kiralaniyor', rentalId, label, tokenHash: sha256(token), gpuName: offer.gpuName, usdPerHr: offer.usdPerHr, trafficUsd: offer.trafficUsd, maxUsd, startedAt: now, endsAt: now + lifeMs,
    idleMinutes: req.idleMinutes, closeAfterJob: req.closeAfterJob === true, eventId, rentedBy: uid, last,
  }
  // Aynı anda iki istek iki kart açamaz.
  const claimed = await patchCard(kind, cards[kind].rentalId, (s) => (s.status === 'kapali' ? started : null))
  if (!claimed) throw new CardError('busy', `${CARDS[kind].name} zaten açık ya da kapanıyor.`)
  const giveUp = (error: string) => patchCard(kind, rentalId, () => ({ status: 'kapali', error }))

  try {
    const r = await ledger.reserve(
      { id: eventId, request_id: rentalId, attempt: 1, environment: mediaEnvironment(), service_id: 'ai-studio', purpose: `kart-${kind}`, is_test: false, category: 'gpu', operation: 'gpu.rent', provider_id: VAST, account_id: account!.accountId, credential_id: account!.credentialId, unit: 'USD', units_estimated: maxUsd, cost_estimated: maxUsd, currency: 'USD', is_free: false },
      account!.budget.map((b) => ({ policyId: b.policyId, amount: maxUsd })), Math.ceil(lifeMs / 1000) + 3600,
    )
    if (!r.ok) throw new CardError('budget', r.reason === 'QUOTA_EXHAUSTED' ? 'Onaylı günlük ya da aylık bütçe bu tutara yetmiyor.' : 'Bütçe ayrılamadı; kart açılmadı.')
  } catch (e) {
    await giveUp(e instanceof CardError ? e.message : 'Bütçe ayrılamadı; kart açılmadı.')
    throw e instanceof CardError ? e : new CardError('budget', 'Bütçe ayrılamadı; kart açılmadı.', 500)
  }

  const env = Object.entries({ NH_SITE: base, NH_TOKEN: token, NH_CARD: kind, NH_RENT: rentalId, NH_LIFE: Math.ceil(lifeMs / 1000), NH_END: Math.ceil((now + lifeMs) / 1000) }).map(([k, v]) => `-e ${k}=${v}`).join(' ')
  // Sayaç üretim programından ayrı süreçtir: program takılsa da süre dolunca kart kendini siler.
  const script = `mkdir -p /root/nh; echo ${boot.toString('base64')} | base64 -d > /root/nh/boot.py; python3 -u /root/nh/boot.py guard & python3 -u /root/nh/boot.py run; python3 -u /root/nh/boot.py destroy`
  const rent = await rentOffer(secret, offer.offerId, { image: IMAGE, label, disk: CARDS[kind].diskGb, env, args: ['bash', '-c', script] })
  await ledger.audit({ actor: uid, actorType: 'USER', action: 'card.rent', resourceType: 'account', resourceId: account!.accountId, environment: mediaEnvironment(), after: { kind, gpu: offer.gpuName, usdPerHr: offer.usdPerHr, maxUsd, result: rent.state }, outcome: rent.state === 'refused' ? 'FAILED' : 'SUCCESS' }).catch(() => undefined)
  if (rent.state === 'refused') {
    await ledger.finalize(eventId, 'FAILED', { USD: 0 }, { cost_actual: 0, error_category: 'PROVIDER_ERROR', http_status: rent.status })
    const text = rent.status === 401 || rent.status === 403 ? 'Vast.ai kiralama izni vermedi; anahtarın izinlerini denetleyin.' : 'Vast.ai kartı veremedi; başka bir kart seçin.'
    await giveUp(text)
    throw new CardError('refused', text)
  }
  if (rent.state === 'rented') await patchCard(kind, rentalId, (s) => ({ instanceId: rent.id, ...(s.status === 'kiralaniyor' ? { status: 'aciliyor' as const } : {}) }))
}

export async function setCard(kind: CardKind, p: { idleMinutes?: unknown; closeAfterJob?: unknown }): Promise<void> {
  const s = await readCard(kind)
  const change: Partial<CardState> = { ...(isIdleMinutes(p.idleMinutes) ? { idleMinutes: p.idleMinutes } : {}), ...(typeof p.closeAfterJob === 'boolean' ? { closeAfterJob: p.closeAfterJob } : {}) }
  if (!(await patchCard(kind, s.rentalId, (c) => (isCardOn(c) ? change : null)))) throw new CardError('card_off', 'Kart açık değil.')
}

// ── Kapatma ───────────────────────────────────────────────────────────────
const cardJobs = async (kind: CardKind): Promise<AiJob[]> =>
  (await jobsCol().where('status', 'in', ['bekliyor', 'uretiliyor']).limit(200).get()).docs.map((d) => d.data() as AiJob).filter((j) => j.engine === 'card' && j.card === kind)

/** Kartı kapatmaya başlar. Dönen değer: silindiği doğrulandı mı? */
export async function closeCard(kind: CardKind, reason: string): Promise<boolean> {
  const s = await readCard(kind)
  if (s.status === 'kapali') return true
  await patchCard(kind, s.rentalId, (c) => (isCardOn(c) ? { status: 'kapaniyor', closeReason: reason, stage: null } : null))
  return finishClose(kind)
}

async function finishClose(kind: CardKind): Promise<boolean> {
  const s = await readCard(kind)
  if (s.status !== 'kapaniyor') return s.status === 'kapali'
  let gone = false
  let had = s.instanceId !== null
  try {
    const secret = await vastSecret()
    const id = s.instanceId ?? (await listInstances(secret, s.label!))[0]?.id ?? null
    if (id === null) {
      // Kiralama yanıtı belirsizdi: kart henüz listede yok. Süre dolana dek aranır; bu bir silme hatası değildir.
      if (Date.now() - s.startedAt <= RENT_LOOKUP_MS) return false
      gone = true
    } else {
      had = true
      // Silme isteği hata verse bile kartın durumu sorulur: belirleyici olan kartın yok olmasıdır.
      await destroyInstance(secret, id).catch(() => undefined)
      gone = (await getInstance(secret, id)) === null
    }
    if (gone) {
      const usd = had ? spentUsd(s, Date.now()) : 0
      if (s.eventId) await ledger.finalize(s.eventId, had ? 'SUCCEEDED' : 'FAILED', { USD: usd }, { cost_actual: usd, units_actual: usd })
      const reason = s.closeReason ?? 'Kapatıldı'
      await failJobs(kind, `Kart kapandı (${reason.toLocaleLowerCase('tr-TR')}); bu iş üretilmedi. Kartı yeniden açıp deneyebilirsiniz.`)
      await patchCard(kind, s.rentalId, () => ({ status: 'kapali', instanceId: null, closeTries: 0, error: null, last: { reason, usd, at: Date.now() } }))
      return true
    }
  } catch (e) {
    console.error('[ai-studio] kart silinemedi', kind, e instanceof Error ? e.message : 'hata')
  }
  const next = await patchCard(kind, s.rentalId, (c) => ({ closeTries: c.closeTries + 1 }))
  if ((next?.closeTries ?? 0) >= 3) await ledger.raiseAlert({ dedupeKey: `card-delete:${s.rentalId}`, type: 'CARD_NOT_DELETED', severity: 'CRITICAL', message: `${CARDS[kind].name} silindiği doğrulanamadı; ücret işliyor olabilir. Vast.ai → Instances sayfasından denetleyin.`, providerId: VAST }).catch(() => undefined)
  return false
}

async function failJobs(kind: CardKind, error: string): Promise<void> {
  for (const j of await cardJobs(kind)) await jobsCol().doc(j.id).update({ status: 'hata', error, message: null, finishedAt: Date.now() })
}

// ── Bekçi ─────────────────────────────────────────────────────────────────
async function tend(kind: CardKind): Promise<void> {
  const s = await readCard(kind)
  const now = Date.now()
  if (s.status === 'kapali') return
  if (s.status === 'kapaniyor') return void (await finishClose(kind))
  if (s.status === 'kiralaniyor') {
    if (now - s.startedAt < 90_000) return
    const found = (await listInstances(await vastSecret(), s.label!))[0]
    if (found) await patchCard(kind, s.rentalId, (c) => (c.status === 'kiralaniyor' ? { status: 'aciliyor', instanceId: found.id } : null))
    else if (now - s.startedAt > RENT_LOOKUP_MS) await closeCard(kind, 'Kart kiralanamadı')
    return
  }
  const jobs = await cardJobs(kind)
  const running = jobs.filter((j) => j.status === 'uretiliyor').map((j) => j.startedAt ?? now)
  const work: CardWork = { waiting: jobs.filter((j) => j.status === 'bekliyor').length, runningSince: running.length ? Math.min(...running) : null }
  const why = closeReason(kind, s, now, work)
  if (why) return void (await closeCard(kind, why))
  if (s.status === 'hazir' && s.lastSeenAt && now - s.lastSeenAt < 2 * 60_000) return
  const i = await getInstance(await vastSecret(), s.instanceId!)
  if (!i) return void (await closeCard(kind, 'Kart Vast.ai tarafında kapanmış'))
  if (i.status && DEAD.includes(i.status)) return void (await closeCard(kind, 'Kart durdu'))
  if (s.status === 'aciliyor' && !s.runningAt && i.status === 'running') await patchCard(kind, s.rentalId, (c) => (c.runningAt ? null : { runningAt: now }))
  if (i.usdPerHr !== null && i.usdPerHr > s.usdPerHr) {
    if (i.usdPerHr > s.usdPerHr * 1.05) return void (await closeCard(kind, 'Saatlik ücret onaylanandan yüksek çıktı'))
    await patchCard(kind, s.rentalId, (c) => ({ usdPerHr: i.usdPerHr!, endsAt: Math.min(c.endsAt, c.startedAt + lifeFor(i.usdPerHr!, c.trafficUsd, c.maxUsd)) }))
  }
}

/** Kaydı kaybolmuş kart: etiketimizi taşıyıp hiçbir açık kayda ait olmayan kart silinir. */
async function sweepOrphans(): Promise<number> {
  const secret = await vastSecret()
  // Önce liste, sonra kayıtlar: arada kiralanan kartın etiketi kayıtta mutlaka görünür.
  const mine = (await listInstances(secret)).filter((i) => i.label.startsWith(prefix()))
  if (!mine.length) return 0
  const known = Object.values(await readAll()).filter((c) => c.status !== 'kapali').map((c) => c.label)
  const lost = mine.filter((i) => !known.includes(i.label))
  for (const i of lost) {
    await destroyInstance(secret, i.id).catch(() => undefined)
    const gone = await getInstance(secret, i.id).then((x) => x === null, () => false)
    await ledger.raiseAlert({ dedupeKey: `card-orphan:${i.id}`, type: 'CARD_ORPHAN', severity: gone ? 'WARNING' : 'CRITICAL', message: gone ? 'Kaydı olmayan bir kiralık kart bulundu ve silindi.' : 'Kaydı olmayan bir kiralık kart silinemedi; Vast.ai → Instances sayfasından denetleyin.', providerId: VAST }).catch(() => undefined)
  }
  return lost.length
}

/** Panel kapalıyken de çalışır (reel-jobs-sweep, 5 dakikada bir). Hiç kart açılmadıysa yalnız dört kayıt okur. */
export async function cardWatchdog(): Promise<void> {
  const before = await readAll()
  await Promise.all(CARD_KINDS.filter((k) => before[k].status !== 'kapali').map((k) => tend(k).catch((e) => console.error('[ai-studio] kart bekçisi', k, e instanceof Error ? e.message : 'hata'))))
  if (CARD_KINDS.some((k) => Date.now() - before[k].startedAt < ORPHAN_WINDOW_MS)) await sweepOrphans()
}
/** Stüdyo ekranı açıkken: yalnız açık kartlar denetlenir. */
export async function tendOpenCards(): Promise<void> {
  const all = await readAll()
  await Promise.all(CARD_KINDS.filter((k) => all[k].status !== 'kapali').map((k) => tend(k).catch(() => undefined)))
}

// ── İşler ─────────────────────────────────────────────────────────────────
export async function createCardJob(uid: string, type: AiJobType, input: AiJobInput): Promise<AiJob> {
  const kind = cardKindOf(type, input)
  if (!kind) throw new CardError('card_none', 'Bu araç ekran kartında çalışmıyor; başka bir üretim yeri seçin.')
  const s = await readCard(kind)
  if (!isCardOn(s)) throw new CardError('card_off', `${CARDS[kind].name} açık değil; önce kartı açın.`)
  if (s.endsAt - Date.now() < CARDS[kind].jobMs) throw new CardError('card_time', 'Kartın kalan süresi bu işe yetmiyor.')
  if (looksSensitive(`${input.text}\n${input.lyrics ?? ''}`)) throw new CardError('sensitive', 'Metin kişisel veri içeriyor; kiralık karta gönderilmez.')
  const job = await createJob(uid, type, input, { status: 'bekliyor', engine: 'card', card: kind, message: s.status === 'hazir' ? 'Kartta sıraya alındı' : 'Kart hazır olunca başlayacak' })
  // Kayıt yazılırken kart kapandıysa iş sahipsiz beklemesin.
  if (!isCardOn(await readCard(kind))) {
    await jobsCol().doc(job.id).update({ status: 'hata', error: 'Kart kapandı; iş başlatılmadı.', message: null, finishedAt: Date.now() })
    throw new CardError('card_off', 'Kart kapandı; iş başlatılmadı.')
  }
  return job
}

export type CardAuth = { kind: CardKind; state: CardState }
/** Kartın kimliği: tür, kiralama numarası ve tek kullanımlık belirteç. */
export async function verifyCard(token: string | null, kind: CardKind, rentalId: string | null): Promise<CardAuth | null> {
  if (!token || !rentalId) return null
  const state = await readCard(kind)
  if (!state.tokenHash || state.rentalId !== rentalId) return null
  return timingSafeEqual(Buffer.from(sha256(token), 'hex'), Buffer.from(state.tokenHash, 'hex')) ? { kind, state } : null
}

const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : null)
export async function cardBeat({ kind, state }: CardAuth, b: { ready?: unknown; stage?: unknown; job?: unknown; progress?: unknown }): Promise<{ exit: boolean }> {
  const now = Date.now()
  const s = await patchCard(kind, state.rentalId, (c) => (isCardOn(c) ? { lastSeenAt: now, stage: clip(b.stage, 120), ...(b.ready === true && c.status === 'aciliyor' ? { status: 'hazir' as const, readyAt: now, stage: null } : {}) } : null))
  if (!s) return { exit: true }
  if (isAiJobId(b.job) && Number.isFinite(b.progress)) {
    const j = await runningJob(b.job, state.rentalId!)
    if (j) await jobsCol().doc(j.id).update({ progress: Math.min(0.99, Math.max(0.01, b.progress as number)) })
  }
  return { exit: now >= s.endsAt }
}

const runningJob = async (id: string, rentalId: string): Promise<AiJob | null> => {
  const d = await jobsCol().doc(id).get()
  const j = d.exists ? (d.data() as AiJob) : null
  return j && j.podId === rentalId && j.status === 'uretiliyor' ? j : null
}

export type CardJob = {
  id: string; type: AiJobType; prompt: string; count: number; width: number; height: number; seconds: number; steps: number; image: string | null; lyrics: string; language: string
  voice: { url: string; text: string | null } | null; uploads: Array<{ url: string; contentType: string }>
}
export async function claimCardJob({ kind, state }: CardAuth): Promise<{ job: CardJob | null; exit: boolean }> {
  if (state.status === 'hazir' && state.endsAt - Date.now() >= CARDS[kind].jobMs) {
    const next = (await cardJobs(kind)).filter((j) => j.status === 'bekliyor').sort((a, b) => a.createdAt - b.createdAt)[0]
    const job = next ? await db().runTransaction(async (tx) => {
      const ref = jobsCol().doc(next.id)
      const j = (await tx.get(ref)).data() as AiJob | undefined
      if (j?.status !== 'bekliyor') return null
      tx.update(ref, { status: 'uretiliyor', startedAt: Date.now(), podId: state.rentalId, progress: 0.01, message: `${CARDS[kind].model} üretiyor` })
      return j
    }) : null
    if (job) {
      try {
        return { job: await payload(job), exit: false }
      } catch (e) {
        await jobsCol().doc(job.id).update({ status: 'hata', error: e instanceof CardError ? e.message : 'İş karta gönderilemedi.', message: null, finishedAt: Date.now() })
        return { job: null, exit: false }
      }
    }
  }
  await tend(kind).catch(() => undefined)
  return { job: null, exit: !isCardOn(await readCard(kind)) }
}

async function payload(j: AiJob): Promise<CardJob> {
  const i = j.input
  const good = i.videoQuality === 'iyi'
  const size = j.type === 'image' ? IMAGE_SIZES[i.size ?? 'dikey'] : j.type === 'video' ? (good ? VIDEO_SIZES[i.videoSize ?? 'dikey'] : i.videoSize === 'yatay' ? { width: 832, height: 480 } : { width: 480, height: 832 }) : { width: 0, height: 0 }
  let text = i.text
  let voice: CardJob['voice'] = null
  if (j.type === 'tts') {
    const { withSpokenText } = await import('./spoken')
    text = withSpokenText('tts', i).text
    if (i.voiceId) {
      const v = await getVoice(i.voiceId)
      if (!v || v.status === 'reddedildi') throw new CardError('voice', 'Seçilen ses silinmiş ya da reddedilmiş.')
      voice = { url: await readUrl(v.samplePath, 60), text: v.sampleText }
    }
  }
  return {
    id: j.id, type: j.type, prompt: j.type === 'tts' ? text : await englishPrompt(text), count: i.count ?? 1,
    // Görsel modeli 16'nın katı ölçü ister.
    width: Math.round(size.width / 16) * 16, height: Math.round(size.height / 16) * 16,
    seconds: j.type === 'muzik' ? i.duration ?? 60 : 5, steps: good ? 40 : 30,
    image: j.type === 'video' && i.imagePath ? (await startFrame(i.imagePath, [size.width, size.height]))!.dataUri.replace(/^data:[^,]*,/, '') : null,
    lyrics: i.lyrics ?? '', language: i.musicLang ?? 'tr', voice, uploads: await Promise.all(outputPlan(j).map(async (o) => ({ url: await writeUrl(o.path, o.contentType), contentType: o.contentType }))),
  }
}

const isMp3 = (b: Buffer) => b.length > 4000 && (b.subarray(0, 3).toString('latin1') === 'ID3' || (b[0] === 0xff && (b[1]! & 0xe0) === 0xe0))
/** Kart yalnız «yükledim» der; dosyayı site denetler. */
async function checkOutput(o: AiJobOutput): Promise<boolean> {
  const bytes = await bucket().file(o.path).download().then(([b]) => b, () => null)
  if (!bytes) return false
  if (o.kind === 'video') return isPlayableMp4(bytes)
  if (o.kind === 'audio') return isMp3(bytes)
  const image = await checkedImage(bytes)
  if (!image) return false
  await bucket().file(o.path).save(image, { resumable: false, metadata: { contentType: o.contentType } })
  return true
}
const jobEnded = ({ kind, state }: CardAuth, done: boolean) => patchCard(kind, state.rentalId, (c) => ({ lastActivityAt: Date.now(), ...(done ? { jobsDone: c.jobsDone + 1 } : {}) }))

export async function completeCardJob(auth: CardAuth, id: string, seconds: number): Promise<void> {
  const j = await runningJob(id, auth.state.rentalId!)
  if (!j) return
  const plan = outputPlan(j)
  const ok = await Promise.all(plan.map(checkOutput))
  const outputs = plan.filter((_, n) => ok[n])
  if (!outputs.length) return failCardJob(auth, id, 'Üretilen dosya bozuk çıktı; yeniden deneyin.')
  await jobsCol().doc(id).update({
    status: 'hazir', progress: 1, message: null, error: outputs.length < plan.length ? `${plan.length} çıktıdan ${outputs.length} tanesi kullanılabilir.` : null, outputs, finishedAt: Date.now(), gpuSeconds: Math.max(0, Math.round(seconds) || 0),
    made: { provider: `Kiralık kart (${auth.state.gpuName ?? 'Vast.ai'})`, model: CARDS[auth.kind].model, license: 'UNKNOWN' },
  })
  await attachBroll(j, outputs)
  await jobEnded(auth, true)
}
export async function failCardJob(auth: CardAuth, id: string, error: string): Promise<void> {
  const j = await runningJob(id, auth.state.rentalId!)
  if (!j) return
  await jobsCol().doc(id).update({ status: 'hata', error: error.slice(0, 300), message: null, finishedAt: Date.now() })
  await jobEnded(auth, true)
}

/** Kart kapanmış olsa da son satırları saklanır; imzalı adres ve belirteçler çıkarılır. */
export async function saveCardLog({ kind }: CardAuth, text: string): Promise<void> {
  const clean = text.replace(/https?:\/\/[^\s"')]+/g, (u) => u.split('?')[0]!).replace(/\b[a-f0-9]{40,}\b/gi, '***').slice(-6000)
  await db().doc(`aiStudio/cardLog-${kind}`).set({ text: clean, at: Date.now() })
}
export const cardProgram = () => readFile(path.join(PROGRAM_DIR, 'nahaber_card.py'), 'utf8').catch(() => null)
