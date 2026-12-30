import 'server-only'

/**
 * MÜZİK DEPOSU — Firestore `reelMusicLibrary` + Storage `music-library/{id}.m4a`.
 * Yükleme: editör dosyayı kendi klasörüne (news-videos/{uid}/music-library/…) yükler; sunucu
 * seçilen saniyeden keser (en çok 5 dk), ses düzeyini stok altyapılarla eşitler (-20 LUFS), AAC'ye
 * çevirir, herkese açık depoya yazar. Videoda kullanılırken bir kez /tmp'ye indirilir (önbellek).
 */
import { randomBytes } from 'node:crypto'
import { getAdminFirestore, getAdminStorage } from '@/lib/firebase/admin'
import { writeSocialAudit } from '@/lib/social/accounts/audit'
import { withLocalMedia } from '@/lib/media/localMedia'
import { candidatesFor, isTrackId, parseTrackPatch, pickTrack, type LibraryTrack, type MusicCategoryId, type TrackOrigin } from './musicModel'
import type { CategoryLookId } from './categoryLook'

const COL = 'reelMusicLibrary'
const BUCKET = process.env.FIREBASE_STORAGE_BUCKET ?? `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`
const col = () => getAdminFirestore().collection(COL)
const publicUrl = (p: string) => `https://storage.googleapis.com/${BUCKET}/${p}`

export function ownMusicUploadUrl(url: unknown, uid: string): url is string {
  if (typeof url !== 'string' || url.length > 2000) return false
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:' || !/(^|\.)firebasestorage\.googleapis\.com$|(^|\.)storage\.googleapis\.com$/.test(u.hostname)) return false
    return decodeURIComponent(u.pathname).includes(`news-videos/${uid}/music-library/`)
  } catch {
    return false
  }
}

async function ffmpegBin(): Promise<string | null> {
  const mod = (await import('ffmpeg-static')) as unknown as { default?: string | null } | string
  return process.env.FFMPEG_PATH || (typeof mod === 'string' ? mod : (mod.default ?? null))
}

let cache: { at: number; tracks: LibraryTrack[] } | null = null
export async function listTracks(fresh = false): Promise<LibraryTrack[]> {
  if (!fresh && cache && Date.now() - cache.at < 60_000) return cache.tracks
  const snap = await col().orderBy('createdAt', 'desc').limit(300).get()
  const tracks = snap.docs.map((d) => d.data() as LibraryTrack)
  cache = { at: Date.now(), tracks }
  return tracks
}

export type AddResult = { ok: true; track: LibraryTrack } | { ok: false; status: number; message: string }

export async function addTrack(uid: string, raw: Record<string, unknown>, now = Date.now()): Promise<AddResult> {
  if (!ownMusicUploadUrl(raw.url, uid)) return { ok: false, status: 400, message: 'Yüklenen dosyanın yeri geçersiz' }
  return importTrack(uid, raw.url, raw, now)
}

/**
 * Sunucunun kendi ürettiği ses (ör. AI Stüdyo şarkı/müzik çıktısı) → müzik deposu.
 * Adres çağıran sunucu kodundan gelir (kısa ömürlü imzalı okuma bağlantısı); istemciden alınmaz.
 */
export async function addTrackFromServerUrl(uid: string, srcUrl: string, raw: Record<string, unknown>, now = Date.now(), origin?: TrackOrigin): Promise<AddResult> {
  return importTrack(uid, srcUrl, raw, now, origin)
}

async function importTrack(uid: string, srcUrl: string, raw: Record<string, unknown>, now: number, origin?: TrackOrigin): Promise<AddResult> {
  const bin = await ffmpegBin()
  if (!bin) return { ok: false, status: 500, message: 'ffmpeg yok' }
  const startMs = Math.max(0, Math.min(30 * 60_000, Math.round(Number(raw.startMs) || 0)))
  const patch = parseTrackPatch(raw)
  const id = `mu${randomBytes(8).toString('hex')}`
  const fs = (await import('node:fs')).promises
  const os = await import('node:os')
  const path = await import('node:path')
  const { spawn } = await import('node:child_process')
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mlib-'))
  const out = path.join(dir, 'm.m4a')
  try {
    let err = ''
    const ok = await withLocalMedia(srcUrl, (src) => new Promise<boolean>((resolve) => {
      const p = spawn(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(startMs / 1000), '-i', src, '-t', '300', '-vn',
        '-af', 'loudnorm=I=-20:TP=-2:LRA=11', '-ac', '2', '-ar', '44100', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out], { stdio: ['ignore', 'ignore', 'pipe'] })
      p.stderr!.on('data', (d) => { if (err.length < 4000) err += String(d) })
      const t = setTimeout(() => p.kill('SIGKILL'), 150_000)
      p.on('close', (c) => (clearTimeout(t), resolve(c === 0)))
      p.on('error', () => (clearTimeout(t), resolve(false)))
    })).catch((e: unknown) => {
      err = e instanceof Error ? e.message : 'indirilemedi'
      return false
    })
    if (!ok) {
      // adres (erişim anahtarı içerir) loga yazılmaz; yalnız ffmpeg hatası
      console.warn('[music-library] ffmpeg failed:', err.replace(/https?:\/\/\S+/g, '<url>').slice(-300) || 'no output')
      return { ok: false, status: 422, message: 'Müzik dosyası okunamadı (MP3 / M4A / WAV olmalı)' }
    }
    const buf = await fs.readFile(out)
    if (buf.byteLength < 4_000) return { ok: false, status: 422, message: 'Müzik çok kısa ya da boş' }
    // süre: AAC çıktısını yeniden okumadan bayt hızından (160 kbit/s)
    const durationMs = Math.round((buf.byteLength * 8) / 160)
    const storagePath = `music-library/${id}.m4a`
    const file = getAdminStorage().bucket(BUCKET).file(storagePath)
    await file.save(buf, { resumable: false, metadata: { contentType: 'audio/mp4', cacheControl: 'public, max-age=31536000' } })
    await file.makePublic().catch(() => undefined)
    const track: LibraryTrack = {
      id,
      name: patch.name ?? 'Müzik',
      url: publicUrl(storagePath),
      storagePath,
      durationMs,
      startMs,
      volume: patch.volume ?? 1,
      categories: patch.categories?.length ? patch.categories : ['tum'],
      // Ses efekti haberlerin arkasında müzik gibi çalmasın.
      active: origin?.kind !== 'efekt',
      ...(origin ? { origin } : {}),
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    }
    await col().doc(id).set(track)
    cache = null
    await writeSocialAudit({ actorId: uid, action: 'reels.music.save', entityType: 'reelMusic', entityId: id, after: { name: track.name, categories: track.categories, volume: track.volume, seconds: Math.round(durationMs / 1000) } })
    return { ok: true, track }
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}

export async function updateTrack(uid: string, id: string, raw: unknown, now = Date.now()): Promise<LibraryTrack | null> {
  if (!isTrackId(id)) return null
  const ref = col().doc(id)
  const s = await ref.get()
  if (!s.exists) return null
  const before = s.data() as LibraryTrack
  const patch = parseTrackPatch(raw)
  const next: LibraryTrack = { ...before, ...patch, updatedAt: now }
  // Varsayılan tek olur: bu müzik varsayılan yapılınca öncekinin işareti kalkar; varsayılan müzik kullanımda olmalı
  if (patch.isDefault === true) {
    next.active = true
    const others = await col().where('isDefault', '==', true).get()
    for (const d of others.docs) if (d.id !== id) await d.ref.set({ isDefault: false, updatedAt: now }, { merge: true })
  }
  if (patch.active === false) next.isDefault = false
  await ref.set(next)
  cache = null
  await writeSocialAudit({ actorId: uid, action: 'reels.music.save', entityType: 'reelMusic', entityId: id, before: { name: before.name, categories: before.categories, volume: before.volume, active: before.active, isDefault: !!before.isDefault }, after: { name: next.name, categories: next.categories, volume: next.volume, active: next.active, isDefault: !!next.isDefault } })
  return next
}

export async function removeTrack(uid: string, id: string): Promise<boolean> {
  if (!isTrackId(id)) return false
  const ref = col().doc(id)
  const s = await ref.get()
  if (!s.exists) return false
  const t = s.data() as LibraryTrack
  await ref.delete()
  await getAdminStorage().bucket(BUCKET).file(t.storagePath).delete().catch(() => undefined)
  cache = null
  await writeSocialAudit({ actorId: uid, action: 'reels.music.remove', entityType: 'reelMusic', entityId: id, before: { name: t.name, categories: t.categories } })
  return true
}

/** Videoda çalacak depo müziği: yerel dosya yolu + ses düzeyi. Depo boşsa null (stok altyapı). */
export async function libraryMusicFor(look: CategoryLookId, seed: string, trackId?: string | null): Promise<{ file: string; volume: number; track: LibraryTrack } | null> {
  const tracks = await listTracks().catch(() => [] as LibraryTrack[])
  const t = trackId ? tracks.find((x) => x.id === trackId && x.url) ?? null : pickTrack(tracks, look, seed)
  if (!t) return null
  const fs = (await import('node:fs')).promises
  const os = await import('node:os')
  const path = await import('node:path')
  const file = path.join(os.tmpdir(), `nahaber-music-${t.id}-${t.updatedAt}.m4a`)
  try {
    await fs.access(file)
  } catch {
    const r = await fetch(t.url, { signal: AbortSignal.timeout(30_000) })
    if (!r.ok) return null
    // yarım dosyayı başka bir iş okumasın: önce geçici ada yaz, sonra tek adımda yeniden adlandır
    const tmp = `${file}.${process.pid}.${Date.now()}.part`
    await fs.writeFile(tmp, Buffer.from(await r.arrayBuffer()))
    await fs.rename(tmp, file)
  }
  // ses düzeyi en çok 0.9 (depoda parça 1,6'ya kadar ayarlanabiliyor; seslendirmeyi bastırıyordu)
  return { file, volume: Math.min(0.9, Math.round(0.9 * t.volume * 100) / 100), track: t }
}

export { candidatesFor, type MusicCategoryId }
