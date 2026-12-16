/**
 * FinOps 15 Dec 2026 — Claude first, DeepSeek fallback.
 *
 * Mehmet's Claude Max plan includes a monthly Claude API credit (Console, "Individual"
 * org, no card, no auto-reload: when the credit runs out the API refuses requests).
 * Every DeepSeek chat completion in the app (36 call sites in 19 files, many with their own
 * fetch) is sent to Claude first. If Claude fails for any reason — credit exhausted, rate
 * limit, overload, timeout, unparseable JSON — the original request goes to DeepSeek
 * unchanged, so behaviour never gets worse than before.
 *
 * Implemented as one fetch wrapper (installed from src/instrumentation.ts and the Railway
 * worker entry points) instead of 36 code changes. It only intercepts
 *   POST https://api.deepseek.com/.../chat/completions
 * with plain string messages, no streaming and no tools. Everything else passes through.
 *
 * Env:
 *   ANTHROPIC_API_KEY        required; without it nothing changes
 *   CLAUDE_FIRST_ENABLED     '0' / 'false' / 'off' = kill switch (DeepSeek only)
 *   CLAUDE_FIRST_MODEL       default 'claude-haiku-5-5'
 *
 * The response is converted to DeepSeek/OpenAI shape (choices[0].message.content + usage)
 * so existing parsers and usage telemetry keep working; it carries the header
 * `x-llm-provider: anthropic`.
 */

const DEEPSEEK_HOST = 'api.deepseek.com'
const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages'
const DEFAULT_MODEL = 'claude-haiku-5-5'
const OFF = new Set(['0', 'false', 'off', 'no'])

/** After "credit exhausted" / auth errors: stay on DeepSeek for this long. */
const LONG_PAUSE_MS = 60 * 60 * 1000
/** After rate limit / overload / 5xx: short pause. */
const SHORT_PAUSE_MS = 2 * 60 * 1000

type FetchFn = typeof fetch

let pausedUntil = 0
let pauseReason = ''
let installed = false
const stats = { claude: 0, fallback: 0 }

export function claudeFirstStatus() {
  return { installed, pausedUntil, pauseReason, ...stats, enabled: isClaudeFirstEnabled() }
}

export function __resetClaudeFirstForTests(): void {
  pausedUntil = 0
  pauseReason = ''
  stats.claude = 0
  stats.fallback = 0
}

export function isClaudeFirstEnabled(): boolean {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) return false
  const flag = (process.env.CLAUDE_FIRST_ENABLED ?? '').trim().toLowerCase()
  return !OFF.has(flag)
}

function claudeModel(): string {
  return process.env.CLAUDE_FIRST_MODEL?.trim() || DEFAULT_MODEL
}

function requestUrl(input: Parameters<FetchFn>[0]): string {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.href
  return (input as Request).url
}

export function isDeepSeekChatRequest(input: Parameters<FetchFn>[0], init?: RequestInit): boolean {
  let url: URL
  try {
    url = new URL(requestUrl(input))
  } catch {
    return false
  }
  if (url.hostname !== DEEPSEEK_HOST || !url.pathname.endsWith('/chat/completions')) return false
  const method = (init?.method || (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase()
  return method === 'POST' && typeof init?.body === 'string'
}

type OaMessage = { role?: unknown; content?: unknown }
type OaBody = {
  messages?: OaMessage[]
  max_tokens?: number
  temperature?: number
  top_p?: number
  stop?: string | string[]
  stream?: boolean
  tools?: unknown
  functions?: unknown
  response_format?: { type?: string }
}

type ClaudeRequest = {
  model: string
  max_tokens: number
  system?: string
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
  thinking?: { type: 'disabled' }
  stop_sequences?: string[]
}

const JSON_INSTRUCTION =
  'Yanıtı yalnızca tek bir geçerli JSON nesnesi olarak ver. JSON dışında hiçbir açıklama, ' +
  'markdown veya kod bloğu yazma. (Respond with one valid JSON object only.)'

/** OpenAI/DeepSeek chat body → Claude Messages body. null = not convertible (pass through). */
export function toClaudeRequest(body: OaBody, model: string): { req: ClaudeRequest; json: boolean } | null {
  if (!Array.isArray(body.messages) || body.messages.length === 0) return null
  if (body.stream || body.tools || body.functions) return null

  const system: string[] = []
  const messages: ClaudeRequest['messages'] = []
  for (const m of body.messages) {
    if (typeof m?.content !== 'string') return null
    const role = m.role
    if (role === 'system' || role === 'developer') {
      if (m.content.trim()) system.push(m.content)
      continue
    }
    if (role !== 'user' && role !== 'assistant') return null
    const last = messages[messages.length - 1]
    if (last && last.role === role) {
      last.content = `${last.content}\n\n${m.content}`
    } else {
      messages.push({ role, content: m.content })
    }
  }
  if (messages.length === 0) return null
  if (messages[0].role !== 'user') messages.unshift({ role: 'user', content: '.' })
  // A trailing assistant turn would be treated as a prefill; keep the conversation ending on user.
  if (messages[messages.length - 1].role !== 'user') return null

  const json = body.response_format?.type === 'json_object'
  if (json) system.push(JSON_INSTRUCTION)

  const req: ClaudeRequest = {
    model,
    max_tokens: Math.min(Math.max(Number(body.max_tokens) || 2048, 16), 32_000),
    messages,
  }
  if (system.length) req.system = system.join('\n\n')
  // temperature / top_p are never forwarded: Claude 5.x answers HTTP 400 ("temperature is
  // deprecated for this model"), which silently sent every request to DeepSeek (16 Dec 2026).
  // Haiku 5.5 thinks by default and thinking counts against max_tokens; callers size
  // max_tokens for the answer only, so turn it off. Other 5.5 models reject `disabled`.
  if (model.startsWith('claude-haiku-5-5')) req.thinking = { type: 'disabled' }
  if (body.stop) {
    const stops = (Array.isArray(body.stop) ? body.stop : [body.stop]).filter((s) => typeof s === 'string' && s.trim())
    if (stops.length) req.stop_sequences = stops.slice(0, 4)
  }
  return { req, json }
}

/** Pull one JSON object out of a model reply; null when it does not parse. */
export function extractJsonObject(text: string): string | null {
  let t = text.trim()
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence?.[1]) t = fence[1].trim()
  const start = t.indexOf('{')
  const end = t.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  const candidate = t.slice(start, end + 1)
  for (const attempt of [candidate, repairJson(candidate)]) {
    try {
      JSON.parse(attempt)
      return attempt
    } catch {
      /* next */
    }
  }
  return null
}

/**
 * Fix the usual long-text mistakes: raw line breaks and unescaped quotes inside a string
 * ("… "geldi" dedi …"), and trailing commas. A quote ends a string only when what follows
 * is JSON structure. Truncated objects are not repaired.
 */
export function repairJson(src: string): string {
  let out = ''
  let inString = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (!inString) {
      if (ch === '"') inString = true
      else if (ch === ',' && /^\s*[}\]]/.test(src.slice(i + 1, i + 40))) continue
      out += ch
      continue
    }
    if (ch === '\\') {
      out += ch + (src[i + 1] ?? '')
      i++
    } else if (ch === '\n') out += '\\n'
    else if (ch === '\r') out += '\\r'
    else if (ch === '\t') out += '\\t'
    else if (ch === '"') {
      const rest = src.slice(i + 1, i + 200)
      const closes = /^\s*(?:$|[}\]:]|,\s*(?:["{[}\]]|-?\d|true|false|null))/.test(rest)
      if (closes) inString = false
      out += closes ? ch : '\\"'
    } else out += ch
  }
  return out
}

function pause(ms: number, reason: string): void {
  pausedUntil = Date.now() + ms
  if (pauseReason !== reason) {
    console.warn(`[claudeFirst] Claude paused for ${Math.round(ms / 60000)} min, using DeepSeek: ${reason}`)
  }
  pauseReason = reason
}

/** Decide how long to avoid Claude after a failed response. */
export function pauseForFailure(status: number, errorText: string): number {
  const t = errorText.toLowerCase()
  if (
    status === 401 ||
    status === 402 ||
    status === 403 ||
    /credit balance|billing|insufficient|quota|spend limit|usage limit/.test(t)
  ) {
    return LONG_PAUSE_MS
  }
  if (status === 429 || status === 529 || status >= 500) return SHORT_PAUSE_MS
  return 0
}

type ClaudeResponse = {
  id?: string
  content?: Array<{ type?: string; text?: string }>
  stop_reason?: string
  usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number }
}

function toOpenAiResponse(data: ClaudeResponse, text: string, model: string): Response {
  const input = data.usage?.input_tokens ?? 0
  const output = data.usage?.output_tokens ?? 0
  const payload = {
    id: data.id ?? `claude-${Date.now()}`,
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [
      {
        index: 0,
        message: { role: 'assistant', content: text },
        finish_reason: data.stop_reason === 'max_tokens' ? 'length' : 'stop',
      },
    ],
    usage: {
      prompt_tokens: input,
      completion_tokens: output,
      total_tokens: input + output,
      prompt_cache_hit_tokens: data.usage?.cache_read_input_tokens ?? 0,
    },
  }
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'content-type': 'application/json', 'x-llm-provider': 'anthropic', 'x-llm-model': model },
  })
}

/** One Messages call. null = failed (already logged / paused). */
async function callClaude(
  req: ClaudeRequest,
  signal: AbortSignal | null | undefined,
  baseFetch: FetchFn
): Promise<{ data: ClaudeResponse; text: string } | null> {
  let res: Response
  try {
    res = await baseFetch(ANTHROPIC_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY!.trim(),
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(req),
      signal: signal ?? AbortSignal.timeout(90_000),
    })
  } catch (error) {
    // The caller's own timeout fired: do not spend the same budget again on DeepSeek
    // silently — let DeepSeek try, the caller already handles its own timeouts.
    console.warn('[claudeFirst] Claude request failed, using DeepSeek:', error instanceof Error ? error.message : error)
    return null
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    const ms = pauseForFailure(res.status, errText)
    if (ms > 0) pause(ms, `HTTP ${res.status} ${errText.slice(0, 160)}`)
    else console.warn(`[claudeFirst] Claude HTTP ${res.status}, using DeepSeek: ${errText.slice(0, 200)}`)
    return null
  }

  const data = (await res.json().catch(() => null)) as ClaudeResponse | null
  const text = (data?.content ?? [])
    .filter((b) => b?.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text as string)
    .join('')
    .trim()
  if (!data || !text) return null

  return { data, text }
}

/**
 * Try Claude for one DeepSeek-shaped request. Returns an OpenAI-shaped Response, or null
 * when the caller should send the original request to DeepSeek.
 */
export async function tryClaude(
  rawBody: string,
  signal: AbortSignal | null | undefined,
  baseFetch: FetchFn
): Promise<Response | null> {
  if (!isClaudeFirstEnabled()) return null
  if (Date.now() < pausedUntil) return null

  let body: OaBody
  try {
    body = JSON.parse(rawBody) as OaBody
  } catch {
    return null
  }
  const model = claudeModel()
  const converted = toClaudeRequest(body, model)
  if (!converted) return null

  let reply = await callClaude(converted.req, signal, baseFetch)
  if (!reply) return null
  if (!converted.json) return toOpenAiResponse(reply.data, reply.text, model)

  let json = extractJsonObject(reply.text)
  if (!json) {
    // One more try before the fallback: an unreadable reply used to leave the raw source text
    // as the article when DeepSeek was out of balance (16 Dec 2026).
    console.warn(
      `[claudeFirst] Claude JSON did not parse (stop=${reply.data.stop_reason ?? '-'}, chars=${reply.text.length}), asking Claude again`
    )
    reply = await callClaude(
      { ...converted.req, max_tokens: Math.min(converted.req.max_tokens * 2, 32_000) },
      signal,
      baseFetch
    )
    if (!reply) return null
    json = extractJsonObject(reply.text)
    if (!json) {
      console.warn(`[claudeFirst] Claude JSON did not parse twice (stop=${reply.data.stop_reason ?? '-'}), using DeepSeek`)
      return null
    }
  }
  return toOpenAiResponse(reply.data, json, model)
}

/** Wrap globalThis.fetch once. Safe to call more than once. */
export function installClaudeFirstFetch(): void {
  if (installed) return
  const g = globalThis as typeof globalThis & { __claudeFirstInstalled?: boolean }
  if (g.__claudeFirstInstalled) {
    installed = true
    return
  }
  const baseFetch: FetchFn = globalThis.fetch.bind(globalThis)
  const wrapped: FetchFn = async (input, init) => {
    if (isClaudeFirstEnabled() && isDeepSeekChatRequest(input, init)) {
      const claude = await tryClaude(init!.body as string, init?.signal, baseFetch)
      if (claude) {
        stats.claude++
        return claude
      }
      stats.fallback++
    }
    return baseFetch(input, init)
  }
  globalThis.fetch = wrapped
  g.__claudeFirstInstalled = true
  installed = true
  console.log(
    `[claudeFirst] installed (${isClaudeFirstEnabled() ? `Claude first: ${claudeModel()}` : 'inactive: no ANTHROPIC_API_KEY or disabled'})`
  )
}
