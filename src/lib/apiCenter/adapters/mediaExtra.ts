/**
 * Görsel, video, müzik, ses efekti, yazıya dökme ve açık arşiv bağdaştırıcılarının ikinci grubu (NH-AI-PROVIDER-2027).
 * Çoğu ücretlidir: bağdaştırıcının varlığı kullanım izni değildir, ücret kilidi yönlendiricidedir.
 *
 * Biçimler 30 Ara 2026'da resmî belgelerden alındı; canlı anahtarla denenmeden VERIFIED sayılmaz.
 */
import 'server-only'
import { createSign, randomUUID } from 'node:crypto'
import type { Metric, UpstreamError } from '../types'
import type { UpstreamResponse } from '../upstream'
import {
  arr, base64, bearer, byUnit, get, http, isImage, link, needUpload, num, obj, post, postForm, ratio, soft, str, taskOf, url,
  type Json, type MediaAdapter, type MediaInput, type MediaStart, type SpeechSegment, type StockItem,
} from './mediaKit'
import { AdapterError, getTtsAdapter, parseJson, type AdapterContext } from './tts'

/** 402 ve «bakiye yetersiz» her serviste hakkın bittiği anlamına gelir. */
const paid = (r: UpstreamResponse): UpstreamError | null =>
  r.status === 402 || (r.status >= 400 && /insufficient[_ ]?(quota|balance|credit|fund)|not enough credits|exhausted balance/i.test(r.body.subarray(0, 4000).toString('utf8'))) ? 'QUOTA_EXHAUSTED' : r.status === 422 ? 'INVALID_REQUEST' : http(r)
/** Olmayan bir işi soran denetim: «iş yok» yanıtı anahtarın geçerli olduğunu gösterir. */
const missingIsOk = (r: UpstreamResponse) => ([400, 404, 422].includes(r.status) ? null : paid(r))
/** Google süre biçimi: «5400.500s» → saat */
/** Süreyi saate çevirir. Kaggle canlıda `{ seconds, nanos }` nesnesi, resmî istemcisinde "151.500s" yazısı kullanır. */
const hours = (x: unknown) => {
  const m = /^(\d+(?:\.\d+)?)s$/.exec(str(x))
  if (m) return Number(m[1]) / 3600
  const seconds = num(obj(x).seconds)
  return seconds === null ? null : (seconds + (num(obj(x).nanos) ?? 0) / 1e9) / 3600
}
const jpeg = (i: MediaInput) => i.image?.dataUri.split(',')[1] ?? ''
const whole = (i: MediaInput) => Math.round(i.seconds)

/** Sözcük zamanlarından cümle parçaları kurar: nokta, uzun sus payı ya da 12 saniye böler. `unit`: 1 saniyenin kaç birim olduğu. */
export function fromWords(words: Json[], text: (w: Json) => string, unit = 1): { segments: SpeechSegment[] } {
  const out: SpeechSegment[] = []
  let open: SpeechSegment | null = null
  for (const w of words) {
    const s = num(w.start)
    const e = num(w.end)
    const t = text(w).trim()
    if (s === null || e === null || !t) continue
    const start = s / unit
    const end = e / unit
    if (open && (start - open.end > 0.7 || end - open.start > 12)) { out.push(open); open = null }
    open = open ? { start: open.start, end, text: `${open.text} ${t}` } : { start, end, text: t }
    if (/[.!?…]$/.test(t)) { out.push(open); open = null }
  }
  if (open) out.push(open)
  return { segments: out.filter((x) => x.end > x.start) }
}

// ── Gemini (interactions) ─────────────────────────────────────────────────
export const geminiHeaders = (c: AdapterContext) => ({ 'x-goog-api-key': c.secret, 'api-revision': '2026-05-20' })
export const geminiParts = (j: Json): Json[] => arr(j.steps).filter((s) => s.type === 'model_output').flatMap((s) => arr(s.content))
const geminiFile = (r: UpstreamResponse, type: string): MediaStart => {
  const part = geminiParts(parseJson(r)).find((x) => x.type === type)
  if (!part) throw new AdapterError('PROVIDER_ERROR')
  if (part.data) return { file: base64(part.data) }
  // Büyük dosya adresle döner; indirmek anahtar istediği için dosya kimliği iş gibi yoklanır.
  return taskOf(/\/files\/([a-z0-9_-]+)/i.exec(str(part.uri))?.[1])
}

// ── Vertex: hizmet hesabı ─────────────────────────────────────────────────
const VERTEX = 'https://us-central1-aiplatform.googleapis.com'
export function serviceJwt(secret: string, now = Math.floor(Date.now() / 1000)): string {
  let k: Json
  try { k = obj(JSON.parse(secret)) } catch { throw new AdapterError('INVALID_CREDENTIAL') }
  const email = str(k.client_email)
  const key = str(k.private_key)
  if (!email || !key.includes('PRIVATE KEY')) throw new AdapterError('INVALID_CREDENTIAL')
  const enc = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url')
  const body = `${enc({ alg: 'RS256', typ: 'JWT', kid: str(k.private_key_id) })}.${enc({ iss: email, sub: email, aud: `${VERTEX}/`, iat: now, exp: now + 3600 })}`
  try {
    return `${body}.${createSign('RSA-SHA256').update(body).sign(key, 'base64url')}`
  } catch {
    throw new AdapterError('INVALID_CREDENTIAL')
  }
}
const veoModel = (c: AdapterContext, model: string) => {
  const project = c.config.projectId ?? ''
  if (!/^[a-z][a-z0-9-]{4,29}$/.test(project)) throw new AdapterError('INVALID_REQUEST')
  return { url: `${VERTEX}/v1/projects/${project}/locations/us-central1/publishers/google/models/${model}`, name: `projects/${project}/locations/us-central1/publishers/google/models/${model}` }
}
const veoSeconds = (i: MediaInput) => [4, 6, 8].find((x) => x >= i.seconds) ?? 8
const veoPoll = (c: AdapterContext, model: string, id: string) => {
  const v = veoModel(c, model)
  return post(`${v.url}:fetchPredictOperation`, { authorization: `Bearer ${serviceJwt(c.secret)}` }, { operationName: `${v.name}/operations/${id}` })
}

// ── Black Forest Labs: yoklama bölgesel adreste olabilir ──────────────────
export const BFL_HOSTS = ['api.bfl.ai', 'api.eu.bfl.ai', 'api.us.bfl.ai', ...[1, 2, 3, 4].flatMap((n) => [`api.eu${n}.bfl.ai`, `api.us${n}.bfl.ai`])]
const bflKey = (c: AdapterContext) => ({ 'x-key': c.secret })
const side = (n: number, step: number) => Math.max(256, Math.round(n / step) * step)

// ── fal: durum adresi uygulama adını ister ────────────────────────────────
const FAL_APP: Record<string, string> = { 'fal-ai/flux-2/klein/4b': 'flux-2', 'fal-ai/wan/v2.7/text-to-video': 'wan' }
const falKey = (c: AdapterContext) => ({ authorization: `Key ${c.secret}` })
const falSplit = (task: string) => {
  const [app, id] = task.split(':')
  if (!Object.values(FAL_APP).includes(app ?? '') || !/^[a-z0-9-]{8,80}$/i.test(id ?? '')) throw new AdapterError('INVALID_REQUEST')
  return `/fal-ai/${app}/requests/${id}`
}

// ── Runway ────────────────────────────────────────────────────────────────
const RUNWAY = { gen4_turbo: [2, 10], 'gen4.5': [2, 10], wan3: [2, 30], 'kling3.0_standard': [3, 15], hailuo3: [5, 15], seedance2_mini: [4, 15] } as const
const runwayKey = (c: AdapterContext) => ({ ...bearer(c), 'x-runway-version': '2024-11-06' })

const LUMA_CREDITS = { image: 14, five: 100, ten: 300 }
const strip = (html: unknown) => str(html).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200)

const MODAL = { image: 'flux2-klein-4b', video: 'wan22-5b', music: 'ace-step-15' } as const
/** Uygulama yayında değilken Modal'ın kendisi 404 döner. */
const modalProblem = (r: UpstreamResponse): UpstreamError | null => (r.status === 404 ? 'MODEL_UNAVAILABLE' : http(r))

export const EXTRA_MEDIA: MediaAdapter[] = [
  {
    // Metin modelleri adapters/text.ts içindedir; aynı kayıtta birleşir.
    id: 'google-gemini-tts', models: ['gemini-nano-banana-3', 'gemini-nano-banana-2.1', 'gemini-3-pro-image', 'gemini-omni-1.2-flash', 'lyria-4', 'lyria-3.5', 'lyria-3-clip-preview'], problem: paid,
    fits: (i) => (i.model.startsWith('lyria-3-clip') ? i.seconds <= 30 : i.model.startsWith('gemini-omni') ? i.seconds >= 3 && i.seconds <= 15 && ratio(i) !== '1:1' : true),
    usage: (i) => (i.model.startsWith('lyria') ? { REQUEST: 1 } : byUnit(i)),
    start: (c, i) => {
      const go = (input: unknown, format: Json) => post(url(c, '/v1beta/interactions'), geminiHeaders(c), { model: i.model, input, store: false, response_format: format })
      if (i.model.startsWith('lyria')) return go(i.lyrics ? `${i.prompt}\n\nLyrics (${i.language ?? 'tr'}):\n${i.lyrics}` : `${i.prompt}\n\nInstrumental only, no vocals. About ${whole(i)} seconds.`, { type: 'audio', mime_type: 'audio/mp3' })
      const input = i.image ? [{ type: 'image', mime_type: 'image/jpeg', data: jpeg(i) }, { type: 'text', text: i.prompt }] : i.prompt
      return isImage(i) ? go(input, { type: 'image', mime_type: 'image/jpeg', aspect_ratio: ratio(i), image_size: '1K' }) : go(input, { type: 'video', duration: `${whole(i)}s`, aspect_ratio: ratio(i), resolution: '720p' })
    },
    parseStart: (r) => {
      const type = ['image', 'video', 'audio'].find((t) => geminiParts(parseJson(r)).some((x) => x.type === t && (x.data || x.uri)))
      if (!type) throw new AdapterError('PROVIDER_ERROR')
      return geminiFile(r, type)
    },
    poll: (c, t) => ({ method: 'GET', url: url(c, `/v1beta/files/${encodeURIComponent(t)}:download?alt=media`), headers: geminiHeaders(c) }),
    parsePoll: (r) => (r.body.length > 1000 && !/json/i.test(r.headers['content-type'] ?? '') ? { state: 'done', file: { bytes: r.body } } : { state: 'running' }),
    check: (c) => get(url(c, '/v1beta/models?pageSize=1'), geminiHeaders(c)), checkProblem: http,
    modelList: { request: (c) => get(url(c, '/v1beta/models?pageSize=200'), geminiHeaders(c)), parse: (j) => arr(obj(j).models).map((x) => str(x.name).replace(/^models\//, '')) },
  },
  {
    id: 'openai', models: ['gpt-image-2.6-flare'], usage: byUnit, problem: paid,
    start: (c, i) => post(url(c, '/v1/images/generations'), bearer(c), { model: i.model, prompt: i.prompt, n: 1, quality: 'medium', size: ratio(i) === '1:1' ? '1024x1024' : ratio(i) === '16:9' ? '1536x1024' : '1024x1536' }),
    parseStart: (r) => ({ file: base64(arr(parseJson(r).data)[0]?.b64_json) }),
    check: (c) => get(url(c, '/v1/models'), bearer(c)), checkProblem: http,
  },
  {
    id: 'black-forest-labs', models: ['flux-2-klein-4b', 'flux-2-pro', 'flux-3-image-klein', 'flux-3.1-video'], usage: byUnit, problem: paid,
    fits: (i) => (i.model === 'flux-3.1-video' ? i.seconds >= 5 && i.seconds <= 20 : isImage(i)),
    start: (c, i) => post(url(c, `/v1/${i.model}`), bflKey(c), i.model === 'flux-3.1-video'
      ? { prompt: i.prompt, mode: 'fast', aspect_ratio: i.image ? 'auto' : ratio(i), duration: whole(i), resolution: 'hd', ...(i.image ? { start_frame: jpeg(i) } : {}) }
      : i.model === 'flux-3-image-klein' ? { prompt: i.prompt, aspect_ratio: ratio(i), resolution: '1k', output_format: 'jpeg' } : { prompt: i.prompt, width: side(i.width, 16), height: side(i.height, 16), output_format: 'jpeg' }),
    parseStart: (r) => {
      const j = parseJson(r)
      const host = /^https:\/\/([a-z0-9.]+)\//.exec(str(j.polling_url))?.[1] ?? BFL_HOSTS[0]!
      if (!BFL_HOSTS.includes(host)) throw new AdapterError('BLOCKED_HOST')
      return taskOf(`${host}:${str(j.id)}`)
    },
    poll: (c, t) => {
      const at = t.indexOf(':')
      const host = t.slice(0, at)
      if (!BFL_HOSTS.includes(host)) throw new AdapterError('BLOCKED_HOST')
      return get(`https://${host}/v1/get_result?${new URLSearchParams({ id: t.slice(at + 1) })}`, bflKey(c))
    },
    parsePoll: (r) => {
      const j = parseJson(r)
      const s = str(j.status)
      const cost = num(j.cost)
      if (s === 'Ready') return { state: 'done', file: link(obj(j.result).sample), ...(cost !== null ? { actual: { USD: cost / 100 } } : {}) }
      if (/Moderated/.test(s)) return { state: 'failed', code: 'INVALID_REQUEST' }
      return s === 'Error' || s === 'Task not found' ? { state: 'failed', code: 'PROVIDER_ERROR' } : { state: 'running' }
    },
    check: (c) => get(url(c, '/v1/credits'), bflKey(c)), checkProblem: http,
    balance: { request: (c) => get(url(c, '/v1/credits'), bflKey(c)), parse: (j) => [{ metric: 'CREDIT', remaining: num(obj(j).credits), used: null, limit: null, resetsAt: null }] },
  },
  {
    id: 'recraft', models: ['recraftv4_1_flash_v2', 'recraftv4_1'], usage: byUnit, problem: paid,
    start: (c, i) => post(url(c, '/v1/images/generations'), bearer(c), { prompt: i.prompt.slice(0, 1000), model: i.model, size: ratio(i), n: 1, response_format: 'url' }),
    parseStart: (r) => ({ file: link(arr(parseJson(r).data)[0]?.url) }),
    check: (c) => get(url(c, '/v1/users/me'), bearer(c)), checkProblem: http,
    balance: { request: (c) => get(url(c, '/v1/users/me'), bearer(c)), parse: (j) => [{ metric: 'CREDIT', remaining: num(obj(j).credits), used: null, limit: null, resetsAt: null }] },
  },
  {
    id: 'fal', models: Object.keys(FAL_APP), usage: byUnit, problem: paid,
    fits: (i) => (isImage(i) ? i.width * i.height <= 3_000_000 : !i.image && i.seconds >= 2 && i.seconds <= 15),
    start: (c, i) => post(url(c, `/${i.model}`), falKey(c), isImage(i) ? { prompt: i.prompt, image_size: { width: i.width, height: i.height }, num_images: 1, output_format: 'jpeg' } : { prompt: i.prompt, aspect_ratio: ratio(i), resolution: '720p', duration: whole(i) }),
    parseStart: (r) => {
      const j = parseJson(r)
      const app = /\/fal-ai\/([a-z0-9-]+)\/requests\//.exec(str(j.status_url))?.[1]
      return taskOf(`${app ?? ''}:${str(j.request_id)}`)
    },
    // Sonuç ucu iş bitmeden 400 verir; durum ayrıca sorulmaz.
    poll: (c, t) => get(url(c, falSplit(t)), falKey(c)),
    parsePoll: (r) => {
      const j = parseJson(r)
      const file = arr(j.images)[0]?.url ?? obj(j.video).url
      return file ? { state: 'done', file: link(file) } : { state: 'running' }
    },
    check: (c) => get(url(c, `/fal-ai/flux-2/requests/${randomUUID()}/status`), falKey(c)), checkProblem: missingIsOk,
  },
  {
    id: 'replicate', models: ['black-forest-labs/flux-1.1-pro', 'black-forest-labs/flux-dev'], usage: byUnit, problem: paid,
    start: (c, i) => post(url(c, `/v1/models/${i.model}/predictions`), bearer(c), { input: { prompt: i.prompt, aspect_ratio: ratio(i), output_format: 'jpg' } }),
    parseStart: (r) => taskOf(parseJson(r).id),
    poll: (c, t) => get(url(c, `/v1/predictions/${encodeURIComponent(t)}`), bearer(c)),
    parsePoll: (r) => {
      const j = parseJson(r)
      if (j.status === 'succeeded') return { state: 'done', file: link(Array.isArray(j.output) ? j.output[0] : j.output) }
      return j.status === 'failed' || j.status === 'canceled' ? { state: 'failed', code: 'PROVIDER_ERROR' } : { state: 'running' }
    },
    check: (c) => get(url(c, '/v1/account'), bearer(c)), checkProblem: http,
  },
  {
    id: 'runway', models: Object.keys(RUNWAY), usage: (i) => ({ VIDEO_SECOND: whole(i) }), problem: paid,
    fits: (i) => {
      const [min, max] = RUNWAY[i.model as keyof typeof RUNWAY]
      return whole(i) >= min && whole(i) <= max && (i.model !== 'gen4_turbo' || Boolean(i.image)) && (i.model !== 'gen4.5' || ratio(i) !== '1:1')
    },
    start: (c, i) => post(url(c, i.image ? '/v1/image_to_video' : '/v1/text_to_video'), runwayKey(c), {
      model: i.model, promptText: i.prompt.slice(0, 1000), duration: whole(i), ...(i.image ? { promptImage: i.model === 'hailuo3' || i.model === 'wan3' || i.model === 'seedance2_mini' ? [{ uri: i.image.dataUri, position: 'first' }] : i.image.dataUri } : {}),
      ...(i.model === 'hailuo3' ? { resolution: '768p', ratio: ratio(i) } : { ratio: ratio(i) === '1:1' ? '960:960' : ratio(i) === '16:9' ? '1280:720' : '720:1280' }),
      // Sesli üretim daha pahalıdır; sesi zaten kendi spikerimiz okur.
      ...(['wan3', 'kling3.0_standard', 'seedance2_mini'].includes(i.model) ? { audio: false } : {}),
    }),
    parseStart: (r) => taskOf(parseJson(r).id),
    poll: (c, t) => get(url(c, `/v1/tasks/${encodeURIComponent(t)}`), runwayKey(c)),
    parsePoll: (r) => {
      const j = parseJson(r)
      const credits = num(obj(j.cost).credits)
      if (j.status === 'SUCCEEDED') return { state: 'done', file: link(Array.isArray(j.output) ? j.output[0] : null), ...(credits !== null ? { actual: { USD: credits / 100 } } : {}) }
      return j.status === 'FAILED' || j.status === 'CANCELLED' ? { state: 'failed', code: /SAFETY|INPUT/i.test(str(j.failureCode)) ? 'INVALID_REQUEST' : 'PROVIDER_ERROR' } : { state: 'running' }
    },
    check: (c) => get(url(c, '/v1/organization'), runwayKey(c)), checkProblem: http,
    balance: { request: (c) => get(url(c, '/v1/organization'), runwayKey(c)), parse: (j) => [{ metric: 'CREDIT', remaining: num(obj(j).creditBalance), used: null, limit: null, resetsAt: null }] },
  },
  {
    id: 'luma', models: ['ray-3.2', 'uni-1'], problem: paid,
    fits: (i) => (i.model === 'uni-1' ? isImage(i) : i.seconds > 0 && i.seconds <= (i.image ? 5 : 10)),
    usage: (i): Partial<Record<Metric, number>> => (isImage(i) ? { IMAGE: 1, CREDIT: LUMA_CREDITS.image } : { VIDEO_SECOND: i.seconds <= 5 ? 5 : 10, CREDIT: i.seconds <= 5 ? LUMA_CREDITS.five : LUMA_CREDITS.ten }),
    start: (c, i) => post(url(c, '/v1/generations'), bearer(c), isImage(i)
      ? { model: i.model, prompt: i.prompt, aspect_ratio: ratio(i) }
      : { model: i.model, type: 'video', prompt: i.prompt, aspect_ratio: ratio(i), video: { resolution: '720p', duration: i.seconds <= 5 ? '5s' : '10s', ...(i.image ? { start_frame: { data: jpeg(i), media_type: 'image/jpeg' } } : {}) } }),
    parseStart: (r) => taskOf(parseJson(r).id),
    poll: (c, t) => get(url(c, `/v1/generations/${encodeURIComponent(t)}`), bearer(c)),
    parsePoll: (r) => {
      const j = parseJson(r)
      const credits = num(obj(j.usage).credits_charged)
      if (j.state === 'completed') return { state: 'done', file: link(arr(j.output)[0]?.url), ...(credits !== null ? { actual: { CREDIT: credits } } : {}) }
      return j.state === 'failed' ? { state: 'failed', code: /moderat|content|safety/i.test(str(j.failure_code)) ? 'INVALID_REQUEST' : 'PROVIDER_ERROR' } : { state: 'running' }
    },
    check: (c) => get(url(c, `/v1/generations/${randomUUID()}`), bearer(c)), checkProblem: missingIsOk,
  },
  {
    id: 'google-vertex', models: ['veo-3.1-lite-generate-001', 'veo-3.1-fast-generate-001', 'veo-3.1-generate-001'], usage: (i) => ({ VIDEO_SECOND: veoSeconds(i) }), problem: paid,
    fits: (i) => i.seconds > 0 && i.seconds <= 8 && ratio(i) !== '1:1',
    start: (c, i) => post(`${veoModel(c, i.model).url}:predictLongRunning`, { authorization: `Bearer ${serviceJwt(c.secret)}` }, {
      instances: [{ prompt: i.prompt, ...(i.image ? { image: { bytesBase64Encoded: jpeg(i), mimeType: 'image/jpeg' } } : {}) }],
      parameters: { aspectRatio: ratio(i), durationSeconds: veoSeconds(i), resolution: '720p', sampleCount: 1, generateAudio: false },
    }),
    parseStart: (r) => {
      const [, model, id] = /models\/([a-z0-9.-]+)\/operations\/([A-Za-z0-9-]+)$/.exec(str(parseJson(r).name)) ?? []
      return taskOf(model && id ? `${model}:${id}` : '')
    },
    poll: (c, t) => { const [model, id] = t.split(':'); return veoPoll(c, model ?? '', id ?? '') },
    parsePoll: (r) => {
      const j = parseJson(r)
      if (j.error) return { state: 'failed', code: 'PROVIDER_ERROR' }
      if (!j.done) return { state: 'running' }
      const v = arr(obj(j.response).videos)[0]
      return v?.bytesBase64Encoded ? { state: 'done', file: base64(v.bytesBase64Encoded) } : { state: 'failed', code: 'INVALID_REQUEST' }
    },
    check: (c) => veoPoll(c, 'veo-3.1-lite-generate-001', randomUUID()), checkProblem: missingIsOk,
  },
  {
    id: 'elevenlabs', models: ['music_v2_5', 'eleven_text_to_sound_v2', 'scribe_v3'], problem: paid,
    fits: (i) => (i.model === 'music_v2_5' ? i.seconds >= 3 && i.seconds <= 600 : i.model === 'scribe_v3' ? Boolean(i.upload) : i.seconds >= 0.5 && i.seconds <= 30),
    usage: (i) => ({ AUDIO_SECOND: i.seconds }),
    start: (c, i) => {
      const key = { 'xi-api-key': c.secret }
      if (i.model === 'scribe_v3') return postForm(url(c, '/v1/speech-to-text'), key, { model_id: i.model, timestamps_granularity: 'word', tag_audio_events: 'false', ...(i.language ? { language_code: i.language } : {}) }, { file: needUpload(i) })
      if (i.model === 'music_v2_5') return post(url(c, '/v1/music'), key, { prompt: i.lyrics ? `${i.prompt}\n\n${i.lyrics}` : i.prompt, music_length_ms: Math.round(i.seconds * 1000), model_id: i.model, force_instrumental: !i.lyrics })
      return post(url(c, '/v1/sound-generation'), key, { text: i.prompt, duration_seconds: i.seconds, model_id: i.model })
    },
    parseStart: (r) => {
      if (/json/i.test(r.headers['content-type'] ?? '')) return fromWords(arr(parseJson(r).words).filter((w) => w.type === 'word'), (w) => str(w.text))
      if (r.body.length < 1000) throw new AdapterError('PROVIDER_ERROR')
      return { file: { bytes: r.body } }
    },
    check: (c) => getTtsAdapter('elevenlabs')!.check!(c), checkProblem: http,
  },
  {
    id: 'deepgram', models: ['nova-3'], usage: (i) => ({ AUDIO_SECOND: i.seconds }), problem: paid, fits: (i) => Boolean(i.upload),
    start: (c, i) => ({ method: 'POST', url: url(c, `/v1/listen?${new URLSearchParams({ model: i.model, language: i.language ?? 'tr', smart_format: 'true', utterances: 'true', mip_opt_out: 'true' })}`), headers: { authorization: `Token ${c.secret}`, 'content-type': needUpload(i).type }, body: needUpload(i).bytes }),
    parseStart: (r) => ({ segments: arr(obj(parseJson(r).results).utterances).flatMap((u) => { const [start, end, text] = [num(u.start), num(u.end), str(u.transcript).trim()]; return start !== null && end !== null && end > start && text ? [{ start, end, text }] : [] }) }),
    check: (c) => getTtsAdapter('deepgram')!.check!(c), checkProblem: http,
  },
  {
    id: 'assemblyai', models: ['universal-2'], usage: (i) => ({ AUDIO_SECOND: i.seconds }), problem: paid, fits: (i) => Boolean(i.upload),
    prepare: {
      request: (c, i) => ({ method: 'POST', url: url(c, '/v2/upload'), headers: { authorization: c.secret, 'content-type': 'application/octet-stream' }, body: needUpload(i).bytes }),
      parse: (r) => { const f = link(parseJson(r).upload_url); return 'url' in f ? f.url : '' },
    },
    start: (c, i) => post(url(c, '/v2/transcript'), { authorization: c.secret }, { audio_url: i.prepared, speech_models: [i.model], language_code: i.language ?? 'tr' }),
    parseStart: (r) => taskOf(parseJson(r).id),
    poll: (c, t) => get(url(c, `/v2/transcript/${encodeURIComponent(t)}`), { authorization: c.secret }),
    parsePoll: (r) => {
      const j = parseJson(r)
      return j.status === 'completed' ? { state: 'done', ...fromWords(arr(j.words), (w) => str(w.text), 1000) } : j.status === 'error' ? { state: 'failed', code: 'PROVIDER_ERROR' } : { state: 'running' }
    },
    check: (c) => get(url(c, '/v2/transcript?limit=1'), { authorization: c.secret }), checkProblem: http,
  },
  {
    // Tek parça metin döndürür, cümle zamanı vermez; bu yüzden en son denenir.
    id: 'azure-speech', models: ['azure-stt-short'], usage: (i) => ({ AUDIO_SECOND: Math.ceil(i.seconds) }), problem: paid, last: true,
    fits: (i) => i.seconds > 0 && i.seconds < 60 && i.upload?.type === 'audio/wav',
    start: (c, i) => ({
      method: 'POST', url: url(c, `/speech/recognition/conversation/cognitiveservices/v1?${new URLSearchParams({ language: i.language === 'en' ? 'en-US' : 'tr-TR' })}`),
      headers: { 'ocp-apim-subscription-key': c.secret, 'content-type': 'audio/wav; codecs=audio/pcm; samplerate=16000', accept: 'application/json' }, body: needUpload(i).bytes,
    }),
    parseStart: (r) => {
      const j = parseJson(r)
      const start = (num(j.Offset) ?? 0) / 1e7
      const text = str(j.DisplayText).trim()
      if (j.RecognitionStatus !== 'Success' && j.RecognitionStatus !== 'NoMatch') throw new AdapterError('PROVIDER_ERROR')
      return { segments: text ? [{ start, end: start + Math.max(0.5, (num(j.Duration) ?? 0) / 1e7), text }] : [] }
    },
    check: (c) => getTtsAdapter('azure-speech')!.check!(c), checkProblem: http,
  },
  {
    id: 'mistral', models: ['voxtral-mini-transcribe-3'], usage: (i) => ({ AUDIO_SECOND: i.seconds }), problem: paid, fits: (i) => Boolean(i.upload),
    start: (c, i) => postForm(url(c, '/v1/audio/transcriptions'), bearer(c), { model: i.model, timestamp_granularities: 'segment' }, { file: needUpload(i) }),
    parseStart: (r) => ({ segments: arr(parseJson(r).segments).flatMap((s) => { const [start, end, text] = [num(s.start), num(s.end), str(s.text).trim()]; return start !== null && end !== null && end > start && text ? [{ start, end, text }] : [] }) }),
    check: (c) => get(url(c, '/v1/models'), bearer(c)), checkProblem: http,
  },
  {
    id: 'wikimedia-commons', models: ['commons-search'], usage: () => ({}),
    // Sunucu doluyken HTTP 200 içinde hata döndürüyor.
    problem: (r) => { const code = str(obj(soft(r).error).code); return /too-busy|maxlag|readonly/i.test(code) ? 'TEMPORARILY_UNAVAILABLE' : code ? 'PROVIDER_ERROR' : http(r) },
    search: {
      request: (c, q) => {
        if (q.kind === 'video') throw new AdapterError('INVALID_REQUEST')
        return get(`${url(c, '/w/api.php')}?${new URLSearchParams({
          action: 'query', format: 'json', formatversion: '2', maxlag: '5', prop: 'imageinfo', iiprop: 'url|size|mime|user|extmetadata', iiurlwidth: '1920', iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|ImageDescription|UsageTerms',
          ...(q.id ? { pageids: q.id } : { generator: 'search', gsrnamespace: '6', gsrlimit: '40', gsrsearch: `${q.q.slice(0, 100)} filetype:bitmap` }),
        })}`, { 'user-agent': 'media-library/1.0' })
      },
      parse: (r) => arr(obj(parseJson(r).query).pages).flatMap((p): StockItem[] => {
        const i = arr(p.imageinfo)[0] ?? {}
        const x = obj(i.extmetadata)
        const meta = (k: string) => strip(obj(x[k]).value)
        const [width, height] = [num(i.width) ?? 0, num(i.height) ?? 0]
        const license = meta('LicenseShortName')
        // Lisansı yazmayan dosya listeye girmez.
        if (!/^image\/(jpeg|png|webp)$/.test(str(i.mime)) || width < 800 || !license || !i.url) return []
        const author = meta('Artist') || str(i.user) || 'Bilinmiyor'
        return [{
          id: str(p.pageid), kind: 'image', tags: str(p.title).replace(/^File:|\.[a-z]+$/gi, '').slice(0, 120), author, pageUrl: str(i.descriptionurl), previewUrl: str(i.thumburl) || str(i.url), fileUrl: width > 1920 && i.thumburl ? str(i.thumburl) : str(i.url),
          width, height, duration: null, license, licenseUrl: str(obj(x.LicenseUrl).value).slice(0, 300), attribution: `${author} · ${license} · Wikimedia Commons`,
        }]
      }),
    },
    check: (c) => get(url(c, '/w/api.php?action=query&meta=siteinfo&format=json'), { 'user-agent': 'media-library/1.0' }), checkProblem: http,
  },
  {
    // Kendi uygulamamız: services/modal/nahaber_studio.py. Kart süresi ücretli olduğu için «Otomatik»te en son denenir.
    id: 'modal', models: Object.values(MODAL), problem: modalProblem, last: true,
    fits: (i) => (i.model === MODAL.video ? i.seconds >= 2 && i.seconds <= 5 : i.model === MODAL.music ? i.seconds >= 10 && i.seconds <= 300 : true),
    usage: (i) => (i.model === MODAL.music ? { AUDIO_SECOND: i.seconds } : byUnit(i)),
    start: (c, i) => {
      const side = (n: number) => Math.min(1536, Math.max(256, Math.round(n / 16) * 16))
      const [width, height] = i.model === MODAL.music ? [0, 0] : i.model === MODAL.image ? [side(i.width), side(i.height)] : ({ '16:9': [832, 480], '9:16': [480, 832], '1:1': [640, 640] } as const)[ratio(i)]
      return post(url(c, '/jobs'), bearer(c), {
        model: i.model, prompt: i.prompt.slice(0, 4000), width, height, seconds: Math.round(i.seconds),
        ...(i.model === MODAL.video && i.image ? { image: i.image.dataUri.replace(/^data:[^,]*,/, '') } : {}),
        ...(i.model === MODAL.music && i.lyrics?.trim() ? { lyrics: i.lyrics.trim(), ...(i.language ? { language: i.language } : {}) } : {}),
      })
    },
    parseStart: (r) => taskOf(parseJson(r).id),
    poll: (c, t) => get(url(c, `/jobs/${encodeURIComponent(t)}`), bearer(c)),
    parsePoll: (r) => {
      const d = parseJson(r)
      if (d.state !== 'done') return { state: 'running' }
      const paid = num(d.usd)
      const actual = paid !== null ? { actual: { USD: paid } } : {}
      return d.error ? { state: 'failed', code: d.error === 'TIMEOUT' ? 'TIMEOUT' : 'PROVIDER_ERROR', ...actual } : { state: 'done', file: base64(d.file), ...actual }
    },
    // Kart açmaz; uygulamanın yayında ve anahtarın geçerli olduğunu gösterir.
    check: (c) => get(url(c, '/health'), bearer(c)), checkProblem: modalProblem,
  },
  {
    // Uçlar Kaggle'ın resmî kagglesdk kaynağından (30 Ara 2026). İş gönderme henüz bağlı değil.
    id: 'kaggle', models: [], usage: () => ({}), problem: http,
    check: (c) => get(url(c, '/kernels/quota'), bearer(c)), checkProblem: http,
    balance: {
      request: (c) => get(url(c, '/kernels/quota'), bearer(c)),
      parse: (j) => {
        const q = obj(obj(j).gpuQuota)
        const [used, limit] = [hours(q.timeUsed), hours(q.totalTimeAllowed)]
        const at = Date.parse(str(obj(j).quotaRefreshTime))
        return [{ metric: 'GPU_HOUR', remaining: limit === null ? null : Math.max(0, Math.round((limit - (used ?? 0)) * 100) / 100), used, limit, resetsAt: Number.isFinite(at) ? new Date(at).toISOString() : null }]
      },
    },
  },
  {
    // Burada yalnız hesap okunur; kart kiralama ve silme aiStudio/card.ts'tedir. Vast.ai geçersiz anahtara da 403 verir.
    id: 'vast-ai', models: [], usage: () => ({}), problem: http,
    check: (c) => get(url(c, '/users/current/'), bearer(c)), checkProblem: (r) => (r.status === 403 ? 'INVALID_CREDENTIAL' : http(r)),
    balance: {
      request: (c) => get(url(c, '/users/current/'), bearer(c)),
      // Belgenin bir sayfası «credit», öbürü «balance» yazıyor.
      parse: (j) => [{ metric: 'USD', remaining: num(obj(j).credit) ?? num(obj(j).balance), used: null, limit: null, resetsAt: null }],
    },
  },
]
