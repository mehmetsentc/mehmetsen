/**
 * AI STÜDYO — büyük dosya yükleme (parça parça). Saf yardımcılar (sunucu ve tarayıcı ortak).
 * Vercel tek istekte ~4,5 MB kabul eder; dosya 3 MB'lık parçalar hâlinde gönderilir, sunucu depolamada birleştirir.
 */
import { UPLOAD_LIMITS } from './model'

export type UploadPurpose = 'voice' | 'media' | 'record'
export type SniffedMedia = { ext: 'wav' | 'mp3' | 'ogg' | 'webm' | 'm4a' | 'mp4' | 'mov' | 'png' | 'jpg' | 'webp'; type: string; kind: 'audio' | 'video' | 'image' }

export const isUploadId = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{16}$/.test(v)
export const maxParts = () => Math.ceil(UPLOAD_LIMITS.maxBytes / UPLOAD_LIMITS.partBytes)

/** Dosya başından tür (uzantıya güvenilmez). */
export function sniffMedia(b: Uint8Array): SniffedMedia | null {
  if (b.length < 12) return null
  const s = (i: number, n: number) => String.fromCharCode(...Array.from(b.subarray(i, i + n)))
  if (b[0] === 0x89 && s(1, 3) === 'PNG') return { ext: 'png', type: 'image/png', kind: 'image' }
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg', kind: 'image' }
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') return { ext: 'webp', type: 'image/webp', kind: 'image' }
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WAVE') return { ext: 'wav', type: 'audio/wav', kind: 'audio' }
  if (s(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return { ext: 'mp3', type: 'audio/mpeg', kind: 'audio' }
  if (s(0, 4) === 'OggS') return { ext: 'ogg', type: 'audio/ogg', kind: 'audio' }
  if (s(4, 4) === 'ftyp') {
    const brand = s(8, 4)
    if (brand === 'M4A ' || brand === 'M4B ') return { ext: 'm4a', type: 'audio/mp4', kind: 'audio' }
    if (brand === 'qt  ') return { ext: 'mov', type: 'video/quicktime', kind: 'video' }
    return { ext: 'mp4', type: 'video/mp4', kind: 'video' }
  }
  // WEBM / Matroska: ses de olabilir video da; amaç belirler
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { ext: 'webm', type: 'video/webm', kind: 'video' }
  return null
}

/** Amaç için kabul edilen tür + son yol klasörü. voice: ses (m4a/webm dahil); media: video ya da görsel. */
export function acceptFor(purpose: UploadPurpose, m: SniffedMedia | null): SniffedMedia | null {
  if (!m) return null
  if (purpose === 'voice') {
    if (m.kind === 'audio') return m
    if (m.ext === 'webm') return { ext: 'webm', type: 'audio/webm', kind: 'audio' }
    if (m.ext === 'mp4') return { ext: 'm4a', type: 'audio/mp4', kind: 'audio' }
    return null
  }
  // Yazıya dökme: video ya da ses kaydı
  if (purpose === 'record') return m.kind === 'image' ? null : m
  return m.kind === 'video' || m.kind === 'image' ? m : null
}
