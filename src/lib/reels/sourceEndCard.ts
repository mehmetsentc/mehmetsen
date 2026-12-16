/**
 * KAYNAK TANITIMI (16 Ara 2026): haber siteleri videolarının sonuna kendi logo / tanıtım kartını ekler
 * (ör. SonDakika.com ~8 sn). Kart bulunur ve video kartın başladığı yerde kesilir; böylece hiçbir
 * şablonda, hiçbir sahnede görünmez.
 *
 * Yöntem (ücretsiz, yerel): videonun son saniyelerine bakılır. Tanıtım kartı donuk bir logo görüntüsüyle
 * biter; elle çekilmiş haber görüntüsü hiç tam donmaz. Video donuk bitiyorsa, donmadan önceki son sahne
 * kesmesi kartın başlangıcıdır. Kart bulunamazsa uzun videonun son 3 saniyesi yine atılır.
 *
 * Yalnız KAYNAKTAN ALINAN videolar içindir; editörün cihazından yüklediği video zaten düzenlenmiştir,
 * ona ve editörün kendi kestiği aralığa dokunulmaz.
 */
import { promises as fs } from 'node:fs'
import { spawn } from 'node:child_process'

/** Kart en çok bu kadar uzun olabilir. */
const MAX_CARD_SEC = 15
/** Sonda en az bu kadar donuk görüntü olmalı. */
const MIN_FREEZE_SEC = 1.2
/** Kart kesilince en az bu kadar haber görüntüsü kalmalı. */
const MIN_KEEP_SEC = 5

/** Kart bulunamayan kaynak videosunda sondan atılan süre ve bunun için gereken en kısa video. */
const BLIND_CUT_SEC = 3
const BLIND_CUT_MIN_DURATION = 15

/** Video kaynaktan mı alındı (başka sitedeki adres ya da «videoyu çek» kopyası)? Cihazdan yüklenen: false. */
export function isSourceVideo(v: { url: string; origin?: 'nahaber' | 'external' | null }): boolean {
  return v.origin === 'external' || /_scraped\.[a-z0-9]+(\?|$)/i.test(v.url)
}

/** Kaynak videosunun bitirileceği saniye; kısa ve kartsız videoda null (olduğu gibi kalır). */
export function sourceEndAt(card: number | null, duration: number): number | null {
  if (card != null) return card - 0.25
  return duration >= BLIND_CUT_MIN_DURATION ? duration - BLIND_CUT_SEC : null
}

export type TailSignals = { duration: number; cuts: number[]; freezeStart: number | null; blackStart: number | null }

/** Saf karar: tanıtım kartının (ya da siyah kapanışın) başladığı saniye; yoksa null. */
export function endCardStart(s: TailSignals): number | null {
  if (s.freezeStart == null || s.duration - s.freezeStart < MIN_FREEZE_SEC) return null
  const freeze = s.freezeStart
  // görüntü siyaha kapanıyor: kart değil, yalnız siyah bölüm atılır
  const black = s.blackStart != null && s.blackStart <= freeze + 1
  const start = black
    ? s.blackStart!
    : [...s.cuts].sort((a, b) => b - a).find((c) => c <= freeze + 0.1 && s.duration - c <= MAX_CARD_SEC)
  if (start == null || start < MIN_KEEP_SEC || start < s.duration / 2) return null
  return start
}

/** ffmpeg günlüğü → işaretler. `base`: incelenen bölümün videodaki başlangıcı. */
export function parseTailLog(log: string, base: number, duration: number): TailSignals {
  const cuts: number[] = []
  let freezeStart: number | null = null
  let blackStart: number | null = null
  for (const line of log.split('\n')) {
    const num = (re: RegExp) => {
      const m = line.match(re)
      return m ? base + Number(m[1]) : null
    }
    const cut = /showinfo/.test(line) ? num(/pts_time:\s*([\d.]+)/) : null
    if (cut != null && cut > base + 0.1) cuts.push(cut)
    freezeStart = num(/freeze_start:\s*([\d.]+)/) ?? freezeStart
    const fe = num(/freeze_end:\s*([\d.]+)/)
    if (fe != null && fe < duration - 0.3) freezeStart = null // görüntü yeniden hareketlendi
    const bs = num(/black_start:\s*([\d.]+)/)
    const be = num(/black_end:\s*([\d.]+)/)
    if (bs != null && (be == null || be >= duration - 0.3)) blackStart = bs
  }
  return { duration, cuts, freezeStart, blackStart }
}

function run(ffmpeg: string, args: string[], timeoutMs: number): Promise<{ code: number | null; err: string }> {
  return new Promise((resolve) => {
    const p = spawn(ffmpeg, args, { stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    const timer = setTimeout(() => p.kill('SIGKILL'), timeoutMs)
    p.stderr!.on('data', (d) => { err += String(d) })
    p.on('close', (code) => { clearTimeout(timer); resolve({ code, err }) })
    p.on('error', () => { clearTimeout(timer); resolve({ code: -1, err }) })
  })
}

/** Videonun sonundaki kaynak tanıtımının başlangıcı (sn); yoksa ya da okunamazsa null. */
export async function findEndCard(ffmpeg: string, file: string, duration: number): Promise<number | null> {
  if (duration < MIN_KEEP_SEC + 2) return null
  const base = Math.max(0, duration - MAX_CARD_SEC - 1)
  const { code, err } = await run(ffmpeg, [
    '-hide_banner', '-nostats', '-ss', base.toFixed(2), '-i', file, '-an',
    '-vf', "scale=320:-2,freezedetect=n=0.003:d=1,blackdetect=d=0.5:pix_th=0.1,select='gt(scene,0.3)',showinfo", '-f', 'null', '-',
  ], 40_000)
  return code === 0 ? endCardStart(parseTailLog(err, base, duration)) : null
}

/** Kaynak videosunun sonu atılmış kopyasını (yeniden kodlamadan) `out` yoluna yazar; gerek yoksa false. */
export async function cutSourceEnd(ffmpeg: string, file: string, duration: number, out: string): Promise<boolean> {
  const card = await findEndCard(ffmpeg, file, duration)
  const end = sourceEndAt(card, duration)
  if (end == null) return false
  const { code } = await run(ffmpeg, [
    '-v', 'error', '-y', '-i', file, '-t', end.toFixed(2), '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy', '-movflags', '+faststart', out,
  ], 60_000)
  const ok = code === 0 && (await fs.stat(out).then((s) => s.size > 1000, () => false))
  if (!ok) await fs.rm(out, { force: true }).catch(() => undefined)
  else console.info(`[reels] kaynak videosunun sonu atıldı: ${end.toFixed(1)} / ${duration.toFixed(1)} sn${card != null ? ' (tanıtım kartı)' : ''}`)
  return ok
}
