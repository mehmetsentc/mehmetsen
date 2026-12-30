/**
 * TTS adaptörleri. Her biri yalnız tanımlı uçlara, tanımlı gövdeyle gider; model ve ses kayıtlı
 * listeden gelir. Anahtar yalnız başlıkta (Voice RSS'te gövdede) taşınır, hiçbir zaman URL'de değil.
 *
 * Biçimler 20 Ara 2026'da resmî belgelerden alındı; canlı anahtarla denenmeden VERIFIED sayılmaz.
 */
import 'server-only'
import { createHash, createHmac } from 'node:crypto'
import type { UpstreamRequest, UpstreamResponse } from '../upstream'
import { catalogProvider } from '../catalog'
import type { Metric, UpstreamError } from '../types'

export type AdapterContext = { baseUrl: string; config: Record<string, string>; secret: string }
export type SynthesisInput = { text: string; model: string; voice: string | null; language: string; speed: number }
export type SynthesisOutput = {
  audio: Buffer
  contentType: string
  /** Sağlayıcının bildirdiği gerçek tüketim. Yalnız yanıtta varsa doldurulur. */
  units?: Partial<Record<Metric, number>>
  upstreamRequestId?: string
  /** Sağlayıcı başka ses / model kullandıysa. */
  actualVoice?: string
}
export type ListedVoice = { voiceId: string; name: string; gender: 'MALE' | 'FEMALE' | 'UNKNOWN'; languages: string[] }
export type BalanceReading = { metric: Metric; remaining: number | null; used: number | null; limit: number | null; resetsAt: string | null }

export class AdapterError extends Error {
  constructor(public readonly code: UpstreamError) {
    super(code)
    this.name = 'AdapterError'
  }
}

export type TtsAdapter = {
  id: string
  /** Yalnız bu modeller gönderilebilir (ücretli modele düşme riski olan sağlayıcılar). */
  onlyModels?: string[]
  voiceRequired: boolean
  speed: [number, number] | null
  maxBytes?: number
  synthesize: (c: AdapterContext, i: SynthesisInput) => UpstreamRequest
  parse: (r: UpstreamResponse) => SynthesisOutput
  /** Kota tüketmeyen anahtar denetimi. Yoksa anahtar yalnız gerçek seslendirmeyle sınanabilir. */
  check?: (c: AdapterContext) => UpstreamRequest
  voices?: { request: (c: AdapterContext) => UpstreamRequest; parse: (json: unknown) => ListedVoice[] }
  models?: { request: (c: AdapterContext) => UpstreamRequest; parse: (json: unknown) => string[] }
  balance?: { request: (c: AdapterContext) => UpstreamRequest; parse: (json: unknown) => BalanceReading[] }
}

type Json = Record<string, unknown>
const obj = (x: unknown): Json => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Json) : {})
const arr = (x: unknown): Json[] => (Array.isArray(x) ? x.map(obj) : [])
const str = (x: unknown) => (typeof x === 'string' ? x : '')
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'string' && x.trim() && Number.isFinite(Number(x)) ? Number(x) : null)
const gender = (x: unknown): ListedVoice['gender'] => {
  const g = str(x).toLowerCase()
  return /^(female|feminine|f)$/.test(g) ? 'FEMALE' : /^(male|masculine|m)$/.test(g) ? 'MALE' : 'UNKNOWN'
}
export function parseJson(r: UpstreamResponse): Json {
  try {
    return obj(JSON.parse(r.body.toString('utf8')))
  } catch {
    throw new AdapterError('PROVIDER_ERROR')
  }
}
const url = (c: AdapterContext, path: string) => c.baseUrl.replace(/\/+$/, '') + path
const post = (u: string, headers: Record<string, string>, body: unknown): UpstreamRequest => ({
  method: 'POST', url: u, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
})
const get = (u: string, headers: Record<string, string>): UpstreamRequest => ({ method: 'GET', url: u, headers: { accept: 'application/json', ...headers } })
const bearer = (c: AdapterContext) => ({ authorization: `Bearer ${c.secret}` })

/** Ses baytlarını tanır: hata sayfası veya JSON, ses diye kaydedilmez. */
export function sniffAudio(b: Buffer): string | null {
  if (b.length < 64) return null
  if (b.subarray(0, 3).toString('latin1') === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return 'audio/mpeg'
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WAVE') return 'audio/wav'
  if (b.subarray(0, 4).toString('latin1') === 'OggS') return 'audio/ogg'
  return null
}
function audio(b: Buffer, more: Omit<SynthesisOutput, 'audio' | 'contentType'> = {}): SynthesisOutput {
  const contentType = sniffAudio(b)
  if (!contentType) throw new AdapterError('PROVIDER_ERROR')
  return { audio: b, contentType, ...more }
}
const raw = (unit?: [Metric, string], idHeader?: string) => (r: UpstreamResponse) => {
  const n = unit ? num(r.headers[unit[1]]) : null
  return audio(r.body, { units: unit && n !== null ? { [unit[0]]: n } : undefined, upstreamRequestId: idHeader ? r.headers[idHeader] : undefined })
}
const fromBase64 = (s: unknown) => Buffer.from(str(s), 'base64')
const xml = (s: string) => s.replace(/[<>&'"]/g, (ch) => `&#${ch.charCodeAt(0)};`).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
const locale = (l: string) => (l === 'tr' ? 'tr-TR' : l === 'en' ? 'en-US' : l)

function wavFromPcm(pcm: Buffer, rate: number): Buffer {
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28)
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([h, pcm])
}

const google = (c: AdapterContext) => ({ 'x-goog-api-key': c.secret })
const azureHost = (c: AdapterContext) => {
  const region = c.config.region ?? ''
  if (!/^[a-z0-9]{3,40}$/.test(region)) throw new AdapterError('INVALID_REQUEST')
  return `https://${region}.tts.speech.microsoft.com`
}
const cfAccount = (c: AdapterContext) => {
  if (!/^[0-9a-f]{32}$/i.test(c.config.accountId ?? '')) throw new AdapterError('INVALID_REQUEST')
  return url(c, `/accounts/${c.config.accountId}/ai`)
}
const pct = (r: number, sign = true) => `${sign && r >= 1 ? '+' : ''}${Math.round((r - 1) * 100)}%`

/**
 * AWS Signature V4 (yalnız Polly). Kasada tek satır durur: «Access Key ID:Secret Access Key».
 * Bölge taban adresten okunur; imza yalnız o bölgede ve yaklaşık 5 dakika geçerlidir.
 */
export function signAws(r: UpstreamRequest, secret: string, now = new Date()): UpstreamRequest {
  const [, keyId, key] = /^((?:AKIA|ASIA)[A-Z0-9]{12,124})[\s:,]+([A-Za-z0-9/+=]{40})$/.exec(secret.trim()) ?? []
  const u = new URL(r.url)
  const region = /^polly\.([a-z0-9-]+)\.amazonaws\.com$/.exec(u.hostname)?.[1]
  if (!keyId || !key) throw new AdapterError('INVALID_CREDENTIAL')
  if (!region) throw new AdapterError('INVALID_REQUEST')
  const sha = (x: string | Buffer) => createHash('sha256').update(x).digest('hex')
  const mac = (k: string | Buffer, x: string) => createHmac('sha256', k).update(x).digest()
  const at = now.toISOString().replace(/[-:]|\.\d{3}/g, '')
  const scope = `${at.slice(0, 8)}/${region}/polly/aws4_request`
  const headers: Record<string, string> = { ...r.headers, host: u.hostname, 'x-amz-date': at }
  const names = Object.keys(headers).sort()
  u.searchParams.sort()
  const canonical = [r.method, u.pathname, u.searchParams.toString(), ...names.map((n) => `${n}:${headers[n]!.trim()}`), '', names.join(';'), sha(r.body ?? '')].join('\n')
  const signing = ['polly', 'aws4_request'].reduce(mac, mac(mac(`AWS4${key}`, at.slice(0, 8)), region))
  const signature = mac(signing, ['AWS4-HMAC-SHA256', at, scope, sha(canonical)].join('\n')).toString('hex')
  return { ...r, url: u.toString(), headers: { ...headers, authorization: `AWS4-HMAC-SHA256 Credential=${keyId}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}` } }
}

const LIST: TtsAdapter[] = [
  {
    id: 'aws-polly', voiceRequired: true, speed: [0.5, 2], onlyModels: ['generative', 'neural', 'standard'],
    synthesize: (c, i) => signAws(post(url(c, '/v1/speech'), {}, {
      // Burcu iki motorda da var; kayıtta ses kimliği tekil olduğu için üretken sürümü ek taşır.
      Engine: i.model, VoiceId: (i.voice ?? '').replace(/-generative$/, ''), LanguageCode: locale(i.language), OutputFormat: 'mp3',
      ...(i.speed === 1 ? { Text: i.text } : { TextType: 'ssml', Text: `<speak><prosody rate="${Math.round(i.speed * 100)}%">${xml(i.text)}</prosody></speak>` }),
    }), c.secret),
    parse: raw(['CHARACTER', 'x-amzn-requestcharacters'], 'x-amzn-requestid'),
    check: (c) => signAws(get(url(c, '/v1/voices?LanguageCode=tr-TR'), {}), c.secret),
  },
  {
    id: 'google-cloud-tts', voiceRequired: true, speed: [0.25, 2], maxBytes: 5000,
    synthesize: (c, i) => post(url(c, '/v1/text:synthesize'), google(c), {
      input: { text: i.text }, voice: { languageCode: (i.voice ?? '').slice(0, 5), name: i.voice },
      audioConfig: { audioEncoding: 'MP3', speakingRate: i.speed },
    }),
    parse: (r) => audio(fromBase64(parseJson(r).audioContent)),
    check: (c) => get(url(c, '/v1/voices?languageCode=tr-TR'), google(c)),
    voices: {
      request: (c) => get(url(c, '/v1/voices?languageCode=tr-TR'), google(c)),
      parse: (j) => arr(obj(j).voices).map((x) => ({ voiceId: str(x.name), name: str(x.name), gender: gender(x.ssmlGender), languages: ['tr'] })),
    },
  },
  {
    id: 'google-gemini-tts', voiceRequired: true, speed: null,
    synthesize: (c, i) => post(url(c, `/v1beta/models/${encodeURIComponent(i.model)}:generateContent`), google(c), {
      contents: [{ role: 'user', parts: [{ text: i.text }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: i.voice } } } },
    }),
    parse: (r) => {
      const j = parseJson(r)
      const part = arr(obj(arr(j.candidates)[0]?.content).parts).map((p) => obj(p.inlineData)).find((d) => d.data)
      if (!part) throw new AdapterError('PROVIDER_ERROR')
      const data = fromBase64(part.data)
      const rate = Number(/rate=(\d+)/.exec(str(part.mimeType))?.[1] ?? 24000)
      const u = obj(j.usageMetadata)
      const out = num(u.candidatesTokenCount)
      const inp = num(u.promptTokenCount)
      return audio(sniffAudio(data) ? data : wavFromPcm(data, rate), {
        units: { ...(out !== null ? { OUTPUT_TOKEN: out } : {}), ...(inp !== null ? { INPUT_TOKEN: inp } : {}) },
      })
    },
    check: (c) => get(url(c, '/v1beta/models?pageSize=1'), google(c)),
    models: { request: (c) => get(url(c, '/v1beta/models?pageSize=200'), google(c)), parse: (j) => arr(obj(j).models).map((x) => str(x.name).replace(/^models\//, '')).filter((n) => n.includes('tts')) },
  },
  {
    id: 'azure-speech', voiceRequired: true, speed: [0.5, 2],
    synthesize: (c, i) => ({
      method: 'POST', url: `${azureHost(c)}/cognitiveservices/v1`,
      headers: { 'ocp-apim-subscription-key': c.secret, 'content-type': 'application/ssml+xml', 'x-microsoft-outputformat': 'audio-24khz-96kbitrate-mono-mp3', 'user-agent': 'api-center' },
      body: `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${xml(locale(i.language))}'><voice name='${xml(i.voice ?? '')}'>${i.speed === 1 ? xml(i.text) : `<prosody rate='${pct(i.speed)}'>${xml(i.text)}</prosody>`}</voice></speak>`,
    }),
    parse: raw(undefined, 'x-requestid'),
    check: (c) => get(`${azureHost(c)}/cognitiveservices/voices/list`, { 'ocp-apim-subscription-key': c.secret }),
    voices: {
      request: (c) => get(`${azureHost(c)}/cognitiveservices/voices/list`, { 'ocp-apim-subscription-key': c.secret }),
      parse: (j) => (Array.isArray(j) ? j.map(obj) : []).filter((x) => str(x.Locale) === 'tr-TR').map((x) => ({ voiceId: str(x.ShortName), name: str(x.DisplayName) || str(x.ShortName), gender: gender(x.Gender), languages: ['tr'] })),
    },
  },
  {
    id: 'cloudflare-workers-ai', voiceRequired: false, speed: null, onlyModels: ['@cf/deepgram/aura-1', '@cf/deepgram/aura-2-en'],
    synthesize: (c, i) => post(`${cfAccount(c)}/run/${i.model}`, bearer(c), { text: i.text, ...(i.voice ? { speaker: i.voice } : {}), encoding: 'mp3' }),
    parse: raw(undefined, 'cf-ray'),
    check: (c) => get(url(c, '/user/tokens/verify'), bearer(c)),
    models: { request: (c) => get(`${cfAccount(c)}/models/search?task=Text-to-Speech`, bearer(c)), parse: (j) => arr(obj(j).result).map((x) => str(x.name)) },
  },
  {
    id: 'elevenlabs', voiceRequired: true, speed: [0.7, 1.2],
    synthesize: (c, i) => post(url(c, `/v1/text-to-speech/${encodeURIComponent(i.voice ?? '')}?output_format=mp3_44100_128`), { 'xi-api-key': c.secret }, {
      text: i.text, model_id: i.model, ...(i.model === 'eleven_multilingual_v2' ? {} : { language_code: i.language }), ...(i.speed !== 1 ? { voice_settings: { speed: i.speed } } : {}),
    }),
    parse: raw(['CREDIT', 'character-cost'], 'request-id'),
    check: (c) => get(url(c, '/v1/models'), { 'xi-api-key': c.secret }),
    voices: {
      request: (c) => get(url(c, '/v2/voices?language=tr&page_size=100'), { 'xi-api-key': c.secret }),
      parse: (j) => arr(obj(j).voices).map((x) => ({ voiceId: str(x.voice_id), name: str(x.name), gender: gender(obj(x.labels).gender), languages: ['tr'] })),
    },
    models: { request: (c) => get(url(c, '/v1/models'), { 'xi-api-key': c.secret }), parse: (j) => (Array.isArray(j) ? j.map(obj) : []).map((x) => str(x.model_id)) },
    balance: {
      request: (c) => get(url(c, '/v1/user/subscription'), { 'xi-api-key': c.secret }),
      parse: (j) => {
        const x = obj(j)
        const used = num(x.character_count)
        const limit = num(x.character_limit)
        const reset = num(x.next_character_count_reset_unix)
        return [{ metric: 'CREDIT', used, limit, remaining: used !== null && limit !== null ? Math.max(limit - used, 0) : null, resetsAt: reset ? new Date(reset * 1000).toISOString() : null }]
      },
    },
  },
  {
    id: 'cartesia', voiceRequired: true, speed: [0.6, 1.5],
    synthesize: (c, i) => post(url(c, '/tts/bytes'), { ...bearer(c), 'cartesia-version': '2026-08-14' }, {
      model_id: i.model, transcript: i.text, voice: { id: i.voice }, language: i.language,
      output_format: { container: 'mp3', sample_rate: 44100, bit_rate: 128000 }, ...(i.speed !== 1 ? { generation_config: { speed: i.speed } } : {}),
    }),
    parse: raw(undefined, 'x-request-id'),
    check: (c) => get(url(c, '/voices?language=tr&limit=1'), { ...bearer(c), 'cartesia-version': '2026-08-14' }),
    voices: {
      request: (c) => get(url(c, '/voices?language=tr&limit=100'), { ...bearer(c), 'cartesia-version': '2026-08-14' }),
      parse: (j) => (Array.isArray(j) ? j.map(obj) : arr(obj(j).data)).map((x) => ({ voiceId: str(x.id), name: str(x.name), gender: gender(x.gender), languages: ['tr'] })),
    },
  },
  {
    // Tanınmayan model adı ücretli modele düşer: tek izinli model.
    id: 'fish-audio', voiceRequired: true, speed: [0.5, 2], onlyModels: ['s3-pro-free'],
    synthesize: (c, i) => post(url(c, '/v1/tts'), { ...bearer(c), model: i.model }, {
      text: i.text, reference_id: i.voice, format: 'mp3', ...(i.speed !== 1 ? { prosody: { speed: i.speed } } : {}),
    }),
    parse: raw(),
    check: (c) => get(url(c, '/apikey/self'), bearer(c)),
    voices: {
      request: (c) => get(url(c, '/model?language=tr&page_size=50'), bearer(c)),
      parse: (j) => arr(obj(j).items).map((x) => ({ voiceId: str(x._id), name: str(x.title), gender: 'UNKNOWN' as const, languages: ['tr'] })),
    },
  },
  {
    id: 'inworld', voiceRequired: true, speed: [0.5, 1.5], onlyModels: ['inworld-tts-2', 'inworld-tts-2-flash'],
    synthesize: (c, i) => post(url(c, '/tts/v1/voice'), { authorization: `Basic ${c.secret}` }, {
      text: i.text, voiceId: i.voice, modelId: i.model, language: locale(i.language), audioConfig: { audioEncoding: 'MP3', speakingRate: i.speed },
    }),
    parse: (r) => {
      const j = parseJson(r)
      const n = num(obj(j.usage).processedCharactersCount)
      return audio(fromBase64(j.audioContent), { units: n !== null ? { CHARACTER: n } : undefined })
    },
    check: (c) => get(url(c, `/voices/v1/voices?filter=${encodeURIComponent('lang_code="tr"')}`), { authorization: `Basic ${c.secret}` }),
    voices: {
      request: (c) => get(url(c, `/voices/v1/voices?filter=${encodeURIComponent('lang_code="tr"')}`), { authorization: `Basic ${c.secret}` }),
      parse: (j) => arr(obj(j).voices).map((x) => ({ voiceId: str(x.voiceId), name: str(x.displayName) || str(x.voiceId), gender: gender(x.gender), languages: ['tr'] })),
    },
  },
  {
    id: 'deepgram', voiceRequired: true, speed: null, onlyModels: ['flux'],
    synthesize: (c, i) => post(url(c, `/v2/speak?model=${encodeURIComponent(i.voice ?? '')}&encoding=mp3`), { authorization: `Token ${c.secret}` }, { text: i.text }),
    parse: raw(['CHARACTER', 'dg-char-count'], 'dg-request-id'),
    check: (c) => get(url(c, '/v1/projects'), { authorization: `Token ${c.secret}` }),
    balance: {
      request: (c) => {
        if (!/^[0-9a-f-]{36}$/i.test(c.config.projectId ?? '')) throw new AdapterError('INVALID_REQUEST')
        return get(url(c, `/v1/projects/${c.config.projectId}/balances`), { authorization: `Token ${c.secret}` })
      },
      parse: (j) => arr(obj(j).balances).filter((x) => str(x.units).toLowerCase() === 'usd').map((x) => ({ metric: 'USD' as const, remaining: num(x.amount), used: null, limit: null, resetsAt: null })),
    },
  },
  {
    id: 'speechify', voiceRequired: true, speed: null, onlyModels: ['simba-3.5'],
    synthesize: (c, i) => post(url(c, '/v1/audio/speech'), bearer(c), { input: i.text, voice_id: i.voice, model: i.model, audio_format: 'mp3', language: locale(i.language) }),
    parse: (r) => {
      const j = parseJson(r)
      const n = num(j.billable_characters_count)
      return audio(fromBase64(j.audio_data), { units: n !== null ? { CHARACTER: n } : undefined })
    },
    check: (c) => get(url(c, '/v1/audio/models'), bearer(c)),
    voices: {
      request: (c) => get(url(c, '/v1/voices?locale=tr-TR&model=simba-3.5'), bearer(c)),
      parse: (j) => (Array.isArray(j) ? j.map(obj) : arr(obj(j).voices)).map((x) => ({ voiceId: str(x.id), name: str(x.display_name) || str(x.id), gender: gender(x.gender), languages: ['tr'] })),
    },
    balance: {
      request: (c) => get(url(c, '/v1/workspaces/current/balance'), bearer(c)),
      parse: (j) => [{ metric: 'USD', remaining: num(obj(j).available_usd), used: null, limit: null, resetsAt: null }],
    },
  },
  {
    id: 'murf', voiceRequired: true, speed: [0.5, 1.5], onlyModels: ['GEN3'],
    synthesize: (c, i) => post(url(c, '/v1/speech/generate'), { 'api-key': c.secret }, {
      text: i.text, voiceId: i.voice, modelVersion: i.model, locale: locale(i.language), format: 'MP3', rate: Math.round((i.speed - 1) * 100), encodeAsBase64: true,
    }),
    parse: (r) => audio(fromBase64(parseJson(r).encodedAudio)),
    check: (c) => get(url(c, '/v1/speech/voices?model=gen3'), { 'api-key': c.secret }),
  },
  {
    id: 'voice-rss', voiceRequired: false, speed: [0.5, 1.5], maxBytes: 100_000,
    synthesize: (c, i) => ({
      method: 'POST', url: url(c, '/'), headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ key: c.secret, src: i.text, hl: locale(i.language).toLowerCase(), ...(i.voice ? { v: i.voice } : {}), r: String(Math.round((i.speed - 1) * 20)), c: 'MP3', f: '24khz_16bit_mono' }).toString(),
    }),
    parse: (r) => {
      const head = r.body.subarray(0, 200).toString('latin1')
      if (head.startsWith('ERROR')) {
        throw new AdapterError(/limit|exceed|subscription/i.test(head) ? 'QUOTA_EXHAUSTED' : /key/i.test(head) ? 'INVALID_CREDENTIAL' : 'PROVIDER_ERROR')
      }
      return audio(r.body)
    },
  },
  {
    // Model yazılmazsa ücretli model çalışır: tek izinli model.
    id: 'patientdesk', voiceRequired: true, speed: null, onlyModels: ['antalia-mini'],
    synthesize: (c, i) => post(url(c, '/v1/audio/speech'), bearer(c), { model: i.model, input: i.text, voice: i.voice, response_format: 'mp3' }),
    parse: (r) => {
      const s = num(r.headers['x-audio-seconds'])
      const n = num(r.headers['x-characters'])
      return audio(r.body, { units: { ...(s !== null ? { AUDIO_SECOND: s } : {}), ...(n !== null ? { CHARACTER: n } : {}) }, upstreamRequestId: r.headers['x-request-id'] })
    },
    check: (c) => get(url(c, '/v1/alania/usage'), bearer(c)),
  },
  {
    id: 'onysoft', voiceRequired: false, speed: [0.25, 4], onlyModels: ['ema/ema-lightning'],
    synthesize: (c, i) => post(url(c, '/v1/audio/speech'), bearer(c), { model: i.model, input: i.text, response_format: 'mp3', speed: i.speed }),
    parse: raw(),
    check: (c) => get(url(c, '/v1/balance'), bearer(c)),
  },
  {
    id: 'ditfa', voiceRequired: false, speed: null, onlyModels: ['ditfa/fa-tts-v1'],
    synthesize: (c, i) => post(url(c, '/v1/audio/speech'), bearer(c), { model: i.model, input: i.text, voice: i.voice ?? 'default', response_format: 'mp3' }),
    parse: raw(undefined, 'x-request-id'),
    check: (c) => get(url(c, '/v1/key'), bearer(c)),
  },
  {
    id: 'sonex-labs', voiceRequired: true, speed: [0.5, 2],
    synthesize: (c, i) => post(url(c, '/v1/speech'), bearer(c), { text: i.text, voice_id: i.voice, output_format: 'mp3', speed: i.speed }),
    // X-Chars-Billed karakterdir, kredi değil: kredi sayacı tahminle kapanır.
    parse: (r) => ({ ...raw(['CHARACTER', 'x-chars-billed'])(r), actualVoice: r.headers['x-voice-fallback'] || undefined }),
    check: (c) => get(url(c, '/v1/balance'), bearer(c)),
    voices: {
      request: (c) => get(url(c, '/v1/voices'), bearer(c)),
      parse: (j) => (Array.isArray(j) ? j.map(obj) : arr(obj(j).voices)).map((x) => ({ voiceId: str(x.id) || str(x.voice_id), name: str(x.name), gender: gender(x.gender), languages: [] })),
    },
  },
]

const BY_ID = new Map(LIST.map((a) => [a.id, a]))
const POLLY_REGIONS = ['eu-central-1', 'eu-north-1']
export const getTtsAdapter = (id: string | null | undefined): TtsAdapter | undefined => (id ? BY_ID.get(id) : undefined)
export const adapterIds = () => [...BY_ID.keys()]

/**
 * Anahtarın gönderileceği adres koddan gelir, veritabanından DEĞİL: kayıttaki adres değiştirilse
 * bile anahtar başka bir sunucuya gitmez.
 */
export function endpointFor(adapterId: string | null, config: Record<string, string>): { baseUrl: string; hosts: string[] } {
  const p = adapterId && BY_ID.has(adapterId) ? catalogProvider(adapterId) : undefined
  if (!p) throw new AdapterError('INVALID_REQUEST')
  if (adapterId === 'azure-speech') {
    const baseUrl = azureHost({ baseUrl: '', config, secret: '' })
    return { baseUrl, hosts: [new URL(baseUrl).hostname] }
  }
  // Ücretsiz Plan'daki AWS hesabı tek bölgeye bağlıdır; yalnız bilinen bölgeler kabul edilir.
  if (adapterId === 'aws-polly') {
    const region = config.region?.trim() || 'eu-central-1'
    if (!POLLY_REGIONS.includes(region)) throw new AdapterError('INVALID_REQUEST')
    const host = `polly.${region}.amazonaws.com`
    return { baseUrl: `https://${host}`, hosts: [host] }
  }
  return { baseUrl: p.baseUrl, hosts: p.allowedHosts }
}

/** HTTP durumunun güvenli karşılığı. Gövde yalnız sınıflandırma için okunur, saklanmaz. */
export function classifyError(r: UpstreamResponse): UpstreamError {
  const text = r.body.subarray(0, 2000).toString('utf8').toLowerCase()
  // AWS hata türünü başlıkta verir; hız sınırını 400, geçersiz anahtarı 403 ile döndürür.
  const aws = r.headers['x-amzn-errortype'] ?? ''
  if (/Throttl|TooManyRequests/i.test(aws)) return 'RATE_LIMITED'
  if (/UnrecognizedClient|InvalidSignature|InvalidClientTokenId|IncompleteSignature|MissingAuthenticationToken/i.test(aws)) return 'INVALID_CREDENTIAL'
  if (r.status === 401) return 'INVALID_CREDENTIAL'
  if (r.status === 402) return 'QUOTA_EXHAUSTED'
  if (r.status === 403) return /quota|credit|limit exceeded/.test(text) ? 'QUOTA_EXHAUSTED' : /licen|commercial|plan/.test(text) ? 'LICENSE_RESTRICTED' : 'FORBIDDEN'
  if (r.status === 404 || r.status === 410) return 'MODEL_UNAVAILABLE'
  if (r.status === 429) return /quota|credit|daily|monthly/.test(text) ? 'QUOTA_EXHAUSTED' : 'RATE_LIMITED'
  if (r.status === 400 && /api[ _-]?key/.test(text)) return 'INVALID_CREDENTIAL'
  if (r.status === 502 || r.status === 503 || r.status === 504) return 'TEMPORARILY_UNAVAILABLE'
  if (r.status >= 400 && r.status < 500) return 'INVALID_REQUEST'
  return 'PROVIDER_ERROR'
}
