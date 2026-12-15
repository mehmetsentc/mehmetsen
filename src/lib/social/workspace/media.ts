/**
 * Media asset isolation (Faz 02 §15). Pure helpers.
 *
 * Today's media is PUBLIC news media (R2 `news/…`, GCS `social-images/…`,
 * `videos/reels/…`, `story/…`): it is published on nahaber.com and on social
 * platforms, so it stays on public URLs and is NOT moved (no change).
 *
 * Customer (private) media uses a separate model:
 *   key     `workspaces/{workspaceId}/media/{assetId}/{fileName}`
 *   access  only through the workspace guard (media:view / media:upload /
 *           media:delete) + `authorizeMediaKey` (exact prefix, no traversal)
 *   URLs    short-lived signed URLs (SIGNED_URL_TTL_MS), never public
 * Knowing an object key is never enough: the key's workspace must equal the
 * caller's verified workspace.
 */
import { randomBytes } from 'node:crypto'
import { isWorkspaceIdShape } from './types'

export const SIGNED_URL_TTL_MS = 5 * 60_000
/**
 * Yayın için platforma verilen adres: Meta dosyayı kapsayıcıyı işlerken çeker, beş dakika
 * yetmeyebilir. Yalnız sunucu üretir; yanıta, deftere, günlüğe ya da denetim kaydına yazılmaz.
 */
export const PUBLISH_URL_TTL_MS = 60 * 60_000
export const MAX_UPLOAD_BYTES = 200 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime'] as const

export function newAssetId(): string {
  return randomBytes(12).toString('base64url').replace(/[^A-Za-z0-9]/g, '').slice(0, 16)
}

export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'file'
  return base.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '').slice(0, 80) || 'file'
}

export function workspaceMediaKey(workspaceId: string, assetId: string, fileName: string): string {
  if (!isWorkspaceIdShape(workspaceId)) throw new Error('invalid workspace')
  if (!/^[A-Za-z0-9]{8,32}$/.test(assetId)) throw new Error('invalid asset')
  return `workspaces/${workspaceId}/media/${assetId}/${safeFileName(fileName)}`
}

/** Exact structural check — a key of another workspace, or any traversal, is refused. */
export function authorizeMediaKey(key: unknown, workspaceId: string): boolean {
  if (typeof key !== 'string' || key.length > 300) return false
  if (key.includes('..') || key.includes('//') || key.includes('\\') || /%2e|%2f/i.test(key)) return false
  const m = /^workspaces\/(ws_[A-Za-z0-9_-]{3,80})\/media\/([A-Za-z0-9]{8,32})\/([A-Za-z0-9._-]{1,80})$/.exec(key)
  return !!m && m[1] === workspaceId
}

export function isAllowedUpload(contentType: unknown, size: unknown): boolean {
  return typeof contentType === 'string' && (ALLOWED_TYPES as readonly string[]).includes(contentType) && typeof size === 'number' && size > 0 && size <= MAX_UPLOAD_BYTES
}
