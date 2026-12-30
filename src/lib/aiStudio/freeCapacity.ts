/** Hangi stüdyo aracı ücretsiz motorda hangi servislere ihtiyaç duyar? Saf modül: ekran ve sunucu aynı kuralı kullanır. */
import type { EngineKind, EngineStatus, MediaKind } from '@/lib/apiCenter/media'
import { isApiJobType, isVideoPath, type AiJobInput, type AiJobType } from './model'
import { clipsFor, partFrames, planParts } from './parts'

type Need = MediaKind | 'voice'
const NEEDS: Partial<Record<AiJobType, Need[]>> = {
  tts: ['voice'], image: ['image'], video: ['video'], avatar: ['voice', 'avatar'], sunum: ['voice', 'avatar', 'image'], skec: ['voice', 'image'],
  film: ['voice', 'video'], uzun: ['voice', 'image'], ceviri: ['voice', 'stt'], yazi: ['stt'], muzik: ['music'],
}
const LABEL: Record<Need, string> = {
  voice: 'seslendirme', image: 'görsel', video: 'video', avatar: 'konuşan avatar', music: 'müzik', sfx: 'ses efekti', upscaleImage: 'görsel büyütme', upscaleVideo: 'video büyütme', stt: 'yazıya dökme',
}
export type FreeCapacity = EngineKind & { missing: string[] }

/** Kullanıcının servis seçebildiği adım. Ses adımı burada değil, okuma sesi seçimindedir. */
export function serviceKind(type: AiJobType, o: { sourceIsVideo?: boolean; sfx?: boolean } = {}): MediaKind | null {
  if (type === 'kalite') return o.sourceIsVideo ? 'upscaleVideo' : 'upscaleImage'
  if (type === 'muzik') return o.sfx ? 'sfx' : 'music'
  if (type === 'ceviri' || type === 'yazi') return 'stt'
  if (type === 'video' || type === 'film') return 'video'
  if (type === 'avatar') return 'avatar'
  return type === 'image' || type === 'uzun' || type === 'sunum' || type === 'skec' ? 'image' : null
}
/** Hakkı bitmiş servis de seçilebilir: iş sırada bekler, yenilenince üretilir. */
export const WAITS = ['QUOTA_EXHAUSTED', 'RATE_LIMITED', 'CIRCUIT_OPEN', 'CONCURRENCY_LIMIT', 'TEMPORARILY_UNAVAILABLE']
/** Seçilen servis bu işi şu an alabilir mi? Alamıyorsa neden döner; başka servise sessizce geçilmez. */
export function providerProblem(e: EngineStatus | null | undefined, kind: MediaKind | null, provider: string | undefined): string | null {
  if (!provider || !e?.on) return null
  const p = kind ? e[kind].providers.find((x) => x.id === provider) : undefined
  if (!p) return 'Seçtiğiniz servis bu araçta kullanılamıyor; başka bir servis ya da «Otomatik»i seçin.'
  return p.ready || WAITS.includes(p.reason ?? '') ? null : `${p.name} şu an kullanılamıyor; başka bir servis ya da «Otomatik»i seçin.`
}

/** null: motor kapalı. `v2v` için ücretsiz servis yok; hazır değil döner, GPU'ya geçilmez. */
export function freeCapacity(e: EngineStatus | null | undefined, type: AiJobType | null, sourceIsVideo?: boolean, o: { sfx?: boolean; paid?: MediaKind | null } = {}): FreeCapacity | null {
  if (!e?.on || !type) return null
  if (!isApiJobType(type)) return { ready: false, reason: 'NO_FREE_SERVICE', providers: [], missing: ['videodan video'] }
  // Kaynak seçilmeden önce iki türden biri yeter.
  if (type === 'kalite' && sourceIsVideo === undefined) return e.upscaleImage.ready ? { ...e.upscaleImage, missing: [] } : { ...e.upscaleVideo, missing: e.upscaleVideo.ready ? [] : ['görsel ve video büyütme'] }
  const needs: Need[] = type === 'kalite' ? [sourceIsVideo ? 'upscaleVideo' : 'upscaleImage'] : type === 'muzik' && o.sfx ? ['sfx'] : NEEDS[type]!
  // Ücretli serviste onaylanan adım için ücretsiz servis aranmaz; öbür adımlar aranır.
  const missing = needs.filter((n) => n !== o.paid && (n === 'voice' ? !e.voice : !e[n].ready))
  const kinds = needs.filter((n): n is MediaKind => n !== 'voice').map((n) => e[n])
  const providers = kinds.flatMap((k) => k.providers).filter((p, i, all) => all.findIndex((x) => x.id === p.id) === i)
  return { ready: !missing.length, reason: missing.length ? 'NOT_CONFIGURED' : kinds.find((k) => k.reason)?.reason ?? null, providers, missing: missing.map((n) => LABEL[n]) }
}

/** Yaklaşık süre (sn): görsel 15 sn, sahne ve avatar klibi 3 dk. Türkçe okuma saniyede ~14 karakter. */
export function freeEstimate(type: AiJobType, i: AiJobInput): number {
  if (type === 'image') return (i.count ?? 1) * 15
  if (type === 'tts') return 20
  if (type === 'yazi') return 60
  if (type === 'ceviri' || (type === 'kalite' && !isVideoPath(i.sourcePath ?? ''))) return type === 'ceviri' ? 240 : 40
  const parts = planParts(type, i)
  if (!parts.length) return 180
  const keys = new Set(parts.flatMap((p) => (p.image ? [p.image.key] : [])))
  return keys.size * 15 + parts.reduce((n, p) => {
    const f = partFrames(p.text.length / 14, p.gap)
    return n + 15 + (p.avatar ? Math.ceil(f / 30 / 9) * 180 : p.clip ? clipsFor(f) * 180 : 0)
  }, 0)
}

/** Ücretsiz motorun yapamadığı seçenekler. Sessizce atlanmaz; iş açılmadan söylenir. */
export function freeUnsupported(type: AiJobType, i: AiJobInput): string | null {
  if (type === 'v2v') return 'Videodan video için ücretsiz servis yok.'
  if (i.voiceId || (type === 'skec' && i.cast?.some((c) => c.voiceId))) return 'Klon ses ücretsiz motorda okunamıyor; hazır sesi seçin.'
  if (type === 'ceviri' && i.ownVoice) return 'Konuşmacının kendi sesiyle çeviri ücretsiz motorda yok; bu seçeneği kapatın.'
  if (type === 'kalite' && i.smooth) return 'Kare çoğaltma ücretsiz motorda yok; bu seçeneği kapatın.'
  return null
}
