/**
 * Metin, belge okuma ve araştırma bağdaştırıcıları. Yanıtlar tek biçime çevrilir; gerçek tüketim yanıttan okunur.
 * Biçimler 30 Ara 2026'da resmî belgelerden alındı; canlı anahtarla denenmeden VERIFIED sayılmaz.
 */
import 'server-only'
import type { MediaOperation, Metric, UpstreamError } from '../types'
import type { UpstreamRequest, UpstreamResponse } from '../upstream'
import { geminiHeaders, geminiParts } from './mediaExtra'
import { arr, bearer, get, http, num, obj, post, postForm, soft, str, url, type Json, type MediaAdapter, type Upload } from './mediaKit'
import { AdapterError, parseJson, type AdapterContext, type BalanceReading } from './tts'

export type TextInput = {
  operation: MediaOperation
  model: string
  prompt: string
  system?: string
  json?: boolean
  maxTokens: number
  image?: Upload
  document?: Upload
  /** Belgenin sayfa sayısı (üst sınır): ücret bundan hesaplanır. */
  pages?: number
  urls?: string[]
  language?: string
}
export type SearchHit = { title: string; url: string; snippet: string; publishedAt: string | null }
export type PageText = { url: string; title: string; text: string }
export type FactHit = { claim: string; claimant: string; publisher: string; rating: string; title: string; url: string; reviewedAt: string | null }
export type TextOutput = { text?: string; hits?: SearchHit[]; pages?: PageText[]; facts?: FactHit[]; actual?: Partial<Record<Metric, number>> }

export type TextAdapter = {
  id: string
  models: string[]
  fits?: (i: TextInput) => boolean
  usage: (i: TextInput) => Partial<Record<Metric, number>>
  request: (c: AdapterContext, i: TextInput) => UpstreamRequest
  parse: (r: UpstreamResponse, i: TextInput) => TextOutput
  problem: (r: UpstreamResponse) => UpstreamError | null
  check: (c: AdapterContext) => UpstreamRequest
  checkProblem?: (r: UpstreamResponse) => UpstreamError | null
  balance?: { request: (c: AdapterContext) => UpstreamRequest; parse: (json: unknown) => BalanceReading[] }
  modelList?: MediaAdapter['modelList']
}

/** Türkçede bir jeton en az ~2 karakterdir; tahmin bilerek yüksek tutulur. */
export const inputTokens = (i: Pick<TextInput, 'prompt' | 'system' | 'image'>) => Math.ceil(([...i.prompt].length + [...(i.system ?? '')].length) / 2) + 50 + (i.image ? 2600 : 0)
const tokenUse = (i: TextInput) => { const n = inputTokens(i); return { INPUT_TOKEN: n, OUTPUT_TOKEN: i.maxTokens, PROVIDER_UNIT: n + i.maxTokens } }
const measured = (input: number | null, output: number | null): Partial<Record<Metric, number>> => (input !== null && output !== null ? { INPUT_TOKEN: input, OUTPUT_TOKEN: output, PROVIDER_UNIT: input + output } : {})
const problem = (r: UpstreamResponse): UpstreamError | null => {
  const body = r.status >= 400 ? r.body.subarray(0, 4000).toString('utf8') : ''
  if (r.status === 402 || r.status === 432 || r.status === 433 || /insufficient[_ ](quota|balance|credit)|free-models-per-day/i.test(body)) return 'QUOTA_EXHAUSTED'
  return http(r)
}
const date = (x: unknown) => { const t = Date.parse(str(x)); return Number.isFinite(t) ? new Date(t).toISOString() : null }
const web = (x: unknown) => (/^https?:\/\//i.test(str(x)) ? str(x).slice(0, 2000) : '')
const clean = (x: unknown, n: number) => str(x).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, n)
const dataUri = (u: Upload) => `data:${u.type};base64,${u.bytes.toString('base64')}`

type ChatOptions = { path: string; json?: boolean; more?: (i: TextInput) => Json; key?: 'max_tokens' | 'max_completion_tokens' }
const chat = (o: ChatOptions) => ({
  request: (c: AdapterContext, i: TextInput) => post(url(c, o.path), bearer(c), {
    model: i.model, messages: [...(i.system ? [{ role: 'system', content: i.system }] : []), { role: 'user', content: i.prompt }], [o.key ?? 'max_tokens']: i.maxTokens, stream: false,
    ...(i.json && o.json ? { response_format: { type: 'json_object' } } : {}), ...o.more?.(i),
  }),
  parse: (r: UpstreamResponse): TextOutput => {
    const j = parseJson(r)
    const text = str(obj(arr(j.choices)[0]?.message).content).trim()
    if (!text) throw new AdapterError('PROVIDER_ERROR')
    const u = obj(j.usage)
    return { text, actual: measured(num(u.prompt_tokens), num(u.completion_tokens)) }
  },
})
const list = (path: string, headers: (c: AdapterContext) => Record<string, string> = bearer): MediaAdapter['modelList'] => ({ request: (c) => get(url(c, path), headers(c)), parse: (j) => arr(obj(j).data).map((x) => str(x.id)) })
const textOnly = (i: TextInput) => !i.image

/** Cloudflare: bir milyon giriş / çıkış jetonunun neuron karşılığı. */
const NEURONS: Record<string, [number, number]> = { '@cf/openai/gpt-oss-120b': [31_818, 68_182], '@cf/zai-org/glm-4.7-flash': [5_500, 36_400], '@cf/google/gemma-3-12b-it': [31_371, 50_560] }
const neurons = (model: string, input: number, output: number) => { const [a, b] = NEURONS[model] ?? [0, 0]; return Math.ceil(((input * a + output * b) / 1e6) * 100) / 100 }
const cfChat = chat({ path: '' })
const GROQ = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b']
const FREE_ROUTES = ['z-ai/glm-5.3:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'google/gemma-4-31b-it:free']

const LIST: TextAdapter[] = [
  {
    id: 'google-gemini-tts', models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'], usage: tokenUse, problem,
    request: (c, i) => post(url(c, '/v1beta/interactions'), geminiHeaders(c), {
      model: i.model, input: i.image ? [{ type: 'image', mime_type: i.image.type, data: i.image.bytes.toString('base64') }, { type: 'text', text: i.prompt }] : i.prompt, store: false,
      ...(i.system ? { system_instruction: i.system } : {}), generation_config: { max_output_tokens: i.maxTokens, thinking_level: 'low' },
    }),
    parse: (r) => {
      const j = parseJson(r)
      const text = geminiParts(j).filter((x) => x.type === 'text').map((x) => str(x.text)).join('').trim()
      if (!text) throw new AdapterError('PROVIDER_ERROR')
      return { text }
    },
    check: (c) => get(url(c, '/v1beta/models?pageSize=1'), geminiHeaders(c)),
  },
  {
    id: 'openai', models: ['gpt-6-luna', 'gpt-6.1-terra', 'gpt-6.2-sol'], usage: tokenUse, problem,
    request: (c, i) => post(url(c, '/v1/responses'), bearer(c), {
      model: i.model, max_output_tokens: i.maxTokens, store: false, ...(i.system ? { instructions: i.system } : {}),
      input: i.image ? [{ role: 'user', content: [{ type: 'input_text', text: i.prompt }, { type: 'input_image', image_url: dataUri(i.image) }] }] : i.prompt,
    }),
    parse: (r) => {
      const j = parseJson(r)
      const text = arr(j.output).flatMap((o) => arr(o.content)).filter((x) => x.type === 'output_text').map((x) => str(x.text)).join('').trim()
      if (!text) throw new AdapterError('PROVIDER_ERROR')
      const u = obj(j.usage)
      return { text, actual: measured(num(u.input_tokens), num(u.output_tokens)) }
    },
    check: (c) => get(url(c, '/v1/models'), bearer(c)), modelList: list('/v1/models'),
  },
  {
    // Ücretsiz planda dakikada 8.000 jeton var: tek istek bunu aşamaz.
    id: 'groq', models: GROQ, usage: tokenUse, problem, fits: (i) => textOnly(i) && inputTokens(i) + i.maxTokens <= 8000,
    ...chat({ path: '/openai/v1/chat/completions', json: true, key: 'max_completion_tokens', more: (i) => (i.model.startsWith('openai/') ? { reasoning_effort: 'low' } : {}) }),
    check: (c) => get(url(c, '/openai/v1/models'), bearer(c)), modelList: list('/openai/v1/models'),
  },
  {
    id: 'cloudflare-workers-ai', models: Object.keys(NEURONS), fits: textOnly, problem: (r) => (r.status >= 400 && /allocation|neurons/i.test(r.body.subarray(0, 2000).toString('utf8')) ? 'QUOTA_EXHAUSTED' : http(r)),
    usage: (i) => ({ ...tokenUse(i), NEURON: neurons(i.model, inputTokens(i), i.maxTokens) }),
    request: (c, i) => {
      if (!/^[0-9a-f]{32}$/i.test(c.config.accountId ?? '')) throw new AdapterError('INVALID_REQUEST')
      return { ...cfChat.request(c, i), url: url(c, `/accounts/${c.config.accountId}/ai/v1/chat/completions`) }
    },
    parse: (r, i) => {
      const o = cfChat.parse(r)
      return o.actual?.INPUT_TOKEN !== undefined ? { ...o, actual: { ...o.actual, NEURON: neurons(i.model, o.actual.INPUT_TOKEN, o.actual.OUTPUT_TOKEN ?? 0) } } : o
    },
    check: (c) => get(url(c, `/accounts/${c.config.accountId}/ai/models/search?per_page=1`), bearer(c)),
  },
  {
    id: 'openrouter', models: FREE_ROUTES, usage: () => ({ REQUEST: 1 }), problem, fits: (i) => textOnly(i) && i.model.endsWith(':free'),
    // Ücretsiz model doluysa OpenRouter aynı istekte sıradakine geçer; listeye yalnız ücretsiz model girer.
    ...chat({ path: '/v1/chat/completions', more: (i) => ({ models: FREE_ROUTES.filter((m) => m !== i.model) }) }),
    check: (c) => get(url(c, '/v1/key'), bearer(c)), modelList: list('/v1/models'),
  },
  {
    id: 'deepseek', models: ['deepseek-flash', 'deepseek-v4-pro', 'deepseek-ocr'], problem,
    usage: (i) => (i.model === 'deepseek-ocr' ? { IMAGE: i.pages ?? 1 } : tokenUse(i)), fits: (i) => (i.model === 'deepseek-ocr' ? Boolean(i.document) : textOnly(i)),
    request: (c, i) => (i.model === 'deepseek-ocr' ? postForm(url(c, '/v1/tools/ocr'), bearer(c), { purpose: 'text_recognition' }, { file: i.document! }) : chat({ path: '/chat/completions', json: true, more: () => ({ thinking: { type: 'disabled' } }) }).request(c, i)),
    parse: (r, i) => {
      if (i.model !== 'deepseek-ocr') return chat({ path: '' }).parse(r)
      const j = parseJson(r)
      const pages = arr(j.pages)
      return { text: pages.map((p) => str(p.text)).join('\n\n').trim(), actual: { IMAGE: num(j.page_count) ?? pages.length } }
    },
    check: (c) => get(url(c, '/models'), bearer(c)), modelList: list('/models'),
    balance: { request: (c) => get(url(c, '/user/balance'), bearer(c)), parse: (j) => arr(obj(j).balance_infos).filter((b) => b.currency === 'USD').map((b) => ({ metric: 'USD' as const, remaining: Number.isFinite(Number(b.total_balance)) ? Number(b.total_balance) : null, used: null, limit: null, resetsAt: null })) },
  },
  {
    id: 'mistral', models: ['mistral-large-2512', 'mistral-ocr-4-1'], problem,
    usage: (i) => (i.model === 'mistral-ocr-4-1' ? { IMAGE: i.pages ?? 1 } : tokenUse(i)), fits: (i) => (i.model === 'mistral-ocr-4-1' ? Boolean(i.document) : textOnly(i)),
    request: (c, i) => {
      if (i.model !== 'mistral-ocr-4-1') return chat({ path: '/v1/chat/completions', json: true }).request(c, i)
      const d = i.document!
      return post(url(c, '/v1/ocr'), bearer(c), { model: i.model, document: d.type.startsWith('image/') ? { type: 'image_url', image_url: dataUri(d) } : { type: 'document_url', document_url: dataUri(d) } })
    },
    parse: (r, i) => {
      if (i.model !== 'mistral-ocr-4-1') return chat({ path: '' }).parse(r)
      const j = parseJson(r)
      const pages = arr(j.pages)
      return { text: pages.map((p) => str(p.markdown)).join('\n\n').trim(), actual: { IMAGE: num(obj(j.usage_info).pages_processed) ?? pages.length } }
    },
    check: (c) => get(url(c, '/v1/models'), bearer(c)), modelList: list('/v1/models'),
  },
  {
    id: 'tavily', models: ['tavily-search', 'tavily-extract'], problem, usage: (i) => ({ CREDIT: i.model === 'tavily-extract' ? Math.ceil((i.urls?.length ?? 1) / 5) : 1 }),
    request: (c, i) => (i.model === 'tavily-extract'
      ? post(url(c, '/extract'), bearer(c), { urls: (i.urls ?? []).slice(0, 5), extract_depth: 'basic', format: 'text', include_usage: true })
      : post(url(c, '/search'), bearer(c), { query: i.prompt.slice(0, 380), search_depth: 'basic', max_results: 10, include_published_date: true, include_usage: true })),
    parse: (r, i) => {
      const j = parseJson(r)
      const credits = num(obj(j.usage).credits)
      const actual = credits !== null ? { CREDIT: credits } : undefined
      if (i.model === 'tavily-extract') return { pages: arr(j.results).flatMap((x) => (web(x.url) && x.raw_content ? [{ url: web(x.url), title: clean(x.title, 300), text: str(x.raw_content).slice(0, 200_000) }] : [])), actual }
      return { hits: arr(j.results).flatMap((x) => (web(x.url) ? [{ title: clean(x.title, 300), url: web(x.url), snippet: clean(x.content, 600), publishedAt: date(x.published_date) }] : [])), actual }
    },
    check: (c) => get(url(c, '/usage'), bearer(c)),
    balance: {
      request: (c) => get(url(c, '/usage'), bearer(c)),
      parse: (j) => { const k = obj(obj(j).key); const a = obj(obj(j).account); const used = num(a.plan_usage) ?? num(k.usage); const limit = num(a.plan_limit) ?? num(k.limit); return [{ metric: 'CREDIT', used, limit, remaining: used !== null && limit !== null ? Math.max(0, limit - used) : null, resetsAt: null }] },
    },
  },
  {
    id: 'firecrawl', models: ['firecrawl-scrape', 'firecrawl-search'], problem, usage: (i) => ({ CREDIT: i.model === 'firecrawl-scrape' ? 1 : 2 }), fits: (i) => i.model !== 'firecrawl-scrape' || i.urls?.length === 1,
    request: (c, i) => (i.model === 'firecrawl-scrape' ? post(url(c, '/v2/scrape'), bearer(c), { url: i.urls![0], formats: ['markdown'], onlyMainContent: true }) : post(url(c, '/v2/search'), bearer(c), { query: i.prompt.slice(0, 380), limit: 10 })),
    parse: (r, i) => {
      const j = parseJson(r)
      if (j.success === false) throw new AdapterError('PROVIDER_ERROR')
      const d = obj(j.data)
      if (i.model === 'firecrawl-scrape') return { pages: d.markdown ? [{ url: i.urls![0]!, title: clean(obj(d.metadata).title, 300), text: str(d.markdown).slice(0, 200_000) }] : [] }
      const credits = num(j.creditsUsed)
      return { hits: arr(d.web).flatMap((x) => (web(x.url) ? [{ title: clean(x.title, 300), url: web(x.url), snippet: clean(x.description, 600), publishedAt: null }] : [])), ...(credits !== null ? { actual: { CREDIT: credits } } : {}) }
    },
    check: (c) => get(url(c, '/v2/team/credit-usage'), bearer(c)),
    balance: { request: (c) => get(url(c, '/v2/team/credit-usage'), bearer(c)), parse: (j) => { const d = obj(obj(j).data); return [{ metric: 'CREDIT', remaining: num(d.remainingCredits), used: null, limit: num(d.planCredits), resetsAt: str(d.billingPeriodEnd) || null }] } },
  },
  {
    id: 'brave-search', models: ['brave-web'], problem, usage: () => ({ REQUEST: 1 }),
    request: (c, i) => get(url(c, `/res/v1/web/search?${new URLSearchParams({ q: i.prompt.slice(0, 380), count: '10', ...(i.language === 'tr' ? { country: 'TR', search_lang: 'tr' } : {}) })}`), { 'x-subscription-token': c.secret }),
    parse: (r) => ({ hits: arr(obj(parseJson(r).web).results).flatMap((x) => (web(x.url) ? [{ title: clean(x.title, 300), url: web(x.url), snippet: clean(x.description, 600), publishedAt: date(x.page_age) }] : [])) }),
    // Sorgusuz istek ücretlenmez: anahtar geçerliyse «q eksik», geçersizse anahtar hatası döner.
    check: (c) => get(url(c, '/res/v1/web/search'), { 'x-subscription-token': c.secret }),
    checkProblem: (r) => (/SUBSCRIPTION_TOKEN/i.test(JSON.stringify(soft(r).error ?? '')) ? 'INVALID_CREDENTIAL' : r.status === 422 || r.status === 400 ? null : problem(r)),
  },
  {
    id: 'google-factcheck', models: ['claims-search'], problem, usage: () => ({ REQUEST: 1 }),
    request: (c, i) => get(url(c, `/v1alpha1/claims:search?${new URLSearchParams({ query: i.prompt.slice(0, 300), pageSize: '10', ...(i.language ? { languageCode: i.language } : {}) })}`), { 'x-goog-api-key': c.secret }),
    parse: (r) => ({
      facts: arr(parseJson(r).claims).flatMap((x) => arr(x.claimReview).slice(0, 2).flatMap((v) => (web(v.url)
        ? [{ claim: clean(x.text, 600), claimant: clean(x.claimant, 200), publisher: clean(obj(v.publisher).name ?? obj(v.publisher).site, 200), rating: clean(v.textualRating, 200), title: clean(v.title, 300), url: web(v.url), reviewedAt: date(v.reviewDate) }] : []))),
    }),
    check: (c) => get(url(c, '/v1alpha1/claims:search?query=deprem&pageSize=1'), { 'x-goog-api-key': c.secret }),
  },
]
const BY_ID = new Map(LIST.map((a) => [a.id, a]))
export const getTextAdapter = (id: string | null | undefined): TextAdapter | undefined => (id ? BY_ID.get(id) : undefined)
export const textAdapterIds = () => [...BY_ID.keys()]
