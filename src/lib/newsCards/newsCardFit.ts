/**
 * Haber kartı şablonu ↔ haber uyumu (saf; I/O yok).
 *
 * Denetim bulgusu (P0): hassas bir haberde (ölüm, yaralanma, kaza, afet, şiddet) «Sağlık bilgisi seti»,
 * «Doğru mu, yanlış mı?» gibi bilgi / liste şablonları seçilebiliyordu. Öneri doğru olsa da elle seçim
 * denetlenmiyordu. Kural artık tek yerde: öneri de, elle seçim de, çizim de bu fonksiyondan geçer.
 *
 * - «Manşet kartı» her haberde uygundur (güvenli varsayılan; elle paylaşım akışları onu kullanır).
 * - Hassas haberde yalnız Manşet ve (vefat bilgisi varsa) Vefat / anma kartı açıktır.
 * - Konuya özel şablonlar (skor, hava, tarım, sağlık, vefat) ilgisiz haberde kapalıdır.
 *
 * `classifySensitivity` eşikleri DEĞİŞMEZ (sosyal otomasyon ve seslendirme de onu kullanır); burada yalnız
 * karta özel, daha temkinli bir katman vardır. Bu kural paylaşımı engellemez; yalnız uygunsuz ŞABLONU kapatır.
 */
import { extractScore, extractWeather, plainText, type NewsCardInput, type NewsCardTemplate } from './newsCardModel'

export type CardFitInput = NewsCardInput & {
  categoryId?: string | null
  /** classifySensitivity(...).level — 2 ve üstü: ölüm / ağır şiddet / intihar / istismar */
  sensitivityLevel?: number
}

export type CardFit = { ok: true } | { ok: false; reason: string }

const fold = (s: string) =>
  s.toLocaleLowerCase('tr-TR').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')

/** Kelime başı eşleşmesi: «kazanç», «selam», «yangıoğlu» gibi sözcükler tetiklemez. */
const W = (src: string) => new RegExp(`(?<![a-z0-9])(?:${src})`)

const DEATH = W('oldu(?![a-z])|olu(?![a-z])|olen|olum|hayatini kaybet|yasamini yitir|can verdi|vefat|cenaze|son yolculug|toprakla verildi|topraga verildi|anma toreni|hayata gozlerini|sehit|ceset|cesed|cansiz beden|oldurul|katledil')
/** Karta özel ağır konu katmanı (başlık + özet): hafif yaralanmalı kaza da bilgi şablonuna uygun değildir. */
const GRAVE = W(
  'yarali|yaralandi|yaralanan|kaza(?:si|sinda|da|lar|ya|yi|nin)?(?![a-z])|kazada|yangin|deprem|sel (?:felaketi|baskini|sulari)|selde|su baskini|heyelan|cig (?:dustu|felaketi)|patlama|saldiri|teror|bombal|cinayet|bicakla|silahla|vuruldu|darp|linc|taciz|istismar|tecavuz|intihar|facia|afet|enkaz|zehirlen|boguldu|bogulma|kayip (?:cocuk|kiz|kisi|genc)|kacirildi|gocuk|yikildi(?![a-z])',
)
const SPORT = W('spor|futbol|basketbol|voleybol|mac(?![a-z])|maci|lig(?![a-z])|ligi|derbi|gol(?![a-z])')
const WEATHER = W('meteoroloji|hava durumu|sicaklik|saganak|kar yagisi|yagis|firtina|sari kod|turuncu kod|kirmizi kod|don uyarisi|ruzgar')
const FARM = W('tarim|ciftci|hasat|ekim(?![a-z])|ekimi|budama|sulama|uretici|fidan|tohum|gubre|sera(?![a-z])|hayvancilik|bahce')
const HEALTH = W('saglik|hastalik|uzman|doktor|hekim|beslenme|tedavi|belirti|asi(?![a-z])|grip|bagisiklik|diyet|vitamin|uyku|egzersiz|kanser|diyabet|tansiyon|kalp')

const UNFIT_SERIOUS = 'Hassas haber (ölüm, yaralanma, kaza, afet ya da şiddet): bilgi, liste ve skor şablonları kullanılmaz. Manşet kartını seçin.'

export function isSeriousForCards(n: CardFitInput): boolean {
  if ((n.sensitivityLevel ?? 0) >= 2) return true
  return GRAVE.test(fold(`${n.title} ${n.summary ?? ''}`))
}

function hasDeath(n: CardFitInput): boolean {
  return DEATH.test(fold(`${n.title} ${n.summary ?? ''} ${plainText(n.body ?? '').slice(0, 600)}`))
}

/** Bu şablon bu haberde kullanılabilir mi? Kullanılamıyorsa editöre gösterilecek açık neden döner. */
export function cardTemplateFit(t: NewsCardTemplate, n: CardFitInput): CardFit {
  if (t === 'manset') return { ok: true }
  if (t === 'vefat') return hasDeath(n) ? { ok: true } : { ok: false, reason: 'Haberde vefat ya da anma bilgisi yok; bu şablon yalnız vefat haberleri içindir.' }
  if (isSeriousForCards(n)) return { ok: false, reason: UNFIT_SERIOUS }
  const cat = fold(`${n.categoryId ?? ''} ${n.categoryLabel ?? ''}`)
  const head = fold(`${n.title} ${n.summary ?? ''}`)
  const text = plainText(`${n.title}. ${n.summary ?? ''} ${n.body ?? ''}`)
  if (t === 'skor') return SPORT.test(`${cat} ${head}`) || extractScore(text) ? { ok: true } : { ok: false, reason: 'Spor ya da maç haberi değil; skor kartı bu habere uygun değil.' }
  if (t === 'hava') {
    const w = extractWeather(text, n.cityName ?? '')
    return WEATHER.test(`${cat} ${head}`) || w?.temp ? { ok: true } : { ok: false, reason: 'Hava durumu haberi değil; hava kartı bu habere uygun değil.' }
  }
  if (t === 'tarim-takvimi') return FARM.test(`${cat} ${head}`) ? { ok: true } : { ok: false, reason: 'Tarım haberi değil; tarım takvimi bu habere uygun değil.' }
  if (t === 'saglik-seti') return HEALTH.test(`${cat} ${head}`) ? { ok: true } : { ok: false, reason: 'Sağlık konulu haber değil; sağlık bilgisi seti bu habere uygun değil.' }
  // «Doğru mu, yanlış mı?», «Mevsimsel rehber», «Rakamlarla»: konu bağımsız biçimler (hassas haber yukarıda elendi).
  return { ok: true }
}

/** Önerilen şablon uygun değilse güvenli varsayılan: Manşet kartı. */
export function safeCardTemplate(suggested: NewsCardTemplate, n: CardFitInput): NewsCardTemplate {
  return cardTemplateFit(suggested, n).ok ? suggested : 'manset'
}
