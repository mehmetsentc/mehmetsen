/**
 * Müşteri gönderisinin platform çağrıları (Faz 03.1): Facebook, Instagram, Threads.
 *
 * Yayın motoru DEĞİLDİR: hesap çözümü, kilit, tekrar önleme ve sonuç sınıflandırması
 * mevcut `publishToTarget` + yayın defterindedir. Haber yayıncılarından ayrı olmasının
 * nedeni, onların metni habere göre değiştirmesidir (bağlantı silme, imza, yumuşatma);
 * müşterinin metni burada aynen gönderilir.
 *
 * Kurallar:
 *  - Kapsayıcı kimliği, yayın çağrısından ÖNCE deftere yazılır.
 *  - Kapsayıcı hazır değilse yayın çağrısı yapılmaz.
 *  - Yayın çağrısından hemen önce `beforePublish` yetkiyi yeniden denetler.
 *  - Yayın çağrısı tek kez yapılır; yanıt alınamazsa sonuç BELİRSİZ sayılır.
 *  - Platformun ham metni, anahtar ve imzalı adres hiçbir sonuca yazılmaz.
 */
import 'server-only'
import { parseMetaJson } from '../accounts/connect/metaHttp'
import { INVALID_TARGET_ERROR, isUsableFacebookTarget, isUsableInstagramTarget, isUsableThreadsTarget } from '../accounts/targetGuards'
import type { PublishTarget } from '../accounts/targetTypes'
import type { LedgerProgress } from '../accounts/publishLedger'
import { PlatformApiError, platformError, safeErrorText } from '../safeLog'
import { CUSTOMER_PUBLISH_PLATFORMS, type CustomerPublishPlatform } from './platforms'
import type { SocialPublishResult } from '../types'
import type { TikTokChoices } from '../studio/tiktokOptions'

export { CUSTOMER_PUBLISH_PLATFORMS, type CustomerPublishPlatform }

export interface CustomerPost {
  text: string
  link: string | null
  /** `url` yalnız bellekte durur: platformun dosyayı çekeceği imzalı adres. */
  media: { kind: 'image' | 'video'; url: string; contentType?: string } | null
  /** Yalnız TikTok: müşterinin bu hesap için yaptığı seçimler (customerTikTok.ts). */
  tiktok?: TikTokChoices | null
}
export interface PublishHooks {
  note(patch: LedgerProgress): Promise<boolean>
  /** false: yetki, onay ya da hesap bu arada değişti; yayın çağrısı yapılmaz. */
  beforePublish(): Promise<boolean>
  sleep?(ms: number): Promise<void>
}
export type ReconcileResult =
  | { state: 'published'; externalPostId: string; permalink: string | null }
  | { state: 'not_published'; code: string }
  | { state: 'unknown'; code: string }

type Json = Record<string, unknown>
const TIMEOUT_MS = 30_000
const idOf = (v: unknown) => (typeof v === 'string' && /^[0-9A-Za-z_-]{1,128}$/.test(v) ? v : typeof v === 'number' && Number.isSafeInteger(v) ? String(v) : null)
const wait = (hooks: PublishHooks, ms: number) => (hooks.sleep ?? ((n: number) => new Promise<void>((r) => setTimeout(r, n))))(ms)

/** Yayın çağrısından önceki kesin durma nedeni (ağ hatası dahil): hiçbir şey gönderilmedi. */
class NotSentError extends Error {}

interface Call {
  target: PublishTarget
  path: string
  op: string
  /** before: kapsayıcı hazırlığı · publish: gönderinin oluştuğu çağrı · read: salt okuma */
  stage: 'before' | 'publish' | 'read'
  post?: Record<string, string>
  remove?: true
  query?: Record<string, string>
}

async function call(c: Call): Promise<{ json: Json; requestId: string | null }> {
  const { target: t } = c
  let status: number
  let json: Json | null = null
  let requestId: string | null = null
  try {
    const url = new URL(`${t.apiBase}/${c.path}`)
    let init: RequestInit = { method: 'GET' }
    if (c.post) init = { method: 'POST', body: new URLSearchParams({ ...c.post, access_token: t.accessToken }) }
    else if (c.remove) init = { method: 'DELETE', body: new URLSearchParams({ access_token: t.accessToken }) }
    else for (const [k, v] of Object.entries({ ...c.query, access_token: t.accessToken })) url.searchParams.set(k, v)
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' })
    status = res.status
    const trace = res.headers.get('x-fb-trace-id') ?? res.headers.get('x-fb-request-id') ?? ''
    requestId = /^[A-Za-z0-9+/=_-]{4,64}$/.test(trace) ? trace : null
    const parsed = parseMetaJson(await res.text())
    json = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Json) : null
  } catch {
    // Yayın çağrısında: istek gitmiş olabilir → çağıran «belirsiz» sayar.
    if (c.stage === 'publish') throw new Error('publish_outcome_unknown')
    throw new NotSentError('Platforma ulaşılamadı; gönderi oluşturulmadı')
  }
  if (c.stage === 'publish' && (status === 408 || (!json && status < 500))) throw new Error('publish_outcome_unknown')
  if (status < 200 || status >= 300 || !json || json.error) throw platformError(t.platform, c.op, status, json)
  return { json, requestId }
}

const PERMALINK_HOST = /(^|\.)(facebook\.com|instagram\.com|threads\.com|threads\.net)$/
export function safePermalink(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 500) return null
  try {
    const u = new URL(v)
    return u.protocol === 'https:' && PERMALINK_HOST.test(u.hostname) ? `${u.origin}${u.pathname}${u.search}` : null
  } catch {
    return null
  }
}

/** Gönderiyi platformdan geri okur. null: okunamadı (silindi, izin yok ya da henüz görünmüyor). */
export async function readPost(target: PublishTarget, externalPostId: string): Promise<{ permalink: string | null } | null> {
  if (!/^[0-9A-Za-z_-]{1,128}$/.test(externalPostId)) return null
  const field = target.platform === 'facebook' ? 'permalink_url' : 'permalink'
  try {
    const { json } = await call({ target, path: externalPostId, op: 'gönderi okuma', stage: 'read', query: { fields: `id,${field}` } })
    return idOf(json.id) === externalPostId ? { permalink: safePermalink(json[field]) } : null
  } catch {
    return null
  }
}

/** gone: platform «böyle bir nesne yok» dedi · unknown: okunamadı, hiçbir sonuç çıkarılamaz. */
export type PostLook = { state: 'found'; text: string; permalink: string | null } | { state: 'gone' } | { state: 'unknown' }
export async function lookPost(target: PublishTarget, externalPostId: string): Promise<PostLook> {
  if (!isCustomerPublishPlatform(target.platform) || !/^[0-9A-Za-z_-]{1,128}$/.test(externalPostId)) return { state: 'unknown' }
  const f = FEED[target.platform]
  try {
    const { json } = await call({ target, path: externalPostId, op: 'gönderi okuma', stage: 'read', query: { fields: `id,${f.text},${f.link}` } })
    return idOf(json.id) === externalPostId ? { state: 'found', text: typeof json[f.text] === 'string' ? (json[f.text] as string) : '', permalink: safePermalink(json[f.link]) } : { state: 'unknown' }
  } catch (err) {
    return err instanceof PlatformApiError && err.fields.code === 100 && (err.fields.subcode === 33 || err.fields.status === 404) ? { state: 'gone' } : { state: 'unknown' }
  }
}

/**
 * Yayınlanmış gönderiyi düzenler ya da siler. Platformun «tamam» yanıtı tek başına kanıt
 * değildir: çağıran `lookPost` ile geri okur. unknown: istek gitmiş olabilir.
 */
export type ManageResult = { state: 'accepted' } | { state: 'rejected'; error: string } | { state: 'unknown' }
export async function manageCustomerPost(target: PublishTarget, externalPostId: string, change: { text: string } | 'remove'): Promise<ManageResult> {
  if (!isUsableFacebookTarget(target) || !/^[0-9_]{1,128}$/.test(externalPostId)) return { state: 'rejected', error: INVALID_TARGET_ERROR }
  try {
    const { json } = await call({ target, path: externalPostId, op: change === 'remove' ? 'gönderi silme' : 'gönderi düzenleme', stage: 'publish', ...(change === 'remove' ? { remove: true } : { post: { message: change.text } }) })
    return json.success === false ? { state: 'rejected', error: 'Platform isteği kabul etmedi' } : { state: 'accepted' }
  } catch (err) {
    if (err instanceof PlatformApiError && err.fields.status < 500 && err.fields.code !== 1 && err.fields.code !== 2) return { state: 'rejected', error: safeErrorText(err) }
    return { state: 'unknown' }
  }
}

async function finish(target: PublishTarget, hooks: PublishHooks, externalPostId: string | null, patch: LedgerProgress): Promise<SocialPublishResult> {
  // Kimliksiz «başarı» kanıt değildir: publishToTarget bunu belirsiz sayar.
  if (!externalPostId) return { success: true }
  let seen: { permalink: string | null } | null = null
  for (let i = 0; i < 2 && !seen; i++) {
    if (i) await wait(hooks, 2000)
    seen = await readPost(target, externalPostId)
  }
  await hooks.note({ ...patch, ...(seen ? { permalink: seen.permalink, verifiedAt: Date.now() } : {}) }).catch(() => false)
  return { success: true, platformId: externalPostId }
}

export const STOPPED: SocialPublishResult = { success: false, code: 'stopped_before_publish', error: 'Yayın, gönderilmeden önce durduruldu' }
export const STALE: SocialPublishResult = { success: false, code: 'stale_attempt', error: 'Bu yayın denemesi artık geçerli değil; gönderilmedi' }

// ── Facebook Sayfası ────────────────────────────────────────────────────────

async function facebook(post: CustomerPost, target: PublishTarget, hooks: PublishHooks): Promise<SocialPublishResult> {
  if (!isUsableFacebookTarget(target)) return { success: false, error: INVALID_TARGET_ERROR }
  if (post.media?.kind === 'video') return { success: false, error: 'Facebook videosu bu sürümde desteklenmiyor' }
  if (!(await hooks.beforePublish())) return STOPPED
  if (post.media) {
    const { json, requestId } = await call({ target, path: `${target.pageId}/photos`, op: 'fotoğraf paylaşımı', stage: 'publish', post: { url: post.media.url, caption: post.text, published: 'true' } })
    const photo = idOf(json.id)
    return finish(target, hooks, idOf(json.post_id) ?? photo, { externalMediaId: photo, providerRequestId: requestId })
  }
  const { json, requestId } = await call({ target, path: `${target.pageId}/feed`, op: 'gönderi paylaşımı', stage: 'publish', post: { message: post.text, ...(post.link ? { link: post.link } : {}), published: 'true' } })
  return finish(target, hooks, idOf(json.id), { providerRequestId: requestId })
}

// ── Kapsayıcılı platformlar ─────────────────────────────────────────────────

/** Toplam ≈ 4 dk 40 sn: video işleme için; görsel ve metin ilk adımlarda hazır olur. */
const POLL_MS = [1500, 2500, 4000, 6000, 8000, 10_000, 15_000, 20_000, 30_000, 30_000, 30_000, 60_000, 60_000]

export async function containerState(target: PublishTarget, containerId: string): Promise<string | null> {
  const field = target.platform === 'instagram' ? 'status_code' : 'status'
  const { json } = await call({ target, path: containerId, op: 'kapsayıcı durumu', stage: 'read', query: { fields: field } })
  const s = json[field]
  return typeof s === 'string' && /^[A-Z_]{2,30}$/.test(s) ? s : null
}

async function waitReady(target: PublishTarget, containerId: string, hooks: PublishHooks): Promise<string | null> {
  for (const ms of POLL_MS) {
    await wait(hooks, ms)
    let s: string | null
    try {
      s = await containerState(target, containerId)
    } catch (err) {
      // Geçici okuma hatası beklemeyi bitirmez; kesin ret bitirir.
      if (err instanceof PlatformApiError && err.fields.status < 500 && err.fields.code !== 1 && err.fields.code !== 2) throw err
      continue
    }
    if (s === 'FINISHED') return null
    if (s === 'ERROR') return 'Platform medyayı işleyemedi; biçim ve en-boy oranını denetleyin. Gönderilmedi'
    if (s === 'EXPIRED') return 'Hazırlanan gönderi platformda zaman aşımına uğradı; gönderilmedi'
    if (s === 'PUBLISHED') return 'Hazırlanan gönderi platformda zaten işlenmiş; yeniden gönderilmedi'
  }
  return 'Platform medyayı süresinde hazırlamadı; gönderilmedi'
}

async function viaContainer(target: PublishTarget, hooks: PublishHooks, owner: string, create: { path: string; params: Record<string, string> }, publishPath: string): Promise<SocialPublishResult> {
  const made = await call({ target, path: `${owner}/${create.path}`, op: 'medya kapsayıcısı', stage: 'before', post: create.params })
  const containerId = idOf(made.json.id)
  if (!containerId) return { success: false, error: 'Platform kapsayıcı kimliği vermedi; gönderilmedi' }
  if (!(await hooks.note({ containerId, providerRequestId: made.requestId }))) return STALE
  const problem = await waitReady(target, containerId, hooks)
  if (problem) return { success: false, error: problem }
  if (!(await hooks.beforePublish())) return STOPPED
  const out = await call({ target, path: `${owner}/${publishPath}`, op: 'yayınlama', stage: 'publish', post: { creation_id: containerId } })
  const id = idOf(out.json.id)
  return finish(target, hooks, id, { externalMediaId: id, providerRequestId: out.requestId ?? made.requestId })
}

async function instagram(post: CustomerPost, target: PublishTarget, hooks: PublishHooks): Promise<SocialPublishResult> {
  if (!isUsableInstagramTarget(target)) return { success: false, error: INVALID_TARGET_ERROR }
  if (!post.media) return { success: false, error: 'Instagram görsel ya da video ister' }
  const params: Record<string, string> = post.media.kind === 'video' ? { media_type: 'REELS', video_url: post.media.url, caption: post.text } : { image_url: post.media.url, caption: post.text }
  return viaContainer(target, hooks, target.igUserId, { path: 'media', params }, 'media_publish')
}

async function threads(post: CustomerPost, target: PublishTarget, hooks: PublishHooks): Promise<SocialPublishResult> {
  if (!isUsableThreadsTarget(target)) return { success: false, error: INVALID_TARGET_ERROR }
  if (post.media?.kind === 'video') return { success: false, error: 'Threads videosu bu sürümde desteklenmiyor' }
  const params: Record<string, string> = post.media ? { media_type: 'IMAGE', image_url: post.media.url, text: post.text } : { media_type: 'TEXT', text: post.text, ...(post.link ? { link_attachment: post.link } : {}) }
  return viaContainer(target, hooks, target.threadsUserId, { path: 'threads', params }, 'threads_publish')
}

const PUBLISHERS: Record<CustomerPublishPlatform, typeof facebook> = { facebook, instagram, threads }
export const isCustomerPublishPlatform = (p: string): p is CustomerPublishPlatform => (CUSTOMER_PUBLISH_PLATFORMS as readonly string[]).includes(p)

/**
 * Bir gönderiyi bir hesaba yollar. Yayın çağrısının sonucu bilinmiyorsa hata FIRLATIR
 * (publishToTarget → `uncertain`); kesin retler güvenli metinle döner.
 */
export async function publishCustomerPost(post: CustomerPost, target: PublishTarget, hooks: PublishHooks): Promise<SocialPublishResult> {
  if (!isCustomerPublishPlatform(target.platform)) return { success: false, error: 'Bu platforma müşteri yayını yok' }
  try {
    return await PUBLISHERS[target.platform](post, target, hooks)
  } catch (err) {
    if (err instanceof NotSentError) return { success: false, code: 'not_sent', error: err.message }
    if (err instanceof PlatformApiError) return { success: false, error: safeErrorText(err) }
    throw err
  }
}

// ── Belirsiz sonucu platformdan okuma ───────────────────────────────────────

/** Geciken bir yayın çağrısı hâlâ işleniyor olabilir: «yayınlanmadı» demeden önce beklenen süre. */
export const RECONCILE_SETTLE_MS = 10 * 60_000
export const sameText = (a: unknown, b: unknown) => norm(a) === norm(b)
const norm = (s: unknown) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '')

const FEED = {
  facebook: { path: 'published_posts', text: 'message', time: 'created_time', link: 'permalink_url' },
  instagram: { path: 'media', text: 'caption', time: 'timestamp', link: 'permalink' },
  threads: { path: 'threads', text: 'text', time: 'timestamp', link: 'permalink' },
} as const

const ownerId = (target: PublishTarget): string => (target.platform === 'facebook' && 'pageId' in target ? target.pageId : target.platform === 'instagram' && 'igUserId' in target ? target.igUserId : 'threadsUserId' in target ? target.threadsUserId : '')

/**
 * Hesabın son gönderileri okunabiliyor VE bu gönderi aralarında yok mu? Meta 100/33 kodunu
 * hem «nesne yok» hem «erişimin yok» için döner; liste okunuyorsa erişim var demektir.
 */
export async function absentFromFeed(target: PublishTarget, externalPostId: string): Promise<boolean> {
  if (!isCustomerPublishPlatform(target.platform)) return false
  try {
    const { json } = await call({ target, path: `${ownerId(target)}/${FEED[target.platform].path}`, op: 'gönderi okuma', stage: 'read', query: { fields: 'id', limit: '25' } })
    return Array.isArray(json.data) && !(json.data as Json[]).some((r) => idOf(r?.id) === externalPostId)
  } catch {
    return false
  }
}

/** Hesabın son 25 gönderisinde, denemeden sonra oluşmuş ve metni birebir aynı TEK gönderiyi arar. Salt okuma; okuma hatası fırlatır. */
export async function findInFeed(target: PublishTarget, text: string, startedAt: number): Promise<Exclude<ReconcileResult, { state: 'not_published' }>> {
  if (!isCustomerPublishPlatform(target.platform)) return { state: 'unknown', code: 'unsupported' }
  const f = FEED[target.platform]
  const { json } = await call({ target, path: `${ownerId(target)}/${f.path}`, op: 'gönderi okuma', stage: 'read', query: { fields: `id,${f.text},${f.time},${f.link}`, limit: '25' } })
  const rows = Array.isArray(json.data) ? (json.data as Json[]) : []
  const hits = rows.filter((r) => norm(r[f.text]) === norm(text) && Date.parse(String(r[f.time]).replace(/([+-]\d\d)(\d\d)$/, '$1:$2')) >= startedAt - 60_000)
  const id = hits.length === 1 ? idOf(hits[0]!.id) : null
  if (id) return { state: 'published', externalPostId: id, permalink: safePermalink(hits[0]![f.link]) }
  return { state: 'unknown', code: hits.length > 1 ? 'ambiguous' : 'not_found' }
}

/**
 * Yalnız OKUR; hiçbir şey göndermez. Metin birebir aynı ve denemeden sonra oluşmuş TEK
 * gönderi varsa kanıt sayılır. Facebook'ta kapsayıcı olmadığından «yayınlanmadı» kanıtlanamaz.
 */
export async function reconcileCustomerPost(input: { target: PublishTarget; text: string; containerId: string | null; startedAt: number; now: number }): Promise<ReconcileResult> {
  const { target } = input
  if (!isCustomerPublishPlatform(target.platform)) return { state: 'unknown', code: 'unsupported' }
  const settled = input.now - input.startedAt >= RECONCILE_SETTLE_MS
  try {
    let container: string | null = null
    if (target.platform !== 'facebook') {
      // Kapsayıcı hiç oluşmadıysa yayın çağrısı da yapılmamıştır.
      if (!input.containerId) return settled ? { state: 'not_published', code: 'no_container' } : { state: 'unknown', code: 'too_early' }
      container = await containerState(target, input.containerId)
      if (container === 'ERROR' || container === 'EXPIRED') return { state: 'not_published', code: `container_${container.toLowerCase()}` }
      if (container !== 'PUBLISHED') return settled && container === 'FINISHED' ? { state: 'not_published', code: 'container_unpublished' } : { state: 'unknown', code: 'too_early' }
    }
    const found = await findInFeed(target, input.text, input.startedAt)
    return found.state === 'unknown' && container === 'PUBLISHED' ? { state: 'unknown', code: 'published_id_unknown' } : found
  } catch {
    return { state: 'unknown', code: 'read_failed' }
  }
}
