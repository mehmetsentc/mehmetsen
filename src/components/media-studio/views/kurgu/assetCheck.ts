/** Dosya denetimi: medya bu tarayıcıda gerçekten açılıyor mu? Çizelgede durması dosyanın sağlam olduğunu göstermez. */
import type { EditAsset } from '@/lib/edit/editProject'

const WAIT_MS = 15_000
const opens = (a: EditAsset): Promise<boolean> =>
  new Promise((done) => {
    const el = a.kind === 'video' ? document.createElement('video') : new Image()
    const end = (ok: boolean) => {
      clearTimeout(timer)
      el.onerror = null
      if (el instanceof HTMLVideoElement) (el.onloadedmetadata = null, el.removeAttribute('src'), el.load())
      else el.onload = null
      done(ok)
    }
    const timer = setTimeout(() => end(false), WAIT_MS)
    el.onerror = () => end(false)
    if (el instanceof HTMLVideoElement) {
      el.preload = 'metadata'
      el.muted = true
      el.onloadedmetadata = () => end(el.videoWidth > 0)
    } else el.onload = () => end(el.naturalWidth > 0)
    el.src = a.url
  })
/** Aynı anda en çok dört dosya açılır; açılmayanlar döner. */
export async function brokenAssets(list: EditAsset[], onStep: (n: number) => void, stopped: () => boolean): Promise<EditAsset[]> {
  const queue = [...list]
  const bad: EditAsset[] = []
  let n = 0
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let a = queue.shift(); a && !stopped(); a = queue.shift()) {
      if (!(await opens(a))) bad.push(a)
      onStep(++n)
    }
  }))
  return bad
}
