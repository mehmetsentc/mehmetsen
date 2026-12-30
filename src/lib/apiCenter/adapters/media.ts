/**
 * Görsel, video ve stok bağdaştırıcıları. Seslendirme bağdaştırıcılarıyla aynı kural: yalnız tanımlı uçlar,
 * tanımlı gövde, listedeki modeller; anahtar başlıkta gider (Pixabay yalnız adreste kabul eder, adres hiçbir yere yazılmaz).
 *
 * Biçimler 29 Ara 2026'da resmî belgelerden alındı; canlı anahtarla denenmeden VERIFIED sayılmaz.
 */
import 'server-only'
import { randomUUID } from 'node:crypto'
import { catalogProvider } from '../catalog'
import type { Metric, UpstreamError } from '../types'
import type { UpstreamResponse } from '../upstream'
import { BFL_HOSTS, EXTRA_MEDIA } from './mediaExtra'
import {
  arr, base64, bearer, byUnit, form, get, http, isImage, link, megapixels, needUpload, num, obj, post, postForm, ratio, soft, speech, str, taskOf, url,
  type Json, type MediaAdapter, type MediaInput, type StockItem, type Upload,
} from './mediaKit'
import { getTextAdapter, textAdapterIds } from './text'
import { AdapterError, getTtsAdapter, parseJson, type AdapterContext } from './tts'

export type { MediaAdapter, MediaFile, MediaInput, MediaStart, MediaState, SpeechSegment, StockItem, StockQuery, Upload } from './mediaKit'

const cfAccount = (c: AdapterContext) => {
  if (!/^[0-9a-f]{32}$/i.test(c.config.accountId ?? '')) throw new AdapterError('INVALID_REQUEST')
  return url(c, `/accounts/${c.config.accountId}/ai/run/`)
}

const zhipuProblem = (r: UpstreamResponse): UpstreamError | null => {
  const code = str(obj(soft(r).error).code)
  if (/^100[0-4]$/.test(code)) return 'INVALID_CREDENTIAL'
  if (['1113', '1308', '1309', '1310'].includes(code)) return 'QUOTA_EXHAUSTED'
  if (['1302', '1303', '1304', '1305'].includes(code)) return 'RATE_LIMITED'
  if (code === '1211') return 'MODEL_UNAVAILABLE'
  if (/^12|^1301$/.test(code)) return 'INVALID_REQUEST'
  return http(r) ?? (code ? 'PROVIDER_ERROR' : null)
}
const pixverseProblem = (r: UpstreamResponse): UpstreamError | null => {
  const code = num(soft(r).ErrCode)
  if (code === null) return http(r) ?? 'PROVIDER_ERROR'
  if (code === 0) return http(r)
  if ([10001, 10002, 10003, 10004, 10005, 400009, 400012].includes(code)) return 'INVALID_CREDENTIAL'
  if (code === 500090) return 'QUOTA_EXHAUSTED'
  if (code === 500044) return 'RATE_LIMITED'
  if (code === 500058) return 'MODEL_UNAVAILABLE'
  return code >= 400000 && code < 500000 || [500052, 500054, 500063].includes(code) ? 'INVALID_REQUEST' : 'PROVIDER_ERROR'
}
const alibabaProblem = (r: UpstreamResponse): UpstreamError | null => {
  const code = str(soft(r).code)
  if (/^InvalidApiKey/i.test(code)) return 'INVALID_CREDENTIAL'
  if (/FreeTierOnly|Arrearage|AllocationQuota/i.test(code)) return 'QUOTA_EXHAUSTED'
  if (/Throttling/i.test(code)) return 'RATE_LIMITED'
  if (/DataInspection|InvalidParameter/i.test(code)) return 'INVALID_REQUEST'
  if (/ModelNotFound|Model\.AccessDenied/i.test(code)) return 'MODEL_UNAVAILABLE'
  return http(r) ?? (code ? 'PROVIDER_ERROR' : null)
}
const runwareError = (e: Json): UpstreamError => {
  const code = str(e.code)
  if (/apiKey|unauthori/i.test(code)) return 'INVALID_CREDENTIAL'
  if (/credit|balance|payment/i.test(code)) return 'QUOTA_EXHAUSTED'
  if (/overload|rateLimit/i.test(code)) return 'RATE_LIMITED'
  return /parameter|invalid|unsupported|content|media/i.test(code) ? 'INVALID_REQUEST' : 'PROVIDER_ERROR'
}
const runwareProblem = (r: UpstreamResponse): UpstreamError | null => {
  if (r.status === 401) return 'INVALID_CREDENTIAL'
  if (r.status === 402) return 'QUOTA_EXHAUSTED'
  const e = arr(soft(r).errors)[0]
  return e ? runwareError(e) : http(r)
}
const usd = (d: Json): { actual?: Partial<Record<Metric, number>> } => (num(d.cost) !== null ? { actual: { USD: num(d.cost)! } } : {})

const agnesProblem = (r: UpstreamResponse): UpstreamError | null => {
  if (r.status === 401) return 'INVALID_CREDENTIAL'
  // Bakiye istendi: ücretsiz kampanya bitmiş demektir.
  if (r.status === 402) return 'QUOTA_EXHAUSTED'
  return http(r)
}
const AGNES_VIDEO = 'agnes-video-2.5-flash'
const agnesTask = (c: AdapterContext, id: string) => get(`${url(c, '/agnesapi')}?${new URLSearchParams({ video_id: id, model_name: AGNES_VIDEO })}`, bearer(c))

// deAPI: aynı LTX modeli hem video hem konuşan avatar üretir; kota ve ücret ayrı izlensin diye avatar satırı «@ses» ekiyle tutulur.
const DEAPI = { image: 'Flux_2_Klein_4B_BF16', video: 'Ltx2_5_22B_Dist_INT8', avatar: 'Ltx2_5_22B_Dist_INT8@ses', music: 'AceStep_1_5_XL_Turbo_INT8', upImage: 'RealESRGAN_x4', upVideo: 'RealESRGAN_Vid_x2' }
const FPS = 24
/** LTX kare sayısı 8n+1, 49–241 arasında (2–10 saniye). */
const ltxFrames = (seconds: number) => Math.min(241, Math.max(49, Math.ceil((seconds * FPS) / 8) * 8 + 1))
const deapiProblem = (r: UpstreamResponse): UpstreamError | null => {
  if (r.status === 401) return 'INVALID_CREDENTIAL'
  if (r.status === 402 || (r.status >= 400 && /insufficient[_ ]balance/i.test(r.body.subarray(0, 4000).toString('utf8')))) return 'QUOTA_EXHAUSTED'
  if (r.status === 410) return 'MODEL_UNAVAILABLE'
  if (r.status === 413 || r.status === 422) return 'INVALID_REQUEST'
  return http(r)
}
const jpegOf = (i: MediaInput): Record<string, Upload> => (i.image ? { first_frame_image: { bytes: Buffer.from(i.image.dataUri.split(',')[1] ?? '', 'base64'), name: 'kare.jpg', type: 'image/jpeg' } } : {})
/** Cloudflare Whisper dakikada 46,63 neuron harcar. */
const WHISPER = '@cf/openai/whisper-large-v3-turbo'

const LIST: MediaAdapter[] = [
  {
    // Yalnız kampanyada 0 $ olan modeller; `agnes-video-2.5` ve 3.0 ücretlidir, listeye girmez.
    id: 'agnes-ai', models: ['agnes-image-2.5-flash', 'agnes-image-2.1-flash', AGNES_VIDEO], usage: byUnit, problem: agnesProblem,
    fits: (i) => (i.model === AGNES_VIDEO ? i.seconds >= 4 && i.seconds <= 12 : isImage(i)),
    start: (c, i) => {
      if (isImage(i)) return post(url(c, '/v1/images/generations'), bearer(c), { model: i.model, prompt: i.prompt, size: '1K', ratio: ratio(i), extra_body: { response_format: 'url' } })
      return post(url(c, '/v1/videos'), bearer(c), {
        model: i.model, prompt: i.prompt, seconds: String(Math.round(i.seconds)), size: '720P',
        aspect_ratio: ratio(i), ...(i.image ? { mode: 'keyframe', first_frame: i.image.url } : { mode: 'text' }),
      })
    },
    parseStart: (r) => {
      const j = parseJson(r)
      if (!j.data) return taskOf(j.video_id)
      const d = arr(j.data)[0] ?? {}
      return { file: d.url ? link(d.url) : base64(d.b64_json) }
    },
    poll: agnesTask,
    parsePoll: (r) => {
      const j = parseJson(r)
      return j.status === 'completed' ? { state: 'done', file: link(j.url) } : j.status === 'failed' ? { state: 'failed', code: 'PROVIDER_ERROR' } : { state: 'running' }
    },
    // `/v1/models` yanlış anahtara da 200 döndürüyor (30 Ara 2026); olmayan video sorusu ise yanlış anahtarda 401 verir.
    check: (c) => agnesTask(c, 'nahaber-baglanti-denetimi'),
    checkProblem: (r) => (r.status === 400 || r.status === 404 ? null : agnesProblem(r)),
  },
  {
    id: 'zhipu-bigmodel', models: ['cogview-3-flash', 'cogvideox-flash'], usage: byUnit, problem: zhipuProblem,
    start: (c, i) => {
      const mark = c.config.watermark === 'kapali' ? { watermark_enabled: false } : {}
      if (isImage(i)) return post(url(c, '/paas/v4/images/generations'), bearer(c), { model: i.model, prompt: i.prompt, size: `${i.width}x${i.height}`, ...mark })
      return post(url(c, '/paas/v4/videos/generations'), bearer(c), {
        model: i.model, prompt: i.prompt.slice(0, 512), quality: 'speed', with_audio: false, fps: 30, request_id: i.taskId, ...mark,
        size: ratio(i) === '1:1' ? '1024x1024' : ratio(i) === '16:9' ? '1920x1080' : '1080x1920', ...(i.image ? { image_url: i.image.dataUri } : {}),
      })
    },
    parseStart: (r) => {
      const j = parseJson(r)
      return j.data ? { file: link(arr(j.data)[0]?.url) } : taskOf(j.id)
    },
    poll: (c, t) => get(url(c, `/paas/v4/async-result/${encodeURIComponent(t)}`), bearer(c)),
    parsePoll: (r) => {
      const j = parseJson(r)
      const s = str(j.task_status)
      return s === 'SUCCESS' ? { state: 'done', file: link(arr(j.video_result)[0]?.url) } : s === 'FAIL' ? { state: 'failed', code: 'PROVIDER_ERROR' } : { state: 'running' }
    },
    // Olmayan bir işi sorar: anahtar yanlışsa kimlik hatası, doğruysa «iş yok» yanıtı döner.
    check: (c) => get(url(c, '/paas/v4/async-result/nahaber-baglanti-denetimi'), bearer(c)),
    checkProblem: (r) => {
      const p = zhipuProblem(r)
      if (r.status >= 500) return 'TEMPORARILY_UNAVAILABLE'
      return p === 'INVALID_CREDENTIAL' || p === 'UNAUTHORIZED' || p === 'FORBIDDEN' || p === 'RATE_LIMITED' ? p : null
    },
  },
  {
    id: 'cloudflare-workers-ai', models: ['@cf/black-forest-labs/flux-2-klein-4b', '@cf/black-forest-labs/flux-1-schnell', WHISPER],
    // schnell ölçü almaz, hep kare üretir
    fits: (i) => i.model === WHISPER || (isImage(i) && (!i.model.endsWith('flux-1-schnell') || i.width === i.height)),
    usage: (i) => (i.model === WHISPER ? { AUDIO_SECOND: i.seconds, NEURON: Math.ceil((i.seconds / 60) * 46.63 * 10) / 10 } : { IMAGE: 1, NEURON: i.model.endsWith('flux-1-schnell') ? 57.6 : Math.ceil(104.2 * Math.max(1, megapixels(i)) * 10) / 10 }),
    problem: (r) => {
      const p = http(r)
      return p && /allocation|neurons/i.test(r.body.subarray(0, 2000).toString('utf8')) ? 'QUOTA_EXHAUSTED' : p
    },
    start: (c, i) => {
      if (i.model === WHISPER) return post(cfAccount(c) + i.model, bearer(c), { audio: needUpload(i).bytes.toString('base64'), task: 'transcribe', vad_filter: true, ...(i.language ? { language: i.language } : {}) })
      if (i.model.endsWith('flux-1-schnell')) return post(cfAccount(c) + i.model, bearer(c), { prompt: i.prompt.slice(0, 2048), steps: 4 })
      const f = form({ prompt: i.prompt.slice(0, 2048), width: String(i.width), height: String(i.height) })
      return { method: 'POST', url: cfAccount(c) + i.model, headers: { ...bearer(c), ...f.headers }, body: f.body }
    },
    parseStart: (r) => {
      const j = parseJson(r)
      const out = obj(j.result)
      if (Array.isArray(out.segments) || out.transcription_info) return speech(out.segments)
      return { file: base64(out.image ?? j.image) }
    },
    check: (c) => getTtsAdapter('cloudflare-workers-ai')!.check!(c), checkProblem: http,
  },
  {
    id: 'pixabay', models: ['pixabay-search'], usage: () => ({}), problem: (r) => (r.status === 400 && /api key/i.test(r.body.subarray(0, 500).toString('utf8')) ? 'INVALID_CREDENTIAL' : http(r)),
    search: {
      request: (c, q) => {
        const p = new URLSearchParams({ key: c.secret, lang: 'tr', safesearch: 'true', per_page: '40', ...(q.id ? { id: q.id } : { q: q.q.slice(0, 100) }) })
        if (!q.id && q.kind === 'image') { p.set('image_type', 'photo'); p.set('orientation', q.orientation) }
        return get(`${url(c, q.kind === 'video' ? '/videos/' : '/')}?${p}`)
      },
      parse: (r, kind) => arr(parseJson(r).hits).flatMap((h): StockItem[] => {
        const v = obj(h.videos)
        const pick = [obj(v.medium), obj(v.large), obj(v.small)].find((x) => str(x.url)) ?? {}
        const item: StockItem = {
          id: str(h.id), kind, tags: str(h.tags), author: str(h.user), pageUrl: str(h.pageURL),
          previewUrl: kind === 'video' ? str(obj(v.small).thumbnail) || str(pick.thumbnail) : str(h.webformatURL), fileUrl: kind === 'video' ? str(pick.url) : str(h.largeImageURL),
          width: num(kind === 'video' ? pick.width : h.imageWidth) ?? 0, height: num(kind === 'video' ? pick.height : h.imageHeight) ?? 0, duration: kind === 'video' ? num(h.duration) : null,
          license: 'Pixabay İçerik Lisansı', licenseUrl: 'https://pixabay.com/service/license-summary/', attribution: `${str(h.user)} · Pixabay`,
        }
        return item.id && item.fileUrl ? [item] : []
      }),
    },
    check: (c) => get(`${url(c, '/')}?${new URLSearchParams({ key: c.secret, q: 'istanbul', per_page: '3' })}`),
    checkProblem: (r) => (r.status === 400 ? 'INVALID_CREDENTIAL' : http(r)),
  },
  {
    id: 'alibaba-model-studio', models: ['wan2.7-image', 'wan2.7-image-pro', 'qwen-image-2.1-turbo', 'qwen-image-2.1-pro', 'wan3.0-video'], usage: byUnit, problem: alibabaProblem,
    start: (c, i) => {
      if (isImage(i)) {
        return post(url(c, '/api/v1/services/aigc/multimodal-generation/generation'), bearer(c), {
          model: i.model, input: { messages: [{ role: 'user', content: [{ text: i.prompt }] }] }, parameters: { size: `${i.width}*${i.height}`, n: 1, watermark: false },
        })
      }
      return post(url(c, '/api/v1/services/aigc/video-generation/video-synthesis'), { ...bearer(c), 'x-dashscope-async': 'enable' }, {
        model: i.model, input: { prompt: i.prompt, ...(i.image ? { media: [{ type: 'first_frame', url: i.image.dataUri }] } : {}) },
        parameters: { resolution: '720P', ratio: i.image ? 'adaptive' : ratio(i), duration: i.seconds, audio: false, prompt_extend: true, watermark: false },
      })
    },
    parseStart: (r) => {
      const out = obj(parseJson(r).output)
      if (out.task_id) return taskOf(out.task_id)
      return { file: link(arr(obj(arr(out.choices)[0]?.message).content).find((x) => x.image)?.image) }
    },
    poll: (c, t) => get(url(c, `/api/v1/tasks/${encodeURIComponent(t)}`), bearer(c)),
    parsePoll: (r) => {
      const j = parseJson(r)
      const out = obj(j.output)
      const s = str(out.task_status)
      if (s === 'SUCCEEDED') {
        const u = obj(j.usage)
        const d = num(u.output_video_duration) ?? num(u.duration)
        return { state: 'done', file: link(out.video_url), ...(d !== null ? { actual: { VIDEO_SECOND: d + (num(u.input_video_duration) ?? 0) } } : {}) }
      }
      if (s === 'FAILED' || s === 'CANCELED') return { state: 'failed', code: alibabaProblem({ ...r, body: Buffer.from(JSON.stringify({ code: out.code })) }) ?? 'PROVIDER_ERROR' }
      return s === 'UNKNOWN' ? { state: 'failed', code: 'PROVIDER_ERROR' } : { state: 'running' }
    },
    check: (c) => get(url(c, `/api/v1/tasks/${randomUUID()}`), bearer(c)),
    checkProblem: (r) => (r.status === 404 ? null : alibabaProblem(r)),
  },
  {
    id: 'pixverse', models: ['v7', 'v6'], usage: (i) => ({ VIDEO_SECOND: i.seconds, CREDIT: i.seconds * (i.model === 'v6' ? 9 : 16) }), problem: pixverseProblem, fits: (i) => !isImage(i),
    start: (c, i) => post(url(c, i.image ? '/openapi/v2/video/img/generate' : '/openapi/v2/video/text/generate'), { 'API-KEY': c.secret, 'Ai-trace-id': i.taskId }, {
      model: i.model, prompt: i.prompt.slice(0, 2048), duration: i.seconds, quality: '720p', ...(i.image ? { img_url: i.image.url } : { aspect_ratio: ratio(i) }),
    }),
    parseStart: (r) => taskOf(obj(parseJson(r).Resp).video_id),
    poll: (c, t) => get(url(c, `/openapi/v2/video/result/${encodeURIComponent(t)}`), { 'API-KEY': c.secret, 'Ai-trace-id': randomUUID() }),
    parsePoll: (r) => {
      const v = obj(parseJson(r).Resp)
      return v.status === 1 ? { state: 'done', file: link(v.url) } : v.status === 7 ? { state: 'failed', code: 'INVALID_REQUEST' } : v.status === 8 ? { state: 'failed', code: 'PROVIDER_ERROR' } : { state: 'running' }
    },
    check: (c) => get(url(c, '/openapi/v2/account/balance'), { 'API-KEY': c.secret, 'Ai-trace-id': randomUUID() }), checkProblem: pixverseProblem,
    balance: {
      request: (c) => get(url(c, '/openapi/v2/account/balance'), { 'API-KEY': c.secret, 'Ai-trace-id': randomUUID() }),
      parse: (j) => {
        const v = obj(obj(j).Resp)
        const a = num(v.credit_monthly)
        const b = num(v.credit_package)
        return [{ metric: 'CREDIT', remaining: a === null && b === null ? null : (a ?? 0) + (b ?? 0), used: null, limit: null, resetsAt: null }]
      },
    },
  },
  {
    id: 'runware', models: ['runware:400@4', 'prunaai:p-video@0'], usage: byUnit, problem: runwareProblem,
    start: (c, i) => post(c.baseUrl, bearer(c), [isImage(i)
      ? { taskType: 'imageInference', taskUUID: i.taskId, model: i.model, positivePrompt: i.prompt.slice(0, 2900), width: i.width, height: i.height, steps: 4, numberResults: 1, outputFormat: 'JPG', includeCost: true }
      : {
          taskType: 'videoInference', taskUUID: i.taskId, deliveryMethod: 'async', model: i.model, positivePrompt: i.prompt.slice(0, 2900), duration: i.seconds, settings: { audio: false }, includeCost: true,
          ...(i.image ? { resolution: '720p', inputs: { frameImages: [i.image.dataUri] } } : ratio(i) === '16:9' ? { width: 1280, height: 720 } : ratio(i) === '1:1' ? { width: 720, height: 720 } : { width: 720, height: 1280 }),
        }]),
    parseStart: (r) => {
      const d = arr(parseJson(r).data)[0] ?? {}
      return d.imageURL ? { file: link(d.imageURL), ...usd(d) } : taskOf(d.taskUUID)
    },
    poll: (c, t) => post(c.baseUrl, bearer(c), [{ taskType: 'getResponse', taskUUID: t }]),
    parsePoll: (r) => {
      const j = parseJson(r)
      const e = arr(j.errors)[0]
      if (e) return { state: 'failed', code: runwareError(e) }
      const d = arr(j.data).find((x) => x.videoURL)
      return d ? { state: 'done', file: link(d.videoURL), ...usd(d) } : { state: 'running' }
    },
    check: (c) => post(c.baseUrl, bearer(c), [{ taskType: 'accountManagement', taskUUID: randomUUID(), operation: 'getDetails' }]), checkProblem: runwareProblem,
    balance: {
      request: (c) => post(c.baseUrl, bearer(c), [{ taskType: 'accountManagement', taskUUID: randomUUID(), operation: 'getDetails' }]),
      parse: (j) => [{ metric: 'USD', remaining: num(arr(obj(j).data)[0]?.balance), used: null, limit: null, resetsAt: null }],
    },
  },
  {
    id: 'deapi', models: Object.values(DEAPI), problem: deapiProblem,
    fits: (i) => (i.model === DEAPI.avatar ? i.seconds > 0 && i.seconds <= 10 : i.model === DEAPI.video ? i.seconds >= 2 && i.seconds <= 10 : i.model === DEAPI.music ? i.seconds >= 10 && i.seconds <= 300 : true),
    usage: (i) => (i.model === DEAPI.music ? { AUDIO_SECOND: i.seconds } : i.model === DEAPI.upVideo ? { VIDEO_SECOND: i.seconds } : byUnit(i)),
    start: (c, i) => {
      const go = (path: string, fields: Record<string, string>, files?: Record<string, Upload>) => postForm(url(c, `/api/v2/${path}`), bearer(c), fields, files)
      const frame = ratio(i) === '1:1' ? ['768', '768'] : ratio(i) === '16:9' ? ['1024', '576'] : ['576', '1024']
      switch (i.model) {
        case DEAPI.image: {
          const side = (n: number) => Math.min(1536, Math.max(256, Math.round(n / 16) * 16))
          return post(url(c, '/api/v2/images/generations'), { accept: 'application/json', ...bearer(c) }, { prompt: i.prompt, model: i.model, width: side(i.width), height: side(i.height), steps: 4, guidance: 1, seed: -1 })
        }
        case DEAPI.music: return go('audio/music', {
          caption: i.prompt.slice(0, 1000), model: i.model, lyrics: i.lyrics?.trim() || '[Instrumental]', duration: String(Math.round(i.seconds)), inference_steps: '8', guidance_scale: '1', seed: '-1', format: 'mp3',
          ...(i.lyrics && i.language ? { vocal_language: i.language } : {}),
        })
        case DEAPI.upImage: return go('images/upscales', { model: i.model }, { image: needUpload(i) })
        case DEAPI.upVideo: return go('videos/upscales', { model: i.model }, { video: needUpload(i) })
        case DEAPI.avatar:
        case DEAPI.video: {
          const talk = i.model === DEAPI.avatar
          const fields = { prompt: i.prompt, model: DEAPI.video, width: frame[0]!, height: frame[1]!, seed: '-1', frames: String(ltxFrames(i.seconds)), fps: String(FPS) }
          return go(talk ? 'videos/audio-syncs' : i.image ? 'videos/animations' : 'videos/generations', fields, { ...(talk ? { audio: needUpload(i) } : {}), ...jpegOf(i) })
        }
        default: throw new AdapterError('MODEL_UNAVAILABLE')
      }
    },
    parseStart: (r) => taskOf(obj(parseJson(r).data).request_id),
    poll: (c, t) => get(url(c, `/api/v2/jobs/${encodeURIComponent(t)}`), bearer(c)),
    parsePoll: (r) => {
      const d = obj(parseJson(r).data)
      const paid = num(Number(obj(d.price).amount ?? NaN))
      const actual = paid !== null ? { actual: { USD: paid } } : {}
      if (d.status === 'done') return { state: 'done', file: link(d.result_url), ...actual }
      return d.status === 'error' ? { state: 'failed', code: d.retryable === false ? 'INVALID_REQUEST' : 'PROVIDER_ERROR' } : { state: 'running' }
    },
    // Model listesi anahtar ister, üretim yapmaz. Bakiye ucu yönetici anahtarı istediği için kullanılmaz.
    check: (c) => get(url(c, '/api/v2/models?limit=1'), bearer(c)), checkProblem: deapiProblem,
  },
  {
    // Bir istek en az 10 saniye sayılır.
    id: 'groq', models: ['whisper-large-v3-turbo', 'whisper-large-v3'], problem: http, usage: (i) => ({ AUDIO_SECOND: Math.max(10, i.seconds) }),
    fits: (i) => (i.upload?.bytes.length ?? 0) < 24 * 1024 * 1024,
    start: (c, i) => postForm(url(c, '/openai/v1/audio/transcriptions'), bearer(c), { model: i.model, response_format: 'verbose_json', temperature: '0', 'timestamp_granularities[]': 'segment', ...(i.language ? { language: i.language } : {}) }, { file: needUpload(i) }),
    parseStart: (r) => speech(parseJson(r).segments),
    check: (c) => get(url(c, '/openai/v1/models'), bearer(c)), checkProblem: http,
  },
]

/** Aynı anahtarla metin ya da araştırma işi de yapan sağlayıcının (Groq, Cloudflare) modelleri tek kayıtta birleşir. */
const BY_ID = new Map<string, MediaAdapter>()
for (const a of [...LIST, ...EXTRA_MEDIA]) BY_ID.set(a.id, { ...a, models: [...a.models, ...(getTextAdapter(a.id)?.models ?? [])] })
for (const id of textAdapterIds()) {
  const t = getTextAdapter(id)!
  const own = BY_ID.get(id)
  if (!own) BY_ID.set(id, { id, models: t.models, usage: () => ({}), problem: t.problem, check: t.check, checkProblem: t.checkProblem ?? t.problem, balance: t.balance, modelList: t.modelList })
  else BY_ID.set(id, { ...own, modelList: own.modelList ?? t.modelList, balance: own.balance ?? t.balance })
}
export const getMediaAdapter = (id: string | null | undefined): MediaAdapter | undefined => (id ? BY_ID.get(id) : undefined)
export const mediaAdapterIds = () => [...BY_ID.keys()]
/** Yalnız görsel/video/stok için kullanılan sağlayıcı (Cloudflare seslendirmede de var, sayılmaz). */
export const isMediaOnly = (id: string | null | undefined) => Boolean(getMediaAdapter(id) && !getTtsAdapter(id))

/** Adres koddan gelir, veritabanından değil (bkz. endpointFor). */
export function mediaEndpoint(adapterId: string | null, config: Record<string, string>): { baseUrl: string; hosts: string[] } {
  const p = getMediaAdapter(adapterId) ? catalogProvider(adapterId!) : undefined
  if (adapterId === 'black-forest-labs' && p) return { baseUrl: p.baseUrl, hosts: BFL_HOSTS }
  if (!p) throw new AdapterError('INVALID_REQUEST')
  if (adapterId === 'alibaba-model-studio') {
    const ws = config.workspaceId ?? ''
    if (!/^[a-z0-9][a-z0-9-]{2,62}$/i.test(ws)) throw new AdapterError('INVALID_REQUEST')
    const host = `${ws.toLowerCase()}.ap-southeast-1.maas.aliyuncs.com`
    return { baseUrl: `https://${host}`, hosts: [host] }
  }
  // Azure'da kısa ses dökümü, seslendirmeden ayrı bir adrestedir; bölge aynıdır.
  if (adapterId === 'azure-speech') {
    const region = config.region || 'swedencentral'
    if (!/^[a-z0-9]{3,40}$/.test(region)) throw new AdapterError('INVALID_REQUEST')
    const host = `${region}.stt.speech.microsoft.com`
    return { baseUrl: `https://${host}`, hosts: [host] }
  }
  if (adapterId === 'modal') {
    const ws = config.workspaceId ?? ''
    if (!/^[a-z0-9][a-z0-9-]{1,62}$/i.test(ws)) throw new AdapterError('INVALID_REQUEST')
    const host = `${ws.toLowerCase()}--nahaber-studio.modal.run`
    return { baseUrl: `https://${host}`, hosts: [host] }
  }
  if (adapterId === 'google-vertex') {
    const host = 'us-central1-aiplatform.googleapis.com'
    return { baseUrl: `https://${host}`, hosts: [host] }
  }
  return { baseUrl: p.baseUrl, hosts: p.allowedHosts }
}
