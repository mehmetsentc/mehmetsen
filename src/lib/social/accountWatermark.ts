import 'server-only'

/**
 * HESAP FİLİGRANI (31 Ara 2026): paylaşılan video / görselde NaHaber yerine paylaşan hesabın adı.
 * Kurallar: accountMarkRules.ts. Yayın uyarlayıcıları (instagram, facebook, threads, youtube, tiktok)
 * `withAccountMark` ile sarılıdır; hangi ekrandan paylaşılırsa paylaşılsın ad aynı yerden basılır.
 *
 * Ad basılamazsa platforma hiçbir şey gönderilmez (kesin «gönderilmedi», yeniden denenebilir).
 */
import { createHash, randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { getAdminStorage } from '@/lib/firebase/admin'
import { isPublicSiteClosed } from '@/lib/siteMode'
import type { SocialPublishResult } from './types'
import type { SocialAccountPlatform } from './accounts/types'
import { safeErrorText, socialLog } from './safeLog'
import { ACCOUNT_MARK_KEY, accountMarkLabel, isMarkSpot, markVideoArgs, parseStorageUrl, type MarkSpot } from './accountMarkRules'

const BUCKET = process.env.FIREBASE_STORAGE_BUCKET ?? `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`
export const MARK_FOLDER = 'account-mark'
const VIDEO_TIMEOUT_MS = 150_000
const QUEUE_MAX_MS = 150_000
const SOURCE_KEEP_MS = 15 * 60_000

type Marked = { url: string; path: string } | null

async function labelFor(accountId: string | undefined, platform: SocialAccountPlatform): Promise<string | null> {
  const [{ getSocialAccount }, { legacyAccountId }] = await Promise.all([import('./accounts/accountStore'), import('./accounts/legacyLock')])
  const id = accountId ?? (await legacyAccountId(platform))
  return id ? accountMarkLabel(await getSocialAccount(id)) : null
}

// Aynı video art arda birçok hesaba gider: kaynak depodan bir kez indirilir.
const sources = new Map<string, Promise<string>>()
function localSource(bucket: string, name: string, generation: string): Promise<string> {
  const key = `${bucket}/${name}#${generation}`
  const hit = sources.get(key)
  if (hit) return hit
  const file = path.join(os.tmpdir(), `mark-src-${randomUUID()}`)
  const drop = () => { sources.delete(key); void fs.rm(file, { force: true }).catch(() => undefined) }
  const p = getAdminStorage().bucket(bucket).file(name).download({ destination: file }).then(() => {
    setTimeout(drop, SOURCE_KEEP_MS).unref?.()
    return file
  })
  p.catch(drop)
  sources.set(key, p)
  return p
}

// Aynı anda tek video işlenir (sunucu belleği ve işlemcisi)
let tail: Promise<unknown> = Promise.resolve()
function queued<T>(fn: () => Promise<T>): Promise<T> {
  let late = false
  const run = tail.then(() => { if (late) throw new Error('sıra dolu'); return fn() })
  tail = run.catch(() => undefined)
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => { late = true; reject(new Error('sıra dolu')) }, QUEUE_MAX_MS + VIDEO_TIMEOUT_MS)
    run.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

function ffmpegRun(bin: string, args: string[], timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    const timer = setTimeout(() => p.kill('SIGKILL'), timeoutMs)
    p.stderr!.on('data', (d) => { err = (err + String(d)).slice(-2000) })
    p.on('error', (e) => { clearTimeout(timer); reject(e) })
    p.on('close', (code) => { clearTimeout(timer); if (code === 0) resolve(); else reject(new Error(`ffmpeg ${code}: ${err.slice(-300)}`)) })
  })
}

/** Yerel videoya adı basar (depo yok; denemede de kullanılır). */
export async function stampVideoFile(input: string, out: string, label: string, timeoutMs = VIDEO_TIMEOUT_MS): Promise<void> {
  const [{ watermarkLayer, videoInfo }, { ensureFonts, resolveFfmpegPath }] = await Promise.all([import('@/lib/reels/originalOverlay'), import('@/lib/reels/reelTheme')])
  ensureFonts(process.cwd())
  const bin = await resolveFfmpegPath()
  const info = await videoInfo(bin, input)
  if (!info) throw new Error('video okunamadı')
  const layer = watermarkLayer(info.width, info.height, { mode: 'custom', name: label })
  if (!layer) throw new Error('ad boş')
  const png = `${out}.png`
  try {
    await fs.writeFile(png, layer.png)
    await ffmpegRun(bin, markVideoArgs({ input, png, out, x: layer.x, y: layer.y }), timeoutMs)
  } finally {
    await fs.rm(png, { force: true }).catch(() => undefined)
  }
}

async function markUrl(url: string, label: string): Promise<Marked> {
  const ref = parseStorageUrl(url)
  if (!ref) return null
  const storage = getAdminStorage()
  if (ref.bucket !== BUCKET && ref.bucket !== storage.bucket().name) return null
  const [meta] = await storage.bucket(ref.bucket).file(ref.path).getMetadata()
  const spot = (meta.metadata as Record<string, unknown> | undefined)?.[ACCOUNT_MARK_KEY]
  if (!isMarkSpot(spot)) return null
  const generation = String(meta.generation ?? '')
  const video = String(meta.contentType ?? '').startsWith('video/')
  const key = createHash('sha1').update(`${ref.path}#${generation}#${label}`).digest('hex').slice(0, 24)
  // aynı ad ve video birden çok denemede yarışmasın diye dosya adı her denemede ayrıdır
  const name = `${MARK_FOLDER}/${key}-${randomUUID().slice(0, 8)}.${video ? 'mp4' : 'jpg'}`
  const src = await localSource(ref.bucket, ref.path, generation)
  const target = storage.bucket(BUCKET).file(name)
  if (video) {
    const out = path.join(os.tmpdir(), `mark-${randomUUID()}.mp4`)
    try {
      await queued(() => stampVideoFile(src, out, label))
      await storage.bucket(BUCKET).upload(out, { destination: name, resumable: (await fs.stat(out)).size > 8 * 1024 * 1024, metadata: { contentType: 'video/mp4', cacheControl: 'public, max-age=3600' } })
    } finally {
      await fs.rm(out, { force: true }).catch(() => undefined)
    }
  } else {
    const { stampImage } = await import('./accountMarkImage')
    await target.save(await stampImage(await fs.readFile(src), spot as MarkSpot, label), { resumable: false, metadata: { contentType: 'image/jpeg', cacheControl: 'public, max-age=3600' } })
  }
  await target.makePublic()
  return { url: `https://storage.googleapis.com/${BUCKET}/${name}`, path: name }
}

export type MarkableInput = { videoUrl?: string; coverUrl?: string | null; imageUrl?: string; imageUrls?: string[]; slides?: Array<{ kind: 'video' | 'image'; url: string }> }

/** Girdideki her medya adresini `mark` ile değiştirir; aynı adres bir kez işlenir (saf; test edilebilir). */
export async function replaceMedia<I extends MarkableInput>(input: I, mark: (url: string) => Promise<string>): Promise<I> {
  const done = new Map<string, Promise<string>>()
  const one = (u: string) => {
    let p = done.get(u)
    if (!p) done.set(u, (p = mark(u)))
    return p
  }
  const out: MarkableInput = { ...input }
  if (input.videoUrl) out.videoUrl = await one(input.videoUrl)
  // kapak süstür: ad basılamazsa kapaksız gider
  if (input.coverUrl) out.coverUrl = await one(input.coverUrl).catch(() => null)
  if (input.imageUrl) out.imageUrl = await one(input.imageUrl)
  if (input.imageUrls) { const urls: string[] = []; for (const u of input.imageUrls) urls.push(u ? await one(u) : u); out.imageUrls = urls }
  if (input.slides) { const s: NonNullable<MarkableInput['slides']> = []; for (const x of input.slides) s.push({ ...x, url: await one(x.url) }); out.slides = s }
  return out as I
}

/**
 * Yayından önce medyaya hesabın adını basar, sonra `publish`'i çağırır. Yayın başarılı olunca kopyalar silinir
 * (platform dosyayı almıştır); belirsiz / başarısız yayında kopya kalır, haftalık temizlik siler.
 */
export async function withAccountMark<I extends MarkableInput, R extends SocialPublishResult>(
  input: I,
  account: { accountId?: string; platform: SocialAccountPlatform },
  publish: (input: I) => Promise<R>,
): Promise<R> {
  if (!isPublicSiteClosed()) return publish(input)
  const made: string[] = []
  let marked: I
  try {
    let label: Promise<string | null> | null = null
    marked = await replaceMedia(input, async (url) => {
      if (!parseStorageUrl(url)) return url
      const name = await (label ??= labelFor(account.accountId, account.platform))
      if (!name) return url
      const m = await markUrl(url, name)
      if (!m) return url
      made.push(m.path)
      return m.url
    })
  } catch (err) {
    socialLog('error', account.platform, 'account_mark', { account: account.accountId, result: 'failed', error: safeErrorText(err).slice(0, 160) })
    void dropMarked(made)
    return { success: false, code: 'account_mark_failed', error: 'Hesap adı görsele eklenemedi; paylaşım gönderilmedi. Yeniden deneyin.' } as R
  }
  const res = await publish(marked)
  if (res.success) void dropMarked(made)
  return res
}

async function dropMarked(paths: string[]): Promise<void> {
  if (!paths.length) return
  await Promise.all(paths.map((p) => getAdminStorage().bucket(BUCKET).file(p).delete({ ignoreNotFound: true }).catch(() => undefined)))
}
