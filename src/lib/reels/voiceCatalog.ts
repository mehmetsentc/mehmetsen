/**
 * SES GALERİSİ (8 Ara 2026) — seslendirme seslerinin vitrini: her sesin sunucu adı, sağlayıcısı,
 * kalite / ücret notu, karakter etiketleri (neşeli, coşkulu, anlatı…) ve çizilmiş avatar tarifi.
 *
 * Karakter etiketleri:
 *  - Chirp 3 HD: Google'ın kendi ses tanımları (Aoede «breezy», Charon «informative», Fenrir «excitable»,
 *    Kore «firm», Leda «youthful», Orus «firm», Puck «upbeat», Zephyr «bright») Türkçeye çevrildi.
 *  - WaveNet / Standart: Google tanım vermez; etiketler NaHaber seslendirme tarzlarında (voiceTones)
 *    hangi haberlerde kullanıldığından gelir.
 * Saf modül (tarayıcı + sunucu).
 */
import { tierForVoice } from './ttsQuotaRules'

export const VOICE_MOODS = [
  { id: 'haber', label: 'Haber spikeri' },
  { id: 'anlati', label: 'Anlatı' },
  { id: 'neseli', label: 'Neşeli' },
  { id: 'coskulu', label: 'Coşkulu' },
  { id: 'sakin', label: 'Sakin' },
  { id: 'genc', label: 'Genç' },
  { id: 'ciddi', label: 'Ciddi' },
] as const
export type VoiceMood = (typeof VOICE_MOODS)[number]['id']

export type AvatarLook = {
  skin: string
  hair: string
  /** kisa | uzun | topuz | kivircik | kel | atkuyrugu */
  style: 'kisa' | 'uzun' | 'topuz' | 'kivircik' | 'kel' | 'atkuyrugu'
  bg: [string, string]
  /** kulaklik | gozluk | yok */
  extra?: 'kulaklik' | 'gozluk' | 'sakal'
  shirt: string
}

export type VoiceEntry = {
  voice: string
  name: string
  gender: 'kadin' | 'erkek'
  moods: VoiceMood[]
  /** kısa karakter tanımı (kartta altta) */
  traits: string
  /** hangi haberlerde iyi */
  bestFor: string
  avatar: AvatarLook
}

const L = (skin: string, hair: string, style: AvatarLook['style'], bg: [string, string], shirt: string, extra?: AvatarLook['extra']): AvatarLook => ({ skin, hair, style, bg, shirt, extra })

const WAVENET: Array<Omit<VoiceEntry, 'voice'> & { letter: string }> = [
  { letter: 'A', name: 'Ayla', gender: 'kadin', moods: ['haber', 'anlati', 'ciddi'], traits: 'Net, güven veren, tarafsız', bestFor: 'Siyaset, eğitim, kültür, genel haber', avatar: L('#F1C7A5', '#3B2416', 'uzun', ['#1E3A8A', '#3B82F6'], '#0F172A') },
  { letter: 'B', name: 'Burak', gender: 'erkek', moods: ['ciddi', 'sakin', 'haber'], traits: 'Ağırbaşlı, sakin, tok', bestFor: 'Ekonomi, asayiş, vefat haberleri', avatar: L('#E0B08A', '#1F1F1F', 'kisa', ['#334155', '#64748B'], '#1E293B', 'sakal') },
  { letter: 'C', name: 'Ceren', gender: 'kadin', moods: ['neseli', 'sakin'], traits: 'Sıcak, samimi, gülümseyen', bestFor: 'Magazin, sağlık, tarım, yaşam', avatar: L('#F6D2B8', '#A0522D', 'atkuyrugu', ['#DB2777', '#F472B6'], '#831843') },
  { letter: 'D', name: 'Damla', gender: 'kadin', moods: ['haber', 'coskulu'], traits: 'Enerjik, hızlı, net', bestFor: 'Son dakika, yerel, hava durumu', avatar: L('#EBC09C', '#111827', 'topuz', ['#B91C1C', '#EF4444'], '#7F1D1D') },
  { letter: 'E', name: 'Emir', gender: 'erkek', moods: ['coskulu', 'genc'], traits: 'Canlı, güçlü, tempolu', bestFor: 'Spor, teknoloji, afet bilgilendirme', avatar: L('#D9A27A', '#3F2A1D', 'kivircik', ['#047857', '#10B981'], '#064E3B', 'kulaklik') },
]

const CHIRP: Array<Omit<VoiceEntry, 'voice'> & { id: string }> = [
  { id: 'Charon', name: 'Kaan', gender: 'erkek', moods: ['anlati', 'haber', 'sakin'], traits: 'Bilgilendirici, anlatıcı (Google: informative)', bestFor: 'Belgesel, analiz, uzun anlatım', avatar: L('#C98E66', '#2B2B2B', 'kisa', ['#1E293B', '#475569'], '#0F172A', 'gozluk') },
  { id: 'Kore', name: 'Kübra', gender: 'kadin', moods: ['ciddi', 'haber'], traits: 'Kararlı, otoriter (Google: firm)', bestFor: 'Ana haber, resmî açıklama', avatar: L('#F0C29E', '#1C1917', 'uzun', ['#7C2D12', '#EA580C'], '#431407') },
  { id: 'Orus', name: 'Oğuz', gender: 'erkek', moods: ['ciddi', 'sakin'], traits: 'Kararlı, olgun (Google: firm)', bestFor: 'Yorum, ekonomi, ciddi konular', avatar: L('#E3B48C', '#6B7280', 'kisa', ['#3F3F46', '#71717A'], '#18181B', 'sakal') },
  { id: 'Fenrir', name: 'Efe', gender: 'erkek', moods: ['coskulu', 'genc'], traits: 'Heyecanlı, coşkulu (Google: excitable)', bestFor: 'Spor, maç özeti, kampanya', avatar: L('#D69B73', '#78350F', 'kivircik', ['#C2410C', '#F59E0B'], '#7C2D12') },
  { id: 'Puck', name: 'Pamir', gender: 'erkek', moods: ['neseli', 'coskulu', 'genc'], traits: 'Neşeli, enerjik (Google: upbeat)', bestFor: 'Gençlik, müzik, eğlence, vlog', avatar: L('#F2C9A6', '#FBBF24', 'kisa', ['#7C3AED', '#A78BFA'], '#4C1D95', 'kulaklik') },
  { id: 'Aoede', name: 'Ada', gender: 'kadin', moods: ['sakin', 'anlati'], traits: 'Ferah, rahat (Google: breezy)', bestFor: 'Gezi, yaşam, hikâye anlatımı', avatar: L('#F7D7BF', '#92400E', 'uzun', ['#0E7490', '#22D3EE'], '#164E63') },
  { id: 'Leda', name: 'Lale', gender: 'kadin', moods: ['genc', 'neseli'], traits: 'Genç, canlı (Google: youthful)', bestFor: 'Gençlik, sosyal medya, vlog', avatar: L('#F3CBAA', '#EC4899', 'atkuyrugu', ['#BE185D', '#F9A8D4'], '#831843') },
  { id: 'Zephyr', name: 'Zeynep', gender: 'kadin', moods: ['neseli', 'coskulu'], traits: 'Parlak, neşeli (Google: bright)', bestFor: 'Magazin, kutlama, etkinlik', avatar: L('#EDBE98', '#F59E0B', 'topuz', ['#CA8A04', '#FDE047'], '#713F12') },
]

export const VOICE_CATALOG: VoiceEntry[] = [
  ...WAVENET.map(({ letter, ...e }) => ({ ...e, voice: `tr-TR-Wavenet-${letter}` })),
  ...CHIRP.map(({ id, ...e }) => ({ ...e, voice: `tr-TR-Chirp3-HD-${id}` })),
  ...WAVENET.map(({ letter, ...e }) => ({ ...e, name: `${e.name} (standart)`, traits: `${e.traits} · daha düz okuma`, voice: `tr-TR-Standard-${letter}` })),
]

const BY_VOICE = new Map(VOICE_CATALOG.map((v) => [v.voice, v]))
export const voiceEntry = (voice: string | null | undefined): VoiceEntry | null => (voice ? BY_VOICE.get(voice) ?? null : null)

/** «Google · WaveNet · ayda 4 milyon karakter ücretsiz» */
export function voiceProvider(voice: string): { provider: string; quality: string; cost: string; paid: boolean } {
  const tier = tierForVoice(voice)
  if (tier === 'chirp') return { provider: 'Google', quality: 'Chirp 3 HD', cost: 'ayda 1 milyon karakter ücretsiz, sonrası ücretli', paid: true }
  if (tier === 'wavenet') return { provider: 'Google', quality: 'WaveNet', cost: 'ayda 4 milyon karakter ücretsiz', paid: false }
  if (tier === 'standard') return { provider: 'Google', quality: 'Standart', cost: 'ayda 4 milyon karakter ücretsiz', paid: false }
  return { provider: 'Google', quality: tier, cost: 'ayda 1 milyon karakter ücretsiz, sonrası ücretli', paid: true }
}
