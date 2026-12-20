/**
 * SESLENDİRME METNİ ONAYI (20 Ara 2026, kullanıcı kararı: «en son onayladığım metinde hiçbir değişiklik
 * yapılmaması kesin talimat»). Editör metni videodan önce görür, düzeltir, onaylar; onaylanan metnin
 * sözcükleri hiçbir adımda değişmez. Kullanılamayacak metin sessizce yapay zekâ metniyle DEĞİŞTİRİLMEZ,
 * nedeni söylenir. Yalnız okunuş (sayı, saat, kısaltma, yabancı ad) seste Türkçeye çevrilir.
 *
 * Saf modül: istemci, rota ve servis aynı kuralları kullanır.
 */
import { ORIGINAL_OVERLAY_ID } from './originalOverlayRules'
import { isReelTemplateId, reelTemplate, templateHasVoice } from './reelTemplates'

/** director.NEWS_SCRIPT_MAX ile aynı (test denetler) */
export const VOICE_TEXT_MAX = 860
export const VOICE_TEXT_MIN = 25

/** spoken: okunur · screen: ekranda yazılır · intro: girişte yazılır · none: şablonda metin yok */
export type VoiceTextKind = 'spoken' | 'screen' | 'intro' | 'none'

export const VOICE_TEXT_TITLE: Record<VoiceTextKind, string> = { spoken: 'Seslendirme metni', screen: 'Ekran metni', intro: 'Giriş yazısı', none: 'Metin yok' }

/** «kart», «auto» ve bilinmeyen tarz seslendirmeli sayılır; «auto»nun gerçek türünü sunucu söyler. */
export function voiceTextKind(style: string | null | undefined): VoiceTextKind {
  if (style === 'orijinal_video' || style === 'kayitli') return 'none'
  if (style === ORIGINAL_OVERLAY_ID) return 'intro'
  if (!isReelTemplateId(style)) return 'spoken'
  const t = reelTemplate(style)
  if (templateHasVoice(t)) return 'spoken'
  return t.textStyle === 'intro' || t.textStyle === 'clean' ? 'none' : 'screen'
}

/** Giriş yazısında satır sonu anlamlıdır (başlık / açıklama); okunan metinde boşluklar tekleşir. */
export function tidyVoiceText(text: string, kind: VoiceTextKind): string {
  return kind === 'intro' ? text.replace(/[ \t]+/g, ' ').trim() : text.replace(/\s+/g, ' ').trim()
}

/** Onaylanamayacak metnin nedeni; uygunsa null. */
export function voiceTextProblem(text: string, kind: VoiceTextKind = 'spoken'): string | null {
  const t = tidyVoiceText(text, kind)
  if (!t) return 'Metin boş.'
  if (t.length > VOICE_TEXT_MAX) return `Metin çok uzun: ${t.length} karakter, en fazla ${VOICE_TEXT_MAX}.`
  if (kind === 'intro') return null
  if (t.length < VOICE_TEXT_MIN) return `Metin çok kısa: en az ${VOICE_TEXT_MIN} karakter yazın.`
  if (/[#@]|https?:|\p{Extended_Pictographic}/u.test(t)) return 'Metinde bağlantı, #, @ ya da emoji olamaz; seslendirme bunları okuyamaz.'
  return null
}

/** Yaklaşık okuma süresi (≈ 14 karakter / sn) */
export const voiceTextSeconds = (text: string): number => Math.round(text.trim().length / 14)
