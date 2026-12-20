/**
 * ORİJİNAL VİDEO + FİLİGRAN — saf kurallar (istemci, sunucu ve test ortak kullanır).
 */
import { isReelShape } from './sourceFrame'

export const ORIGINAL_OVERLAY_ID = 'orijinal_filigran' as const

/** Paylaşım penceresinde bu tarz seçilince görünen açıklama. */
export const ORIGINAL_HINT = 'Haberin videosu kendi sesi ve süresiyle gider; 9:16 değilse tam ekran olacak şekilde kırpılır; üstünde yalnız NaHaber filigranı ve girişte haberin başlığı ile kısa özeti olur.'

export type IntroText = { title: string; body: string }

const clean = (s: string) => s.replace(/\s+/g, ' ').trim()

/** Varsayılan giriş yazısı: haber başlığı + özetin ilk cümlesi (başlığı tekrar ediyorsa yalnız başlık). */
export function defaultIntroText(headline: string, summary: string): string {
  const h = clean(headline)
  const s = clean(summary)
  // «3.5», «Dr. Ali» gibi noktalarda bölünmesin: cümle en az 40 karakter olmalı
  const first = s.length <= 170 ? s : (s.match(/^.{40,170}?[.!?…](?=\s+[A-ZÇĞİÖŞÜ0-9"“«])/)?.[0] ?? `${s.slice(0, 165).replace(/[\s,;:]*\S*$/, '')}…`)
  const fold = (t: string) => t.toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu, '')
  return first && !fold(h).includes(fold(first)) && fold(first) !== fold(h) ? `${h}\n${first}` : h
}

/** İlk satır başlık, kalanı açıklama. Tek satırlık uzun metin (editörün cümlesi) açıklama gibi yazılır. */
export function splitIntroText(text: string): IntroText {
  const lines = text.split(/\r?\n/).map(clean).filter(Boolean)
  if (lines.length > 1) return { title: lines[0]!, body: lines.slice(1).join(' ') }
  const one = lines[0] ?? ''
  return one.length > 120 ? { title: '', body: one } : { title: one, body: '' }
}

/** Yazının ekranda kalma süresi: okuma hızına göre 5–9 sn. */
export function introSeconds(text: string): number {
  return Math.round(Math.max(5, Math.min(9, 2 + clean(text).length / 22)) * 10) / 10
}

/** 9:16 videoda oran ve boyut korunur; başka orandaki video kırpılıp 1080×1920 olur (20 Ara). */
export function originalFrame(w: number, h: number): { W: number; H: number; crop: boolean } {
  return isReelShape(w, h) ? { ...outputSize(w, h), crop: false } : { W: 1080, H: 1920, crop: true }
}

/** Oran korunur; kısa kenar en az 720, uzun kenar en çok 1920; çift sayı. */
export function outputSize(w: number, h: number): { W: number; H: number } {
  const long = Math.max(w, h)
  const k = Math.min(1920 / long, Math.max(1, 720 / Math.min(w, h)))
  const even = (n: number) => Math.max(2, Math.round((n * k) / 2) * 2)
  return { W: even(w), H: even(h) }
}

/**
 * Platformun süre sınırı: aşılıyorsa paylaşım başlatılmadan söylenecek neden, yoksa null.
 * Süre bilinmiyorsa (0 / yok) engellenmez. Sınırlar platformların yayın API belgelerinden.
 */
export function videoLengthProblem(platform: string, format: string, seconds: number | null | undefined): string | null {
  if (!seconds || seconds <= 0) return null
  const max = format === 'video_story' ? 90 : platform === 'facebook' ? 90 : platform === 'threads' ? 300 : platform === 'instagram' ? 900 : null
  if (max == null || seconds <= max + 0.5) return null
  const name = { facebook: 'Facebook', instagram: 'Instagram', threads: 'Threads' }[platform] ?? platform
  const t = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
  return `${name} ${format === 'video_story' ? 'video hikâyesi' : platform === 'threads' ? 'videosu' : 'Reels videosu'} en çok ${t(max)} olabilir; bu video ${t(seconds)}. Haberde «Videoyu kısalt» ile bir bölüm seçebilirsiniz.`
}
