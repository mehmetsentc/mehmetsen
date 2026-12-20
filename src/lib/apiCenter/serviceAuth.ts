/** Bağlı servis kimliği: servis başına imza anahtarı, zaman damgası, tek kullanımlık nonce. */
import 'server-only'
import { timingSafeEqual } from 'node:crypto'
import { SIGNATURE_HEADERS, signPayload, signaturePayload } from './client'
import { canServeEnvironment } from './flags'
import type { ServiceRow } from './router'
import { claimNonce, getService } from './store'
import { ApiCenterError, type ApiEnvironment } from './types'
import { openSecret } from './vault'

export const MAX_SKEW_SECONDS = 300
// Hangi denetimin düştüğü dışarı söylenmez.
const denied = () => new ApiCenterError('UNAUTHORIZED', 401, 'Servis kimliği doğrulanamadı.')

const matches = (secret: string, payload: string, signature: string) => {
  const a = Buffer.from(signPayload(secret, payload), 'hex')
  const b = Buffer.from(signature, 'hex')
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function authenticateService(request: Request, path: string, body: string, now = Date.now()): Promise<ServiceRow> {
  const h = (k: keyof typeof SIGNATURE_HEADERS) => request.headers.get(SIGNATURE_HEADERS[k]) ?? ''
  const [id, timestamp, nonce, signature] = [h('service'), h('timestamp'), h('nonce'), h('signature')]
  if (!/^svc_[0-9a-f]{32}$/.test(id) || !/^\d{10}$/.test(timestamp) || !/^[0-9a-f]{32}$/.test(nonce) || !/^[0-9a-f]{64}$/.test(signature)) throw denied()
  if (Math.abs(now / 1000 - Number(timestamp)) > MAX_SKEW_SECONDS) throw denied()

  const service = await getService(id)
  if (!service || service.status !== 'ACTIVE' || !service.secretSealed) throw denied()
  if (!canServeEnvironment(service.environment as ApiEnvironment)) throw denied()

  const payload = signaturePayload(request.method, path, timestamp, nonce, body)
  const ref = { kind: 'service' as const, id, environment: service.environment }
  let ok = matches(openSecret(service.secretSealed, { ...ref, version: service.secretVersion }), payload, signature)
  if (!ok && service.previousSecretSealed && service.previousValidUntil && service.previousValidUntil.getTime() > now) {
    ok = matches(openSecret(service.previousSecretSealed, { ...ref, version: service.secretVersion - 1 }), payload, signature)
  }
  if (!ok) throw denied()
  // Nonce ancak imza doğruysa yazılır: kimliksiz istek tabloyu dolduramaz.
  if (!(await claimNonce(id, nonce, new Date(now + MAX_SKEW_SECONDS * 2000)))) throw denied()
  return service
}
