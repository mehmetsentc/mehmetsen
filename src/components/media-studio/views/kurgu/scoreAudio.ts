/** Müzik motorunun tarayıcı önizlemesi: tarif burada, kullanıcının bilgisayarında sese dönüşür (ağ isteği ve ücret yok). */
import { useEffect, useRef, useState } from 'react'
import { audioLenMs, type AudioItem } from '@/lib/edit/editProject'
import { scoreBlocks, scoreSamples, wavHeader, type Score } from '@/lib/edit/score'

const RATE = 22_050
/** Kısa süre değişikliğinde yeniden üretilmesin. */
const STEP_MS = 5_000

async function makeWav(s: Score, ms: number, off: () => boolean): Promise<string | null> {
  const parts: BlobPart[] = [wavHeader(scoreSamples(ms, RATE), RATE) as BlobPart]
  for (const b of scoreBlocks(s, ms, RATE)) {
    parts.push(b as BlobPart)
    // ekran donmasın
    await new Promise((r) => setTimeout(r))
    if (off()) return null
  }
  return URL.createObjectURL(new Blob(parts, { type: 'audio/wav' }))
}

/** Bestelenmiş müziklerin çalınabilir adresleri; hazır olana kadar listede yoktur. */
export function useScoreUrls(audio: AudioItem[], endMs: number): Map<string, string> {
  const [urls, setUrls] = useState<Map<string, string>>(new Map())
  const made = useRef(new Map<string, { key: string; url: string }>())
  const want = audio.filter((a) => a.score).map((a) => {
    const ms = Math.ceil(((a.inMs ?? 0) + (audioLenMs(a, null) ?? Math.max(1000, endMs - a.startMs)) * (a.speed ?? 1)) / STEP_MS) * STEP_MS
    return { id: a.id, score: a.score!, ms, key: JSON.stringify([a.score, ms]) }
  })
  const key = JSON.stringify(want.map((x) => [x.id, x.key]))
  useEffect(() => {
    let stop = false
    const show = () => setUrls(new Map([...made.current].map(([id, x]) => [id, x.url])))
    for (const [id, x] of made.current) if (!want.some((w) => w.id === id)) (URL.revokeObjectURL(x.url), made.current.delete(id))
    show()
    const timer = setTimeout(() => void (async () => {
      for (const w of want) {
        if (made.current.get(w.id)?.key === w.key) continue
        const same = [...made.current.values()].find((x) => x.key === w.key)
        const url = same ? same.url : await makeWav(w.score, w.ms, () => stop)
        if (stop || !url) return
        made.current.set(w.id, { key: w.key, url })
        show()
      }
    })(), 300)
    return () => {
      stop = true
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  useEffect(() => {
    const m = made.current
    return () => {
      m.forEach((x) => URL.revokeObjectURL(x.url))
      m.clear()
    }
  }, [])
  return urls
}

let sample: HTMLAudioElement | null = null
/** Kısa dinleme; yenisi başlayınca öncekini susturur. */
export function listen(url: string): void {
  sample?.pause()
  sample = new Audio(url)
  void sample.play().catch(() => undefined)
}
