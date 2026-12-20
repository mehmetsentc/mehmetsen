import 'server-only'

/**
 * API Merkezi sesleri: liste + kalan kota (kategori sesleri ekranı) ve haber videosu seslendirmesi.
 *
 * Kurallar API Merkezi'nin kendi yönlendiricisinden gelir (lisans, kota, hesap); burada ikinci bir kural
 * yazılmaz. Kasa anahtarı yalnız web sunucusundadır: video işçisi (Railway) imzalı gateway çağrısı yapar.
 */
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { getTtsAdapter } from '@/lib/apiCenter/adapters/tts'
import { callGateway } from '@/lib/apiCenter/client'
import { isApiCenterAdminEnabled, isGatewayTtsEnabled, isMeteringEnabled, isPaidRoutingEnabled } from '@/lib/apiCenter/flags'
import { applicablePolicies, rankCandidates, type ServiceRow } from '@/lib/apiCenter/router'
import { RATE_PERIODS, type ApiEnvironment } from '@/lib/apiCenter/types'
import { apiVoiceName, parseApiVoice, voiceReason, type ApiProviderInfo, type ApiQuotaInfo, type ApiVoiceInfo, type ApiVoicesResponse, type VoiceLicence } from './apiVoiceRules'

const OPERATION = 'tts.synthesize'
/** Tipik haber seslendirmesi kadar metin: kalan kota buna yetmiyorsa ses «hazır» gösterilmez. */
const SAMPLE = 'a'.repeat(600)
const environment = (): ApiEnvironment => (process.env.API_CENTER_ENVIRONMENT === 'production' ? 'production' : 'development')

export async function listApiVoices(): Promise<ApiVoicesResponse> {
  if (!isApiCenterAdminEnabled()) return { providers: [], voices: [] }
  const { loadSnapshot } = await import('@/lib/apiCenter/store')
  const env = environment()
  const s = await loadSnapshot(env, OPERATION)
  const now = Date.now()
  const off = !isMeteringEnabled() ? 'METERING_DISABLED' : !isGatewayTtsEnabled() ? 'GATEWAY_DISABLED' : null
  const providers: ApiProviderInfo[] = []
  const voices: ApiVoiceInfo[] = []

  for (const p of s.providers) {
    // Google sesleri ekranda zaten kendi ücretsiz kotasıyla duruyor
    const adapter = getTtsAdapter(p.adapterId)
    if (!p.enabled || !adapter || p.adapterId === 'google-cloud-tts') continue
    const accounts = s.accounts.filter((a) => a.providerId === p.id)
    const credentials = s.credentials.filter((c) => c.status === 'ACTIVE' && c.activeVersionId && accounts.some((a) => a.id === c.accountId))
    const account = accounts.find((a) => credentials.some((c) => c.accountId === a.id))
    const credential = account && credentials.find((c) => c.accountId === account.id)
    if (!account || !credential) continue
    const models = s.models.filter((m) => m.providerId === p.id && m.status === 'ACTIVE' && m.languages.includes('tr') && (!adapter.onlyModels || adapter.onlyModels.includes(m.modelId)))
    const mine = s.voices.filter((v) => v.providerId === p.id && v.enabled && (v.languages.length === 0 || v.languages.includes('tr')))
    const state = new Map<string, string | null>()
    let count = 0
    for (const m of models) {
      const licence = (m.commercialUse === 'INHERIT' ? account.commercialUse : m.commercialUse) as VoiceLicence
      for (const v of mine.filter((x) => !x.modelId || x.modelId === m.modelId)) {
        const name = apiVoiceName({ provider: p.id, model: m.modelId, voice: v.voiceId })
        if (!parseApiVoice(name)) continue
        if (!state.has(m.modelId)) {
          const r = rankCandidates(
            { environment: env, operation: OPERATION, text: SAMPLE, language: 'tr', provider: p.id, model: m.modelId, voice: v.voiceId, allowVoiceChange: false, isTest: false, scope: null },
            s, { mode: 'FREE_ONLY', providerOrder: [], allowVoiceChange: false, autoRouting: false, paidRouting: isPaidRoutingEnabled() }, now,
          )
          state.set(m.modelId, r.eligible.length ? off : (r.rejected.find((x) => x.account === account.id)?.reason ?? r.rejected[0]?.reason ?? 'NOT_CONFIGURED'))
        }
        voices.push({ name, label: v.name, provider: p.id, providerName: p.name, modelName: m.name, gender: v.gender === 'MALE' || v.gender === 'FEMALE' ? v.gender : 'UNKNOWN', licence, speed: adapter.speed !== null, blocked: state.get(m.modelId)! })
        count++
      }
    }
    // sesi henüz eklenmemiş sağlayıcının kotası da gösterilir
    if (!models.length) continue
    const policies = new Map(models.flatMap((m) => applicablePolicies(s.policies, { providerId: p.id, accountId: account.id, credentialId: credential.id, modelId: m.modelId })).map((q) => [q.id, q]))
    const quotas: ApiQuotaInfo[] = [...policies.values()].filter((q) => !RATE_PERIODS.includes(q.period)).map((q) => {
      const st = s.states[q.id] as (typeof s.states)[string] & { periodEnd?: string | null } | undefined
      return { name: q.name, metric: q.metric, period: q.period, limit: q.limitAmount, remaining: st ? Math.max(0, q.limitAmount - st.effectiveUsed - st.reserved) : null, resetsAt: st?.periodEnd ?? null, verified: q.verifiedAt !== null }
    })
    const blocks = [...state.values()]
    providers.push({ id: p.id, name: p.name, licence: account.commercialUse as VoiceLicence, blocked: blocks.includes(null) ? null : blocks[0] ?? null, voices: count, quotas })
  }
  const tr = (a: string, b: string) => a.localeCompare(b, 'tr')
  providers.sort((a, b) => tr(a.name, b.name))
  voices.sort((a, b) => tr(a.providerName, b.providerName) || tr(a.label, b.label) || tr(a.modelName, b.modelName))
  return { providers, voices }
}

export class ApiVoiceError extends Error {
  constructor(public readonly code: string) {
    super(voiceReason(code))
    this.name = 'ApiVoiceError'
  }
}

/** Web sunucusunun kendi haber videosu kullanımı; defterde bu adla görünür. */
const REELS_SERVICE = { id: 'reels-studio', allowedCategories: ['tts'], allowedProviders: ['*'], allowedModels: ['*'], allowedOperations: [OPERATION] } as unknown as ServiceRow

type Audio = { audioBase64?: string | null; audioUrl?: string | null }

/**
 * `sample`: panelde «Dinle» (kullanıcının tıklaması; en çok 200 karakter, hesap kapalıyken de çalışır).
 * Aksi hâlde haber videosu: lisans, hesap ve kota kurallarının tamamı aranır.
 */
export async function synthesizeApiVoice(text: string, name: string, o: { rate?: number | null; signal?: AbortSignal; sample?: boolean } = {}): Promise<Buffer> {
  const ref = parseApiVoice(name)
  if (!ref) throw new ApiVoiceError('VOICE_UNKNOWN')
  const request = {
    idempotencyKey: `reels-${randomUUID()}`, text, language: 'tr', provider: ref.provider, model: ref.model, voice: ref.voice,
    speed: Math.min(2, Math.max(0.5, o.rate ?? 1)), purpose: o.sample ? 'category-voice-sample' : 'reels-voice', allowVoiceChange: false,
  }
  const run = async (): Promise<Audio> => {
    if (process.env.API_CENTER_KEK) {
      const { synthesize } = await import('@/lib/apiCenter/gateway')
      return synthesize(request, { id: o.sample ? 'category-voices' : REELS_SERVICE.id, environment: environment(), service: o.sample ? null : REELS_SERVICE, isTest: o.sample === true })
    }
    const { API_GATEWAY_URL: baseUrl, API_GATEWAY_SERVICE_ID: serviceId, API_GATEWAY_SERVICE_SECRET: secret } = process.env
    if (!baseUrl || !serviceId || !secret || o.sample) throw new ApiVoiceError('NOT_CONNECTED')
    const r = await callGateway({ baseUrl, serviceId, secret, timeoutMs: 35_000 }, '/api/gateway/v1/tts/synthesize', request)
    if (r.status !== 200) throw new ApiVoiceError(String((r.body.error as { code?: string } | undefined)?.code ?? r.body.code ?? 'PROVIDER_ERROR'))
    return ((r.body.result as Audio | undefined) ?? r.body) as Audio
  }
  try {
    const out = await abortable(run(), o.signal)
    const audio = out.audioBase64 ? Buffer.from(out.audioBase64, 'base64') : out.audioUrl ? await download(out.audioUrl, o.signal) : null
    if (!audio?.length) throw new ApiVoiceError('PROVIDER_ERROR')
    return await toWav(audio)
  } catch (e) {
    if (e instanceof ApiVoiceError) throw e
    throw new ApiVoiceError(reasonOf(e))
  }
}

/** Gateway «uygun sağlayıcı yok» dediğinde asıl gerekçe ayrıntıdadır: `sağlayıcı:GEREKÇE`. */
function reasonOf(e: unknown): string {
  const x = e as { code?: unknown; details?: { reasons?: string[] }; name?: string }
  if (x?.name === 'TimeoutError' || x?.name === 'AbortError') return 'TIMEOUT'
  if (x?.code === 'NO_ELIGIBLE_PROVIDER') return x.details?.reasons?.[0]?.split(':')[1] ?? 'NO_ELIGIBLE_PROVIDER'
  return typeof x?.code === 'string' ? x.code : 'PROVIDER_ERROR'
}

function abortable<T>(p: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return p
  return new Promise((ok, no) => {
    const stop = () => no(new ApiVoiceError('TIMEOUT'))
    if (signal.aborted) return stop()
    signal.addEventListener('abort', stop, { once: true })
    p.then(ok, no).finally(() => signal.removeEventListener('abort', stop))
  })
}

async function download(url: string, signal?: AbortSignal): Promise<Buffer> {
  const r = await fetch(url, { signal })
  if (!r.ok) throw new ApiVoiceError('PROVIDER_ERROR')
  return Buffer.from(await r.arrayBuffer())
}

/** MP3 / WAV / OGG → Google sesleriyle aynı biçim: PCM16, 24 kHz, mono WAV (miks ve altyazı zamanı buna dayanır). */
export async function toWav(audio: Buffer): Promise<Buffer> {
  const { resolveFfmpegPath } = await import('./reelTheme')
  const bin = await resolveFfmpegPath()
  const pcm = await new Promise<Buffer>((ok, no) => {
    const p = spawn(bin, ['-v', 'error', '-i', 'pipe:0', '-vn', '-ac', '1', '-ar', '24000', '-f', 's16le', 'pipe:1'], { stdio: ['pipe', 'pipe', 'ignore'] })
    const out: Buffer[] = []
    const t = setTimeout(() => p.kill('SIGKILL'), 20_000)
    p.stdout.on('data', (d: Buffer) => out.push(d))
    p.on('error', (e) => (clearTimeout(t), no(e)))
    p.on('close', (code) => (clearTimeout(t), code === 0 ? ok(Buffer.concat(out)) : no(new ApiVoiceError('PROVIDER_ERROR'))))
    p.stdin.on('error', () => undefined)
    p.stdin.end(audio)
  })
  if (pcm.length < 2400) throw new ApiVoiceError('PROVIDER_ERROR')
  const { silentWav } = await import('./audio')
  const head = Buffer.from(silentWav(0.01).subarray(0, 44))
  head.writeUInt32LE(36 + pcm.length, 4)
  head.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([head, pcm])
}
