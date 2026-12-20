/**
 * Bağlı servisler (Railway worker, yerel araç…) için gateway istemcisi. Bağımsızdır: yalnız
 * node:crypto kullanır, veritabanına veya kasaya erişmez. Servisin imza anahtarı dışında sır taşımaz.
 *
 * Henüz hiçbir canlı akışa bağlı değildir (bkz. docs/api-center/MIGRATION_PLAN.md).
 */
import { createHash, createHmac, randomBytes } from 'node:crypto'

export const SIGNATURE_HEADERS = {
  service: 'x-nh-service',
  timestamp: 'x-nh-timestamp',
  nonce: 'x-nh-nonce',
  signature: 'x-nh-signature',
} as const

export function signaturePayload(method: string, path: string, timestamp: string, nonce: string, body: string): string {
  return [method.toUpperCase(), path, timestamp, nonce, createHash('sha256').update(body).digest('hex')].join('\n')
}

export const signPayload = (secret: string, payload: string) => createHmac('sha256', secret).update(payload).digest('hex')

export function signedHeaders(input: { serviceId: string; secret: string; method: string; path: string; body: string; now?: number }): Record<string, string> {
  const timestamp = String(Math.floor((input.now ?? Date.now()) / 1000))
  const nonce = randomBytes(16).toString('hex')
  return {
    [SIGNATURE_HEADERS.service]: input.serviceId,
    [SIGNATURE_HEADERS.timestamp]: timestamp,
    [SIGNATURE_HEADERS.nonce]: nonce,
    [SIGNATURE_HEADERS.signature]: signPayload(input.secret, signaturePayload(input.method, input.path, timestamp, nonce, input.body)),
  }
}

export type GatewayTtsRequest = {
  /** Aynı iş için hep aynı değer: ağ hatasından sonra tekrar denemek ikinci üretim yapmaz. */
  idempotencyKey: string
  text: string
  language?: string
  provider?: string
  model?: string
  voice?: string
  gender?: 'MALE' | 'FEMALE'
  speed?: number
  purpose?: string
  allowVoiceChange?: boolean
}

export async function callGateway(
  config: { baseUrl: string; serviceId: string; secret: string; timeoutMs?: number },
  path: '/api/gateway/v1/tts/synthesize' | '/api/gateway/v1/status',
  payload?: GatewayTtsRequest,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const method = payload ? 'POST' : 'GET'
  const body = payload ? JSON.stringify(payload) : ''
  const res = await fetch(new URL(path, config.baseUrl), {
    method,
    headers: { 'content-type': 'application/json', ...signedHeaders({ ...config, method, path, body }) },
    body: payload ? body : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(config.timeoutMs ?? 120_000),
  })
  return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> }
}
