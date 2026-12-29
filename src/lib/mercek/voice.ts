/** Seslendirme: mevcut ses motoru (lib/reels/voice) ve onun kota koruması. Ayrı TTS altyapısı kurulmaz, ses klonlanmaz. */
import 'server-only'
import { parseApiVoice, voiceReason } from '@/lib/reels/apiVoiceRules'
import { tierForVoice, billedChars } from '@/lib/reels/ttsQuotaRules'
import { voiceEntry, voiceProvider } from '@/lib/reels/voiceCatalog'
import { privateFile } from './documents'
import { isMercekTtsEnabled } from './flags'
import { cpsOf, paragraphs, spoken, wavSeconds, type Pace } from './speech'
import { storySsml, supportsBreaks } from '@/lib/reels/newsProsody'
import type { ContentRow, VoiceFile } from './contents'
import { pickVoice, quotaBlock, spareFor } from './voiceChoice'
import { audit, fail, getSettings, j, newId, one, rows, sql } from './store'

const paceKey = (voice: string, rate: number) => `pace:${voice}|${rate}`.slice(0, 64)
export async function paceFor(voice: string, rate: number): Promise<number> {
  return cpsOf((await one<{ value: Pace }>(sql`SELECT value FROM mercek_settings WHERE key = ${paceKey(voice, rate)}`))?.value, rate)
}
export async function voiceViews() {
  const s = await getSettings()
  return Promise.all(Object.entries(s.voices).map(async ([id, v]) => {
    const api = parseApiVoice(v.voice)
    const p = (await one<{ value: Pace }>(sql`SELECT value FROM mercek_settings WHERE key = ${paceKey(v.voice, v.rate)}`))?.value
    return { id, ...v, speaker: api ? `${api.provider} · ${api.voice}` : (voiceEntry(v.voice)?.name ?? v.voice), cost: api ? 'API Merkezi kotası' : voiceProvider(v.voice).cost, cps: Math.round(cpsOf(p, v.rate) * 10) / 10, measured: !!p && p.seconds >= 10 }
  }))
}

/** Çağrıdan önce gösterilen metin, karakter ve ücret bilgisi. */
export async function voiceEstimate(c: ContentRow, profileId: string) {
  const s = await getSettings()
  const v = pickVoice(s.voices, profileId)
  const text = spoken(c.body)
  // Durak işaretleri de Google'ın karakter sayısına girer; ekranda görülen sayı gerçekten harcanacak olandır.
  const chars = billedChars(supportsBreaks(v.voice) ? paragraphs(c.body).map(storySsml).join('') : text)
  const cps = await paceFor(v.voice, v.rate)
  const api = parseApiVoice(v.voice)
  if (api) {
    const { listApiVoices } = await import('@/lib/reels/apiVoices')
    const { providers, voices } = await listApiVoices()
    const info = voices.find((x) => x.name === v.voice)
    const provider = providers.find((x) => x.id === api.provider)
    // Hesap, izin ve kota kuralını API Merkezi koyar; burada yalnız çağrıdan önce söylenir.
    const block = !info ? 'Bu ses API Merkezi’nde bulunamadı.' : info.blocked ? `${voiceReason(info.blocked)}.` : quotaBlock(provider?.quotas ?? [], text.length, paragraphs(c.body).length)
    return { voice: { ...v, name: info?.label ?? v.name }, text, chars, seconds: Math.round(text.length / cps), freeLeft: null, overFree: !!block, gender: info?.gender, cost: block ?? `${provider?.name ?? api.provider} hesabınızın kotasından düşer` }
  }
  const { getTtsUsage } = await import('@/lib/reels/ttsQuota')
  const t = (await getTtsUsage()).tiers.find((x) => x.tier === tierForVoice(v.voice))
  const left = t ? Math.max(0, t.cap - t.used) : null
  return { voice: v, text, chars, seconds: Math.round(text.length / cps), freeLeft: left, overFree: left !== null && chars > left, cost: left === null ? voiceProvider(v.voice).cost : chars <= left ? 'Ücretsiz kota içinde' : 'Ücretsiz kotayı aşıyor; aşım onayı yoksa çağrı reddedilir' }
}

export async function synthesizeContent(c: ContentRow, profileId: string, uid: string): Promise<void> {
  if (!isMercekTtsEnabled()) throw fail('TTS_DISABLED', 409, 'Seslendirme bu sunucuda kapalı (MERCEK_TTS_ENABLED).')
  const s = await getSettings()
  const v = pickVoice(s.voices, profileId)
  const text = spoken(c.body)
  const { synthesizeStory } = await import('@/lib/reels/voice')
  const { TtsQuotaError } = await import('@/lib/reels/ttsQuota')
  const fallbackVoice = parseApiVoice(v.voice) ? spareFor((await voiceEstimate(c, profileId)).gender) : null
  let r: Awaited<ReturnType<typeof synthesizeStory>>
  try { r = await synthesizeStory(paragraphs(c.body), 120_000, { voice: v.voice, rate: v.rate, exact: true, fallbackVoice }) } catch (e) {
    throw fail('TTS_FAILED', 502, e instanceof TtsQuotaError ? 'Ücretsiz seslendirme kotası doldu.' : 'Seslendirme yapılamadı; ses sağlayıcısını API Merkezi’nden denetleyin.')
  }
  const seconds = Math.round(wavSeconds(r.wav) * 10) / 10
  const path = `mercek/${c.research_id}/ses/${newId('mv')}.wav`
  await privateFile(path).save(r.wav, { resumable: false, metadata: { contentType: 'audio/wav', cacheControl: 'private, no-store' } })
  const used = r.voice ?? v.voice
  const file: VoiceFile = { path, revision: c.revision, seconds, chars: text.length, engine: r.engine, voice: used, rate: v.rate, at: Date.now(), marks: r.marks, choice: profileId, ...(r.note ? { note: 'Seçilen ses okuyamadı; yedek ses kullanıldı.' } : {}) }
  await rows(sql`UPDATE mercek_contents SET voice = ${j(file)}, updated_at = now() WHERE id = ${c.id}`)
  // Gerçek konuşma hızı ölçülür; sonraki senaryonun karakter sınırı buna göre hesaplanır.
  if (seconds > 0) await rows(sql`INSERT INTO mercek_settings (key, value, updated_by) VALUES (${paceKey(used, v.rate)}, ${j({ chars: text.length, seconds })}, 'olcum')
    ON CONFLICT (key) DO UPDATE SET value = jsonb_build_object('chars', (mercek_settings.value->>'chars')::numeric + ${text.length}, 'seconds', (mercek_settings.value->>'seconds')::numeric + ${seconds}), updated_at = now()`)
  await audit({ actor: uid, action: 'content.voice', type: 'content', id: c.id, researchId: c.research_id, detail: { chars: text.length, seconds, engine: r.engine } })
}

/** Örnek: senaryonun kendi girişi, videodaki duraklarla. Seçilen sesin hakkı bittiyse başka ses dinletilmez, açıkça söylenir. */
export async function sampleContent(c: ContentRow, profileId: string): Promise<{ audio: string }> {
  if (!isMercekTtsEnabled()) throw fail('TTS_DISABLED', 409, 'Seslendirme bu sunucuda kapalı (MERCEK_TTS_ENABLED).')
  const e = await voiceEstimate({ ...c, body: paragraphs(c.body)[0] ?? c.title }, profileId)
  if (parseApiVoice(e.voice.voice)) {
    // Dinleme, hesap videoya kapalıyken de çalışır; sağlayıcı başına en çok 200 karakter.
    const { synthesizeApiVoice } = await import('@/lib/reels/apiVoices')
    const { spokenTurkish } = await import('@/lib/reels/foreignLexicon')
    const { sentencesOf } = await import('@/lib/reels/director')
    let t = ''
    for (const x of sentencesOf(await spokenTurkish(e.text, { exact: true }))) { if (t.length + x.length + 1 > 200) break; t = `${t} ${x}`.trim() }
    const wav = await synthesizeApiVoice(t || e.text.slice(0, 200), e.voice.voice, { rate: e.voice.rate, sample: true, signal: AbortSignal.timeout(35_000) }).catch((x: unknown) => { throw fail('TTS_FAILED', 502, `Örnek okunamadı: ${x instanceof Error && x.name === 'ApiVoiceError' ? x.message : 'sağlayıcı yanıt vermedi'}.`) })
    return { audio: wav.toString('base64') }
  }
  const spent = 'Bu sesin bu ayki ücretsiz hakkı doldu. Hak, ay başında yenilenir.'
  if (e.overFree) throw fail('TTS_QUOTA', 409, spent)
  const { synthesizeStory } = await import('@/lib/reels/voice')
  const r = await synthesizeStory([e.text.slice(0, 600)], 40_000, { voice: e.voice.voice, rate: e.voice.rate, exact: true }).catch(() => { throw fail('TTS_FAILED', 502, 'Örnek okunamadı; biraz sonra yeniden deneyin.') })
  if (r.voice && r.voice !== e.voice.voice) throw fail('TTS_QUOTA', 409, spent)
  return { audio: r.wav.toString('base64') }
}
