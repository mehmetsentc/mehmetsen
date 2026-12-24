/**
 * Anahtar kasası — zarf şifreleme (Node crypto, AES-256-GCM).
 *
 * Her kayıt kendi rastgele veri anahtarıyla (DEK) şifrelenir; DEK, veritabanı dışındaki
 * ana anahtarla (KEK) sarılır. İki katman da kaydın kimliğine bağlıdır (AAD): şifreli metin
 * başka kayda / ortama kopyalanırsa açılmaz.
 *
 * KEK yalnız web sunucusunun ortam değişkenindedir: API_CENTER_KEK="kimlik:64hex[,eskiKimlik:64hex]".
 * İlk sıradaki yeni yazımlarda kullanılır, diğerleri yalnız eski kayıtları açar. Railway
 * worker'larına VERİLMEZ. Yoksa kasa kapalıdır; SECRET_ENCRYPTION_KEY'e düşülmez.
 */
import 'server-only'
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto'
import { ApiCenterError } from './types'

const PREFIX = 'nhv1'
const b64 = (b: Buffer) => b.toString('base64url')

export type SecretRef = { kind: 'credential' | 'service' | 'mercek'; id: string; version: number; environment: string }

function keyring(): Map<string, Buffer> {
  const ring = new Map<string, Buffer>()
  for (const part of (process.env.API_CENTER_KEK ?? '').split(',')) {
    const m = /^([a-z0-9-]{1,32}):([0-9a-f]{64})$/i.exec(part.trim())
    if (m) ring.set(m[1], Buffer.from(m[2], 'hex'))
    else if (part.trim()) throw new ApiCenterError('VAULT_MISCONFIGURED', 503, 'Kasa ana anahtarı hatalı biçimde.')
  }
  return ring
}

function activeKek(): { id: string; key: Buffer } {
  const first = keyring().entries().next()
  if (first.done) throw new ApiCenterError('VAULT_NOT_CONFIGURED', 503, 'Kasa ana anahtarı (API_CENTER_KEK) tanımlı değil.')
  return { id: first.value[0], key: first.value[1] }
}

export function vaultStatus(): { state: 'READY' | 'NOT_CONFIGURED' | 'MISCONFIGURED'; activeKeyId: string | null; keyIds: string[] } {
  try {
    const ids = [...keyring().keys()]
    return { state: ids.length ? 'READY' : 'NOT_CONFIGURED', activeKeyId: ids[0] ?? null, keyIds: ids }
  } catch {
    return { state: 'MISCONFIGURED', activeKeyId: null, keyIds: [] }
  }
}

const aad = (r: SecretRef, layer: string) => Buffer.from(`${PREFIX}|${layer}|${r.kind}|${r.id}|${r.version}|${r.environment}`)

function encrypt(key: Buffer, data: Buffer, extra: Buffer): string {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key, iv)
  c.setAAD(extra)
  return b64(Buffer.concat([iv, c.update(data), c.final(), c.getAuthTag()]))
}

function decrypt(key: Buffer, packed: string, extra: Buffer): Buffer {
  const raw = Buffer.from(packed, 'base64url')
  if (raw.length < 28) throw new Error('short')
  const d = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12), { authTagLength: 16 })
  d.setAAD(extra)
  d.setAuthTag(raw.subarray(raw.length - 16))
  return Buffer.concat([d.update(raw.subarray(12, raw.length - 16)), d.final()])
}

export function sealSecret(plain: string, ref: SecretRef): { sealed: string; kekId: string } {
  const kek = activeKek()
  const dek = randomBytes(32)
  try {
    const sealed = [PREFIX, kek.id, encrypt(kek.key, dek, aad(ref, 'dek')), encrypt(dek, Buffer.from(plain, 'utf8'), aad(ref, 'data'))]
    return { sealed: sealed.join('.'), kekId: kek.id }
  } finally {
    dek.fill(0)
  }
}

export function openSecret(sealed: string, ref: SecretRef): string {
  const [prefix, kekId, wrapped, body] = sealed.split('.')
  const kek = prefix === PREFIX ? keyring().get(kekId ?? '') : undefined
  if (!kek || !wrapped || !body) throw new ApiCenterError('VAULT_UNREADABLE', 503, 'Kasa kaydı bu ana anahtarla açılamıyor.')
  try {
    const dek = decrypt(kek, wrapped, aad(ref, 'dek'))
    try {
      return decrypt(dek, body, aad(ref, 'data')).toString('utf8')
    } finally {
      dek.fill(0)
    }
  } catch {
    // Asıl kripto hatası bilerek taşınmaz.
    throw new ApiCenterError('VAULT_UNREADABLE', 503, 'Kasa kaydı açılamadı.')
  }
}

function derived(label: string): Buffer {
  return Buffer.from(hkdfSync('sha256', activeKek().key, Buffer.alloc(0), `nahaber-api-center/${label}`, 32))
}

/** Aynı anahtarın iki kez eklendiğini anlamaya yarar; ana anahtar olmadan sınanamaz. */
export const fingerprint = (plain: string) => createHmac('sha256', derived('fingerprint')).update(plain).digest('hex').slice(0, 16)

/** Önbellek anahtarı: metni bilen biri bile dosya adını türetemez. */
export const keyedHash = (label: string, data: string) => createHmac('sha256', derived(label)).update(data).digest('hex')

/** Yalnız son 4 karakter, o da anahtar yeterince uzunsa. */
export const maskedHint = (plain: string) => (plain.length >= 20 ? `••••${plain.slice(-4)}` : '••••')
