/**
 * Özel müşteri medyası (K51). Nesne `workspaces/{ws}/media/{asset}/{dosya}`
 * altında, herkese kapalı; kayıt `socialWorkspaceMedia/{asset}` sahibi alanı taşır.
 * İstemci nesne anahtarı göndermez: yalnız asset kimliği gönderir, anahtar ve
 * sahiplik sunucudaki kayıttan okunur. Haber medyası bu yola hiç girmez.
 */
import { Collections } from '@/lib/firebase/collections'
import { authorizeMediaKey, newAssetId, SIGNED_URL_TTL_MS, workspaceMediaKey } from '../workspace/media'
import { writeWorkspaceAudit, type Db } from '../workspace/store'

/** Sunucu üzerinden yükleme sınırı (bellekte tutulur). Daha büyük video Composer fazında. */
export const STUDIO_UPLOAD_MAX = 25 * 1024 * 1024
const PAGE = 60

export interface WorkspaceMedia {
  id: string
  workspaceId: string
  key: string
  fileName: string
  contentType: string
  size: number
  /** Görsel ölçüsü (EXIF yönü uygulanmış). null: video ya da okunamadı. */
  width: number | null
  height: number | null
  uploadedBy: string
  createdAt: number
}
export type PublicMedia = Pick<WorkspaceMedia, 'id' | 'fileName' | 'contentType' | 'size' | 'width' | 'height' | 'createdAt'>

/** Depo arayüzü: @google-cloud/storage Bucket'ın kullanılan kısmı. */
export interface BucketLike {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  file(key: string): any
}

type Err = { ok: false; status: number; code: string; message: string }
const fail = (status: number, code: string, message: string): Err => ({ ok: false, status, code, message })
const gone = () => fail(404, 'not_found', 'Dosya bulunamadı')

export function parseMedia(id: string, raw: unknown): WorkspaceMedia | null {
  const r = (raw && typeof raw === 'object' ? raw : null) as Record<string, unknown> | null
  if (!r || typeof r.workspaceId !== 'string' || typeof r.contentType !== 'string') return null
  // Kayıt ile nesne anahtarı aynı alanı göstermeli; göstermiyorsa kayıt yok sayılır.
  if (!authorizeMediaKey(r.key, r.workspaceId) || !(r.key as string).includes(`/media/${id}/`)) return null
  return {
    id,
    workspaceId: r.workspaceId,
    key: r.key as string,
    fileName: typeof r.fileName === 'string' ? r.fileName : 'dosya',
    contentType: r.contentType,
    size: Number(r.size) || 0,
    width: Number(r.width) > 0 ? Number(r.width) : null,
    height: Number(r.height) > 0 ? Number(r.height) : null,
    uploadedBy: typeof r.uploadedBy === 'string' ? r.uploadedBy : '',
    createdAt: Number(r.createdAt) || 0,
  }
}
export const toPublicMedia = (m: WorkspaceMedia): PublicMedia => ({ id: m.id, fileName: m.fileName, contentType: m.contentType, size: m.size, width: m.width, height: m.height, createdAt: m.createdAt })

/** Tür, istemcinin söylediğinden değil dosyanın ilk baytlarından belirlenir. */
export function sniffMedia(b: Uint8Array): string | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to))
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.length > 8 && b[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png'
  if (b.length > 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp'
  if (b.length > 12 && ascii(4, 8) === 'ftyp') return ascii(8, 12) === 'qt  ' ? 'video/quicktime' : 'video/mp4'
  return null
}

/** Görselin ekranda göründüğü ölçü. Bozuk ya da okunamayan dosyada null. */
export async function imageSize(bytes: Uint8Array): Promise<{ width: number; height: number } | null> {
  try {
    const { default: sharp } = await import('sharp')
    const m = await sharp(bytes).metadata()
    if (!m.width || !m.height) return null
    return (m.orientation ?? 1) >= 5 ? { width: m.height, height: m.width } : { width: m.width, height: m.height }
  } catch {
    return null
  }
}

const col = (db: Db) => db.collection(Collections.SOCIAL_WORKSPACE_MEDIA)

export async function listMedia(db: Db, workspaceId: string, cursor: string | null): Promise<{ media: PublicMedia[]; nextCursor: string | null }> {
  let q = col(db).where('workspaceId', '==', workspaceId).orderBy('__name__', 'asc')
  if (cursor && /^[A-Za-z0-9]{8,32}$/.test(cursor)) q = q.startAfter(cursor)
  const snap = await q.limit(PAGE + 1).get()
  const rows = (snap.docs as Array<{ id: string; data: () => unknown }>).map((d) => parseMedia(d.id, d.data())).filter((m): m is WorkspaceMedia => !!m && m.workspaceId === workspaceId)
  const page = rows.slice(0, PAGE)
  return { media: page.map(toPublicMedia), nextCursor: snap.docs.length > PAGE && page.length ? page[page.length - 1]!.id : null }
}

export async function uploadMedia(
  db: Db,
  bucket: BucketLike,
  input: { workspaceId: string; actorUid: string; fileName: string; bytes: Uint8Array },
  now = Date.now(),
): Promise<{ ok: true; media: PublicMedia } | Err> {
  if (input.bytes.length === 0) return fail(400, 'empty', 'Dosya boş')
  if (input.bytes.length > STUDIO_UPLOAD_MAX) return fail(413, 'too_large', 'Dosya 25 MB sınırını aşıyor')
  const contentType = sniffMedia(input.bytes)
  if (!contentType) return fail(415, 'unsupported_type', 'Yalnız JPEG, PNG, WebP, MP4 ve MOV yüklenebilir')
  const dims = contentType.startsWith('image/') ? await imageSize(input.bytes) : null
  let id = newAssetId()
  while (id.length < 8) id = newAssetId()
  const key = workspaceMediaKey(input.workspaceId, id, input.fileName)
  const doc = { workspaceId: input.workspaceId, key, fileName: key.split('/').pop()!, contentType, size: input.bytes.length, width: dims?.width ?? null, height: dims?.height ?? null, uploadedBy: input.actorUid, createdAt: now }
  const file = bucket.file(key)
  await file.save(Buffer.from(input.bytes), { resumable: false, contentType, metadata: { cacheControl: 'private, no-store', metadata: { workspaceId: input.workspaceId } } })
  try {
    await col(db).doc(id).create(doc)
  } catch (err) {
    await file.delete({ ignoreNotFound: true }).catch(() => undefined) // kayıtsız nesne bırakma
    throw err
  }
  await writeWorkspaceAudit(db, { workspaceId: input.workspaceId, actorUid: input.actorUid, action: 'media.upload', targetType: 'media', targetId: id, detail: { contentType, size: doc.size } }, now)
  return { ok: true, media: toPublicMedia(parseMedia(id, doc)!) }
}

async function load(db: Db, workspaceId: string, id: string): Promise<WorkspaceMedia | null> {
  if (!/^[A-Za-z0-9]{8,32}$/.test(id)) return null
  const snap = await col(db).doc(id).get()
  const m = snap.exists ? parseMedia(snap.id, snap.data()) : null
  return m && m.workspaceId === workspaceId ? m : null
}

/** Kısa süreli imzalı adres (5 dk). Adres loglanmaz ve denetim kaydına yazılmaz. */
export async function signMedia(db: Db, bucket: BucketLike, workspaceId: string, id: string, now = Date.now()): Promise<{ ok: true; url: string; expiresInSec: number } | Err> {
  const m = await load(db, workspaceId, id)
  if (!m) return gone()
  const [url] = await bucket.file(m.key).getSignedUrl({ version: 'v4', action: 'read', expires: now + SIGNED_URL_TTL_MS, responseType: m.contentType, responseDisposition: 'inline' })
  return { ok: true, url, expiresInSec: SIGNED_URL_TTL_MS / 1000 }
}

export async function deleteMedia(db: Db, bucket: BucketLike, input: { workspaceId: string; actorUid: string; id: string }, now = Date.now()): Promise<{ ok: true } | Err> {
  const m = await load(db, input.workspaceId, input.id)
  if (!m) return gone()
  await bucket.file(m.key).delete({ ignoreNotFound: true })
  await col(db).doc(m.id).delete()
  await writeWorkspaceAudit(db, { workspaceId: input.workspaceId, actorUid: input.actorUid, action: 'media.delete', targetType: 'media', targetId: m.id }, now)
  return { ok: true }
}
