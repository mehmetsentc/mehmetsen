import 'server-only'

/**
 * HAREKETLENDİR (ücretli, isteğe bağlı) — sahnenin fotoğrafı / çizimi kısa bir videoya döner:
 * konuşan karakter varsa dudakları seslendirmeyle eş zamanlı oynar (Pruna P-Video, ses koşullu),
 * anlatıcı sahnesinde yalnız doğal hareket + yavaş kamera. Cloudflare Workers AI üzerinden,
 * saniye başı ücretli (720p ~0,02 $/sn, taslak ~0,005 $/sn); aylık bütçe STORY_VIDEO_BUDGET_USD.
 * Kredi Cloudflare Unified Billing'den düşer (hesapta kredi yüklü olmalı).
 */
import { FieldValue } from 'firebase-admin/firestore'
import { getAdminFirestore, getAdminStorage } from '@/lib/firebase/admin'
import { wavSeconds } from '@/lib/reels/audio'
import { animImageRef, animKeyFor, type SceneAnim, type StoryProject } from './storyProject'
import { applyBlurBoxes, previewJpeg } from './storyOverlay'
import { assetImageBytes, sceneVoiceWav } from './storyRender'
import { getStory, setSceneAnim, storyBucket } from './storyStore'

const USAGE = 'storyUsage'
const MAX_SEC = 20
const month = () => new Date().toISOString().slice(0, 7)

export function animReady(): boolean {
  return !!(process.env.CLOUDFLARE_ACCOUNT_ID?.trim() && process.env.CLOUDFLARE_AI_TOKEN?.trim())
}
export function animUsdPerSec(draft: boolean): number {
  const v = Number(draft ? process.env.STORY_ANIM_DRAFT_USD_PER_SEC : process.env.STORY_ANIM_USD_PER_SEC)
  return Number.isFinite(v) && v > 0 ? v : draft ? 0.005 : 0.02
}
export function animBudgetUsd(): number {
  const v = Number(process.env.STORY_VIDEO_BUDGET_USD)
  return Number.isFinite(v) && v >= 0 ? v : 5
}
export async function storyAnimUsage(): Promise<{ usd: number; seconds: number; budget: number; perSec: number; draftPerSec: number; ready: boolean }> {
  const d = (await getAdminFirestore().collection(USAGE).doc(month()).get()).data() ?? {}
  return { usd: Number(d.animUsd ?? 0), seconds: Number(d.animSec ?? 0), budget: animBudgetUsd(), perSec: animUsdPerSec(false), draftPerSec: animUsdPerSec(true), ready: animReady() }
}

export class AnimBudgetError extends Error {
  constructor(used: number, budget: number) {
    super(`Hareketlendirme aylık bütçesi doldu (${used.toFixed(2)} / ${budget.toFixed(2)} $). Yönetici STORY_VIDEO_BUDGET_USD değerini artırabilir.`)
    this.name = 'AnimBudgetError'
  }
}

async function reserve(usd: number, sec: number): Promise<void> {
  const ref = getAdminFirestore().collection(USAGE).doc(month())
  const budget = animBudgetUsd()
  await getAdminFirestore().runTransaction(async (tx) => {
    const used = Number((await tx.get(ref)).data()?.animUsd ?? 0)
    if (used + usd > budget + 1e-9) throw new AnimBudgetError(used, budget)
    tx.set(ref, { animUsd: FieldValue.increment(usd), animSec: FieldValue.increment(sec), updatedAt: Date.now() }, { merge: true })
  })
}
async function refund(usd: number, sec: number): Promise<void> {
  await getAdminFirestore().collection(USAGE).doc(month()).set({ animUsd: FieldValue.increment(-usd), animSec: FieldValue.increment(-sec) }, { merge: true }).catch(() => undefined)
}

type CfResp = { state?: string; result?: { video?: string }; success?: boolean; errors?: Array<{ message?: string; code?: number }>; error?: string }

/** Cloudflare Workers AI (üçüncü taraf model) — tek çağrı, sonuç hazır olunca döner. */
async function runPVideo(input: Record<string, unknown>): Promise<string> {
  const acc = process.env.CLOUDFLARE_ACCOUNT_ID?.trim()
  const token = process.env.CLOUDFLARE_AI_TOKEN?.trim()
  if (!acc || !token) throw new Error('Hareketlendirme kapalı: CLOUDFLARE_ACCOUNT_ID ve CLOUDFLARE_AI_TOKEN tanımlı değil')
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(acc)}/ai/run`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'pruna/p-video', input }),
    signal: AbortSignal.timeout(280_000),
  })
  const j = (await res.json().catch(() => null)) as CfResp | null
  const video = j?.result?.video
  if (res.ok && video && /^https:\/\//.test(video)) return video
  const msg = j?.errors?.[0]?.message ?? j?.error ?? (j?.state ? `durum: ${j.state}` : `HTTP ${res.status}`)
  if (res.status === 402 || /credit|billing|balance|payment|insufficient/i.test(msg)) throw new Error('Cloudflare kredisi yok: Cloudflare panelinde Workers AI / AI Gateway → Unified Billing kredisi yükleyin')
  if (res.status === 401 || res.status === 403) throw new Error('Cloudflare anahtarı bu modeli çalıştırmaya yetkili değil (Workers AI izni gerekli)')
  if (res.status === 429) throw new Error('Cloudflare istek sınırı: biraz sonra tekrar deneyin')
  throw new Error(`Hareketlendirme hatası: ${String(msg).slice(0, 160)}`)
}

const dataUri = (mime: string, b: Buffer) => `data:${mime};base64,${b.toString('base64')}`

/** Tahmini maliyet (UI): sahne sesi bilinmediğinde metinden ~14,5 harf/sn. */
export function estimateAnimUsd(text: string, draft: boolean): number {
  const sec = Math.min(MAX_SEC, Math.max(1, Math.ceil([...text].length / 14.5)))
  return Math.round(sec * animUsdPerSec(draft) * 1000) / 1000
}

export async function animateScene(projectId: string, sceneId: string, draft: boolean): Promise<{ anim: SceneAnim; saved: boolean }> {
  const p: StoryProject | null = await getStory(projectId)
  if (!p) throw new Error('Proje bulunamadı')
  const s = p.scenes.find((x) => x.id === sceneId)
  if (!s) throw new Error('Sahne bulunamadı')
  if (s.graphic) throw new Error('Grafik sahnesi hareketlendirilmez (zaten hareketli)')
  const ref = animImageRef(p, s)
  if (!ref) throw new Error('Önce sahnenin fotoğrafı ya da çizimi hazır olmalı')
  const key = animKeyFor(p, s, ref)
  const bucket = getAdminStorage().bucket(storyBucket())
  // görsel (yüz gizleme uygulanmış), küçültülmüş
  let img: Buffer
  if (s.visual.kind === 'ai') [img] = await bucket.file(s.visual.imagePath!).download()
  else {
    const assetId = (s.visual as { assetId: string }).assetId
    img = await assetImageBytes(p.assets.find((a) => a.id === assetId)!)
  }
  if (s.blur?.length) img = await applyBlurBoxes(img, s.blur, s.blurMode ?? 'piksel')
  const jpeg = await previewJpeg(img, 1280)
  const talking = !!s.speaker
  const wav = await sceneVoiceWav(p, s)
  const voiceSec = wavSeconds(wav)
  if (voiceSec > MAX_SEC) throw new Error(`Sahne sesi ${Math.round(voiceSec)} sn; hareketlendirme en fazla ${MAX_SEC} sn (cümleyi bölün)`)
  const sec = Math.min(MAX_SEC, Math.max(1, Math.ceil(voiceSec + 0.2)))
  const usd = Math.round(sec * animUsdPerSec(draft) * 1000) / 1000
  await reserve(usd, sec)
  let url: string
  try {
    url = await runPVideo({
      prompt: talking
        ? 'The character in the image speaks to the camera: natural lip movements in sync with the speech, small head and hand gestures, blinking; gentle slow camera push-in. Keep the exact same characters, art style, colours and background. No text, no new people.'
        : 'Subtle natural motion in the scene (people breathing and moving slightly, light, water, smoke, leaves); gentle slow camera push-in. Keep the exact same look, art style and composition. Nobody talks. No text, no new objects or people.',
      image: dataUri('image/jpeg', jpeg),
      ...(talking ? { audio: dataUri('audio/wav', wav) } : {}),
      duration: sec,
      resolution: '720p',
      fps: 24,
      aspect_ratio: p.format === 'horizontal' ? '16:9' : '9:16',
      draft,
      save_audio: false,
      prompt_upsampling: false,
      disable_safety_filter: false,
    })
  } catch (err) {
    await refund(usd, sec)
    throw err
  }
  // klip kendi depomuza alınır (sağlayıcı adresi geçicidir)
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) })
  if (!res.ok) throw new Error(`Üretilen video indirilemedi (HTTP ${res.status})`)
  const buf = Buffer.from(await res.arrayBuffer())
  if (!buf.byteLength || buf.byteLength > 200 * 1024 * 1024) throw new Error('Üretilen video okunamadı')
  const name = `story/${p.id}/anim/${s.id}-${key}${draft ? '-d' : ''}.mp4`
  await bucket.file(name).save(buf, { resumable: false, metadata: { contentType: 'video/mp4', cacheControl: 'public, max-age=31536000' } })
  await bucket.file(name).makePublic()
  const anim: SceneAnim = { key, path: name, url: `https://storage.googleapis.com/${storyBucket()}/${name}`, seconds: sec, usd, error: null, at: Date.now(), draft }
  const saved = await setSceneAnim(p.id, s.id, anim)
  return { anim, saved }
}
