/** Gateway uçlarının ortak kısmı: gövde sınırı, hız sınırı, kimlik, güvenli hata. */
import 'server-only'
import { NextResponse } from 'next/server'
import { checkRateLimit, getClientIp } from '@/lib/rateLimit'
import { isGatewayEnabled } from './flags'
import type { ServiceRow } from './router'
import { authenticateService } from './serviceAuth'
import { touchService } from './store'
import { ApiCenterError } from './types'

const HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
export const respond = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: HEADERS })

export function errorResponse(e: unknown, where: string) {
  if (e instanceof ApiCenterError) return respond({ error: e.message, code: e.code, ...(e.details ? { details: e.details } : {}) }, e.httpStatus)
  // Ham hata (SQL, ağ) dışarı verilmez; günlüğe yalnız türü yazılır.
  console.error(`[api-center] ${where}`, e instanceof Error ? e.name : 'unknown')
  return respond({ error: 'Beklenmeyen hata', code: 'INTERNAL' }, 500)
}

export async function readLimitedBuffer(request: Request, maxBytes: number): Promise<Buffer> {
  const reader = request.body?.getReader()
  if (!reader) return Buffer.alloc(0)
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > maxBytes) {
      await reader.cancel()
      throw new ApiCenterError('PAYLOAD_TOO_LARGE', 413, 'İstek gövdesi çok büyük.')
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks)
}
export const readLimited = async (request: Request, maxBytes: number) => (await readLimitedBuffer(request, maxBytes)).toString('utf8')

export async function withService(request: Request, path: string, handler: (service: ServiceRow, body: string) => Promise<unknown>) {
  if (!isGatewayEnabled()) return respond({ error: 'Not found' }, 404)
  if (!checkRateLimit(`api-gateway:${getClientIp(request)}`, 300, 60_000)) return respond({ error: 'Çok fazla istek', code: 'RATE_LIMITED' }, 429)
  let service: ServiceRow | null = null
  try {
    const body = await readLimited(request, 128 * 1024)
    service = await authenticateService(request, path, body)
    const result = await handler(service, body)
    await touchService(service.id, true)
    return respond(result)
  } catch (e) {
    if (service) await touchService(service.id, false).catch(() => undefined)
    return errorResponse(e, path)
  }
}
