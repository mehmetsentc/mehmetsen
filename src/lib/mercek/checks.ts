/** Yayın öncesi kontroller (saf). Kodla denetlenebilenler burada; kalanını editör tek tek işaretler. */
import { contentType } from './config'
import type { Media, Scene } from './shots'

export const HUMAN_CHECKS = {
  titleMatch: 'Başlık, metnin ve kanıtların taşıdığından fazlasını söylemiyor',
  claimLanguage: 'İddia, olgu ve yorum birbirinden ayrılmış; iddialar sahibine atfedilmiş',
  legal: 'Masumiyet karinesi, hakaret ve kişisel veri yönünden okundu',
} as const
/** "Kendi araştırmam" dosyasında MERCEK iddia denetimi yapmaz; olguları editör kendi malzemesiyle karşılaştırıp işaretler. */
export const OWN_CHECKS = { ...HUMAN_CHECKS, facts: 'Metindeki ad, tarih ve rakamları kendi araştırmam ve belgelerimle karşılaştırdım' } as const
export type HumanCheck = keyof typeof OWN_CHECKS
export const REPLY_STATES = { UNSET: 'Karar verilmedi', NOT_NEEDED: 'Cevap hakkı gerekmiyor', REQUESTED: 'Görüş istendi, yanıt bekleniyor', RECEIVED: 'Yanıt alındı ve metne girdi', NO_ANSWER: 'Görüş istendi, yanıt gelmedi; metinde yazıyor' } as const
export type ReplyState = keyof typeof REPLY_STATES
export type Checks = { human?: Partial<Record<HumanCheck, boolean>>; reply?: ReplyState; replyNote?: string }
export type Meta = { claims?: string[]; sources?: string[]; removedClaims?: number; socialCaption?: string; alternativeTitles?: string[]; seconds?: number; voiceProfile?: string; profile?: string; cps?: number; coverText?: string; aspect?: string; scenes?: Scene[]; media?: Media[]; /** yalnız kapatılınca yazılır */ autoEdit?: false; ai?: boolean; warnings?: string[] }
export type Finding = { id: string; ok: boolean; text: string; block: boolean }

const RISKY: Array<[RegExp, string]> = [
  [/(?<!\p{L})(hırsız|dolandırıcı|katil|sahtekâr|sahtekar|vatan haini|şerefsiz|alçak|ahlaksız|namussuz)(?!\p{L})/iu, 'suçlayıcı ya da aşağılayıcı ifade'],
  [/(?<!\p{L})(suçlu olduğu kesin|suçu sabit|kesinlikle suçlu|kanıtlanmış suçlu)/iu, 'hüküm kesinleşmeden suçluluk ifadesi'],
  [/(?<!\d)\d{11}(?!\d)/, '11 haneli kimlik/telefon numarası'],
  [/(?<!\d)0?5\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}(?!\d)/, 'telefon numarası'],
]
export function riskyPhrases(text: string): string[] {
  return RISKY.flatMap(([r, why]) => { const m = r.exec(text); return m ? [`${why}: “${/\d/.test(m[0]) ? '•••' : m[0]}”`] : [] })
}

type C = { type: string; title: string; spot: string; body: string; meta: Meta; checks: Checks }
export function runChecks(c: C, claims: Map<string, { status: string; main: boolean; kind: string; text: string }>, sources: Map<string, { verification: string }>, own = false): Finding[] {
  const human = own ? OWN_CHECKS : HUMAN_CHECKS
  const used = (c.meta.claims ?? []).map((id) => claims.get(id)).filter((x) => !!x)
  const src = (c.meta.sources ?? []).map((id) => sources.get(id)).filter((x) => !!x)
  const readable = src.filter((s) => ['READ', 'QUOTE_OK', 'CONFIRMED'].includes(s.verification))
  const refuted = used.filter((x) => x.status === 'REFUTED')
  const shaky = used.filter((x) => x.main && x.kind === 'FACT' && x.status !== 'VERIFIED')
  const soft = used.filter((x) => x.status !== 'VERIFIED' && !refuted.includes(x)).length
  const risky = riskyPhrases(`${c.title}\n${c.spot}\n${c.body}`)
  const h = c.checks.human ?? {}
  const reply = c.checks.reply ?? 'UNSET'
  return [
    { id: 'sources', block: true, ok: readable.length > 0 && readable.length === src.length, text: !src.length ? 'İçeriğe bağlı kaynak yok' : readable.length === src.length ? `${src.length} kaynak okunmuş durumda` : `${src.length - readable.length} kaynak okunamamış ya da reddedilmiş` },
    ...(own && !used.length ? [] : [{ id: 'mainClaims', block: true, ok: used.length > 0 && !shaky.length && !refuted.length, text: !used.length ? 'İçerik dosyadaki hiçbir iddiaya bağlı değil' : refuted.length ? `${refuted.length} çürütülmüş iddia kullanılmış` : shaky.length ? `${shaky.length} ana iddia doğrulanmamış` : 'Ana iddialar doğrulanmış' }]),
    { id: 'softClaims', block: false, ok: soft === 0, text: soft ? `${soft} doğrulanmamış iddia kullanılıyor; metinde atıfla yazılmış olmalı` : 'Doğrulanmamış iddia kullanılmıyor' },
    { id: 'risky', block: false, ok: !risky.length, text: risky.length ? `Dikkat: ${risky.join('; ')}` : 'Riskli ifade taramasında bulgu yok' },
    { id: 'reply', block: true, ok: reply !== 'UNSET' && reply !== 'REQUESTED', text: `Cevap hakkı: ${REPLY_STATES[reply]}` },
    ...(Object.entries(human) as Array<[HumanCheck, string]>).map(([id, text]) => ({ id, block: true, ok: h[id] === true, text })),
  ]
}
/** Haber Masası'na gidebilen türler: video metni ve sosyal gönderi haber olarak kaydedilmez. */
export const canBecomeNews = (type: string) => contentType(type)?.group !== 'VIDEO' && type !== 'SOSYAL_GONDERI' && !!contentType(type)
