import 'server-only'

/**
 * Uzaktaki medyayı ffmpeg'e YEREL dosya olarak verir.
 *
 * Sunucudaki statik ffmpeg (7.0.2, linux) https adresi okurken çöküyor (SIGSEGV, çıkış 139);
 * bu yüzden ffmpeg'e hiçbir zaman adres verilmez: dosya Node ile geçici klasöre indirilir
 * (boyut ve süre sınırlı), iş bitince silinir. Adres (imza içerebilir) loga yazılmaz.
 */
import { spawn } from 'node:child_process'
import { createWriteStream, promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as WebStream } from 'node:stream/web'
import { probeSize } from '@/lib/adStudio/adModel'

/** Yükleme sınırıyla aynı (storage.rules). */
export const LOCAL_MEDIA_MAX_BYTES = 200 * 1024 * 1024
export const LOCAL_MEDIA_TIMEOUT_MS = 90_000

export interface LocalMediaOptions {
  maxBytes?: number
  timeoutMs?: number
}

async function downloadTo(url: string, out: string, o: LocalMediaOptions): Promise<void> {
  const max = o.maxBytes ?? LOCAL_MEDIA_MAX_BYTES
  if (!/^https?:\/\//i.test(url)) throw new Error('Medya adresi geçersiz')
  const signal = AbortSignal.timeout(o.timeoutMs ?? LOCAL_MEDIA_TIMEOUT_MS)
  const res = await fetch(url, { signal, redirect: 'follow' })
  if (!res.ok || !res.body) throw new Error(`Medya indirilemedi (HTTP ${res.status})`)
  if (Number(res.headers.get('content-length') ?? 0) > max) {
    await res.body.cancel().catch(() => undefined)
    throw new Error('Medya dosyası çok büyük')
  }
  let size = 0
  const limit = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      size += chunk.byteLength
      if (size > max) cb(new Error('Medya dosyası çok büyük'))
      else cb(null, chunk)
    },
  })
  await pipeline(Readable.fromWeb(res.body as unknown as WebStream), limit, createWriteStream(out), { signal })
  if (!size) throw new Error('Medya dosyası boş')
}

/** Adresi indirir, `use` bitene kadar yerel dosyayı tutar, sonra siler. */
export async function withLocalMedia<T>(url: string, use: (file: string) => Promise<T>, o: LocalMediaOptions = {}): Promise<T> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lmedia-'))
  try {
    const file = path.join(dir, 'source')
    await downloadTo(url, file, o)
    return await use(file)
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}

export interface MediaInfo {
  durationMs: number
  hasAudio: boolean
  width?: number
  height?: number
}

/** ffmpeg -i çıktısı → süre, ses, boyut; süre yoksa null. */
export function parseMediaInfo(banner: string): MediaInfo | null {
  const m = banner.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/)
  if (!m) return null
  return {
    durationMs: Math.round((Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 1000),
    hasAudio: /Stream #\d+:\d+[^\n]*: Audio:/.test(banner),
    ...probeSize(banner),
  }
}

async function ffmpegBin(): Promise<string | null> {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH
  const mod = (await import('ffmpeg-static')) as unknown as { default?: string | null } | string
  return typeof mod === 'string' ? mod : (mod.default ?? null)
}

function banner(bin: string, file: string): Promise<string> {
  return new Promise((resolve) => {
    const p = spawn(bin, ['-hide_banner', '-i', file], { shell: false, stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    const timer = setTimeout(() => p.kill('SIGKILL'), 20_000)
    p.stderr.on('data', (d: Buffer) => {
      if (err.length < 20_000) err += d.toString()
    })
    p.on('close', () => (clearTimeout(timer), resolve(err)))
    p.on('error', () => (clearTimeout(timer), resolve('')))
  })
}

/** Uzaktaki video / sesin süresi, sesi ve boyutu; okunamazsa null. */
export async function probeRemoteMedia(url: string): Promise<MediaInfo | null> {
  try {
    const bin = await ffmpegBin()
    if (!bin) return null
    return await withLocalMedia(url, async (file) => parseMediaInfo(await banner(bin, file)))
  } catch (err) {
    console.warn('[local-media] medya okunamadı:', (err instanceof Error ? err.message : 'bilinmeyen hata').replace(/https?:\/\/\S+/g, '<url>'))
    return null
  }
}
