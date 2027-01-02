/**
 * Hazır MP4'ün görüntü ve ses biçimi, dosyanın başındaki kayıttan (moov) okunur; video indirilmez.
 * Okunamazsa null döner: ekranda «okunamadı» yazar, tahmin yürütülmez.
 */
export type Mp4Facts = { video: string | null; audio: string | null; bytes: number | null }
const VIDEO = [['avc1', 'H.264'], ['avc3', 'H.264'], ['hvc1', 'H.265'], ['hev1', 'H.265'], ['av01', 'AV1'], ['vp09', 'VP9']] as const
const AUDIO = [['mp4a', 'AAC'], ['Opus', 'Opus'], ['ac-3', 'AC-3']] as const

export function mp4FactsFrom(head: Uint8Array): Omit<Mp4Facts, 'bytes'> | null {
  let s = ''
  for (let i = 0; i < head.length; i += 8192) s += String.fromCharCode(...head.subarray(i, i + 8192))
  const moov = s.indexOf('moov')
  // örnek tanımları (stsd) moov'un içindedir; kaydın sonu gelmeden okunan eksik «ses yok» sayılmaz
  if (s.slice(4, 8) !== 'ftyp' || moov < 4) return null
  const size = ((head[moov - 4]! << 24) | (head[moov - 3]! << 16) | (head[moov - 2]! << 8) | head[moov - 1]!) >>> 0
  const box = s.slice(moov, moov - 4 + size)
  const whole = moov - 4 + size <= head.length
  const find = (list: ReadonlyArray<readonly [string, string]>) => list.find(([k]) => box.includes(k))?.[1] ?? null
  const video = find(VIDEO)
  const audio = find(AUDIO)
  return whole || (video && audio) ? { video, audio } : null
}

export async function readMp4Facts(url: string, signal?: AbortSignal): Promise<Mp4Facts | null> {
  try {
    const r = await fetch(url, { headers: { Range: 'bytes=0-524287' }, signal })
    // aralık desteklenmiyorsa bütün videoyu indirmeyiz
    if (r.status !== 206) {
      await r.body?.cancel()
      return null
    }
    const total = Number(/\/(\d+)$/.exec(r.headers.get('content-range') ?? '')?.[1])
    const facts = mp4FactsFrom(new Uint8Array(await r.arrayBuffer()))
    return facts ? { ...facts, bytes: Number.isFinite(total) && total > 0 ? total : null } : null
  } catch {
    return null
  }
}
