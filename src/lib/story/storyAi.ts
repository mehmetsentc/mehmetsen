import 'server-only'

/**
 * STORY-1 — AI steps of «Konu → Video» (Gemini, the key NaHaber already uses):
 *   describeImage / describeVideo — one Turkish sentence of what an upload shows,
 *                                    used to match it to a sentence (fast model, vision)
 *   planStory                     — scenes, highlights, labels, visual choice (fast model, JSON)
 *   generateIllustration          — a 9:16 / 16:9 illustration for a scene with no fitting upload
 *                                    (image model, paid: monthly USD budget in Firestore)
 */
import { finalRead } from '@/lib/ai/editorial/finalRead'
import { FieldValue } from 'firebase-admin/firestore'
import { geminiFastChat } from '@/lib/ai/providers/geminiChat'
import { getGeminiApiKey, getGeminiFastModel } from '@/lib/ai/router/policy'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { freeImageReady, generateFreeImage, imageProvider } from '@/lib/characters/freeImage'
import {
  illustrationPrompt,
  longScenes,
  longSections,
  parseLongScript,
  parsePlan,
  parseVisuals,
  planSystemPrompt,
  planUserPrompt,
  scriptSystemPrompt,
  SECTION_CHARS,
  visualsSystemPrompt,
  visualsUserPrompt,
  type PlanResult,
  type StoryFormat,
  type StoryProject,
  type StoryStyle,
  cleanSourceText,
} from './storyProject'

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models'
const USAGE = 'storyUsage'

export function storyAiReady(): { text: boolean; images: boolean } {
  const key = Boolean(getGeminiApiKey())
  const off = (process.env.STORY_AI ?? 'on').toLowerCase() === 'off'
  return { text: key && !off, images: (key || freeImageReady()) && !off && (process.env.STORY_IMAGES ?? 'on').toLowerCase() !== 'off' }
}

// ── vision ───────────────────────────────────────────────────────────────────

const DESCRIBE_PROMPT =
  'Bu görüntüyü kısa bir haber videosunda hangi cümleye koyacağımızı seçmek için tarif et. ' +
  'Türkçe, tek cümle, en fazla 30 kelime: ne görünüyor (yer, nesne, olay, insanlar — kimlik tahmini yapma), çekim türü (geniş / yakın, gece / gündüz). ' +
  'Görüntüde okunabilir bir yazı veya tabela varsa onu da yaz.'

async function visionCall(jpeg: Buffer, extra = ''): Promise<string> {
  const key = getGeminiApiKey()
  if (!key) throw new Error('Gemini anahtarı yok')
  const model = getGeminiFastModel() || 'gemini-2.5-flash'
  const res = await fetch(`${GEMINI_BASE}/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: DESCRIBE_PROMPT + extra }, { inlineData: { mimeType: 'image/jpeg', data: jpeg.toString('base64') } }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 400 },
    }),
    signal: AbortSignal.timeout(30_000),
  })
  const j = (await res.json().catch(() => null)) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } } | null
  if (!res.ok || !j) throw new Error(`Gemini görüntü okuma hatası (${res.status}${j?.error?.message ? `: ${j.error.message.slice(0, 120)}` : ''})`)
  const text = (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join(' ').replace(/\s+/g, ' ').trim()
  if (!text) throw new Error('Gemini görüntüyü tarif etmedi')
  return text.slice(0, 400)
}

export async function describeImage(bytes: Buffer): Promise<string> {
  const { previewJpeg } = await import('./storyOverlay')
  return visionCall(await previewJpeg(bytes))
}

/** Four frames of the video in a 2×2 grid, described as one shot sequence. */
export async function describeVideo(frames: Buffer[]): Promise<string> {
  const { createCanvas, loadImage } = await import('@napi-rs/canvas')
  const imgs = await Promise.all(frames.map((f) => loadImage(f)))
  const cw = 384
  const ch = Math.round((cw * (imgs[0]?.height ?? 9)) / (imgs[0]?.width ?? 16))
  const canvas = createCanvas(cw * 2, ch * 2)
  const ctx = canvas.getContext('2d')
  imgs.slice(0, 4).forEach((im, i) => ctx.drawImage(im, (i % 2) * cw, Math.floor(i / 2) * ch, cw, ch))
  return visionCall(await canvas.encode('jpeg', 80), ' Bu dört kare aynı videodan sırayla alındı; videonun bütününü tarif et.')
}

// ── plan ─────────────────────────────────────────────────────────────────────

/** Haberden hazırlanan ya da «Haber» türündeki video: spiker kuralları geçerli. */
const isNewsStory = (p: Pick<StoryProject, 'newsId' | 'style'>): boolean => !!p.newsId || p.style === 'haber'

const storyRead = async (system: string, user: string): Promise<Record<string, unknown>> => {
  const r = await geminiFastChat({ messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.1, maxTokens: 2500, timeoutMs: 30_000, jsonMode: true, telemetry: { agentName: 'story_planner', operation: 'final_read' } })
  return JSON.parse(r.text.match(/\{[\s\S]*\}/)?.[0] ?? r.text) as Record<string, unknown>
}

export async function planStory(p: StoryProject, newId: () => string): Promise<PlanResult & { note: string | null }> {
  // site artıkları («Tıkla ve ekle», «17 yorum», «Play Video») sahnelere girmesin
  p = { ...p, topic: cleanSourceText(p.topic ?? ''), title: cleanSourceText(p.title ?? ''), script: cleanSourceText(p.script ?? '') }
  if ((p.targetMin ?? 1) > 1 && !p.characterIds?.length) return planLongStory(p, newId)
  // KARAKTER STÜDYOSU: oynayan karakterler senaryo yazarına verilir; konuşanlar sahnelere bağlanır
  const cast = p.characterIds?.length ? (await import('@/lib/characters/characterStore').then((m) => m.getCharacters(p.characterIds!))).filter((c) => c.status === 'onayli') : []
  const castText = cast.length ? (await import('@/lib/characters/characterModel')).charactersForPrompt(cast) : ''
  let raw: string | null = null
  let note: string | null = null
  if (storyAiReady().text) {
    try {
      const r = await geminiFastChat({
        messages: [
          { role: 'system', content: planSystemPrompt({ targetMin: 1, format: p.format, style: p.style, news: isNewsStory(p), gravity: p.gravity ?? null, characters: cast.length > 0 }) },
          { role: 'user', content: planUserPrompt(p, castText) },
        ],
        temperature: 0.5,
        maxTokens: 4000,
        timeoutMs: 45_000,
        jsonMode: true,
        telemetry: { agentName: 'story_planner', operation: 'story_plan' },
      })
      raw = r.text
    } catch (err) {
      note = `AI editör cevap vermedi: ${err instanceof Error ? err.message.slice(0, 120) : 'hata'}`
    }
  } else note = 'AI editör kapalı (STORY_AI / Gemini anahtarı)'
  const plan = parsePlan(raw, p, newId, cast.map((c) => ({ id: c.id, name: c.name })))
  // Haber videosu: AI'ın yazdığı sahne metinleri haberle karşılaştırılır; editörün yazdığı metne dokunulmaz
  if (plan.source === 'ai' && isNewsStory(p) && !p.script && !cast.length) {
    const read = await finalRead(Object.fromEntries(plan.scenes.map((s) => [s.id, s.text])), `${p.title}\n${p.topic}`, storyRead, { spoken: true })
    if (read.applied.length) for (const s of plan.scenes) s.text = read.fields[s.id] || s.text
  }
  // konuşan karakterin adı sahne etiketi olarak çıkar (etiket boşsa)
  for (const sc of plan.scenes) if (sc.speaker && !sc.label) sc.label = cast.find((c) => c.id === sc.speaker)?.name ?? null
  if (plan.source === 'fallback' && !note) note = 'AI cevabı okunamadı; metin cümlelere bölündü'
  return { ...plan, note }
}

/**
 * 3 / 5 / 10 minutes: (1) the script in a fixed number of sections — unless the editor wrote
 * one — then (2) split locally into scenes and (3) the AI picks visuals / shot notes for the
 * numbered scenes. A single «write N minutes and plan it» call came back ~1 minute long.
 */
async function planLongStory(p: StoryProject, newId: () => string): Promise<PlanResult & { note: string | null }> {
  const t = p.targetMin
  let note: string | null = null
  let script = p.script.trim()
  let title: string | null = null
  if (!script) {
    if (!storyAiReady().text) return { title: null, caption: null, scenes: [], source: 'fallback', note: 'AI editör kapalı: uzun video için anlatım metnini kendiniz yazın' }
    const ask = async (extra: string) =>
      geminiFastChat({
        messages: [
          { role: 'system', content: scriptSystemPrompt(t, p.style, { news: isNewsStory(p), gravity: p.gravity ?? null }) },
          { role: 'user', content: `Konu: ${p.topic || p.title}\nBaşlık: ${p.title || '-'}${extra}` },
        ],
        temperature: 0.6,
        maxTokens: 4000 + longSections(t) * 450,
        timeoutMs: 150_000,
        jsonMode: true,
        telemetry: { agentName: 'story_writer', operation: 'story_script' },
      }).then((r) => parseLongScript(r.text))
    try {
      let s = await ask('')
      // too short (fewer sections or thin ones): ask once more, saying what was missing
      const want = longSections(t) * SECTION_CHARS
      const have = s.sections.join(' ').length
      if (have < want * 0.75) {
        const again = await ask(`\n\nÖnceki denemede metin çok kısa kaldı (${have} karakter). Bu kez ${longSections(t)} bölümün HER BİRİ ${SECTION_CHARS - 40}–${SECTION_CHARS + 40} karakter olsun; toplam yaklaşık ${want} karakter.`).catch(() => null)
        if (again && again.sections.join(' ').length > have) s = again
      }
      script = s.sections.join(' ')
      if (isNewsStory(p)) script = (await finalRead({ script }, `${p.title}\n${p.topic}`, storyRead, { spoken: true })).fields.script
      title = s.title
      const sec = Math.round(script.length / 14.5)
      if (script.length < want * 0.6) note = `AI metni hedeften kısa yazdı (~${Math.floor(sec / 60)} dk ${sec % 60} sn); «AI ile planla» ile yeniden deneyin ya da metni «Proje» sekmesinde uzatın`
    } catch (err) {
      return { title: null, caption: null, scenes: [], source: 'fallback', note: `AI editör metni yazamadı: ${err instanceof Error ? err.message.slice(0, 120) : 'hata'}` }
    }
  }
  const texts = longScenes(script)
  let raw: string | null = null
  try {
    const r = await geminiFastChat({
      messages: [
        { role: 'system', content: visualsSystemPrompt({ format: p.format, style: p.style }) },
        { role: 'user', content: visualsUserPrompt(texts, p) },
      ],
      temperature: 0.4,
      maxTokens: 2000 + texts.length * 160,
      timeoutMs: 150_000,
      jsonMode: true,
      telemetry: { agentName: 'story_planner', operation: 'story_visuals' },
    })
    raw = r.text
  } catch (err) {
    note = note ?? `Görüntü seçimi yapılamadı (${err instanceof Error ? err.message.slice(0, 80) : 'hata'}); sahneler metin kartı`
  }
  const plan = parseVisuals(raw, texts, p, newId)
  return { ...plan, title: plan.title ?? title, ...(p.script.trim() ? {} : { script: script.slice(0, 12000) }), note }
}

// ── illustration (paid) ──────────────────────────────────────────────────────

export class StoryBudgetError extends Error {
  constructor(public readonly used: number, public readonly budget: number) {
    super(`Yapay zekâ çizim aylık bütçesi doldu (${used.toFixed(2)} / ${budget.toFixed(2)} $). Yönetici STORY_IMAGE_BUDGET_USD değerini artırabilir.`)
    this.name = 'StoryBudgetError'
  }
}

export function imagePriceUsd(provider: 'cloudflare' | 'gemini' = imageProvider()): number {
  if (provider === 'cloudflare') return 0
  const v = Number(process.env.STORY_IMAGE_USD)
  return Number.isFinite(v) && v > 0 ? v : 0.07
}
/** KARAKTERLİ ÇİZİM: karakterler sahnenin içinde (Gemini 2.5 Flash Image, referanslı) — görsel başı fiyat. */
export function characterImagePriceUsd(): number {
  const v = Number(process.env.STORY_CHAR_IMAGE_USD)
  return Number.isFinite(v) && v > 0 ? v : 0.039
}
export function imageBudgetUsd(): number {
  const v = Number(process.env.STORY_IMAGE_BUDGET_USD)
  return Number.isFinite(v) && v >= 0 ? v : 15
}
const month = () => new Date().toISOString().slice(0, 7)

export async function storyImageUsage(): Promise<{ month: string; usd: number; images: number; budget: number; price: number }> {
  const d = (await getAdminFirestore().collection(USAGE).doc(month()).get()).data() ?? {}
  return { month: month(), usd: Number(d.imageUsd ?? 0), images: Number(d.images ?? 0), budget: imageBudgetUsd(), price: imagePriceUsd() }
}

async function reserve(usd: number): Promise<void> {
  const ref = getAdminFirestore().collection(USAGE).doc(month())
  const budget = imageBudgetUsd()
  await getAdminFirestore().runTransaction(async (tx) => {
    const used = Number((await tx.get(ref)).data()?.imageUsd ?? 0)
    if (used + usd > budget + 1e-9) throw new StoryBudgetError(used, budget)
    tx.set(ref, { imageUsd: FieldValue.increment(usd), images: FieldValue.increment(1), updatedAt: Date.now() }, { merge: true })
  })
}
async function refund(usd: number): Promise<void> {
  await getAdminFirestore().collection(USAGE).doc(month()).set({ imageUsd: FieldValue.increment(-usd), images: FieldValue.increment(-1) }, { merge: true }).catch(() => undefined)
}

function imageModels(): string[] {
  const env = process.env.STORY_IMAGE_MODEL?.trim()
  return [...new Set([env, 'gemini-3.1-flash-lite-image', 'gemini-3.1-flash-image', 'gemini-2.5-flash-image'].filter(Boolean) as string[])]
}

type ImgResp = { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string }; inline_data?: { mime_type?: string; data?: string } }> }; finishReason?: string }>; promptFeedback?: { blockReason?: string }; error?: { message?: string; status?: string } }

/** One 9:16 illustration; returns image bytes. Charged against the monthly budget. */
export type RefImage = { bytes: Buffer; mime: string }

export async function generateIllustration(prompt: string, style: StoryStyle, format: StoryFormat = 'vertical', refs: RefImage[] = [], opts: ImageOpts = {}): Promise<{ bytes: Buffer; mime: string; model: string }> {
  const text = refs.length
    ? `${illustrationPrompt(prompt, style, format)} The attached reference images show the recurring characters of this series: keep each character's face, body, colours, clothes and accessories exactly the same as in the references.`
    : illustrationPrompt(prompt, style, format)
  return generateImage(text, format === 'horizontal' ? '16:9' : '9:16', refs, opts)
}

/** provider 'gemini': ücretsiz sağlayıcı tanımlı olsa da referanslı Gemini çizimi (karakter tutarlılığı). */
export type ImageOpts = { provider?: 'gemini' }

/**
 * KARAKTER STÜDYOSU: genel çizim çağrısı — metin + isteğe bağlı referans görseller (karakter tutarlılığı).
 * Aylık bütçeden düşülür (STORY_IMAGE_BUDGET_USD); hata olursa iade edilir.
 */
export async function generateImage(text: string, aspectRatio: '9:16' | '16:9' | '1:1' | '3:4', refs: RefImage[] = [], opts: ImageOpts = {}): Promise<{ bytes: Buffer; mime: string; model: string }> {
  const forced = opts.provider === 'gemini'
  // SIFIR MALİYET: Cloudflare Workers AI (günlük ücretsiz kota) — bütçeden düşülmez; kare görsel döner,
  // sahneye yerleştirirken kırpılır. Referans görseli desteklemez.
  if (!forced && imageProvider() === 'cloudflare') {
    const shape = aspectRatio === '16:9' ? 'wide horizontal composition' : aspectRatio === '1:1' ? 'square composition' : 'tall vertical composition, subject centred'
    return generateFreeImage(`${text} ${shape}.`)
  }
  const key = getGeminiApiKey()
  if (!key || !storyAiReady().images) throw new Error(forced ? 'Karakterli çizim için Gemini anahtarı gerekli (yapay zekâ çizim kapalı)' : 'Yapay zekâ çizim kapalı')
  const price = forced ? characterImagePriceUsd() : imagePriceUsd('gemini')
  await reserve(price)
  let lastErr = 'Çizim üretilemedi'
  try {
    // karakterli: referansı en iyi izleyen ve en ucuz model önce
    for (const model of forced ? [...new Set(['gemini-2.5-flash-image', ...imageModels()])] : imageModels()) {
      const res = await fetch(`${GEMINI_BASE}/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [...refs.slice(0, 3).map((r) => ({ inlineData: { mimeType: r.mime, data: r.bytes.toString('base64') } })), { text }] }],
          generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio } },
        }),
        signal: AbortSignal.timeout(90_000),
      })
      const j = (await res.json().catch(() => null)) as ImgResp | null
      if (res.status === 404 || (res.status === 400 && /not found|not supported|unknown model/i.test(j?.error?.message ?? ''))) {
        lastErr = `Model kullanılamıyor: ${model}`
        continue
      }
      if (!res.ok || !j) throw new Error(`Gemini çizim hatası (${res.status}${j?.error?.message ? `: ${j.error.message.slice(0, 140)}` : ''})`)
      if (j.promptFeedback?.blockReason) throw new Error(`Çizim isteği güvenlik filtresine takıldı (${j.promptFeedback.blockReason}); tarifi değiştirin`)
      for (const part of j.candidates?.[0]?.content?.parts ?? []) {
        const d = part.inlineData ?? (part.inline_data ? { mimeType: part.inline_data.mime_type, data: part.inline_data.data } : undefined)
        if (d?.data) return { bytes: Buffer.from(d.data, 'base64'), mime: d.mimeType || 'image/png', model }
      }
      throw new Error(`Gemini görsel döndürmedi (${j.candidates?.[0]?.finishReason ?? 'boş cevap'}); tarifi değiştirip tekrar deneyin`)
    }
    throw new Error(lastErr)
  } catch (err) {
    await refund(price)
    throw err
  }
}
