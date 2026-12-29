/**
 * Ücretsiz çizim servisine giden isteğin imzası. Yeni anahtar girilmez: imza anahtarı sunucudaki şifreleme
 * anahtarından türetilir, servis açık anahtarı sitenin kendi adresinden okur (/api/cizim/anahtar).
 */
import 'server-only'
import { createPrivateKey, createPublicKey, hkdfSync, sign, type KeyObject } from 'node:crypto'

const PKCS8 = Buffer.from('302e020100300506032b657004220420', 'hex')
const secret = () => {
  const v = (process.env.SECRET_ENCRYPTION_KEY?.trim() || process.env.GMAIL_TOKEN_ENCRYPTION_KEY?.trim() || '').slice(0, 64)
  return /^[0-9a-f]{64}$/i.test(v) ? Buffer.from(v, 'hex') : null
}
function privateKey(): KeyObject {
  const s = secret()
  if (!s) throw new Error('Çizim imzası için sunucu anahtarı tanımlı değil')
  const seed = Buffer.from(hkdfSync('sha256', s, 'nahaber', 'cizim-imza-v1', 32))
  return createPrivateKey({ key: Buffer.concat([PKCS8, seed]), format: 'der', type: 'pkcs8' })
}
export const canSign = () => !!secret()
export const signBody = (body: string) => sign(null, Buffer.from(body), privateKey()).toString('base64')
/** Gizli değildir; yalnız imzayı doğrulamaya yarar. */
export const publicKey = () => createPublicKey(privateKey()).export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64')
