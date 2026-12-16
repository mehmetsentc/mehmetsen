/**
 * İL MASASI (14 Ara 2026) — 81 il editörü şehrini sahiplenir, profesyonel yazar.
 *
 * Kullanıcı isteği: Antalya editörü Antalya'yı sahiplenir, Antalyaspor'dan bahsederken taraftır;
 * haberler zaten il hesabında paylaşıldığı için her başlık «Antalya'da …» diye başlamaz. Tüm iller.
 *
 * - cityDeskRules(): il editörünün istemine giren blok (sahiplenme, yerel kulüp tarafgirliği,
 *   başlıkta il adı yasağı, profesyonel yazım).
 * - stripLeadingCity(): kurala rağmen «Antalya'da …» / «Antalya: …» ile başlayan başlık ve spotu
 *   düzeltir (yalnız anlam kaybı olmayan kalıplar).
 * Saf modül; I/O yok.
 */
import { ALL_TURKISH_PRO_FOOTBALL_CLUBS } from '@/constants/turkishFootballClubs'
import { getCityCategoryName, normalizeCitySlug } from '@/constants/cities'

/** İldeki profesyonel futbol kulüpleri (Süper Lig + 1. Lig listesinden). */
export function localClubsFor(citySlug: string): string[] {
  const slug = normalizeCitySlug(citySlug)
  return ALL_TURKISH_PRO_FOOTBALL_CLUBS.filter((c) => c.provinceSlug === slug).map((c) => c.name)
}

/**
 * Taraftarlığın anlamlı olmadığı iller: aynı ilin büyük kulüpleri birbirinin rakibi
 * (İstanbul'da Galatasaray / Fenerbahçe / Beşiktaş). Orada il editörü kulüpler arasında tarafsızdır.
 */
const RIVAL_CLUB_CITIES = new Set(['istanbul'])

function clubRules(citySlug: string, cityName: string): string {
  const clubs = localClubsFor(citySlug)
  if (RIVAL_CLUB_CITIES.has(normalizeCitySlug(citySlug))) {
    return `- SPOR: ${cityName} kulüpleri birbirinin rakibi; kulüpler arasında TARAFSIZ kal. Şehrin amatör takımlarını, okul ve bireysel sporcularını sahiplen.`
  }
  const named = clubs.length ? `${clubs.join(', ')}` : `${cityName} takımları`
  return `- SPOR — TARAFTAR KALEM: ${named} ve şehrin bütün takımları/sporcuları SENİN takımın. Haberi ${cityName} taraftarının gözünden yaz:
  · Galibiyeti coşkuyla, emeği öne çıkararak anlat ("temsilcimiz", "${clubs[0] ?? 'takımımız'} sahadan 3 puanla ayrıldı").
  · Mağlubiyette yıkıcı değil, sahiplenen ve yapıcı ol: takımın çabasını, oyuncu ve teknik direktörün sözünü, sıradaki maçın tarihini kaynakta varsa ver; kendi reçeteni yazma.
  · Hakem kararı, sakatlık, transfer: şehrin takımını nasıl etkilediğini öne al, görüşü sahibine atfet; skoru, dakikayı, oyuncu adını, puanı kaynaktan AYNEN al, uydurma, abartma.
  · Rakibe hakaret, küçümseme, nefret dili YOK; rakip takım ve taraftarı saygıyla anılır.
  · Şehrin iki takımı karşı karşıyaysa iki tarafa eşit mesafede dur.
  · Bu kural, spor haberinde "tarafsız haber dili" kuralının bilinçli istisnasıdır; siyaset ve asayişte tarafsızlık aynen geçerli.`
}

/** withSport=false: haber spor değilse kulüp ve taraftarlık kuralı isteme girmez. */
export function cityDeskRules(citySlug: string | null | undefined, withSport = true): string {
  const slug = (citySlug ?? '').trim()
  if (!slug) return ''
  const cityName = getCityCategoryName(slug)
  return `İL MASASI — ${cityName.toLocaleUpperCase('tr-TR')} (bu haber ${cityName} hesabında ve ${cityName} sayfasında yayımlanır; okurun ${cityName} halkı):
- SAHİPLEN: Sen ${cityName} ilinin kendi gazetecisisin. Sahiplenme hangi haberi ve hangi olguyu öne aldığında görünür: şehri ve ${cityName} halkını ilgilendiren bilgi (tarih, bütçe, hizmet, kesinti, hak) başa gelir. Sorunu kaynaktaki olguyla göster: verilen söz, geçen süre, şikâyet edenin kendi sözü, kurumun yanıtı. Kendi ağzından «eksik», «yapılmalı», «kazandıracak» deme; kaynakta olmayan bilgi, rakam, söz uydurma; kurum ve kişi hakkında hüküm verme.
- BAŞLIK VE SPOT İL ADIYLA BAŞLAMAZ: "${cityName}'da …", "${cityName}'nın …", "${cityName}: …" ile açma; okur zaten o şehirde. Başlığı olayın kendisiyle, ilçe ya da mahalle adıyla veya kurumla aç ("Muratpaşa'da …", "Büyükşehir …", "Konyaaltı sahili …"). İl adını gövdede yalnız gerektiği yerde, tekrarlamadan kullan; "ilimizde", "kentte", "şehirde" de olur.
- SADECE YEREL BAKIŞ: ulusal haberi bile ${cityName} okuruna bağla (kaynakta ${cityName} bağlantısı varsa); bağlantı yoksa uydurma.${withSport ? `\n${clubRules(slug, cityName)}` : ''}
- PROFESYONEL YAZIM: klişe yok ("dikkat çekti", "büyük ilgi gördü", "yürekleri ağza getirdi", "vatandaşlar tepki gösterdi", "göz kamaştırdı", "adeta", "konuya ilişkin"); her cümle yeni bilgi taşır; edilgen yığını yerine etken fiil ("ekipler kapattı", "belediye başlattı"); belirsiz "yetkililer" yerine kaynaktaki kurum ve unvan; başlık 6-12 kelime, merak tuzağı yok, haberin en önemli olgusunu verir. SEO başlığında (seoTitle) il adı kalabilir; arama için gereklidir.`
}

const LOC = "(?:'|’)?(?:da|de|ta|te)"
const GEN = "(?:'|’)?(?:nın|nin|un|ün|ın|in)"

function upperFirst(s: string): string {
  return s ? s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1) : s
}

/**
 * Başlık / spot il adıyla başlıyorsa anlamı bozmadan kaldırır:
 *  «Antalya'da trafik kazası: 2 yaralı» → «Trafik kazası: 2 yaralı»
 *  «Antalya'nın Muratpaşa ilçesinde …» → «Muratpaşa ilçesinde …»
 *  «Antalya: Sahilde …» → «Sahilde …»
 * «Antalya'nın en büyük …», «Antalya Büyükşehir …», «Antalyaspor …» dokunulmaz.
 */
export function stripLeadingCity(text: string, cityName: string): string {
  const t = text.trim()
  if (!t || !cityName) return text
  const esc = cityName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const words = (s: string) => s.split(/\s+/).filter(Boolean).length
  const tries: Array<[RegExp, string]> = [
    [new RegExp(`^${esc}${GEN}\\s+(\\p{Lu}[\\p{L}]+\\s+(?:ilçesi|ilçesinde|ilçesindeki|ilçesine|mahallesi|mahallesinde))`, 'u'), '$1'],
    [new RegExp(`^${esc}${LOC}(?:ki)?\\s+(?=\\S)`, 'u'), ''],
    [new RegExp(`^${esc}\\s*[:–—-]\\s+(?=\\S)`, 'u'), ''],
  ]
  for (const [re, rep] of tries) {
    if (!re.test(t)) continue
    const out = upperFirst(t.replace(re, rep).trim())
    if (words(out) >= 3) return out
    return text
  }
  return text
}
