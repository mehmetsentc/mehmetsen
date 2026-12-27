/**
 * POST /api/admin/social/reels/preview { voice, rate?, text?, categoryId? } → short WAV sample (base64).
 * categoryId verilirse örnek, o kategorinin haber videosunda okunacağı gibi okunur (aynı tonlama,
 * standart hız, kategoriye uygun örnek cümle) — editör ne duyuyorsa videoda o çıkar.
 * tuning verilirse (hız, ton, düzey, hoparlör profili, tonlama) örnek o ayarla okunur: kaydetmeden dinlenir.
 * pauses verilirse (VOICE DIRECTOR cümle durakları) örnek o duraklarla okunur; yalnız SSML okuyan Google seslerinde.
 * Counts against the same free-tier TTS character counter (≤200 characters per sample).
 */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { synthesizeReelVoice } from '@/lib/reels/voice'
import { synthesizeApiVoice } from '@/lib/reels/apiVoices'
import { parseApiVoice } from '@/lib/reels/apiVoiceRules'
import { spokenTurkish } from '@/lib/reels/foreignLexicon'
import { clampRate, isCategoryVoice, PREVIEW_TEXT_MAX, previewText, STANDARD_SPEECH_RATE } from '@/lib/reels/voiceRules'
import { categorySampleText } from '@/lib/reels/categorySample'
import { resolveVoiceTone, toneForNews } from '@/lib/reels/voiceTones'
import { parseVoiceTuning } from '@/lib/reels/voiceTuning'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function POST(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const body = await readJsonBody(request)
  if (!isCategoryVoice(body.voice)) return json({ error: 'Geçerli bir ses seçin' }, 400)
  const categoryId = typeof body.categoryId === 'string' && /^[a-z0-9-]{2,40}$/.test(body.categoryId) ? body.categoryId : null
  const text = categoryId && !body.text ? categorySampleText(categoryId) : previewText(body.text)
  const mood = categoryId ? resolveVoiceTone(toneForNews({ categoryId, title: '' })).mood : null
  const tuning = parseVoiceTuning(body.tuning)
  const p = body.pauses && typeof body.pauses === 'object' ? (body.pauses as Record<string, unknown>) : null
  const pauses = p && typeof p.leadMs === 'number' && typeof p.midMs === 'number' ? { leadMs: p.leadMs, midMs: p.midMs } : null
  try {
    // API Merkezi sesi: sağlayıcının kendi kotasından düşer; yalnız hız ayarı geçerlidir
    if (parseApiVoice(body.voice)) {
      const wav = await synthesizeApiVoice((await spokenTurkish(text)).slice(0, PREVIEW_TEXT_MAX), body.voice, { rate: body.rate == null ? tuning?.rate : clampRate(body.rate), signal: AbortSignal.timeout(28_000), sample: true })
      return json({ audio: `data:audio/wav;base64,${wav.toString('base64')}`, chars: [...text].length })
    }
    const wav = await synthesizeReelVoice(text, AbortSignal.timeout(20_000), {
      voice: body.voice,
      rate: body.rate == null ? (tuning?.rate ?? (categoryId ? STANDARD_SPEECH_RATE : null)) : clampRate(body.rate),
      mood,
      tuning,
      ...(pauses ? { direction: { pauses, style: '' } } : {}),
    })
    return json({ audio: `data:audio/wav;base64,${wav.toString('base64')}`, chars: [...text].length })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    const quota = err instanceof Error && err.name === 'TtsQuotaError'
    return json({ error: message, ...(quota ? { code: 'tts_free_tier_reached' } : {}) }, quota ? 429 : 500)
  }
}
