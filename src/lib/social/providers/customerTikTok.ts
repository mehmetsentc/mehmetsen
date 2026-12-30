/**
 * Müşterinin TikTok videosu (Content Posting API, Direct Post, dosya yükleme).
 *
 * Yayın motoru DEĞİLDİR: hesap çözümü, kilit, tekrar önleme ve sonuç sınıflandırması
 * `publishToTarget` + yayın defterindedir (customerPublish.ts ile aynı sözleşme). Haber
 * yayıncısından (tiktokPublish.ts) farkı: müşterinin metni aynen gider, yayın kimliği
 * yüklemeden ÖNCE deftere yazılır ve yalnız TikTok «yayınlandı» derse başarı sayılır.
 *
 *   hesap bilgisi → seçim denetimi → dosya → beforePublish → init → kimlik deftere → yükleme → durum
 *
 * Yüklemeye kadar TikTok'ta gönderi oluşmaz. Yükleme tek kez yapılır; yanıt alınamazsa ya da
 * işleme sürüyorsa sonuç BELİRSİZDİR ve yalnız okunarak netleştirilir.
 */
import 'server-only'
import { INVALID_TARGET_ERROR } from '../accounts/targetGuards'
import type { PublishTarget } from '../accounts/targetTypes'
import { markTokenRejected } from '../accounts/connectionCheck'
import { queryTikTokCreatorInfo, tiktokRequest } from '../accounts/connect/tiktokOAuth'
import { TIKTOK_API_BASE } from '../graphConfig'
import { socialLog } from '../safeLog'
import type { TikTokChoices } from '../studio/tiktokOptions'
import { choicesProblem, chunkPlan, directPostInfo, downloadVideo, fetchTikTokPostStatus, isUsableTikTokTarget, TIKTOK_FAIL_REASON_TEXT, TIKTOK_PUBLISH_ID_RE, tiktokText, uploadVideo } from '../tiktokPublish'
import type { SocialPublishResult } from '../types'
import { RECONCILE_SETTLE_MS, STALE, STOPPED, type CustomerPost, type ManageResult, type PostLook, type PublishHooks, type ReconcileResult } from './customerPublish'

/** Toplam 2 dk: indirme ve yükleme süreleriyle birlikte defter kirasının altında kalır. */
const POLL_TIMES = 24
const POLL_MS = 5000

const notSent = (error: string): SocialPublishResult => ({ success: false, code: 'not_sent', error })

/** TikTok bu hesabın anahtarını reddettiyse hesap «yeniden bağla» durumuna geçer. */
async function rejected(target: PublishTarget, code: string | null, fallback: string): Promise<SocialPublishResult> {
  if (code !== 'access_token_invalid') return { success: false, error: tiktokText(code, fallback) }
  await markTokenRejected(target.accountId, { by: 'system', now: Date.now(), source: 'publish:tiktok', code: 401, subcode: null }).catch(() => undefined)
  return { success: false, code: 'token_invalid', error: tiktokText(code, fallback) }
}

export async function publishCustomerTikTok(post: CustomerPost, target: PublishTarget, hooks: PublishHooks): Promise<SocialPublishResult> {
  if (target.platform !== 'tiktok' || !isUsableTikTokTarget(target)) return { success: false, error: INVALID_TARGET_ERROR }
  if (post.media?.kind !== 'video') return { success: false, error: 'TikTok yalnız video kabul eder' }
  const choices: TikTokChoices | null = post.tiktok ?? null
  if (!choices) return { success: false, error: 'TikTok paylaşım ayarları seçilmemiş; gönderilmedi' }
  const log = { corr: 'workspace', account: target.accountId }

  const ci = await queryTikTokCreatorInfo(target.accessToken, fetch)
  if (!ci.ok) return ci.code === 'network' ? notSent('TikTok’a ulaşılamadı; gönderilmedi') : rejected(target, ci.code, 'TikTok hesap bilgisi alınamadı; gönderilmedi')
  // Süre sınırını TikTok ayrıca denetler (duration_check_failed); burada süre bilinmiyor.
  const problem = choicesProblem({ ...choices, mode: 'direct', title: post.text }, ci.info, null)
  if (problem) return { success: false, error: problem }

  let bytes: Buffer
  try {
    bytes = await downloadVideo(post.media.url, fetch)
  } catch {
    return notSent('Video depodan okunamadı; gönderilmedi')
  }
  if (!(await hooks.beforePublish())) return STOPPED

  const plan = chunkPlan(bytes.length)
  const init = await tiktokRequest<{ publish_id?: string; upload_url?: string }>('tiktok.init', `${TIKTOK_API_BASE}/post/publish/video/init/`, {
    json: { post_info: directPostInfo(choices, post.text), source_info: { source: 'FILE_UPLOAD', video_size: bytes.length, chunk_size: plan.chunkSize, total_chunk_count: plan.count } },
    bearer: target.accessToken,
    fetch,
    timeoutMs: 30_000,
  })
  // Yükleme adresi kullanılmadan TikTok'ta gönderi oluşmaz: init hatası kesin «gönderilmedi»dir.
  if (!init.ok) return init.error.code === 'network' ? notSent('TikTok’a ulaşılamadı; gönderilmedi') : rejected(target, init.error.code, `TikTok paylaşımı başlatılamadı (durum ${init.error.status}); gönderilmedi`)
  const publishId = init.data?.publish_id?.trim() ?? ''
  const uploadUrl = init.data?.upload_url?.trim() ?? ''
  if (!TIKTOK_PUBLISH_ID_RE.test(publishId) || !uploadUrl.startsWith('https://')) return { success: false, error: 'TikTok yükleme adresi vermedi; gönderilmedi' }
  if (!(await hooks.note({ containerId: publishId }))) return STALE

  const uploadError = await uploadVideo(uploadUrl, bytes, post.media.contentType ?? 'video/mp4', log, fetch)
  if (uploadError) return { success: false, error: uploadError }

  const wait = hooks.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  for (let i = 0; i < POLL_TIMES; i++) {
    await wait(POLL_MS)
    const st = await fetchTikTokPostStatus(target.accessToken, publishId, fetch)
    if ('error' in st) continue
    if (st.status === 'FAILED') return { success: false, error: (st.failReason && TIKTOK_FAIL_REASON_TEXT[st.failReason]) || 'TikTok videoyu işleyemedi' }
    if (st.status !== 'PUBLISH_COMPLETE') continue
    await hooks.note({ verifiedAt: Date.now(), permalink: null }).catch(() => false)
    return { success: true, platformId: publishId }
  }
  socialLog('log', 'tiktok', 'video', { ...log, result: 'processing' })
  // Kimliksiz sonuç: defter bunu belirsiz sayar, yeniden göndermez.
  return { success: true }
}

/** Yayın kimliğinin durumunu okur. null: TikTok henüz «yayınlandı» demiyor ya da okunamadı. */
export async function readCustomerTikTok(target: PublishTarget, externalPostId: string): Promise<{ permalink: string | null } | null> {
  if (target.platform !== 'tiktok' || !TIKTOK_PUBLISH_ID_RE.test(externalPostId)) return null
  const st = await fetchTikTokPostStatus(target.accessToken, externalPostId, fetch)
  return !('error' in st) && st.status === 'PUBLISH_COMPLETE' ? { permalink: null } : null
}

/** Yalnız OKUR. Kanıt, defterdeki yayın kimliğinin TikTok'taki durumudur. */
export async function reconcileCustomerTikTok(input: { target: PublishTarget; containerId: string | null; startedAt: number; now: number }): Promise<ReconcileResult> {
  const { target, containerId } = input
  if (target.platform !== 'tiktok') return { state: 'unknown', code: 'unsupported' }
  // Kimlik hiç yazılmadıysa yükleme de yapılmamıştır.
  if (!containerId) return input.now - input.startedAt >= RECONCILE_SETTLE_MS ? { state: 'not_published', code: 'no_container' } : { state: 'unknown', code: 'too_early' }
  if (!TIKTOK_PUBLISH_ID_RE.test(containerId)) return { state: 'unknown', code: 'invalid_id' }
  const st = await fetchTikTokPostStatus(target.accessToken, containerId, fetch)
  if ('error' in st) return { state: 'unknown', code: 'read_failed' }
  if (st.status === 'PUBLISH_COMPLETE') return { state: 'published', externalPostId: containerId, permalink: null }
  if (st.status === 'FAILED') return { state: 'not_published', code: `tiktok_${st.failReason ?? 'failed'}`.slice(0, 80) }
  return { state: 'unknown', code: 'too_early' }
}

/** TikTok bu izinlerle gönderi okuma, düzenleme ve silme vermiyor (registry de böyle söyler). */
export const lookCustomerTikTok = async (): Promise<PostLook> => ({ state: 'unknown' })
export const absentCustomerTikTok = async (): Promise<boolean> => false
export const manageCustomerTikTok = async (): Promise<ManageResult> => ({ state: 'rejected', error: 'TikTok bu işlemi API ile desteklemiyor' })
