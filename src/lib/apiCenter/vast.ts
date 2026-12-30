/**
 * Vast.ai kart istemcisi: ilan arama, kiralama, okuma, silme. Uçlar resmî belgeden (docs.vast.ai, 30 Ara 2026).
 * Yalnız kart yöneticisi (`aiStudio/card.ts`) kullanır. Anlaşılmayan yanıt «kart yok» sayılmaz, hata olur.
 */
import 'server-only'
import { CARDS, type CardKind, type Offer } from '@/lib/aiStudio/cardRules'
import { callUpstream, UpstreamFailure, type UpstreamRequest } from './upstream'

const HOST = 'console.vast.ai'
const V0 = `https://${HOST}/api/v0`
const V1 = `https://${HOST}/api/v1`
type Json = Record<string, unknown>
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown) => (typeof v === 'number' ? v : NaN)

export class VastError extends Error {
  /** `sure`: Vast.ai isteği işlemediğini kesin bildirdi ya da istek hiç gitmedi. */
  constructor(readonly status: number | null, readonly sure: boolean) { super(`vast ${status ?? 'ağ'}`) }
}

async function send(secret: string, method: UpstreamRequest['method'], url: string, body?: unknown): Promise<{ status: number; json: unknown }> {
  try {
    const r = await callUpstream(
      { method, url, headers: { authorization: `Bearer ${secret}`, accept: 'application/json', ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) },
      { allowedHosts: [HOST], timeoutMs: 30_000, maxBytes: 8 * 1024 * 1024 },
    )
    let json: unknown = null
    try { json = JSON.parse(r.body.toString('utf8')) } catch { /* gövdesiz yanıt */ }
    return { status: r.status, json }
  } catch (e) {
    throw new VastError(null, e instanceof UpstreamFailure && !e.sent)
  }
}

/** Kullanılabilir bakiye (USD); okunamazsa null. */
export async function vastCredit(secret: string): Promise<number | null> {
  const r = await send(secret, 'GET', `${V0}/users/current/`)
  if (r.status !== 200 || !isObj(r.json)) return null
  const v = num(r.json.credit)
  return Number.isFinite(v) ? v : null
}

export async function searchOffers(secret: string, kind: CardKind): Promise<Offer[]> {
  const c = CARDS[kind]
  const r = await send(secret, 'POST', `${V0}/bundles/`, {
    type: 'on-demand', limit: 100, allocated_storage: c.diskGb, order: [['dph_total', 'asc']],
    verified: { eq: true }, rentable: { eq: true }, rented: { eq: false }, num_gpus: { eq: 1 }, gpu_name: { in: c.gpus }, gpu_ram: { gte: c.minGpuRamMb }, cpu_ram: { gte: c.minCpuRamMb },
    disk_space: { gte: c.diskGb }, reliability: { gte: 0.98 }, cuda_max_good: { gte: 12.8 }, inet_down: { gte: 300 }, dph_total: { lte: c.maxUsdPerHr }, cpu_arch: { eq: 'amd64' },
    ...(c.datacenter ? { datacenter: { eq: true } } : {}),
  })
  if (r.status !== 200 || !isObj(r.json)) throw new VastError(r.status, true)
  const raw = r.json.offers
  return (Array.isArray(raw) ? raw : isObj(raw) ? [raw] : []).filter(isObj).map((o) => ({
    id: num(o.id), gpuName: String(o.gpu_name ?? ''), gpuRamMb: num(o.gpu_ram), cpuRamMb: num(o.cpu_ram), numGpus: num(o.num_gpus), usdPerHr: num(o.dph_total), downUsdPerGb: num(o.inet_down_cost), upUsdPerGb: num(o.inet_up_cost), downMbps: num(o.inet_down),
    reliability: num(o.reliability ?? o.reliability2), verified: o.verification === 'verified', datacenter: o.hosting_type === 1, rentable: o.rentable === true, cuda: num(o.cuda_max_good), diskGb: num(o.disk_space), durationSec: num(o.duration), place: String(o.geolocation ?? '').slice(0, 60),
  }))
}

/** `unknown`: kiralanıp kiralanmadığı bilinmiyor; yinelenmez, etiketinden aranır. */
export type RentResult = { state: 'rented'; id: number } | { state: 'refused'; status: number | null } | { state: 'unknown' }
export async function rentOffer(secret: string, offerId: number, body: { image: string; label: string; disk: number; env: string; args: string[] }): Promise<RentResult> {
  try {
    const r = await send(secret, 'PUT', `${V0}/asks/${offerId}/`, { ...body, runtype: 'args', target_state: 'running', cancel_unavail: true })
    if (r.status === 200 && isObj(r.json) && r.json.success === true && Number.isInteger(r.json.new_contract)) return { state: 'rented', id: r.json.new_contract as number }
    return [400, 401, 403, 404, 410, 429].includes(r.status) ? { state: 'refused', status: r.status } : { state: 'unknown' }
  } catch (e) {
    return e instanceof VastError && e.sure ? { state: 'refused', status: null } : { state: 'unknown' }
  }
}

export type Instance = { id: number; label: string; status: string | null; usdPerHr: number | null }
const toInstance = (o: Json): Instance => ({ id: num(o.id), label: typeof o.label === 'string' ? o.label : '', status: typeof o.actual_status === 'string' ? o.actual_status : null, usdPerHr: typeof o.dph_total === 'number' ? o.dph_total : null })

/** Kart yoksa null. */
export async function getInstance(secret: string, id: number): Promise<Instance | null> {
  const r = await send(secret, 'GET', `${V0}/instances/${id}/`)
  if (r.status === 404) return null
  if (r.status !== 200 || !isObj(r.json) || !('instances' in r.json)) throw new VastError(r.status, true)
  const i = r.json.instances
  if (i === null || (Array.isArray(i) && !i.length)) return null
  const one = Array.isArray(i) ? i[0] : i
  if (!isObj(one) || one.id !== id) throw new VastError(r.status, true)
  return toInstance(one)
}

export async function listInstances(secret: string, label?: string): Promise<Instance[]> {
  const out: Instance[] = []
  let after = ''
  for (let page = 0; page < 10; page++) {
    const q = new URLSearchParams({ limit: '25', ...(label ? { select_filters: JSON.stringify({ label: { eq: label } }) } : {}), ...(after ? { after_token: after } : {}) })
    const r = await send(secret, 'GET', `${V1}/instances/?${q}`)
    if (r.status !== 200 || !isObj(r.json) || !Array.isArray(r.json.instances)) throw new VastError(r.status, true)
    out.push(...r.json.instances.filter(isObj).map(toInstance).filter((i) => Number.isInteger(i.id)))
    if (typeof r.json.next_token !== 'string' || !r.json.next_token) return label ? out.filter((i) => i.label === label) : out
    after = r.json.next_token
  }
  throw new VastError(200, true)
}

/** Silme isteği. Sonucu `getInstance` ile ayrıca doğrulanır. */
export async function destroyInstance(secret: string, id: number): Promise<void> {
  const r = await send(secret, 'DELETE', `${V0}/instances/${id}/`)
  if (r.status !== 200 && r.status !== 404) throw new VastError(r.status, true)
}
