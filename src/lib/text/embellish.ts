/**
 * Haberde yazmayan süs ve teselli (canlı Şemdinli denemesi, 29 Ara 2026): «Yürekleri ağza getiren olayda kimse
 * yaralanmazken, 3 evde maddi hasar meydana geldi.» Haber ne bu benzetmeyi ne de yaralanan olmadığını yazıyordu.
 * Saf modül: yapay zekâ çağrısı yok, sunucu bağımlılığı yok.
 */
const low = (s: string): string => s.toLocaleLowerCase('tr-TR').replace(/[’`´]/g, "'").replace(/\s+/g, ' ')
const capital = (s: string): string => s.replace(/^\p{L}/u, (c) => c.toLocaleUpperCase('tr-TR'))

/** Adın önüne konan benzetmeler. İkinci alan haberde aranır; haber kendisi söylüyorsa söz kalır. */
const ORNAMENTS: ReadonlyArray<readonly [string, string]> = [
  ['yürekleri (?:ağza|ağıza|ağızlara) getiren', 'yürekleri ağ'],
  ['yürek(?:leri)? (?:burkan|dağlayan|sızlatan)', 'yürek'],
  ['kan donduran', 'kan dondur'],
  ['tüyler(?:i)? (?:diken diken eden|ürperten)', 'tüyler'],
  ['nefesleri kesen|nefes kesen', 'nefes'],
  ['(?:bir anda )?neye uğradığını şaşıran|(?:bir anda )?neye uğradıklarını şaşıran', 'neye uğra'],
  ['görenleri (?:hayrete düşüren|şaşkına çeviren|hayran bırakan)', 'görenleri'],
  ['film sahnelerini (?:aratmayan|andıran)', 'film sahne'],
  ['akıllara durgunluk veren', 'durgunluk'],
  ['dehşet saçan', 'dehşet'],
]

const NONE = '(?:yok|(?:olma|yaşanma|bulunma|yaralanma)(?:dı|mış|zken|mıştı|dığı|yan)|bulunmuyor|olmuyor|bulunmazken)'
/** «can kaybı yaşanmazken» da «can kaybı yaşanmadı» kadar kesin bilgidir */
export const NO_DEATH = new RegExp(`(?:can kaybı|ölen|hayatını kaybeden)[^.!?]{0,30}${NONE}`, 'u')
export const NO_INJURY = new RegExp(`(?:yaralanan|yaralı|yaralanma)[^.!?]{0,20}${NONE}|kimse(?:nin|ye|de)?(?: \\p{L}+)? (?:yaralanma|yara alma|zarar görme|(?:bir ?şey|bir şey) olma)(?:dı|di|mış|miş|zken|dığı|diği|yan|yen)|(?:burnu|burnunun)[^.!?]{0,8} kanama`, 'u')

/** «Kimsenin yaralanmadığı olayda, …», «can kaybı yaşanmayan yangında, …»: ada bağlı biçim */
const SOOTHING_NOUN = /(?<!\p{L})(?:hiç )?(?:kimsenin (?:yaralanmadığı|yara almadığı|zarar görmediği)|(?:can kaybı|yaralanma|ölen|yaralanan)(?:(?: ya da| veya| ve) (?:yaralanan|yaralanma))?(?:ın|nın)? (?:yaşanmayan|olmayan|bulunmayan|yaşanmadığı|olmadığı|bulunmadığı))\s+(?=(?:olay|kaza|yangın|patlama|çökme|sel|deprem)\p{L}*)/giu
const SOOTHING = "(?:hiç kimse|kimse|yaralanan|yaralanma|can kaybı|ölen)(?:\\s+(?:ya da|veya|ve)\\s+(?:yaralanan|yaralanma|can kaybı))?"
/** «kimse yaralanmazken, …»: yan cümle çıkar, haberin yazdığı sonuç kalır */
const SOOTHING_CLAUSE = new RegExp(`(?<!\\p{L})${SOOTHING}\\s+(?:\\p{L}+\\s+)?(?:yaralanmaz|olmaz|yaşanmaz|bulunmaz)ken,?\\s+`, 'giu')
/** «… çıktı ve kimse yaralanmadı.» */
const SOOTHING_TAIL = new RegExp(`(?:,|\\s+ve|\\s+ancak|,\\s*ancak)\\s+${SOOTHING}\\s+(?:yaralanmadı|olmadı|yaşanmadı|bulunmuyor)(?=[.!]$)`, 'iu')

export function dropEmbellishment(sentence: string, source: string): string {
  const all = low(source)
  let out = sentence
  for (const [form, root] of ORNAMENTS) {
    if (all.includes(root)) continue
    out = out.replace(new RegExp(`(?<!\\p{L})(?:adeta\\s+)?(?:${form})\\s+(?=\\p{L}|\\d)`, 'giu'), '')
  }
  const unsaid = (x: string): boolean => (NO_INJURY.test(low(x)) && !NO_INJURY.test(all)) || (NO_DEATH.test(low(x)) && !NO_DEATH.test(all))
  out = out.replace(SOOTHING_NOUN, (m) => (unsaid(m) ? '' : m)).replace(SOOTHING_CLAUSE, (m) => (unsaid(m) ? '' : m)).replace(SOOTHING_TAIL, (m) => (unsaid(m) ? '' : m))
  return out === sentence ? sentence : capital(out.trim())
}
