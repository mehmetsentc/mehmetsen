/**
 * MERCEK'in tek Claude kapısı. Sıra: bayrak → etkin anahtar → bütçe ayırma (atomik) → çağrı → gerçek maliyet.
 * - Anahtar yalnız burada, istek süresince bellekte açılır.
 * - Sonucu belirsiz kalan çağrı (bağlantı koptu, süre doldu) kendiliğinden tekrarlanmaz; ayrılan tutar harcanmış sayılır.
 * - Yalnız ücretlenmeyen redler (429, 5xx) sınırlı sayıda yeniden denenir.
 */
import 'server-only'
import Anthropic, { APIConnectionError, APIError, APIUserAbortError } from '@anthropic-ai/sdk'
import type { BetaContentBlock, BetaContentBlockParam, BetaMessage, BetaMessageParam, BetaUsage } from '@anthropic-ai/sdk/resources/beta/messages/messages'
import type { z } from 'zod'
import { beginWork } from '@/lib/jobs/drain'
import { callTimeoutMs, costUsd, reserveUsd, THINKING_TOKENS, tokensOf, type ModelId, type Role, type Usage } from './config'
import { isMercekAiEnabled } from './flags'
import { activeKeyId, markKey, noteTest, openKey } from './keys'
import { fail, getSettings, newId, one, rows, sql } from './store'

const BASE = 'https://api.anthropic.com'
type FetchLike = NonNullable<ConstructorParameters<typeof Anthropic>[0]>['fetch']
let testFetch: FetchLike
export const setClaudeFetchForTests = (f: FetchLike) => { testFetch = f }

/** Adres ve kimlik açıkça verilir: ortamdaki ANTHROPIC_* değişkenleri devreye giremez. */
const client = (apiKey: string, timeoutMs: number) => new Anthropic({ apiKey, authToken: null, baseURL: BASE, maxRetries: 0, timeout: timeoutMs, ...(testFetch ? { fetch: testFetch } : {}) })

export const BLOCK_TEXT: Record<string, string> = {
  AI_DISABLED: 'MERCEK AI bu sunucuda kapalı (MERCEK_AI_ENABLED).', NOT_ACTIVATED: 'MERCEK AI henüz etkinleştirilmedi.', EMERGENCY_STOP: 'Acil durdurma açık.', BUDGET_NOT_SET: 'Önce günlük, aylık ve araştırma başına bütçe girin.',
  KEY_NOT_ACTIVE: 'Etkin Claude anahtarı yok.', DAILY_LIMIT: 'Günlük bütçe bu işlem için yetmiyor.', MONTHLY_LIMIT: 'Aylık bütçe bu işlem için yetmiyor.', KEY_ALLOWANCE: 'Anahtarın kalan hakkı bu işlem için yetmiyor. Başka anahtar etkinleştirebilirsiniz.',
  RESEARCH_LIMIT: 'Bu araştırmanın bütçesi doldu.', RESEARCH_NOT_FOUND: 'Araştırma bulunamadı.',
}
export const BUDGET_CODES = new Set(Object.keys(BLOCK_TEXT))

/** Süren çağrılar: acil durdurma ve araştırmayı durdurma bunları keser. */
const live = new Map<string, { controller: AbortController; researchId: string | null }>()
export function abortCalls(researchId?: string): number {
  let n = 0
  for (const c of live.values()) if (researchId === undefined || c.researchId === researchId) { c.controller.abort(); n++ }
  return n
}

export type CallInput<T extends z.ZodTypeAny> = {
  uid: string; researchId: string | null; operation: string; role: Role; system: string; content: string | BetaContentBlockParam[]
  maxTokens: number; effort?: 'low' | 'medium' | 'high'; schema: T; jsonSchema: Record<string, unknown>
  webSearch?: { maxUses: number; blockedDomains: string[] }
}
export type SearchHit = { url: string; title: string; age: string | null }
export type CallResult<T> = { data: T; hits: SearchHit[]; queries: string[]; costUsd: number }

function usageOf(u: BetaUsage | null | undefined): Usage {
  return { input: u?.input_tokens ?? 0, output: u?.output_tokens ?? 0, cacheRead: u?.cache_read_input_tokens ?? 0, cacheWrite: u?.cache_creation_input_tokens ?? 0, searches: u?.server_tool_use?.web_search_requests ?? 0 }
}
const add = (a: Usage, b: Usage): Usage => ({ input: a.input + b.input, output: a.output + b.output, cacheRead: a.cacheRead + b.cacheRead, cacheWrite: a.cacheWrite + b.cacheWrite, searches: a.searches + b.searches })

function errorCode(e: unknown): { code: string; billed: 'NO' | 'MAYBE'; retry: boolean; message: string } {
  if (e instanceof APIUserAbortError) return { code: 'ABORTED', billed: 'MAYBE', retry: false, message: 'Çağrı durduruldu.' }
  if (e instanceof APIConnectionError) return { code: 'CONNECTION', billed: 'MAYBE', retry: false, message: 'Claude bağlantısı koptu; sonuç belirsiz olduğu için tekrar gönderilmedi.' }
  if (e instanceof APIError) {
    const s = e.status as number | undefined
    const body = String(e.message)
    if (s === 401 || s === 403) return { code: 'KEY_INVALID', billed: 'NO', retry: false, message: 'Claude anahtarı kabul edilmedi.' }
    if (s === 402 || /credit balance is too low/i.test(body)) return { code: 'KEY_EXHAUSTED', billed: 'NO', retry: false, message: 'Anahtarın Claude hakkı bitti. Başka anahtar etkinleştirin.' }
    if (s === 429) return { code: 'RATE_LIMITED', billed: 'NO', retry: true, message: 'Claude hız sınırına ulaşıldı; biraz sonra devam edin.' }
    if (s && s >= 500) return { code: 'PROVIDER_ERROR', billed: 'NO', retry: true, message: 'Claude şu an yanıt veremiyor.' }
    // Akış başladıktan sonra gelen hata olayının HTTP durumu yoktur: üretilen kısım ücretlenmiş olabilir.
    if (!s) return { code: 'STREAM_ERROR', billed: 'MAYBE', retry: false, message: 'Claude yanıtı yarıda kesildi.' }
    if (/web search is not enabled/i.test(body)) return { code: 'SEARCH_DISABLED', billed: 'NO', retry: false, message: 'Bu Claude hesabında web araması kapalı (Console → Settings).' }
    return { code: `HTTP_${s}`, billed: 'NO', retry: false, message: 'Claude isteği kabul etmedi.' }
  }
  return { code: 'UNKNOWN', billed: 'MAYBE', retry: false, message: 'Beklenmeyen hata.' }
}
const wait = (ms: number, signal: AbortSignal) => new Promise<void>((ok) => { const t = setTimeout(ok, ms); signal.addEventListener('abort', () => { clearTimeout(t); ok() }, { once: true }) })
function retryAfterMs(e: unknown, attempt: number): number {
  const h = e instanceof APIError ? Number((e.headers as Headers | undefined)?.get('retry-after')) : NaN
  return Math.min(30_000, Number.isFinite(h) && h > 0 ? h * 1000 : 1000 * 2 ** attempt)
}

export async function callClaude<T extends z.ZodTypeAny>(i: CallInput<T>): Promise<CallResult<z.output<T>>> {
  const block = (code: string) => fail(code, 409, BLOCK_TEXT[code] ?? 'Çağrı engellendi.')
  if (!isMercekAiEnabled()) throw block('AI_DISABLED')
  const settings = await getSettings()
  const model: ModelId = settings.models[i.role]
  const keyId = await activeKeyId()
  if (!keyId) throw block('KEY_NOT_ACTIVE')
  const chars = i.system.length + (typeof i.content === 'string' ? i.content.length : i.content.reduce((n, b) => n + (b.type === 'text' ? b.text.length : 0), 0))
  // Bayrak, etkinleştirme ve acil durdurma, dışarıya tek istek bile gitmeden denetlenir; asıl kapı yine SQL'dedir.
  if (!settings.activated) throw block('NOT_ACTIVATED')
  if (settings.emergencyStop) throw block('EMERGENCY_STOP')
  const binary = typeof i.content !== 'string' && i.content.some((b) => b.type !== 'text')
  const input = binary ? await countTokens(keyId, model, i) : tokensOf(chars) + 1_500
  const reserved = reserveUsd(model, input, i.maxTokens, i.webSearch?.maxUses ?? 0)
  const id = newId('mu')
  const verdict = (await one<{ r: string }>(sql`SELECT mercek_reserve(${JSON.stringify({ id, researchId: i.researchId, keyId, uid: i.uid, operation: i.operation, model, usd: reserved })}::jsonb) AS r`))?.r ?? 'UNKNOWN'
  if (verdict !== 'OK') throw block(verdict)

  const controller = new AbortController()
  live.set(id, { controller, researchId: i.researchId })
  const timeoutMs = callTimeoutMs(settings.timeoutSec, i.maxTokens)
  const done = beginWork(`mercek:${i.operation}`, timeoutMs + 60_000)
  const t0 = Date.now()
  let used: Usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, searches: 0 }
  let cost = 0
  let requestId: string | null = null
  const finish = async (status: 'SUCCEEDED' | 'FAILED' | 'UNCERTAIN', error: string | null) => {
    await rows(sql`UPDATE mercek_usage SET status = ${status}, cost_usd = ${cost.toFixed(6)}::numeric, input_tokens = ${used.input}, output_tokens = ${used.output}, cache_read_tokens = ${used.cacheRead}, cache_write_tokens = ${used.cacheWrite},
      web_searches = ${used.searches}, error_code = ${error}, request_id = ${requestId}, duration_ms = ${Date.now() - t0}, finished_at = now() WHERE id = ${id}`)
  }
  try {
    const c = client(await openKey(keyId), timeoutMs)
    const messages: BetaMessageParam[] = [{ role: 'user', content: i.content }]
    const blocks: BetaContentBlock[] = []
    let msg: BetaMessage
    for (let turn = 0; ; turn++) {
      msg = await attempt(c, model, i, messages, controller.signal, settings.maxRetries, timeoutMs - (Date.now() - t0))
      requestId = msg.id
      const u = usageOf(msg.usage)
      used = add(used, u)
      // Yedek modele geçildiyse her adım kendi tarifesiyle sayılır; iki hesaptan büyük olan yazılır.
      const steps = (msg.usage.iterations ?? []).reduce((n, it) => n + costUsd(('model' in it && typeof it.model === 'string' && it.model) || msg.model, { ...usageOf(it as unknown as BetaUsage), searches: 0 }), 0)
      cost += Math.max(costUsd(msg.model, u), steps + u.searches * 0.01)
      blocks.push(...msg.content)
      if (msg.stop_reason !== 'pause_turn') break
      if (turn >= 4) throw Object.assign(new Error('pause'), { mercek: ['PAUSE_LIMIT', 'Arama turu tamamlanamadı.'] })
      messages.push({ role: 'assistant', content: msg.content as BetaContentBlockParam[] })
    }
    const stop = msg.stop_reason as string
    if (stop === 'refusal') throw Object.assign(new Error('refusal'), { mercek: ['REFUSED', 'Claude bu isteği güvenlik nedeniyle yanıtlamadı.'] })
    if (stop === 'max_tokens' || stop === 'model_context_window_exceeded') throw Object.assign(new Error('len'), { mercek: ['TOO_LONG', 'Yanıt uzunluk sınırına takıldı; daha dar bir kapsamla deneyin.'] })
    const text = blocks.filter((b) => b.type === 'text').at(-1)?.text ?? ''
    let json: unknown
    try { json = JSON.parse(text) } catch { throw Object.assign(new Error('json'), { mercek: ['BAD_OUTPUT', 'Claude yanıtı beklenen biçimde değil.'] }) }
    const parsed = i.schema.safeParse(json)
    if (!parsed.success) throw Object.assign(new Error('schema'), { mercek: ['BAD_OUTPUT', 'Claude yanıtı beklenen biçimde değil.'] })
    await finish('SUCCEEDED', null)
    const hits: SearchHit[] = []
    const queries: string[] = []
    for (const b of blocks) {
      if (b.type === 'server_tool_use' && b.name === 'web_search') queries.push(String((b.input as { query?: unknown }).query ?? '').slice(0, 200))
      if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const r of b.content) hits.push({ url: r.url, title: r.title, age: r.page_age })
    }
    return { data: parsed.data as z.output<T>, hits, queries, costUsd: cost }
  } catch (e) {
    const own = (e as { mercek?: [string, string] }).mercek
    if (own) { await finish('FAILED', own[0]); throw fail(own[0], 502, own[1]) }
    if (e instanceof Error && e.name === 'ApiCenterError') { await finish('FAILED', (e as unknown as { code: string }).code); throw e }
    const x = errorCode(e)
    await finish(x.billed === 'MAYBE' ? 'UNCERTAIN' : 'FAILED', x.code)
    if (x.code === 'KEY_INVALID') await markKey(keyId, 'INVALID')
    if (x.code === 'KEY_EXHAUSTED') await markKey(keyId, 'EXHAUSTED')
    // Ham hata günlüğe yazılmaz: istem ya da kimlik parçası taşıyabilir.
    console.error(`[mercek] ${i.operation} ${x.code}`)
    throw fail(x.code, 502, x.message)
  } finally {
    live.delete(id)
    done()
  }
}

async function attempt<T extends z.ZodTypeAny>(c: Anthropic, model: ModelId, i: CallInput<T>, messages: BetaMessageParam[], signal: AbortSignal, maxRetries: number, leftMs: number): Promise<BetaMessage> {
  const haiku = model === 'claude-haiku-5-5'
  const deadline = Date.now() + Math.max(1_000, leftMs)
  for (let n = 0; ; n++) {
    try {
      const stream = c.beta.messages.stream({
        model, max_tokens: i.maxTokens + THINKING_TOKENS, system: i.system, messages,
        output_config: { effort: i.effort ?? 'medium', format: { type: 'json_schema', schema: i.jsonSchema } },
        ...(haiku ? {} : { betas: ['server-side-fallback-2026-07-01' as const], fallbacks: 'default' as const }),
        // 'direct': sonuçlar yanıtta açık durur (kaynak denetimi buna dayanır) ve arama sayısı kesin sınırlanır.
        ...(i.webSearch ? { tools: [{ type: 'web_search_20260318' as const, name: 'web_search' as const, allowed_callers: ['direct' as const], max_uses: i.webSearch.maxUses, ...(i.webSearch.blockedDomains.length ? { blocked_domains: i.webSearch.blockedDomains } : {}), user_location: { type: 'approximate' as const, country: 'TR', timezone: 'Europe/Istanbul' } }] } : {}),
      }, { signal: AbortSignal.any([signal, AbortSignal.timeout(Math.max(1_000, deadline - Date.now()))]) })
      return await stream.finalMessage()
    } catch (e) {
      const x = errorCode(e)
      const pause = retryAfterMs(e, n)
      if (!x.retry || n >= maxRetries || signal.aborted || Date.now() + pause > deadline) throw e
      await wait(pause, signal)
    }
  }
}

/** PDF ve görselin tokenı metinden tahmin edilemez; ücretsiz sayım ucu kullanılır. */
async function countTokens<T extends z.ZodTypeAny>(keyId: string, model: ModelId, i: CallInput<T>): Promise<number> {
  try {
    const n = (await client(await openKey(keyId), 60_000).messages.countTokens({ model, system: i.system, messages: [{ role: 'user', content: i.content as never }] })).input_tokens
    if (n > 400_000) throw fail('DOC_TOO_LARGE', 413, 'Belge tek seferde incelenemeyecek kadar uzun; bölüp yükleyin.')
    return n + 1_000
  } catch (e) {
    if (e instanceof Error && e.name === 'ApiCenterError') throw e
    const x = errorCode(e)
    if (x.code === 'KEY_INVALID') await markKey(keyId, 'INVALID')
    throw fail(x.code, 502, x.code === 'HTTP_400' || x.code === 'HTTP_413' ? 'Claude bu belgeyi okuyamadı (bozuk ya da çok sayfalı olabilir).' : x.message)
  }
}

/** Bağlantı testi: modeli sorgular, metin üretmez; ücreti yoktur. */
export async function testKey(keyId: string): Promise<{ ok: boolean; result: string; models: string[] }> {
  const settings = await getSettings()
  const wanted = [...new Set(Object.values(settings.models))]
  const c = client(await openKey(keyId), 20_000)
  const models: string[] = []
  let result = 'OK'
  try {
    for (const m of wanted) models.push((await c.models.retrieve(m)).id)
  } catch (e) {
    const x = errorCode(e)
    result = e instanceof APIError && (e.status as number) === 404 ? 'MODEL_NOT_FOUND' : x.code
  }
  await noteTest(keyId, result)
  if (result === 'KEY_INVALID') await markKey(keyId, 'INVALID')
  return { ok: result === 'OK', result, models }
}
