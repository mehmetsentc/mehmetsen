/**
 * VOICE DIRECTOR — iddia defteri ve bağımsız doğrulama (26 Ara 2026 master talimatı, bölüm 11 ve 17).
 * Seslendirmenin her cümlesi haberdeki dayanağıyla eşlenir. Yazan yapay zekâya güvenilmez; tamamı kuralla ve yerelde çalışır.
 */
import { contentStems, sentencesOf, sourceNumbers } from '../director'
import { detectStatus, statusConflict, type EventStatus } from './eventStatus'

export type ClaimSource = { title: string; summary: string; body: string; facts?: string }
export type Claim = {
  id: string
  text: string
  /** Haberdeki dayanak cümle; yoksa null */
  sourceRef: string | null
  sourceType: 'baslik' | 'ozet' | 'haber' | 'ek' | null
  status: 'matched' | 'weak' | 'unsupported'
  attributionRequired: boolean
  eventStatus: EventStatus | null
}

const low = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[’`´]/g, "'").replace(/\s+/g, ' ').trim()
const CLAIM = /iddia|öne sür|ileri sür|savun|suçla|şüphe/u

/** Cümle cümle dayanak: ortak sözcük kökü oranı en yüksek haber cümlesi. */
export function claimLedger(text: string, src: ClaimSource): Claim[] {
  const pool = (([['baslik', src.title], ['ozet', src.summary], ['haber', src.body], ['ek', src.facts ?? '']] as const)).flatMap(([type, t]) =>
    sentencesOf(t.replace(/\s+/g, ' ').trim()).map((s) => ({ type, s, stems: contentStems(low(s)) })))
  const every = new Set(pool.flatMap((p) => [...p.stems]))
  return sentencesOf(text.replace(/\s+/g, ' ').trim()).map((s, n) => {
    const stems = [...contentStems(low(s))]
    let best: (typeof pool)[number] | null = null
    let score = 0
    for (const p of pool) {
      const k = stems.length ? stems.filter((x) => p.stems.has(x)).length / stems.length : 0
      if (k > score) [best, score] = [p, k]
    }
    const whole = stems.length ? stems.filter((x) => every.has(x)).length / stems.length : 1
    const status = score >= 0.45 || whole >= 0.7 ? 'matched' : whole >= 0.35 ? 'weak' : 'unsupported'
    return {
      id: `c${n + 1}`, text: s, sourceRef: status === 'unsupported' ? null : best?.s ?? null, sourceType: status === 'unsupported' ? null : best?.type ?? null, status,
      attributionRequired: !!best && CLAIM.test(low(best.s)), eventStatus: detectStatus(s)?.id ?? null,
    }
  })
}

const MONTHS = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık']
function dates(t: string): Set<string> {
  const out = new Set<string>()
  for (const m of t.matchAll(/(?<!\d)(\d{1,2}) (ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık)(?!\p{L})/gu)) out.add(`${Number(m[1])}.${MONTHS.indexOf(m[2]!) + 1}`)
  for (const m of t.matchAll(/(?<!\d)(\d{1,2})[./](\d{1,2})[./]\d{4}/g)) out.add(`${Number(m[1])}.${Number(m[2])}`)
  // «12-14 Ocak», «12 ve 14 Ocak»: iki gün de o aya aittir
  for (const m of t.matchAll(/(?<!\d)(\d{1,2})\s*(?:-|–|ve|ile)\s*\d{1,2} (ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık)/gu)) out.add(`${Number(m[1])}.${MONTHS.indexOf(m[2]!) + 1}`)
  return out
}
const percents = (t: string) => new Set([...t.matchAll(/(?:yüzde\s+|%\s?)(\d+(?:[.,]\d+)?)/gu)].map((m) => m[1]!.replace('.', ',')))
const quotes = (t: string) => [...t.matchAll(/[“"«]([^”"»]{6,200})[”"»]/gu)].map((m) => low(m[1]!).replace(/[.,!?…]/g, '').trim())

// «Kameraya yansıdı», «güvenlik kamerası kaydetti», «kamera görüntüleri»: metnin kamera kaydı iddiası
const CAMERA = /kamera\p{L}*(?: \p{L}+)? (?:yansı|kayde|yakalan)|kamera (?:kayd|kayıt|görüntü)|kameraları(?:nca|na)|saniye saniye|anbean (?:kayd|görüntü)/u
/**
 * Haberin kamera kaydından gerçekten söz ettiği kalıplar. Tek başına «kaydedildi» (belirtildi), «video», «görüntülü görüştü»
 * ya da sayfadaki «görüntüleme» sayılmaz.
 */
const CAMERA_WORD = /kamerada(?!\p{L})|kamera[^.!?]{0,40}(?:yansı|kayde|kaydı|kayıt(?! cihaz)|görüntü(?!leme)|yakalan)|(?:yansı|kayde|kaydı|kayıt|görüntü(?!leme))[^.!?]{0,40}kamera(?! kayıt cihaz)/u
const FOOTAGE = /görüntülen(?!me)|(?<!uydu )görüntüler|(?:telefon|video)\p{L}* (?:kayde|kaydı|kayıt|çek|yansı)|kayda al|(?<!\p{L})an(?:ı|lar|ları)(?!\p{L})[^.!?]{0,30}kayded/u
const cameraInvented = (t: string, all: string) => CAMERA.test(t) && !CAMERA_WORD.test(all) && (/güvenlik kamera/u.test(t) || !FOOTAGE.test(all))
const NO_DEATH = /(?:can kaybı|ölen|hayatını kaybeden)[^.!?]{0,30}(?:yok|olmadı|yaşanmadı|bulunmuyor)/u
const NO_INJURY = /(?:yaralanan|yaralı|kimse yaralan)[^.!?]{0,20}(?:yok|olmadı|madı|bulunmuyor)/u

/** Haberde dayanağı olmayan kesin olgu; editör onayı olmadan kullanılmamalı. Bulunamazsa null. */
export function factProblem(text: string, src: ClaimSource): string | null {
  const t = low(text)
  const all = low(`${src.title}. ${src.summary}. ${src.body}. ${src.facts ?? ''}`)
  const st = statusConflict(text, all)
  if (st) return `Metin «${st.said.label}» diyor; haberde ${st.known ? `en ileri aşama «${st.known.label}»` : 'bu aşama yazmıyor'}.`
  if (cameraInvented(t, all)) return 'Haberde kamera görüntüsünden söz edilmiyor.'
  if (NO_DEATH.test(t) && !NO_DEATH.test(all)) return 'Haber can kaybı olmadığını yazmıyor.'
  if (NO_INJURY.test(t) && !NO_INJURY.test(all)) return 'Haber yaralanan olmadığını yazmıyor.'
  const pct = percents(all)
  const badPct = [...percents(t)].find((p) => !pct.has(p) && sourceNumbers(all).has(p.replace(/[.,]/g, '')))
  if (badPct) return `«yüzde ${badPct}» haberde yüzde olarak geçmiyor.`
  const known = dates(all)
  const badDate = [...dates(t)].find((d) => !known.has(d))
  if (badDate) {
    const [d, m] = badDate.split('.').map(Number)
    return `«${d} ${MONTHS[m! - 1]}» tarihi haberde yok.`
  }
  const flat = all.replace(/[.,!?…]/g, '')
  const badQuote = quotes(t).find((q) => !flat.includes(q))
  if (badQuote) return 'Tırnak içindeki söz haberde aynı biçimde geçmiyor.'
  return null
}

const CLICHES: Array<[RegExp, string]> = [
  [/(?<!\p{L})şok(?:e eden| gelişme| olay| iddia| karar| detay| görüntü| ayrılık)/u, 'şok'],
  [/akılalmaz|akıl almaz/u, 'akılalmaz'],
  [/facia(?:nın eşiğ|dan dönül|ya ramak)|az kalsın facia/u, 'facianın eşiği'],
  // maç öncesi haberde gerçek anlamıyla kullanılır (talimattaki 29. örnek)
  [/gözler(?![^.!?]*(?:maç|karşılaşma))[^.!?]{0,60}çevrildi/u, 'gözler çevrildi'],
  [/(?<!\p{L})müjde/u, 'müjde'],
  [/bomba transfer/u, 'bomba transfer'],
  [/korkunç son/u, 'korkunç son'],
  [/kan donduran/u, 'kan donduran'],
  [/zam yağmuru/u, 'zam yağmuru'],
  [/sosyal medya(?:yı)? (?:yıkıl|salla|yık)/u, 'sosyal medya yıkıldı'],
  [/(?:devamı|daha fazlası) için takip|takipte kal/u, 'devamı için takip et'],
]
export const clicheIn = (text: string): string | null => CLICHES.find(([re]) => re.test(low(text)))?.[1] ?? null
