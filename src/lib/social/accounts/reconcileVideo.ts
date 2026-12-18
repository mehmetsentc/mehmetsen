/**
 * K80: yarıda kalan ya da sonucu belirsiz VİDEO paylaşımını platformdan OKUYARAK netleştirir.
 * Hiçbir şey göndermez, silmez. Kayıt yalnız kanıtla kapanır:
 *   - yayınlandı: hesabın akışında aynı metinli tek gönderi (platform kimliğiyle)
 *   - yayınlanmadı: yayın çağrısı hiç yapılmamış (izlenen deneme) ya da kapsayıcı yayınlanmamış
 * Kanıt yoksa kayıt belirsiz kalır. Kapsayıcı kimliği ve işareti olmayan eski kayıtlarda
 * «yayınlanmadı» asla söylenmez.
 */
import 'server-only'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { PUBLISH_LEASE_MS, readLedgerById, settleUncertain } from './publishLedger'
import { resolvePublishTarget } from './resolvePublishTarget'
import { writeSocialAudit } from './audit'
import type { PublishTarget } from './targetTypes'
import { containerState, findInFeed, RECONCILE_SETTLE_MS, type ReconcileResult } from '../providers/customerPublish'
import { buildReelCaption, buildThreadsVideoText, reelArticleUrl } from '../reelPublish'
import { threadsVideoText } from '../reelAdapters'
import { neutralizeSocialText } from '../sensitiveNews'

/** Sonucu sonradan yazılan belirsiz kayıtta deneme başlangıcı için geriye bakılan süre (iş sınırı 800 sn). */
const ATTEMPT_LOOKBACK_MS = 15 * 60_000

export type VideoCheckOutcome =
  | { ok: true; state: ReconcileResult['state']; code: string | null; permalink: string | null; message: string }
  | { ok: false; status: 404 | 409; code: string; message: string }

const MESSAGE: Record<string, string> = {
  not_found: 'Son gönderilerde birebir eşleşme bulunamadı; bu, yayınlanmadığını kanıtlamaz. Hesabı platformda elle kontrol edin',
  ambiguous: 'Aynı metinli birden fazla gönderi var; hesabı platformda elle kontrol edin',
  published_id_unknown: 'Platform bu videonun yayınlandığını bildiriyor ama gönderi eşleştirilemedi. Yeniden paylaşmayın',
  too_early: 'Platform videoyu hâlâ işliyor olabilir; birkaç dakika sonra yeniden denetleyin',
  read_failed: 'Platform okunamadı; daha sonra yeniden deneyin',
  no_text: 'Hikâyede karşılaştırılacak metin yok; hesabı platformda elle kontrol edin',
}

export async function checkVideoRecord(input: { recordId: string; attemptId: string; actorUid: string; now: number }): Promise<VideoCheckOutcome> {
  const { recordId, now } = input
  const rec = await readLedgerById(recordId)
  if (!rec || rec.workspaceId) return { ok: false, status: 404, code: 'not_found', message: 'Kayıt bulunamadı' }
  if (rec.format !== 'reel' && rec.format !== 'video_story') return { ok: false, status: 409, code: 'format_unsupported', message: 'Bu denetim yalnız video paylaşımları içindir' }
  if (rec.platform !== 'instagram' && rec.platform !== 'facebook' && rec.platform !== 'threads') return { ok: false, status: 409, code: 'platform_unsupported', message: 'Bu platformda denetim yok; hesabı platformda elle kontrol edin' }
  if (rec.status === 'publishing' && (rec.leaseUntil ?? 0) > now) return { ok: false, status: 409, code: 'in_progress', message: 'Yayın şu anda sürüyor' }
  if (rec.status !== 'uncertain' && rec.status !== 'publishing') return { ok: false, status: 409, code: 'not_uncertain', message: 'Kayıt artık belirsiz değil — listeyi yenileyin' }
  if (!input.attemptId || rec.attemptId !== input.attemptId) return { ok: false, status: 409, code: 'stale_record', message: 'Kayıt siz baktıktan sonra değişti — listeyi yenileyin' }

  const startedAt = rec.status === 'publishing' && rec.leaseUntil ? rec.leaseUntil - PUBLISH_LEASE_MS : rec.updatedAt - ATTEMPT_LOOKBACK_MS
  let r: ReconcileResult
  if (rec.publishSentAt === null) {
    // İzlenen deneme, yayın çağrısına hiç gelmedi. Kilit dolduğu için artık gelemez: işaret
    // yazımı kaydın hâlâ `publishing` olmasını ister, aşağıdaki kapatma ise onu değiştirir.
    r = { state: 'not_published', code: 'not_sent' }
  } else {
    const resolved = await resolvePublishTarget(rec.accountId, { expectedPlatform: rec.platform, now })
    if (!resolved.ok) return { ok: false, status: 409, code: resolved.code, message: `${resolved.message}. Platformda elle kontrol edin` }
    try {
      r = await readPlatform(resolved.target, { ...rec, platform: rec.platform, format: rec.format }, startedAt, now)
    } catch {
      r = { state: 'unknown', code: 'read_failed' }
    }
  }

  if (r.state !== 'unknown') {
    const base = { recordId, attemptId: input.attemptId, workspaceId: null, actorUid: input.actorUid, now }
    const written = await settleUncertain(r.state === 'published' ? { ...base, status: 'succeeded', externalPostId: r.externalPostId, permalink: r.permalink } : { ...base, status: 'failed', errorCode: r.code })
    if (!written) return { ok: false, status: 409, code: 'stale_record', message: 'Kayıt bu arada değişti — listeyi yenileyin' }
  }
  await writeSocialAudit({
    actorId: input.actorUid,
    action: 'social.publish.uncertain_check',
    entityType: 'socialAccount',
    entityId: rec.accountId,
    meta: { recordId, attemptId: input.attemptId, previousState: rec.status, result: r.state, code: r.state === 'published' ? null : r.code, externalPostId: r.state === 'published' ? r.externalPostId : null },
  })
  if (r.state === 'published') return { ok: true, state: r.state, code: null, permalink: r.permalink, message: 'Gönderi platformda bulundu; kayıt «yayınlandı» olarak kapatıldı' }
  if (r.state === 'not_published') return { ok: true, state: r.state, code: r.code, permalink: null, message: 'Yayınlanmadığı doğrulandı; haberden yeniden paylaşabilirsiniz' }
  return { ok: true, state: r.state, code: r.code, permalink: null, message: MESSAGE[r.code] ?? MESSAGE.read_failed! }
}

async function readPlatform(
  target: PublishTarget,
  rec: { newsId: string; accountId: string; platform: 'instagram' | 'facebook' | 'threads'; format: 'reel' | 'video_story'; containerId?: string | null; publishSentAt?: number | null },
  startedAt: number,
  now: number,
): Promise<ReconcileResult> {
  let published = false
  if (rec.containerId && rec.platform !== 'facebook') {
    const s = await containerState(target, rec.containerId)
    if (s === 'ERROR' || s === 'EXPIRED') return { state: 'not_published', code: `container_${s.toLowerCase()}` }
    if (s !== 'PUBLISHED') {
      const settled = now - (rec.publishSentAt ?? startedAt) >= RECONCILE_SETTLE_MS
      return settled && s === 'FINISHED' ? { state: 'not_published', code: 'container_unpublished' } : { state: 'unknown', code: 'too_early' }
    }
    published = true
  }
  const found = rec.format === 'video_story' ? null : await findByCaption(target, rec, startedAt)
  if (found?.state === 'published') return found
  return { state: 'unknown', code: published ? 'published_id_unknown' : (found?.code ?? 'no_text') }
}

async function findByCaption(target: PublishTarget, rec: { newsId: string; accountId: string; platform: 'instagram' | 'facebook' | 'threads' }, startedAt: number) {
  const snap = await getAdminFirestore().collection(Collections.NEWS).doc(rec.newsId).get()
  if (!snap.exists) return { state: 'unknown' as const, code: 'not_found' }
  const d = snap.data() as Record<string, unknown>
  const url = reelArticleUrl(rec.newsId, d, rec.platform, 'reel', rec.accountId)
  const text = rec.platform === 'threads' ? threadsVideoText(buildThreadsVideoText(d, url)) : neutralizeSocialText(buildReelCaption(d, url)).slice(0, 2200)
  return findInFeed(target, text, startedAt)
}
