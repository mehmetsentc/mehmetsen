'use client'

/**
 * Ses klonlama örneği — tarayıcıda hazırlık: çöz (WebAudio) → tek kanala indir → (birden çok dosyaysa birleştir)
 * → kalite ölç → uzun kayıtta en temiz ≤30 sn'lik bölümü WAV olarak kes.
 * GPU sunucusu örneğin yalnız ilk 30 sn'sini kullandığı için seçim burada yapılır.
 */
import {
  analyzeVoice,
  concatWithGaps,
  encodeWav,
  mixToMono,
  sliceWindow,
  VOICE_TEXT_MAX_SEC,
  VOICE_WINDOW_SEC,
  type VoiceQuality,
  type VoiceQualitySummary,
} from '@/lib/aiStudio/voiceQuality'

export const MAX_SAMPLE_FILES = 10

export interface PreparedSample {
  /** Yüklenecek dosya (özgün ya da kesilmiş/birleştirilmiş WAV) */
  file: File
  /** null: tarayıcı kaydı çözemedi (ölçüm yok, özgün dosya yüklenir) */
  quality: VoiceQuality | null
  summary: VoiceQualitySummary | null
  /** Kayıt kesildi ya da birleştirildi → okunan metin örnekle eşleşmez */
  changed: boolean
}

type Ctor = typeof AudioContext

async function decodeAll(files: Blob[]): Promise<{ parts: Float32Array[]; sampleRate: number }> {
  const AC: Ctor | undefined = typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext) : undefined
  if (!AC) throw new Error('Tarayıcı ses çözmeyi desteklemiyor')
  const ctx = new AC()
  try {
    const parts: Float32Array[] = []
    for (const f of files) {
      const buf = await ctx.decodeAudioData(await f.arrayBuffer())
      parts.push(mixToMono(Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i))))
    }
    return { parts, sampleRate: ctx.sampleRate }
  } finally {
    void ctx.close()
  }
}

export async function prepareVoiceSample(files: Blob[]): Promise<PreparedSample> {
  const asFile = (b: Blob, name: string) => (b instanceof File ? b : new File([b], name, { type: b.type || 'audio/webm' }))
  let decoded: { parts: Float32Array[]; sampleRate: number }
  try {
    decoded = await decodeAll(files)
  } catch {
    if (files.length > 1) throw new Error('Kayıtlar birleştirilemedi: dosyalardan biri tarayıcıda açılamadı. WAV ya da MP3 deneyin.')
    return { file: asFile(files[0], 'kayit'), quality: null, summary: null, changed: false }
  }
  const { parts, sampleRate } = decoded
  const all = parts.length > 1 ? concatWithGaps(parts, sampleRate) : parts[0]
  const full = analyzeVoice(all, sampleRate)
  const needCut = full.durationSec > VOICE_TEXT_MAX_SEC
  if (!needCut && parts.length === 1) {
    return {
      file: asFile(files[0], 'kayit'),
      quality: full,
      summary: { durationSec: full.durationSec, speechSec: full.speechSec, snrDb: full.snrDb, score: full.score, trimmed: null, files: 1 },
      changed: false,
    }
  }
  const { startSec, endSec } = needCut ? full.best : { startSec: 0, endSec: full.durationSec }
  const win = sliceWindow(all, sampleRate, startSec, endSec)
  const q = needCut ? analyzeVoice(win, sampleRate, VOICE_WINDOW_SEC, full.noiseDb) : full
  const wav = encodeWav(win, sampleRate)
  return {
    file: new File([wav.buffer as ArrayBuffer], 'kayit.wav', { type: 'audio/wav' }),
    quality: { ...q, best: { startSec, endSec } },
    summary: {
      durationSec: q.durationSec,
      speechSec: q.speechSec,
      snrDb: q.snrDb,
      score: q.score,
      trimmed: needCut ? { startSec, endSec, ofSec: full.durationSec } : null,
      files: parts.length,
    },
    changed: true,
  }
}
