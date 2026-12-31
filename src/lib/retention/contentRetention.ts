import 'server-only'

/**
 * 7 GÜNLÜK TEMİZLİK (31 Ara 2026). `CONTENT_RETENTION=on` olmadan hiçbir şey okumaz ve silmez.
 * 5 dakikalık zamanlayıcı çağırır; saatte en çok bir tur, her turda sınırlı sayıda kayıt işlenir.
 * Kaldığı yer `socialAutomationState/contentRetention` belgesinde tutulur; yarım kalan tur sonra sürer.
 */
import { getAdminFirestore, getAdminStorage } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { fileIsDue, OUTPUT_PREFIXES, retentionOn, RETENTION_MS, sharedNewsToDelete, type LedgerRow } from './retentionRules'

const LEDGER_BATCH = 200
const REEL_BATCH = 100
const FILE_PAGE = 1000
const HOUR = 3_600_000
const BUCKET = process.env.FIREBASE_STORAGE_BUCKET ?? `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`

type State = { cursor?: number; prefix?: number; pageToken?: string | null; at?: number }
export type RetentionResult = { news: number; videos: number; files: number }

const chunks = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n))
const deleteFile = (name: string) => getAdminStorage().bucket(BUCKET).file(name).delete({ ignoreNotFound: true })

async function plannedNews(): Promise<Set<string>> {
  const { listScheduledShares } = await import('@/lib/social/scheduledShares')
  return new Set((await listScheduledShares(2000)).filter((j) => j.status === 'queued' || j.status === 'processing').map((j) => j.newsId))
}

async function deleteReel(newsId: string): Promise<void> {
  const { reelStoragePath, reelCoverStoragePath } = await import('@/lib/reels/reelService')
  await Promise.all([reelStoragePath(newsId), reelCoverStoragePath(newsId)].map(deleteFile))
  const { forgetReel } = await import('@/lib/reels/reelLibrary')
  await forgetReel(newsId)
}

async function deleteNews(newsId: string, now: number): Promise<boolean> {
  const db = getAdminFirestore()
  const ref = db.collection(Collections.NEWS).doc(newsId)
  const snap = await ref.get()
  if (!snap.exists) return false
  await deleteReel(newsId)
  await getAdminStorage().bucket(BUCKET).deleteFiles({ prefix: `news-cards/${newsId}/`, force: true })
  await ref.delete()
  await db.collection(Collections.POSTS).doc(newsId).delete()
  // Bekleyen otomasyon işleri kapanır; Neon kopyası silinir.
  const { onNewsWritten } = await import('@/lib/social/automation/events')
  await onNewsWritten({ newsId, data: null, becamePublished: false, wasPublished: snap.data()?.status === 'published', now }).catch(() => undefined)
  const { deleteNewsMirror } = await import('@/services/newsMirror/newsReadMirror')
  await deleteNewsMirror(newsId).catch((e) => console.warn('[retention] mirror', e instanceof Error ? e.message : e))
  return true
}

export async function runRetention(now = Date.now()): Promise<RetentionResult> {
  const db = getAdminFirestore()
  const stateRef = db.collection(Collections.SOCIAL_AUTOMATION_STATE).doc('contentRetention')
  const state = ((await stateRef.get()).data() ?? {}) as State
  const out: RetentionResult = { news: 0, videos: 0, files: 0 }
  if (state.at && now - state.at < HOUR) return out
  await stateRef.set({ at: now }, { merge: true })
  const cutoff = now - RETENTION_MS
  const planned = await plannedNews()

  // 1) Paylaşılan haberler
  const ledger = db.collection(Collections.SOCIAL_PUBLISH_RECORDS)
  const due = await ledger.where('updatedAt', '>=', state.cursor ?? 0).where('updatedAt', '<', cutoff).orderBy('updatedAt').limit(LEDGER_BATCH).get()
  const rows = due.docs.map((d) => d.data() as LedgerRow)
  const ids = [...new Set(rows.map((r) => r.newsId).filter((x): x is string => !!x))]
  const recent = new Set<string>()
  for (const part of chunks(ids, 30)) {
    const s = await ledger.where('newsId', 'in', part).get()
    for (const d of s.docs) {
      const r = d.data() as LedgerRow
      if ((r.updatedAt ?? 0) >= cutoff) recent.add(r.newsId!)
    }
  }
  for (const id of sharedNewsToDelete(rows, recent, planned)) if (await deleteNews(id, now)) out.news++
  // +1: sınırdaki kayıt yeniden okunmasın; tam dolu turda aynı ana denk gelen kayıtlar için eşitlik korunur
  const last = rows.at(-1)?.updatedAt
  if (last) await stateRef.set({ cursor: rows.length < LEDGER_BATCH || last === state.cursor ? last + 1 : last }, { merge: true })

  // 2) Kaydedilen videolar
  const { REEL_VIDEOS } = await import('@/lib/reels/reelLibrary')
  const reels = await db.collection(REEL_VIDEOS).where('updatedAt', '<', new Date(cutoff)).orderBy('updatedAt').limit(REEL_BATCH).get()
  for (const d of reels.docs) {
    if (d.id.startsWith('_') || planned.has(d.id)) continue
    await deleteReel(d.id)
    out.videos++
  }
  const { DIGEST_COLLECTION, deleteDigest } = await import('@/lib/reels/digestService')
  const digests = await db.collection(DIGEST_COLLECTION).where('createdAt', '<', cutoff).orderBy('createdAt').limit(REEL_BATCH).get()
  for (const d of digests.docs) if (await deleteDigest(d.id)) out.videos++

  // 3) Klasörlerde kalan eski üretimler (imzalı videolar, kartlar, filigranlı kopyalar): turda bir sayfa
  const prefix = (state.prefix ?? 0) % OUTPUT_PREFIXES.length
  const [files, next] = (await getAdminStorage().bucket(BUCKET).getFiles({
    prefix: OUTPUT_PREFIXES[prefix], autoPaginate: false, maxResults: FILE_PAGE, ...(state.pageToken ? { pageToken: state.pageToken } : {}),
  })) as unknown as [Array<{ name: string; metadata: { updated?: string } }>, { pageToken?: string } | null]
  const old = files.filter((f) => fileIsDue(f.name, Date.parse(f.metadata.updated ?? ''), cutoff, planned))
  for (const part of chunks(old, 25)) out.files += (await Promise.all(part.map((f) => deleteFile(f.name).then(() => 1, () => 0)))).reduce<number>((a, b) => a + b, 0)
  await stateRef.set({ pageToken: next?.pageToken ?? null, prefix: next?.pageToken ? prefix : (prefix + 1) % OUTPUT_PREFIXES.length }, { merge: true })
  return out
}

let nextLook = 0
export async function runRetentionIfDue(): Promise<void> {
  if (!retentionOn() || Date.now() < nextLook) return
  nextLook = Date.now() + HOUR
  const r = await runRetention()
  if (r.news || r.videos || r.files) console.log(`[retention] news=${r.news} videos=${r.videos} files=${r.files}`)
}
