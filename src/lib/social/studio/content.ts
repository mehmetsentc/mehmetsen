/**
 * Çalışma alanı içerikleri: taslak, onay ve DENEME yayını (Faz 03 §17, Faz 03.1 §14).
 *
 * Deneme yayını hiçbir platforma istek göndermez: hedef, izin, medya ve metin
 * kurallarını denetler, sonucu «deneme» olarak kaydeder. Gerçek yayın publish.ts'tedir.
 *
 * Onay, içeriğin ÖZETİNE bağlıdır: metin, bağlantı, medya ya da hedef değişirse
 * özet değişir ve eski onay kullanılamaz.
 */
import { createHash, randomBytes } from 'node:crypto'
import { Collections } from '@/lib/firebase/collections'
import { parseSocialAccount, type SocialAccount, type SocialAccountPlatform } from '../accounts/types'
import { writeWorkspaceAudit, type Db } from '../workspace/store'
import { customerPublishSpec, PROVIDERS, type CustomerPostKind } from '../providers/registry'
import { CUSTOMER_PUBLISH_PLATFORMS, customerPublishPlatforms, type CustomerTextPlatform } from '../providers/platforms'
import { isTikTokCustomerPublishingEnabled } from '../workspace/flags'
import type { WorkspaceRole } from '../workspace/types'
import { toStudioAccount } from './view'
import { parseMedia, type WorkspaceMedia } from './media'
import { parseTikTokChoices, tiktokChoicesKey, tiktokChoicesProblem, type TikTokChoices } from './tiktokOptions'

export const CONTENT_STATUSES = ['draft', 'submitted', 'approved', 'rejected', 'test_published', 'scheduled', 'publishing', 'published', 'partial', 'failed', 'uncertain', 'cancelled', 'removed'] as const
export type ContentStatus = (typeof CONTENT_STATUSES)[number]

/** Platforma giden ya da gitmiş olabilecek içerik değiştirilemez. */
export const LOCKED_STATUSES: readonly ContentStatus[] = ['publishing', 'published', 'partial', 'uncertain', 'removed']

export type TargetStatus = 'QUEUED' | 'PROCESSING' | 'PUBLISHED' | 'FAILED' | 'UNCERTAIN' | 'CANCELLED' | 'REMOVED'
/** Hedef hesabın son yayın durumu (gösterim). Doğrunun kaynağı yayın defteridir. */
export interface ContentTarget {
  platform: SocialAccountPlatform
  label: string
  status: TargetStatus
  code: string | null
  message: string | null
  category: string | null
  externalPostId: string | null
  permalink: string | null
  at: number
  /** Yayından sonra platformda değiştirilen ve geri okunarak doğrulanan metin. */
  edited?: { at: number; by: string; text: string }
  /** Platformdan silinen ve silindiği geri okunarak doğrulanan gönderi. */
  removed?: { at: number; by: string }
}
export type PlatformTexts = Partial<Record<CustomerTextPlatform, string>>
export interface ContentApproval {
  id: string
  by: string
  at: number
  hash: string
}

export interface TestTargetResult {
  accountId: string
  platform: SocialAccountPlatform
  label: string
  ok: boolean
  reason: string | null
}
export interface WorkspaceContent {
  id: string
  workspaceId: string
  text: string
  /** Platforma özel metin; yoksa `text` gönderilir. */
  texts: PlatformTexts
  /** Facebook / Threads bağlantı kartı. */
  link: string | null
  mediaIds: string[]
  accountIds: string[]
  /** TikTok hesabı → bu içerik için elle yapılan seçimler. */
  tiktok: Record<string, TikTokChoices>
  status: ContentStatus
  createdBy: string
  /** Son düzenleyen: onay zorunluyken kendi içeriğini onaylayamaz (sahip hariç). */
  updatedBy: string
  createdAt: number
  updatedAt: number
  revision: number
  decidedBy: string | null
  approval: ContentApproval | null
  scheduledAt: number | null
  targets: Record<string, ContentTarget>
  /** Son deneme. `simulated` her zaman true: platforma gönderilmedi. */
  test: { at: number; by: string; simulated: true; results: TestTargetResult[] } | null
}

type Err = { ok: false; status: number; code: string; message: string }
const fail = (status: number, code: string, message: string): Err => ({ ok: false, status, code, message })
const ID = /^[A-Za-z0-9_-]{1,64}$/
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

function parseTexts(v: unknown): PlatformTexts {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  return Object.fromEntries(customerPublishPlatforms(true).flatMap((p) => (typeof r[p] === 'string' && (r[p] as string).trim() ? [[p, (r[p] as string).trim()]] : [])))
}
function parseTikTok(v: unknown): Record<string, TikTokChoices> {
  const r = (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>
  return Object.fromEntries(Object.entries(r).flatMap(([id, raw]) => {
    const c = /^tiktok_[0-9A-Za-z_-]{1,64}$/.test(id) ? parseTikTokChoices(raw) : null
    return c ? [[id, c]] : []
  }))
}
/** Bu platforma gidecek metin. */
export const textFor = (c: Pick<WorkspaceContent, 'text' | 'texts'>, platform: SocialAccountPlatform): string => c.texts[platform as CustomerTextPlatform] ?? c.text

export function parseContent(id: string, raw: unknown): WorkspaceContent | null {
  const r = (raw && typeof raw === 'object' ? raw : null) as Record<string, unknown> | null
  if (!r || typeof r.workspaceId !== 'string' || typeof r.text !== 'string' || typeof r.createdBy !== 'string') return null
  if (!(CONTENT_STATUSES as readonly unknown[]).includes(r.status)) return null
  return {
    id,
    workspaceId: r.workspaceId,
    text: r.text,
    texts: parseTexts(r.texts),
    link: typeof r.link === 'string' ? r.link : null,
    mediaIds: strs(r.mediaIds),
    accountIds: strs(r.accountIds),
    tiktok: parseTikTok(r.tiktok),
    status: r.status as ContentStatus,
    createdBy: r.createdBy,
    updatedBy: typeof r.updatedBy === 'string' ? r.updatedBy : r.createdBy,
    createdAt: Number(r.createdAt) || 0,
    updatedAt: Number(r.updatedAt) || 0,
    revision: Number(r.revision) || 1,
    approval: r.approval && typeof r.approval === 'object' ? (r.approval as ContentApproval) : null,
    scheduledAt: typeof r.scheduledAt === 'number' ? r.scheduledAt : null,
    targets: r.targets && typeof r.targets === 'object' ? (r.targets as Record<string, ContentTarget>) : {},
    decidedBy: typeof r.decidedBy === 'string' ? r.decidedBy : null,
    test: r.test && typeof r.test === 'object' ? (r.test as WorkspaceContent['test']) : null,
  }
}

/**
 * Onayın bağlandığı özet. TikTok bölümü yalnız içerikte varsa eklenir: TikTok'suz içeriğin
 * özeti eskisiyle birebir aynıdır, verilmiş onaylar ve sıradaki işler geçerli kalır.
 */
export function contentHash(c: Pick<WorkspaceContent, 'text' | 'texts' | 'link' | 'mediaIds' | 'accountIds' | 'tiktok'>): string {
  const chosen = Object.keys(c.tiktok).sort().map((id) => [id, ...tiktokChoicesKey(c.tiktok[id]!)])
  const tiktok = c.texts.tiktok !== undefined || chosen.length ? [['tiktok', c.texts.tiktok ?? null, chosen]] : []
  return createHash('sha256').update(JSON.stringify([c.text, c.link, c.mediaIds, [...c.accountIds].sort(), CUSTOMER_PUBLISH_PLATFORMS.map((p) => c.texts[p] ?? null), ...tiktok])).digest('hex')
}
export const approvalValid = (c: WorkspaceContent): boolean => !!c.approval && c.approval.hash === contentHash(c)

function parseLink(v: unknown): string | null | undefined {
  if (v === undefined || v === null || v === '') return null
  if (typeof v !== 'string' || v.length > 2000) return undefined
  try {
    const u = new URL(v.trim())
    return u.protocol === 'https:' && !u.username && !u.password ? u.toString() : undefined
  } catch {
    return undefined
  }
}

const col = (db: Db) => db.collection(Collections.SOCIAL_WORKSPACE_CONTENT)

export async function loadContent(db: Db, workspaceId: string, id: string): Promise<WorkspaceContent | null> {
  if (!ID.test(id)) return null
  const snap = await col(db).doc(id).get()
  const c = snap.exists ? parseContent(snap.id, snap.data()) : null
  return c && c.workspaceId === workspaceId ? c : null
}

export async function accountsOf(db: Db, workspaceId: string, ids: string[]): Promise<SocialAccount[] | null> {
  if (ids.length === 0) return []
  const snaps = (await db.getAll(...ids.map((id) => db.collection(Collections.SOCIAL_ACCOUNTS).doc(id)))) as Array<{ id: string; exists: boolean; data: () => unknown }>
  const rows = snaps.map((s) => (s.exists ? parseSocialAccount(s.id, s.data()) : null))
  return rows.every((a) => a && a.ownership.workspaceId === workspaceId) ? (rows as SocialAccount[]) : null
}
export async function mediaOf(db: Db, workspaceId: string, ids: string[]): Promise<WorkspaceMedia[] | null> {
  if (ids.length === 0) return []
  const snaps = (await db.getAll(...ids.map((id) => db.collection(Collections.SOCIAL_WORKSPACE_MEDIA).doc(id)))) as Array<{ id: string; exists: boolean; data: () => unknown }>
  const rows = snaps.map((s) => (s.exists ? parseMedia(s.id, s.data()) : null))
  return rows.every((m) => m && m.workspaceId === workspaceId) ? (rows as WorkspaceMedia[]) : null
}

/** Belge kimliği sırasıyla (bileşik dizin gerekmez); en yeni üstte olsun diye kimlik zaman önekli. */
export async function listContent(db: Db, workspaceId: string, limit = 50): Promise<WorkspaceContent[]> {
  const snap = await col(db).where('workspaceId', '==', workspaceId).orderBy('__name__', 'asc').limit(Math.min(limit, 100)).get()
  return (snap.docs as Array<{ id: string; data: () => unknown }>).map((d) => parseContent(d.id, d.data())).filter((c): c is WorkspaceContent => !!c && c.workspaceId === workspaceId)
}

/** Azalan zaman öneki: küçük kimlik = daha yeni kayıt. */
function contentId(now: number): string {
  return `${(9_999_999_999_999 - now).toString(36).padStart(9, '0')}_${Math.random().toString(36).slice(2, 10)}`
}

export async function saveContent(
  db: Db,
  input: { workspaceId: string; actorUid: string; id?: string | null; raw: Record<string, unknown> },
  now = Date.now(),
): Promise<{ ok: true; content: WorkspaceContent } | Err> {
  const text = typeof input.raw.text === 'string' ? input.raw.text.trim() : ''
  if (text.length > 5000) return fail(400, 'text_too_long', 'Metin en çok 5.000 karakter olabilir')
  const link = parseLink(input.raw.link)
  if (link === undefined) return fail(400, 'invalid_link', 'Bağlantı https:// ile başlayan geçerli bir adres olmalı')
  const mediaIds = [...new Set(strs(input.raw.mediaIds))].slice(0, 10)
  const accountIds = [...new Set(strs(input.raw.accountIds))].slice(0, 50)
  // Yalnız seçili hesapların platformları: görünmeyen bir metin onaya ya da yayına karışmaz.
  const tiktokOpen = isTikTokCustomerPublishingEnabled()
  const texts = Object.fromEntries(Object.entries(parseTexts(input.raw.texts)).filter(([p, t]) => (tiktokOpen || p !== 'tiktok') && t !== text && accountIds.some((a) => a.startsWith(`${p}_`)))) as PlatformTexts
  const tiktok = tiktokOpen ? Object.fromEntries(Object.entries(parseTikTok(input.raw.tiktok)).filter(([id]) => accountIds.includes(id))) : {}
  if (Object.values(texts).some((t) => t.length > 5000)) return fail(400, 'text_too_long', 'Metin en çok 5.000 karakter olabilir')
  if (!text && !link && mediaIds.length === 0 && Object.keys(texts).length === 0) return fail(400, 'empty', 'Metin yazın ya da medya ekleyin')
  if (mediaIds.some((i) => !ID.test(i)) || accountIds.some((i) => !ID.test(i) && !/^[a-z]+_[0-9A-Za-z_-]{1,64}$/.test(i))) return fail(404, 'not_found', 'Kayıt bulunamadı')
  if (!(await accountsOf(db, input.workspaceId, accountIds))) return fail(404, 'account_not_found', 'Hesap bulunamadı')
  if (!(await mediaOf(db, input.workspaceId, mediaIds))) return fail(404, 'media_not_found', 'Medya bulunamadı')
  if (input.id && !ID.test(input.id)) return fail(404, 'not_found', 'İçerik bulunamadı')
  const ref = col(db).doc(input.id ?? contentId(now))
  const r = await db.runTransaction(async (tx: Db) => {
    const snap = input.id ? await tx.get(ref) : null
    const prev = snap?.exists ? parseContent(snap.id, snap.data()) : null
    if (input.id && (!prev || prev.workspaceId !== input.workspaceId)) return fail(404, 'not_found', 'İçerik bulunamadı')
    if (prev && LOCKED_STATUSES.includes(prev.status)) return fail(409, 'content_locked', 'Yayına giden içerik değiştirilemez; yeni bir içerik oluşturun')
    const doc = {
      workspaceId: input.workspaceId,
      text,
      texts,
      link,
      mediaIds,
      accountIds,
      tiktok,
      // Düzenlenen içerik yeniden taslaktır: eski onay yeni metne taşınmaz.
      status: 'draft' as ContentStatus,
      createdBy: prev?.createdBy ?? input.actorUid,
      createdAt: prev?.createdAt ?? now,
      updatedBy: input.actorUid,
      updatedAt: now,
      // Kuyruktaki eski iş bu sayıyla eşleşmediği için çalışmadan iptal olur.
      revision: (prev?.revision ?? 0) + 1,
      decidedBy: null,
      approval: null,
      scheduledAt: null,
      targets: {},
      test: prev?.test ?? null,
    }
    if (prev) tx.update(ref, doc)
    else tx.create(ref, doc)
    return { ok: true as const, content: parseContent(ref.id, doc)! }
  })
  if (r.ok) await writeWorkspaceAudit(db, { workspaceId: input.workspaceId, actorUid: input.actorUid, action: input.id ? 'content.update' : 'content.create', targetType: 'content', targetId: ref.id, detail: { accounts: accountIds.length, media: mediaIds.length } }, now)
  return r
}

const NEXT: Record<'submit' | 'approve' | 'reject', { from: ContentStatus[]; to: ContentStatus }> = {
  submit: { from: ['draft', 'rejected', 'test_published', 'failed', 'cancelled'], to: 'submitted' },
  approve: { from: ['submitted'], to: 'approved' },
  reject: { from: ['submitted', 'approved', 'scheduled', 'failed', 'cancelled'], to: 'rejected' },
}

export async function moveContent(db: Db, input: { workspaceId: string; actorUid: string; id: string; action: 'submit' | 'approve' | 'reject'; role?: WorkspaceRole; requireApproval?: boolean }, now = Date.now()): Promise<{ ok: true; status: ContentStatus } | Err> {
  if (!ID.test(input.id)) return fail(404, 'not_found', 'İçerik bulunamadı')
  const ref = col(db).doc(input.id)
  const step = NEXT[input.action]
  const r = await db.runTransaction(async (tx: Db) => {
    const snap = await tx.get(ref)
    const c = snap.exists ? parseContent(snap.id, snap.data()) : null
    if (!c || c.workspaceId !== input.workspaceId) return fail(404, 'not_found', 'İçerik bulunamadı')
    if (!step.from.includes(c.status)) return fail(409, 'invalid_state', 'İçerik bu adım için uygun durumda değil')
    if (input.action === 'approve' && input.requireApproval && c.updatedBy === input.actorUid && input.role !== 'WORKSPACE_OWNER') return fail(403, 'self_approval', 'Kendi hazırladığınız içeriği onaylayamazsınız')
    const approval = input.action === 'approve' ? { id: randomBytes(9).toString('hex'), by: input.actorUid, at: now, hash: contentHash(c) } : null
    tx.update(ref, { status: step.to, updatedAt: now, approval, ...(input.action === 'submit' ? {} : { decidedBy: input.actorUid }) })
    return { ok: true as const, status: step.to }
  })
  if (r.ok) await writeWorkspaceAudit(db, { workspaceId: input.workspaceId, actorUid: input.actorUid, action: `content.${input.action}`, targetType: 'content', targetId: input.id }, now)
  return r
}

export type PostParts = Pick<WorkspaceContent, 'text' | 'texts' | 'link'> & Partial<Pick<WorkspaceContent, 'tiktok'>>
export const postKind = (c: Pick<WorkspaceContent, 'link'>, media: WorkspaceMedia[]): CustomerPostKind => (media[0] ? (media[0].contentType.startsWith('video/') ? 'video' : 'image') : c.link ? 'link' : 'text')
const KIND_TR: Record<CustomerPostKind, string> = { text: 'yalnız metin', link: 'bağlantı', image: 'görsel', video: 'video' }

/** Threads sınırı: emojiler UTF-8 bayt sayısıyla ölçülür (platform belgesi). */
export function threadsLength(text: string): number {
  let n = 0
  for (const ch of text) n += /\p{Extended_Pictographic}/u.test(ch) ? Buffer.byteLength(ch) : 1
  return n
}

/** Bu hesap bu içeriği yayınlayabilir mi? Türler ve sınırlar yalnız Provider Registry'den okunur. */
export function targetProblem(a: SocialAccount, c: PostParts, media: WorkspaceMedia[], now: number): string | null {
  const text = textFor(c, a.platform)
  const def = PROVIDERS[a.platform]
  const spec = customerPublishSpec(a.platform, isTikTokCustomerPublishingEnabled())
  if (!spec) return def.customerPublishNote ?? `${def.name} yayını yok`
  const v = toStudioAccount(a, now)
  if (!v.publishReady) return v.connection === 'paused' ? 'Hesap duraklatılmış' : 'Hesap yayına hazır değil; yeniden bağlayın'
  if (media.length > 1) return 'Şimdilik gönderi başına tek dosya desteklenir'
  const kind = postKind(c, media)
  if (!spec.kinds.includes(kind)) return a.platform === 'instagram' && !media.length ? 'Instagram görsel ya da video ister' : `${def.name} için ${KIND_TR[kind]} gönderisi desteklenmiyor`
  if (kind === 'text' && !text) return `${def.name} için metin yazın`
  if (media.length && c.link) return 'Bağlantı kartı ile dosya aynı gönderide kullanılamaz'
  const m = media[0]
  if (m && kind === 'image' && !spec.imageTypes.includes(m.contentType)) return `${def.name} bu görsel türünü kabul etmez; ${spec.imageTypes.includes('image/png') ? 'JPEG ya da PNG' : 'JPEG'} yükleyin`
  if (m && kind === 'image' && m.size > spec.imageMaxBytes) return `${def.name} görsel sınırı ${Math.round(spec.imageMaxBytes / 1024 / 1024)} MB`
  if (m && kind === 'image' && spec.imageRatio && m.width && m.height && (m.width / m.height < spec.imageRatio.min - 0.005 || m.width / m.height > spec.imageRatio.max + 0.005)) return `${def.name} en-boy oranı ${spec.imageRatio.label} olmalı; bu görsel ${m.width}×${m.height}`
  if ((a.platform === 'threads' ? threadsLength(text) : text.length) > spec.textMax) return `${def.name} metin sınırı ${spec.textMax.toLocaleString('tr-TR')} karakter`
  if (a.platform === 'instagram' && (text.match(/#[\p{L}\p{N}_]+/gu)?.length ?? 0) > 30) return 'Instagram en çok 30 etiket kabul eder'
  if (a.platform === 'tiktok') return tiktokChoicesProblem(c.tiktok?.[a.id])
  if (a.platform === 'threads' && new Set([...(text.match(/https?:\/\/\S+/g) ?? []), ...(c.link ? [c.link] : [])]).size > 5) return 'Threads en çok 5 bağlantı kabul eder'
  return null
}

export async function testPublish(
  db: Db,
  input: { workspaceId: string; actorUid: string; id: string; isTestWorkspace: boolean; requireApproval: boolean },
  now = Date.now(),
): Promise<{ ok: true; simulated: true; results: TestTargetResult[] } | Err> {
  if (!input.isTestWorkspace) return fail(409, 'composer_not_released', 'Deneme yayını yalnız test alanlarında kullanılır')
  if (!ID.test(input.id)) return fail(404, 'not_found', 'İçerik bulunamadı')
  const ref = col(db).doc(input.id)
  const snap = await ref.get()
  const c = snap.exists ? parseContent(snap.id, snap.data()) : null
  if (!c || c.workspaceId !== input.workspaceId) return fail(404, 'not_found', 'İçerik bulunamadı')
  if (LOCKED_STATUSES.includes(c.status) || c.status === 'scheduled') return fail(409, 'invalid_state', 'Yayına giden içerik denenemez')
  if (input.requireApproval && !approvalValid(c)) return fail(409, 'approval_required', 'Bu çalışma alanında yayın için onay gerekiyor')
  if (c.accountIds.length === 0) return fail(400, 'no_target', 'En az bir hesap seçin')
  const [accounts, media] = await Promise.all([accountsOf(db, input.workspaceId, c.accountIds), mediaOf(db, input.workspaceId, c.mediaIds)])
  if (!accounts) return fail(404, 'account_not_found', 'Hesap bulunamadı')
  if (!media) return fail(404, 'media_not_found', 'Medya bulunamadı')
  const results: TestTargetResult[] = accounts.map((a) => {
    const reason = targetProblem(a, c, media, now)
    return { accountId: a.id, platform: a.platform, label: a.username ? `@${a.username}` : a.displayName, ok: !reason, reason }
  })
  const passed = results.every((r) => r.ok)
  await ref.update({ status: passed && !input.requireApproval ? 'test_published' : c.status, updatedAt: now, test: { at: now, by: input.actorUid, simulated: true, results } })
  await writeWorkspaceAudit(db, { workspaceId: input.workspaceId, actorUid: input.actorUid, action: 'content.test_publish', targetType: 'content', targetId: c.id, detail: { simulated: true, ok: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length } }, now)
  return { ok: true, simulated: true, results }
}
