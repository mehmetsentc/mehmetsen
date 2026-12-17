/**
 * Social Studio — read-only platform reads for one account (server only).
 *
 *  - profile picture (cached 12 h per account, per server process)
 *  - the account's own recent posts on the platform, including posts NOT made through NaHaber
 *    (cached 5 min per account + cursor)
 *  - comments of one of those posts (cached 2 min)
 *
 * Everything is fetched only when a manager opens the screen that needs it (never for all
 * 65 accounts on page load), uses the account's own token resolved by the shared publish-target
 * resolver, and never writes to the platform. Tokens never leave this module.
 * A missing permission is reported as `permission_missing` (no API call), never as "no data".
 */
import 'server-only'
import { metaRequest, query } from '../accounts/connect/metaHttp'
import { resolvePublishTarget } from '../accounts/resolvePublishTarget'
import { loadSocialAccount } from '../accounts/accountStore'
import { accountCapabilities } from '../accounts/capabilityMatrix'
import { toPublicSocialAccount, type SocialAccount } from '../accounts/types'
import type { PublishTarget } from '../accounts/targetTypes'

export type ReadState = 'ok' | 'permission_missing' | 'unsupported' | 'account_unavailable' | 'error'

export interface PlatformPost {
  id: string
  kind: 'image' | 'video' | 'reel' | 'carousel' | 'story' | 'text' | 'unknown'
  caption: string
  mediaUrl: string | null
  thumbnailUrl: string | null
  permalink: string | null
  at: number | null
  likes: number | null
  comments: number | null
}

export interface PlatformComment {
  id: string
  author: string | null
  text: string
  at: number | null
  replies: Array<{ id: string; author: string | null; text: string; at: number | null }>
}

type PostsValue = { state: ReadState; items: PlatformPost[]; next: string | null; missing: string[] }
type CommentsValue = { state: ReadState; items: PlatformComment[]; missing: string[] }

const AVATAR_TTL = 12 * 3600_000
const POSTS_TTL = 5 * 60_000
const COMMENTS_TTL = 2 * 60_000
const MAX_CACHE = 400
const avatarCache = new Map<string, { url: string | null; at: number }>()
const postsCache = new Map<string, { at: number; value: PostsValue }>()
const commentsCache = new Map<string, { at: number; value: CommentsValue }>()

function remember<V>(m: Map<string, V>, k: string, v: V) {
  if (m.size >= MAX_CACHE) m.delete(m.keys().next().value as string)
  m.set(k, v)
}

const s = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const n = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : null)
const t = (v: unknown): number | null => {
  const x = typeof v === 'string' ? Date.parse(v) : NaN
  return Number.isFinite(x) ? x : null
}
const clip = (v: unknown, max: number) => (s(v) ?? '').slice(0, max)
const permissionCode = (c: number | null | undefined) => c === 10 || c === 200 || c === 190

async function bearerGet<T>(url: string, token: string): Promise<{ ok: true; data: T } | { ok: false; status: number }> {
  try {
    const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(12_000) })
    if (!r.ok) return { ok: false, status: r.status }
    return { ok: true, data: (await r.json()) as T }
  } catch {
    return { ok: false, status: 0 }
  }
}

async function target(accountId: string, now: number): Promise<{ account: SocialAccount; target: PublishTarget } | null> {
  const loaded = await loadSocialAccount(accountId).catch(() => null)
  if (!loaded || loaded.state !== 'ok') return null
  if (loaded.account.connectionMethod === 'legacy' || loaded.account.status === 'disabled') return null
  const r = await resolvePublishTarget(accountId, { expectedPlatform: loaded.account.platform, now }).catch(() => null)
  return r && r.ok ? { account: loaded.account, target: r.target } : null
}

// ── Profile picture ──────────────────────────────────────────────────────────

async function fetchAvatar(tg: PublishTarget): Promise<string | null> {
  switch (tg.platform) {
    case 'instagram': {
      const r = await metaRequest<{ profile_picture_url?: string }>('studio.ig_avatar', query(`${tg.apiBase}/${encodeURIComponent(tg.igUserId)}`, { fields: 'profile_picture_url', access_token: tg.accessToken }))
      return r.ok ? s(r.data.profile_picture_url) : null
    }
    case 'facebook': {
      const r = await metaRequest<{ data?: { url?: string } }>('studio.fb_avatar', query(`${tg.apiBase}/${encodeURIComponent(tg.pageId)}/picture`, { redirect: 'false', type: 'normal', access_token: tg.accessToken }))
      return r.ok ? s(r.data.data?.url) : null
    }
    case 'threads': {
      const r = await metaRequest<{ threads_profile_picture_url?: string }>('studio.th_avatar', query(`${tg.apiBase}/me`, { fields: 'threads_profile_picture_url', access_token: tg.accessToken }))
      return r.ok ? s(r.data.threads_profile_picture_url) : null
    }
    case 'youtube': {
      const r = await bearerGet<{ items?: Array<{ snippet?: { thumbnails?: { default?: { url?: string } } } }> }>(
        `https://www.googleapis.com/youtube/v3/channels?part=snippet&id=${encodeURIComponent(tg.channelId)}`,
        tg.accessToken,
      )
      return r.ok ? s(r.data.items?.[0]?.snippet?.thumbnails?.default?.url) : null
    }
    case 'tiktok': {
      const r = await bearerGet<{ data?: { user?: { avatar_url?: string } } }>('https://open.tiktokapis.com/v2/user/info/?fields=avatar_url', tg.accessToken)
      return r.ok ? s(r.data.data?.user?.avatar_url) : null
    }
  }
}

/** Cached profile pictures for already-authorised account ids. At most 4 platform calls at a time. */
export async function accountAvatars(ids: string[], now: number): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {}
  const todo: string[] = []
  for (const id of ids) {
    const c = avatarCache.get(id)
    if (c && now - c.at < AVATAR_TTL) out[id] = c.url
    else todo.push(id)
  }
  let i = 0
  const worker = async () => {
    while (i < todo.length) {
      const id = todo[i++]
      const tg = await target(id, now)
      const url = tg ? await fetchAvatar(tg.target).catch(() => null) : null
      remember(avatarCache, id, { url, at: now })
      out[id] = url
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])
  return out
}

export function cachedAvatar(id: string, now: number): string | null | undefined {
  const c = avatarCache.get(id)
  return c && now - c.at < AVATAR_TTL ? c.url : undefined
}

// ── Recent posts on the platform ─────────────────────────────────────────────

function igKind(mediaType: unknown, product: unknown): PlatformPost['kind'] {
  if (product === 'REELS') return 'reel'
  if (product === 'STORY') return 'story'
  if (mediaType === 'VIDEO') return 'video'
  if (mediaType === 'CAROUSEL_ALBUM') return 'carousel'
  if (mediaType === 'IMAGE') return 'image'
  return 'unknown'
}

const CURSOR_RE = /^[A-Za-z0-9_=%.-]{1,400}$/
type Paged = { data?: Array<Record<string, unknown>>; paging?: { cursors?: { after?: string }; next?: string } }

export async function platformPosts(accountId: string, cursor: string | null, now: number) {
  const c = cursor && CURSOR_RE.test(cursor) ? cursor : null
  const key = `${accountId}|${c ?? ''}`
  const hit = postsCache.get(key)
  if (hit && now - hit.at < POSTS_TTL) return { ...hit.value, cachedAt: hit.at }
  const value = await readPosts(accountId, c, now)
  if (value.state === 'ok') remember(postsCache, key, { at: now, value })
  return { ...value, cachedAt: now }
}

async function readPosts(accountId: string, cursor: string | null, now: number): Promise<PostsValue> {
  const tg = await target(accountId, now)
  if (!tg) return { state: 'account_unavailable', items: [], next: null, missing: [] }
  const x = tg.target
  const after: Record<string, string> = cursor ? { after: cursor } : {}
  const nextOf = (d: Paged) => (d.paging?.next ? s(d.paging?.cursors?.after) : null)
  switch (x.platform) {
    case 'instagram': {
      const r = await metaRequest<Paged>(
        'studio.ig_media',
        query(`${x.apiBase}/${encodeURIComponent(x.igUserId)}/media`, { fields: 'id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count', limit: '24', ...after, access_token: x.accessToken }),
      )
      if (!r.ok) return { state: permissionCode(r.error.code) ? 'permission_missing' : 'error', items: [], next: null, missing: [] }
      const items = (r.data.data ?? []).flatMap((d): PlatformPost[] => {
        const id = s(d.id)
        if (!id) return []
        const kind = igKind(d.media_type, d.media_product_type)
        const moving = kind === 'video' || kind === 'reel'
        return [{ id, kind, caption: clip(d.caption, 2200), mediaUrl: moving ? null : s(d.media_url), thumbnailUrl: s(d.thumbnail_url) ?? (moving ? null : s(d.media_url)), permalink: s(d.permalink), at: t(d.timestamp), likes: n(d.like_count), comments: n(d.comments_count) }]
      })
      return { state: 'ok', items, next: nextOf(r.data), missing: [] }
    }
    case 'facebook': {
      const r = await metaRequest<Paged>(
        'studio.fb_posts',
        query(`${x.apiBase}/${encodeURIComponent(x.pageId)}/posts`, { fields: 'id,message,created_time,permalink_url,full_picture,comments.summary(true).limit(0),reactions.summary(true).limit(0)', limit: '24', ...after, access_token: x.accessToken }),
      )
      if (!r.ok) return { state: permissionCode(r.error.code) ? 'permission_missing' : 'error', items: [], next: null, missing: [] }
      const sum = (o: unknown) => n((o as { summary?: { total_count?: unknown } } | undefined)?.summary?.total_count)
      const items = (r.data.data ?? []).flatMap((d): PlatformPost[] => {
        const id = s(d.id)
        if (!id) return []
        const pic = s(d.full_picture)
        return [{ id, kind: pic ? 'image' : 'text', caption: clip(d.message, 2200), mediaUrl: pic, thumbnailUrl: pic, permalink: s(d.permalink_url), at: t(d.created_time), likes: sum(d.reactions), comments: sum(d.comments) }]
      })
      return { state: 'ok', items, next: nextOf(r.data), missing: [] }
    }
    case 'threads': {
      const r = await metaRequest<Paged>('studio.th_posts', query(`${x.apiBase}/me/threads`, { fields: 'id,text,media_type,media_url,thumbnail_url,permalink,timestamp', limit: '24', ...after, access_token: x.accessToken }))
      if (!r.ok) return { state: permissionCode(r.error.code) ? 'permission_missing' : 'error', items: [], next: null, missing: [] }
      const items = (r.data.data ?? []).flatMap((d): PlatformPost[] => {
        const id = s(d.id)
        if (!id) return []
        const mt = s(d.media_type)
        const kind: PlatformPost['kind'] = mt === 'VIDEO' ? 'video' : mt === 'IMAGE' ? 'image' : mt === 'CAROUSEL_ALBUM' ? 'carousel' : mt === 'TEXT_POST' ? 'text' : 'unknown'
        return [{ id, kind, caption: clip(d.text, 2200), mediaUrl: kind === 'image' ? s(d.media_url) : null, thumbnailUrl: s(d.thumbnail_url) ?? (kind === 'image' ? s(d.media_url) : null), permalink: s(d.permalink), at: t(d.timestamp), likes: null, comments: null }]
      })
      return { state: 'ok', items, next: nextOf(r.data), missing: [] }
    }
    case 'youtube': {
      const ch = await bearerGet<{ items?: Array<{ contentDetails?: { relatedPlaylists?: { uploads?: string } } }> }>(
        `https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${encodeURIComponent(x.channelId)}`,
        x.accessToken,
      )
      const uploads = ch.ok ? s(ch.data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads) : null
      if (!uploads) return { state: ch.ok ? 'ok' : ch.status === 403 ? 'permission_missing' : 'error', items: [], next: null, missing: [] }
      const pl = await bearerGet<{ items?: Array<{ snippet?: Record<string, unknown>; contentDetails?: { videoId?: string; videoPublishedAt?: string } }>; nextPageToken?: string }>(
        `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&maxResults=24&playlistId=${encodeURIComponent(uploads)}${cursor ? `&pageToken=${encodeURIComponent(cursor)}` : ''}`,
        x.accessToken,
      )
      if (!pl.ok) return { state: pl.status === 403 ? 'permission_missing' : 'error', items: [], next: null, missing: [] }
      const items = (pl.data.items ?? []).flatMap((d): PlatformPost[] => {
        const id = s(d.contentDetails?.videoId)
        if (!id) return []
        const th = (d.snippet?.thumbnails as { medium?: { url?: string }; default?: { url?: string } } | undefined) ?? {}
        return [{ id, kind: 'video', caption: clip(d.snippet?.title, 300), mediaUrl: null, thumbnailUrl: s(th.medium?.url) ?? s(th.default?.url), permalink: `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`, at: t(d.contentDetails?.videoPublishedAt), likes: null, comments: null }]
      })
      return { state: 'ok', items, next: s(pl.data.nextPageToken), missing: [] }
    }
    case 'tiktok':
      // NaHaber's TikTok connection does not request the video.list scope.
      return { state: 'unsupported', items: [], next: null, missing: ['video.list'] }
  }
}

// ── Comments of one platform post ────────────────────────────────────────────

export const PLATFORM_POST_ID_RE = /^[A-Za-z0-9_.-]{1,120}$/

export async function platformPostComments(accountId: string, postId: string, now: number) {
  if (!PLATFORM_POST_ID_RE.test(postId)) return { state: 'error' as ReadState, items: [] as PlatformComment[], missing: [] as string[], cachedAt: now }
  const key = `${accountId}|${postId}`
  const hit = commentsCache.get(key)
  if (hit && now - hit.at < COMMENTS_TTL) return { ...hit.value, cachedAt: hit.at }
  const value = await readComments(accountId, postId, now)
  if (value.state === 'ok') remember(commentsCache, key, { at: now, value })
  return { ...value, cachedAt: now }
}

export function forgetPostComments(accountId: string, postId: string) {
  commentsCache.delete(`${accountId}|${postId}`)
}

async function readComments(accountId: string, postId: string, now: number): Promise<CommentsValue> {
  const tg = await target(accountId, now)
  if (!tg) return { state: 'account_unavailable', items: [], missing: [] }
  const cap = accountCapabilities(toPublicSocialAccount(tg.account)).find((c) => c.key === 'comments_read')
  if (cap?.state === 'missing') return { state: 'permission_missing', items: [], missing: cap.missing }
  if (cap?.state === 'unsupported') return { state: 'unsupported', items: [], missing: [] }
  const x = tg.target
  const id = encodeURIComponent(postId)
  type Row = Record<string, unknown>
  const one = (d: Row, textKey: string, authorOf: (d: Row) => string | null) => ({ id: s(d.id) ?? '', author: authorOf(d), text: clip(d[textKey], 2000), at: t(d.timestamp ?? d.created_time) })
  const sub = (d: Row, key: string) => ((d[key] as { data?: Row[] } | undefined)?.data ?? [])
  switch (x.platform) {
    case 'instagram': {
      const r = await metaRequest<{ data?: Row[] }>('studio.ig_comments', query(`${x.apiBase}/${id}/comments`, { fields: 'id,text,timestamp,username,replies{id,text,timestamp,username}', limit: '50', access_token: x.accessToken }))
      if (!r.ok) return { state: permissionCode(r.error.code) ? 'permission_missing' : 'error', items: [], missing: [] }
      const au = (d: Row) => s(d.username)
      return { state: 'ok', missing: [], items: (r.data.data ?? []).map((d) => ({ ...one(d, 'text', au), replies: sub(d, 'replies').map((y) => one(y, 'text', au)) })).filter((c) => c.id) }
    }
    case 'facebook': {
      const r = await metaRequest<{ data?: Row[] }>('studio.fb_comments', query(`${x.apiBase}/${id}/comments`, { fields: 'id,message,created_time,from,comments{id,message,created_time,from}', limit: '50', access_token: x.accessToken }))
      if (!r.ok) return { state: permissionCode(r.error.code) ? 'permission_missing' : 'error', items: [], missing: [] }
      const au = (d: Row) => s((d.from as { name?: string } | undefined)?.name)
      return { state: 'ok', missing: [], items: (r.data.data ?? []).map((d) => ({ ...one(d, 'message', au), replies: sub(d, 'comments').map((y) => one(y, 'message', au)) })).filter((c) => c.id) }
    }
    case 'threads': {
      const r = await metaRequest<{ data?: Row[] }>('studio.th_replies', query(`${x.apiBase}/${id}/replies`, { fields: 'id,text,timestamp,username', limit: '50', access_token: x.accessToken }))
      if (!r.ok) return { state: permissionCode(r.error.code) ? 'permission_missing' : 'error', items: [], missing: [] }
      return { state: 'ok', missing: [], items: (r.data.data ?? []).map((d) => ({ ...one(d, 'text', (z) => s(z.username)), replies: [] })).filter((c) => c.id) }
    }
    case 'youtube': {
      type YtSn = Record<string, unknown> | undefined
      const r = await bearerGet<{ items?: Array<{ id?: string; snippet?: { topLevelComment?: { snippet?: YtSn } }; replies?: { comments?: Array<{ id?: string; snippet?: YtSn }> } }> }>(
        `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet,replies&maxResults=50&videoId=${id}`,
        x.accessToken,
      )
      if (!r.ok) return { state: r.status === 403 ? 'permission_missing' : 'error', items: [], missing: [] }
      const yc = (cid: string | undefined, sn: YtSn) => ({ id: s(cid) ?? '', author: s(sn?.authorDisplayName), text: clip(sn?.textOriginal, 2000), at: t(sn?.publishedAt) })
      return { state: 'ok', missing: [], items: (r.data.items ?? []).map((d) => ({ ...yc(d.id, d.snippet?.topLevelComment?.snippet), replies: (d.replies?.comments ?? []).map((c) => yc(c.id, c.snippet)) })).filter((c) => c.id) }
    }
    case 'tiktok':
      return { state: 'unsupported', items: [], missing: [] }
  }
}
