/** Medya, metin ve araştırma bağdaştırıcılarının ortak türleri ve yardımcıları. */
import 'server-only'
import { randomBytes } from 'node:crypto'
import type { Metric, UpstreamError } from '../types'
import type { UpstreamRequest, UpstreamResponse } from '../upstream'
import { AdapterError, classifyError, type AdapterContext, type BalanceReading } from './tts'

export type MediaInput = {
  prompt: string
  model: string
  width: number
  height: number
  seconds: number
  /** Başlangıç karesi: veri adresi (JPEG) ve süreli genel adres. */
  image: { dataUri: string; url: string } | null
  /** Sağlayıcıya verilen iş kimliği (UUID); aynı iş iki kez başlamasın. */
  taskId: string
  /** Konuşan avatar ve yazıya dökme: ses dosyası. Yükseltme: görsel ya da video dosyası. */
  upload?: Upload
  /** Ön adımın (dosya yükleme) sonucu: ses dosyasının servisteki adresi */
  prepared?: string
  /** Şarkı sözü; boşsa sözsüz müzik */
  lyrics?: string
  /** Şarkının ya da konuşmanın dili (ISO 639-1) */
  language?: string
}
export type Upload = { bytes: Buffer; name: string; type: string }
/** Yazıya dökülen konuşma parçası (saniye) */
export type SpeechSegment = { start: number; end: number; text: string }
export type MediaFile = { url: string } | { bytes: Buffer }
export type MediaStart = { file: MediaFile; actual?: Partial<Record<Metric, number>> } | { task: string } | { segments: SpeechSegment[] }
export type MediaState = { state: 'running' } | { state: 'done'; file: MediaFile; actual?: Partial<Record<Metric, number>> } | { state: 'done'; segments: SpeechSegment[]; actual?: Partial<Record<Metric, number>> } | { state: 'failed'; code: UpstreamError; /** Başarısız işte de harcanan tutar */ actual?: Partial<Record<Metric, number>> }
/** `source`: aranacak arşiv; boşsa yönlendirici seçer. */
export type StockQuery = { q: string; kind: 'image' | 'video'; orientation: 'all' | 'horizontal' | 'vertical'; id?: string; source?: string }
export type StockItem = { id: string; kind: 'image' | 'video'; tags: string; author: string; pageUrl: string; previewUrl: string; fileUrl: string; width: number; height: number; duration: number | null; /** Lisans adı ve atıf metni; dosyayla birlikte saklanır */ license: string; licenseUrl: string; attribution: string }

export type MediaAdapter = {
  id: string
  models: string[]
  /** Model bu ölçüyü ya da girdiyi destekliyor mu? */
  fits?: (i: MediaInput) => boolean
  usage: (i: MediaInput) => Partial<Record<Metric, number>>
  start?: (c: AdapterContext, i: MediaInput) => UpstreamRequest
  parseStart?: (r: UpstreamResponse) => MediaStart
  poll?: (c: AdapterContext, task: string) => UpstreamRequest
  parsePoll?: (r: UpstreamResponse) => MediaState
  /** Üretimden önceki ücretsiz dosya yükleme adımı (AssemblyAI). */
  prepare?: { request: (c: AdapterContext, i: MediaInput) => UpstreamRequest; parse: (r: UpstreamResponse) => string }
  /** Zamanlaması yaklaşık olan servis en son denenir. */
  last?: boolean
  search?: { request: (c: AdapterContext, q: StockQuery) => UpstreamRequest; parse: (r: UpstreamResponse, kind: StockQuery['kind']) => StockItem[] }
  /** Yanıt hataysa güvenli karşılığı, değilse null. HTTP 200 içindeki hataları da yakalar. */
  problem: (r: UpstreamResponse) => UpstreamError | null
  /** Üretim yapmayan anahtar denetimi. */
  check: (c: AdapterContext) => UpstreamRequest
  checkProblem: (r: UpstreamResponse) => UpstreamError | null
  /** Hesapta gerçekten açık olan modellerin adları */
  modelList?: { request: (c: AdapterContext) => UpstreamRequest; parse: (json: unknown) => string[] }
  balance?: { request: (c: AdapterContext) => UpstreamRequest; parse: (json: unknown) => BalanceReading[] }
}

export type Json = Record<string, unknown>
export const obj = (x: unknown): Json => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Json) : {})
export const arr = (x: unknown): Json[] => (Array.isArray(x) ? x.map(obj) : [])
export const str = (x: unknown) => (typeof x === 'string' ? x : typeof x === 'number' ? String(x) : '')
export const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null)
export const url = (c: AdapterContext, path: string) => c.baseUrl.replace(/\/+$/, '') + path
export const bearer = (c: AdapterContext) => ({ authorization: `Bearer ${c.secret}` })
export const post = (u: string, headers: Record<string, string>, body: unknown): UpstreamRequest => ({ method: 'POST', url: u, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
export const get = (u: string, headers: Record<string, string> = {}): UpstreamRequest => ({ method: 'GET', url: u, headers: { accept: 'application/json', ...headers } })
export const soft = (r: UpstreamResponse): Json => {
  try {
    return obj(JSON.parse(r.body.toString('utf8')))
  } catch {
    return {}
  }
}
export const http = (r: UpstreamResponse) => (r.status >= 200 && r.status < 300 ? null : classifyError(r))
export const link = (x: unknown): MediaFile => {
  const u = str(x)
  if (!/^https?:\/\//.test(u)) throw new AdapterError('PROVIDER_ERROR')
  return { url: u }
}
export const base64 = (x: unknown): MediaFile => {
  const bytes = Buffer.from(str(x), 'base64')
  if (bytes.length < 100) throw new AdapterError('PROVIDER_ERROR')
  return { bytes }
}
export const taskOf = (x: unknown): { task: string } => {
  const t = str(x)
  if (!/^[A-Za-z0-9._:=-]{4,512}$/.test(t)) throw new AdapterError('PROVIDER_ERROR')
  return { task: t }
}
export const isImage = (i: MediaInput) => i.seconds === 0
export const megapixels = (i: MediaInput) => (i.width * i.height) / 1_000_000
export const ratio = (i: MediaInput) => (i.width === i.height ? '1:1' : i.width > i.height ? '16:9' : '9:16')
export const byUnit = (i: MediaInput): Partial<Record<Metric, number>> => (isImage(i) ? { IMAGE: 1 } : { VIDEO_SECOND: i.seconds })

export function form(fields: Record<string, string>, files: Record<string, Upload> = {}): { headers: Record<string, string>; body: Buffer } {
  const boundary = `----nh${randomBytes(12).toString('hex')}`
  const parts: Uint8Array[] = Object.entries(fields).map(([k, v]) => Buffer.from(`--${boundary}\r\ncontent-disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`, 'utf8'))
  for (const [k, f] of Object.entries(files)) {
    parts.push(Buffer.from(`--${boundary}\r\ncontent-disposition: form-data; name="${k}"; filename="${f.name}"\r\ncontent-type: ${f.type}\r\n\r\n`, 'utf8'), f.bytes, Buffer.from('\r\n'))
  }
  return { headers: { 'content-type': `multipart/form-data; boundary=${boundary}` }, body: Buffer.concat([...parts, Buffer.from(`--${boundary}--\r\n`)]) }
}
export const postForm = (u: string, headers: Record<string, string>, fields: Record<string, string>, files?: Record<string, Upload>): UpstreamRequest => {
  const f = form(fields, files)
  return { method: 'POST', url: u, headers: { accept: 'application/json', ...headers, ...f.headers }, body: f.body }
}
export const needUpload = (i: MediaInput): Upload => {
  if (!i.upload) throw new AdapterError('INVALID_REQUEST')
  return i.upload
}
export const speech = (x: unknown): { segments: SpeechSegment[] } => ({
  segments: arr(x).flatMap((s) => {
    const start = num(s.start)
    const end = num(s.end)
    const text = str(s.text).trim()
    return start !== null && end !== null && end > start && text ? [{ start, end, text }] : []
  }),
})
