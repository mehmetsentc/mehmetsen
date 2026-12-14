/**
 * K40 — Gelen kutusu metinlerinin AI sağlayıcılarına gönderilmesi için sunucu tarafı politika.
 *
 * Güvenli varsayılanlar (ortam değişkeni verilmezse):
 * - Özel mesajlar (DM) AI'ya GÖNDERİLMEZ. Açmak için: SOCIAL_INBOX_AI_DM=1.
 * - Yorumlar yalnız editörün elle istediği taslakta gönderilir (`manual_editor`); arka plan
 *   işçisi yorumları AI'ya göndermez. Değiştirmek için: SOCIAL_INBOX_AI_COMMENTS=off|manual|all.
 * - Yalnız izin listesindeki sağlayıcılar kullanılır. Varsayılan: gemini.
 *   Değiştirmek için: SOCIAL_INBOX_AI_PROVIDERS=gemini,groq (geçersiz adlar yok sayılır).
 * - Gönderilen her metinde e-posta, telefon, TC kimlik, IBAN, kart numarası, bağlantı ve
 *   @kullanıcı adları maskelenir. Sağlayıcıya ham kişisel veri gitmez.
 *
 * AI kapalıyken gelen kutusu sabit şablonlara düşer (mevcut davranış); hiçbir şey uydurulmaz.
 * Haber üretim AI'si bu politikadan etkilenmez: yalnız `social_inbox` ajanı bunu kullanır.
 */
import type { RouterProviderId } from '@/lib/ai/router/types'

export type InboxAiKind = 'comment' | 'dm'
export type InboxAiLane = 'manual_editor' | 'automated'

export type InboxAiDecision =
  | { allowed: true; providers: RouterProviderId[] }
  | { allowed: false; reason: 'dm_disabled' | 'comments_disabled' | 'automated_comments_disabled' | 'no_allowed_provider' }

const KNOWN_PROVIDERS: readonly RouterProviderId[] = ['gemini', 'groq', 'openrouter', 'deepseek']
const DEFAULT_PROVIDERS: RouterProviderId[] = ['gemini']

type Env = Record<string, string | undefined>

export function allowedInboxProviders(env: Env = process.env): RouterProviderId[] {
  const raw = env.SOCIAL_INBOX_AI_PROVIDERS?.trim()
  if (!raw) return [...DEFAULT_PROVIDERS]
  const list = raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s): s is RouterProviderId => (KNOWN_PROVIDERS as readonly string[]).includes(s))
  return Array.from(new Set(list))
}

export function inboxAiDecision(kind: InboxAiKind, lane: InboxAiLane, env: Env = process.env): InboxAiDecision {
  if (kind === 'dm') {
    if (env.SOCIAL_INBOX_AI_DM?.trim() !== '1') return { allowed: false, reason: 'dm_disabled' }
  } else {
    const mode = (env.SOCIAL_INBOX_AI_COMMENTS?.trim().toLowerCase() || 'manual') as string
    if (mode === 'off') return { allowed: false, reason: 'comments_disabled' }
    if (mode !== 'all' && lane !== 'manual_editor') return { allowed: false, reason: 'automated_comments_disabled' }
  }
  const providers = allowedInboxProviders(env)
  if (providers.length === 0) return { allowed: false, reason: 'no_allowed_provider' }
  return { allowed: true, providers }
}

const PATTERNS: Array<[RegExp, string]> = [
  // Bağlantılar (NaHaber haber adresi ayrıca, maskelenmemiş alanda verilir)
  [/\bhttps?:\/\/\S+/gi, '[bağlantı]'],
  [/\bwww\.\S+/gi, '[bağlantı]'],
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[e-posta]'],
  // IBAN (TR + 24 hane, boşluklu olabilir) ve genel IBAN biçimi
  [/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,4})?\b/gi, '[iban]'],
  // Kart numarası: 13–19 hane, boşluk/tire ayraçlı
  [/\b(?:\d[ -]?){13,19}\b/g, '[numara]'],
  // TC kimlik: 11 hane
  [/\b\d{11}\b/g, '[numara]'],
  // Telefon: +90 / 0 ile başlayan ya da 10+ haneli, ayraçlı diziler
  [/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{2}[\s.-]?\d{2}\b/g, '[telefon]'],
  [/@[A-Za-z0-9._]{2,30}/g, '@[kullanıcı]'],
]

/** Kişisel bilgiyi maskeler; maskelenen alan sayısını da döndürür (test ve günlük için, değer döndürmez). */
export function redactForAi(text: string): { text: string; redactions: number } {
  let out = text
  let redactions = 0
  for (const [re, replacement] of PATTERNS) {
    out = out.replace(re, () => {
      redactions++
      return replacement
    })
  }
  return { text: out, redactions }
}
