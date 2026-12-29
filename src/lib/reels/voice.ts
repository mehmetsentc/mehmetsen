import 'server-only'

/**
 * REELS-1 — Google Cloud Text-to-Speech → PCM16 WAV buffer (no storage upload).
 * Env: GOOGLE_TTS_API_KEY (restricted to the TTS API), GOOGLE_TTS_VOICE
 * (default tr-TR-Standard-D), GOOGLE_TTS_RATE (default 1.05).
 */
import { newsProsodySsml, storySsml, supportsBreaks, supportsSsmlProsody, type ProsodyMood, type SentencePauses } from './newsProsody'
import { adjustGeminiUsd, estimateGeminiUsd, refundTtsChars, reserveGeminiUsd, reserveTtsChars } from './ttsQuota'
import { readWav, wavSeconds, writeWav } from './audio'
import { sentencesOf } from './director'
import { spokenTurkish } from './foreignLexicon'
import { pronunciationPrompt, toPronunciationSsml } from './pronunciation'
import { parseApiVoice } from './apiVoiceRules'
import { spareApiVoices, spareFreeVoices } from './voiceRules'
import { tuningAudioConfig, type VoiceTuning } from './voiceTuning'

const TTS_ENDPOINT = 'https://texttospeech.googleapis.com/v1/text:synthesize'

export function reelVoiceConfig(): { voice: string; rate: number; ready: boolean } {
  const rate = Number(process.env.GOOGLE_TTS_RATE)
  return {
    voice: process.env.GOOGLE_TTS_VOICE?.trim() || 'tr-TR-Standard-D',
    rate: Number.isFinite(rate) && rate > 0.5 && rate < 2 ? rate : 1.0,
    ready: Boolean(process.env.GOOGLE_TTS_API_KEY?.trim()),
  }
}

/** VOICE DIRECTOR teslim planı: durak yalnız SSML okuyan Google seslerine, stil yalnız Gemini'nin ayrı talimat alanına gider. */
export type VoiceDelivery = { pauses: SentencePauses; style: string }

export async function synthesizeReelVoice(
  text: string,
  signal?: AbortSignal,
  choice?: { voice?: string | null; rate?: number | null; mood?: ProsodyMood | null; tuning?: VoiceTuning | null; exact?: boolean; direction?: VoiceDelivery | null; /** uzun anlatım: cümle cümle durak */ story?: boolean },
): Promise<Buffer> {
  const key = process.env.GOOGLE_TTS_API_KEY?.trim()
  if (!key) throw new Error('reels: GOOGLE_TTS_API_KEY is not set')
  const env = reelVoiceConfig()
  const voice = choice?.voice || env.voice
  const rate = choice?.rate ?? env.rate
  // REELS-10: «19.20» → «on dokuz yirmi», «%15» → «yüzde on beş», «Dr.» → «Doktor» …
  // yabancı dil sesinde Türkçe okunuş düzeltmesi yapılmaz («19.20» → «on dokuz yirmi» yalnız Türkçede)
  const input = (voice.startsWith('tr-') ? await spokenTurkish(text, { exact: choice?.exact }) : text).slice(0, 4800)
  // Free-tier guard: reserve the characters first (throws TtsQuotaError at the cap).
  // HABER TONLAMASI: giriş yükselir, kapanış iner (Standard/WaveNet; SSML karakterleri de sayılır)
  const mood = choice?.tuning?.mood ?? choice?.mood
  const pauses = choice?.direction?.pauses ?? null
  const prosody = choice?.story && supportsBreaks(voice) ? storySsml(input) : (mood || pauses) && supportsSsmlProsody(voice) ? newsProsodySsml(input, mood ?? 'lively', pauses) : null
  const reservation = await reserveTtsChars(prosody ?? input, voice)
  try {
    return await callGoogleTts(key, input, voice, rate, signal, prosody, tuningAudioConfig(choice?.tuning, voice))
  } catch (err) {
    await refundTtsChars(reservation)
    throw err
  }
}

type AudioExtra = ReturnType<typeof tuningAudioConfig>

async function callGoogleTts(key: string, input: string, voice: string, rate: number, signal?: AbortSignal, prosody?: string | null, extra: AudioExtra = {}): Promise<Buffer> {
  if (!Object.keys(extra).length) return callGoogleTtsPlain(key, input, voice, rate, signal, prosody, extra)
  try {
    return await callGoogleTtsPlain(key, input, voice, rate, signal, prosody, extra)
  } catch (err) {
    // KATEGORİ SES AYARI: ses perde / düzey / profili kabul etmezse ayarsız bir kez daha (video sessiz kalmasın)
    if (signal?.aborted || !/Google TTS 400/.test(err instanceof Error ? err.message : '')) throw err
    console.warn('[reels] ses ayarı reddedildi, ayarsız:', err instanceof Error ? err.message.slice(0, 120) : err)
    return callGoogleTtsPlain(key, input, voice, rate, signal, prosody, {})
  }
}

async function callGoogleTtsPlain(key: string, input: string, voice: string, rate: number, signal: AbortSignal | undefined, prosody: string | null | undefined, extra: AudioExtra): Promise<Buffer> {
  // TELAFFUZ: «Batman» gibi yer adları SSML <phoneme> ile; ses SSML'i kabul etmezse düz metinle bir kez daha
  const ssml = prosody ?? toPronunciationSsml(input)
  if (ssml) {
    try {
      return await requestGoogleTts(key, { ssml }, voice, rate, signal, extra)
    } catch (err) {
      if (signal?.aborted) throw err
      console.warn('[reels] SSML telaffuz reddedildi, düz metin:', err instanceof Error ? err.message.slice(0, 120) : err)
    }
  }
  return requestGoogleTts(key, { text: input }, voice, rate, signal, extra)
}

async function requestGoogleTts(key: string, payload: { text: string } | { ssml: string }, voice: string, rate: number, signal?: AbortSignal, extra: AudioExtra = {}): Promise<Buffer> {
  const res = await fetch(`${TTS_ENDPOINT}?key=${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      input: payload,
      voice: { languageCode: /^[a-z]{2}-[A-Z]{2}-/.test(voice) ? voice.slice(0, 5) : 'tr-TR', name: voice },
      audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24000, speakingRate: rate, ...extra },
    }),
    signal,
  })
  if (!res.ok) {
    const body = (await res.text()).slice(0, 200)
    throw new Error(`reels: Google TTS ${res.status}: ${body}`)
  }
  const json = (await res.json()) as { audioContent?: string }
  if (!json.audioContent) throw new Error('reels: Google TTS returned no audio')
  return Buffer.from(json.audioContent, 'base64') // LINEAR16 comes with a WAV header
}

type Spoken = { wav: Buffer; engine: 'gemini' | 'google' | 'api'; note?: string; voice?: string }

/** Hak doldu mu: kendi sayacımız ya da Google'ın «kota aşıldı» yanıtı */
const outOfQuota = (e: unknown): boolean => e instanceof Error && (e.name === 'TtsQuotaError' || /Google TTS 429/.test(e.message))

/**
 * KESİN KURAL (25 Ara 2026, kullanıcı talimatı): hangi ses olursa olsun limiti bitince haberi limiti olan ses okur.
 * Sıra: seçilen ses → aynı cinsiyette, hakkı kalan ücretsiz Google sesi → editörün kategorilere atadığı API Merkezi
 * sesleri (lisans ve ücretsiz kota kuralını API Merkezi denetler). Ücretli kullanıma geçilmez. Hiçbirinde hak yoksa
 * kota hatası sürer; ancak o zaman çağıran sessiz şablona düşer.
 */
async function readWithSpare(text: string, signal: AbortSignal | undefined, choice: NonNullable<Parameters<typeof synthesizeReelVoice>[2]> & { fallbackVoice?: string | null }, tried?: string | null): Promise<Spoken> {
  try {
    return { wav: await synthesizeReelVoice(text, signal, choice), engine: 'google' }
  } catch (err) {
    if (!outOfQuota(err)) throw err
    const from = choice.voice || reelVoiceConfig().voice
    const note = (voice: string) => {
      console.warn('[reels] ses hakkı doldu, hakkı kalan ses okudu:', from, '→', voice)
      return `Seçilen sesin (${from}) bu ayki ücretsiz hakkı doldu; hakkı kalan yedek ses okudu.`
    }
    for (const voice of spareFreeVoices(from, choice.fallbackVoice)) {
      try {
        return { wav: await synthesizeReelVoice(text, AbortSignal.timeout(30_000), { ...choice, voice }), engine: 'google', voice, note: note(voice) }
      } catch (e) {
        if (!outOfQuota(e)) console.warn('[reels] yedek ses okuyamadı:', voice, e instanceof Error ? e.message.slice(0, 120) : e)
      }
    }
    if (from.startsWith('tr-')) {
      const { getReelVoiceSettings } = await import('./voiceSettings')
      const { synthesizeApiVoice } = await import('./apiVoices')
      const input = (await spokenTurkish(text, { exact: choice.exact })).slice(0, 4800)
      for (const voice of spareApiVoices(await getReelVoiceSettings(), tried)) {
        try {
          return { wav: await synthesizeApiVoice(input, voice, { rate: choice.rate, signal: AbortSignal.timeout(35_000) }), engine: 'api', voice, note: note(voice) }
        } catch (e) {
          console.warn('[reels] yedek ses okuyamadı:', voice, e instanceof Error ? e.message.slice(0, 120) : e)
        }
      }
    }
    throw err
  }
}

export type GeminiVoiceChoice = { style: string; voice: string; budgetUsd: number; model?: string }

/**
 * REELS-4 — Gemini-TTS first (style prompt, paid, budget-capped), Google voice as fallback.
 * Returns which engine spoke so the studio can show it.
 */
export async function synthesizeReelVoiceEx(
  text: string,
  signal: AbortSignal | undefined,
  choice: { voice?: string | null; rate?: number | null; mood?: ProsodyMood | null; tuning?: VoiceTuning | null; gemini?: GeminiVoiceChoice | null; fallbackVoice?: string | null; exact?: boolean; direction?: VoiceDelivery | null; story?: boolean },
): Promise<Spoken> {
  if (parseApiVoice(choice.voice)) {
    // API MERKEZİ SESİ: kota biterse, sağlayıcı yanıt vermezse ya da izin yoksa video sessiz kalmaz; Google sesi okur
    try {
      const { synthesizeApiVoice } = await import('./apiVoices')
      return { wav: await synthesizeApiVoice((await spokenTurkish(text, { exact: choice.exact })).slice(0, 4800), choice.voice!, { rate: choice.rate, signal }), engine: 'api' }
    } catch (err) {
      const why = err instanceof Error ? err.message.slice(0, 120) : 'bilinmeyen hata'
      console.warn('[reels] API Merkezi sesi yerine Google sesi:', why)
      const voice = choice.fallbackVoice || reelVoiceConfig().voice
      // ilk isteğin süresi dolmuş olabilir: yedek sesin kendi süresi var
      const r = await readWithSpare(text, AbortSignal.timeout(30_000), { ...choice, voice }, choice.voice)
      return { wav: r.wav, engine: r.engine, voice: r.voice ?? voice, note: `Kategorinin sesi okuyamadı (${why}); yedek ses kullanıldı.` }
    }
  }
  const key = process.env.GOOGLE_TTS_API_KEY?.trim()
  if (choice.gemini && key) {
    // Kısaltma tek Türkçe sözcük olarak gider («Cehepe»): «CHP» görünce Gemini açılımına başlayıp
    // («Cumhuriyet…») harflere dönüyordu; ayrık «Ce He Pe» ise İngilizce okunabiliyordu (10 Ara 2026)
    const input = (await spokenTurkish(text, { partyFullEvery: true, exact: choice.exact })).slice(0, 1500)
    let reservation: { month: string; usd: number } | null = null
    try {
      reservation = await reserveGeminiUsd(estimateGeminiUsd(input), choice.gemini.budgetUsd)
      // hizmet hesabı → API anahtarı → Gemini API (lib/reels/geminiTts)
      const { synthesizeGeminiTts } = await import('./geminiTts')
      const { wav } = await synthesizeGeminiTts({ text: input, prompt: choice.gemini.style.slice(0, 400) + (choice.direction ? ` ${choice.direction.style}` : '') + pronunciationPrompt(input), voice: choice.gemini.voice, model: choice.gemini.model, signal })
      const sec = wavSeconds(wav)
      await adjustGeminiUsd(reservation, (sec * 25 * 10) / 1e6 + ((input.length / 4 + 60 + (choice.direction?.style.length ?? 0) / 4) * 0.5) / 1e6)
      return { wav, engine: 'gemini' }
    } catch (err) {
      if (reservation) await adjustGeminiUsd(reservation, 0)
      const note = err instanceof Error ? err.message.slice(0, 160) : 'gemini_error'
      console.warn('[reels] Gemini TTS fallback:', note)
      const r = await readWithSpare(text, AbortSignal.timeout(30_000), choice)
      return { ...r, note: [note, r.note].filter(Boolean).join(' ') }
    }
  }
  return readWithSpare(text, signal, choice)
}

/** Bir seferde sese giden en uzun metin: Gemini 1500, Google 5000 bayt kabul eder; okunuşta sayı ve kısaltma uzar. */
export const VOICE_CHUNK_MAX = 900

/** Metni cümle sınırlarından, sınırı aşmayan parçalara böler. Sözcük eklenmez, atılmaz. */
export function voiceChunks(text: string, max = VOICE_CHUNK_MAX): string[] {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return [t]
  const out: string[] = []
  for (const s of sentencesOf(t)) {
    const last = out[out.length - 1]
    if (last && last.length + s.length + 1 <= max) out[out.length - 1] = `${last} ${s}`
    else out.push(s)
  }
  return out
}

/**
 * UZUN METİN (22 Ara 2026, 1500 / 3000 karakter sınırı): metin parça parça okunur ve tek seste birleştirilir;
 * önceden sınırı aşan bölüm sessizce kesiliyordu. 900 karaktere kadar davranış değişmez. Bir parçada seçilen
 * ses okuyamayıp yedek sese geçilirse bütün metin yedek sesle okunur: videonun ortasında ses değişmez.
 */
export async function synthesizeLongReelVoice(text: string, timeoutMs: number, choice: Parameters<typeof synthesizeReelVoiceEx>[2]): ReturnType<typeof synthesizeReelVoiceEx> {
  const parts = voiceChunks(text)
  if (parts.length < 2) return synthesizeReelVoiceEx(text, AbortSignal.timeout(timeoutMs), choice)
  const all = await readSameVoice(parts.map((x) => ({ text: x, choice, timeoutMs })))
  return { ...all[0]!, wav: joinWavs(all.map((x) => x.wav)) }
}

type Part = { text: string; choice: Parameters<typeof synthesizeReelVoiceEx>[2]; timeoutMs: number }
/**
 * Tek sesle okunması gereken bölümler (uzun metin, bülten, skor). Bir bölümde yedek sese geçilirse öncekiler de o
 * sesle yeniden okunur: ses videonun ortasında değişmez. Yedeğin de hakkı biterse aynı kural yeniden işler.
 */
export async function readSameVoice(parts: Part[]): Promise<Spoken[]> {
  let spare = null as Spoken | null
  let forced: string | null = null
  const read = async (p: Part): Promise<{ r: Spoken; fell: boolean }> => {
    const r = await synthesizeReelVoiceEx(p.text, AbortSignal.timeout(p.timeoutMs), forced ? { ...p.choice, voice: forced, gemini: null } : p.choice)
    return { r, fell: !!r.voice || (!forced && !!p.choice.gemini && r.engine !== 'gemini' && !!process.env.GOOGLE_TTS_API_KEY?.trim()) }
  }
  let out: Spoken[] = []
  // her geçiş yeni bir sese olur; sonsuz döngüye karşı üst sınır
  for (let turn = 0, k = 0; k < parts.length; ) {
    const { r, fell } = await read(parts[k]!)
    out[k] = r
    if (fell && turn < 6) {
      turn++
      spare = { ...r, note: spare?.note ?? r.note }
      forced = r.voice ?? (parts[k]!.choice.voice || reelVoiceConfig().voice)
      if (k > 0) {
        out = []
        k = 0
        continue
      }
    }
    k++
  }
  return spare ? out.map((x) => ({ wav: x.wav, engine: spare!.engine, ...(spare!.voice ? { voice: spare!.voice } : {}), ...(spare!.note ? { note: spare!.note } : {}) })) : out
}

/** Bölüm (paragraf) arası ve uzun paragrafın içindeki parça arası. */
export const STORY_GAP_MS = 950
const STORY_CHUNK_GAP_MS = 480
/**
 * UZUN ANLATIM (29 Ara 2026, MERCEK): paragraflar ayrı okunur. Her bölüm kendi tonuyla başlar ve biter, aralarında
 * nefes payı kalır. `marks`: her paragrafın seste başladığı an (ms); altyazı ve görüntüler buna göre yerleşir.
 */
export async function synthesizeStory(paragraphs: string[], timeoutMs: number, choice: Parameters<typeof synthesizeReelVoiceEx>[2]): Promise<Spoken & { marks: number[] }> {
  const parts = paragraphs.flatMap((p, n) => voiceChunks(p).map((text) => ({ text, n })))
  const all = await readSameVoice(parts.map((x) => ({ text: x.text, choice: { ...choice, story: true }, timeoutMs })))
  const gaps = parts.map((x, i) => (parts[i + 1]?.n === x.n ? STORY_CHUNK_GAP_MS : STORY_GAP_MS))
  const marks: number[] = []
  let at = 0
  for (const [i, x] of parts.entries()) {
    marks[x.n] ??= Math.round(at)
    at += wavSeconds(all[i]!.wav) * 1000 + gaps[i]!
  }
  return { ...all[0]!, wav: joinWavs(all.map((x) => x.wav), gaps), marks }
}

/** Parçaları aralarına cümle arası kadar (0,25 sn) sessizlik koyarak birleştirir. */
function joinWavs(wavs: Buffer[], gapsMs?: number[]): Buffer {
  const pcm = wavs.map(readWav)
  const sampleRate = pcm[0]!.sampleRate
  if (pcm.some((p) => p.sampleRate !== sampleRate)) throw new Error('reels: ses parçalarının örnekleme hızı farklı')
  const gap = (i: number) => Math.round((sampleRate * (gapsMs?.[i] ?? 250)) / 1000)
  const data = new Float32Array(pcm.reduce((n, p, i) => n + p.data.length + (i + 1 < pcm.length ? gap(i) : 0), 0))
  let at = 0
  for (const [i, p] of pcm.entries()) {
    data.set(p.data, at)
    at += p.data.length + gap(i)
  }
  return writeWav({ sampleRate, data })
}
