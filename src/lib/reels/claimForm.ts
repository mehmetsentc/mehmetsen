/**
 * İDDİA CÜMLESİ (26 Ara 2026, canlı Milas haberi): model iddia haberinde hemen her cümleyi «…dığı iddia edildi» ile
 * bitiriyor, öznenin ilgi ekini sık sık atlıyordu («Sahte polis, … altınlarını aldığı iddia edildi»). Bozuk cümle
 * «İddiaya göre sahte polis, … altınlarını aldı.» olur: iddia korunur, ek gerekmez. Doğru cümleye dokunulmaz. Saf modül.
 */
export const CLAIM_RULE =
  'İDDİA CÜMLESİ: suçlamayı "İddiaya göre" ile başlayan düz cümleyle söyle ("İddiaya göre sahte polis, yaşlı kadının altınlarını aldı."). ' +
  '"-dığı iddia edildi / öne sürüldü" ile biten cümle metinde en çok bir kez geçer ve öznesi ilgi eki alır ("sahte polisin … aldığı iddia edildi"). ' +
  'Her suçlama iddia olarak kalır; ama yer, saat, ihbar, ekiplerin gelişi gibi tartışmasız bilgiye "iddia edildi" ekleme. '

const PEOPLE = 'polis|jandarma|savcı|asker|doktor|öğretmen|avukat|memur|müdür|şoför|sürücü|vatandaş|kişi|kişiler|biri|şüpheli|şüpheliler|zanlı|zanlılar|sanık|şahıs|şahıslar|saldırgan|dolandırıcı|dolandırıcılar|hırsız|hırsızlar|kadın|adam|erkek|genç|çocuk|baba|anne|eşi|kardeşi|oğlu|kızı|çift|komşusu|arkadaşı|sevgilisi|yolcu|işçi|esnaf|patron|firma|şirket'
const END = /^(.*?)(\p{Ll}+)([dt])([ıiuü])(?:ğ[ıiuü]|k(lar|ler)[ıi])\s+(?:iddia edil(?:di|iyor)|(?:öne|ileri) sürül(?:dü|üyor))([.!]*)$/u
const HEAD = new RegExp(`(?:^|\\s)(?:${PEOPLE})$`, 'iu')
/** Cümleyi bölen bitmiş yüklem: «sürücü yakalandı, alkol aldığı …» */
const FINITE = /\p{Ll}[dt][ıiuü](?:lar|ler)?(?:,|\s+(?:ve|ama|ancak)\s)/u
const GENITIVE = /(?<!\p{L})\p{L}+['’]?(?:n?[ıiuü]n)(?!\p{L})/gu
/** «vatandaşın altınlarını», «kadının çantasına»: ilgi ekli sözcük eylemin öznesi değil, nesnenin sahibi */
const OWNED = /^\s+(?:[\p{L}\d]+\s+){0,5}?\p{L}+(?:[ıiuü]n|s[ıiuü]n)(?:[ıiuü]|[ae]|d[ae]n?)(?!\p{L})/u

/** Kişi yalın hâlde özne olmuş ama yüklem ilgi ekli özne istiyor. */
function bareSubject(sentence: string): RegExpExecArray | null {
  const m = END.exec(sentence)
  if (!m || m[2] === 'ol' || FINITE.test(m[1]!)) return null
  const comma = m[1]!.indexOf(',')
  if (comma < 0) return null
  const subject = m[1]!.slice(0, comma).trim()
  const rest = m[1]!.slice(comma + 1)
  const named = /(?:^|\s)\p{Lu}\p{Ll}+ \p{Lu}\p{Ll}+$/u.test(subject)
  if (subject.split(/\s+/).length > 9 || !(HEAD.test(subject) || named) || /^iddiaya göre/iu.test(subject)) return null
  for (const g of rest.matchAll(GENITIVE)) if (!OWNED.test(`${rest.slice(g.index + g[0].length)}`)) return null
  return m
}

const EVENT_CLAIM = /^((?:Olay|Kaza|Saldırı|Kavga|Yangın)(?:,)?\s.*(?:yaşan|meydana gel))(d)([ıiuü])ğ[ıiuü]\s+(?:iddia edil(?:di|iyor)|(?:öne|ileri) sürül(?:dü|üyor))([.!]*)$/u
const SELF_CALLED = /^(?:Kendi(?:si)?ni\s+)?((?:\p{L}+\s+){1,3}?)(diye|olarak)\s+tanıttığı\s+(kişi|şüpheli|şahıs|adam|kadın)(?!\p{L})/iu

export const brokenClaim = (sentence: string): boolean => !!bareSubject(sentence)

/** İlk sözcük özel ad değilse cümle içinde küçük harfle sürer. */
function inner(text: string, source: string): string {
  const word = text.split(/[\s,'’]/)[0]!
  const low = word.charAt(0).toLocaleLowerCase('tr-TR') + word.slice(1)
  const has = (w: string) => new RegExp(`(?<!\\p{L})${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\p{L})`, 'u').test(source)
  const common = new RegExp(`^(?:${PEOPLE}|bir|iki|üç|sahte|yaşlı|genç|kendisini|kendini|kendilerini|bu|o)$`, 'u').test(low)
  const proper = /^\S+['’]/u.test(text) || /^\p{Lu}{2}/u.test(word) || (!common && has(word) && !has(low)) || (!common && /^\p{Lu}\p{Ll}+ \p{Lu}/u.test(text))
  return proper ? text : low + text.slice(word.length)
}

/** «Olay … Mahallesi'nde iddia edildi.»: yüklemi düşmüş yer cümlesi */
const EVENT_NOWHERE = /^((?:Olay|Kaza|Saldırı|Kavga|Yangın)(?:,)?\s.*['’]n?[dt][ae])\s+(?:iddia edil(?:di|iyor)|(?:öne|ileri) sürül(?:dü|üyor))([.!]*)$/u
/** «Muğla'da polisim diyerek … aldığı iddia edildi.»: kimin yaptığı söylenmiyor */
const NOBODY = /^(\p{Lu}\p{Ll}+['’][dt][ae]\s+)?((?:\p{L}+\s+){0,3}?(?:diyerek|olduğunu söyleyerek|tanıtarak)\s+)(.*?)\p{Ll}+[dt][ıiuü]ğ[ıiuü]\s+(?:iddia edil(?:di|iyor)|(?:öne|ileri) sürül(?:dü|üyor))[.!]*$/iu
/** Girişte eylemi yapan yoksa «bir kişinin» eklenir; kaynak birden çok kişiden söz ediyorsa dokunulmaz. */
export function claimActor(first: string, source: string): string {
  const m = NOBODY.exec(first)
  if (!m || /(?:şüpheliler|kişiler|şahıslar|dolandırıcılar|zanlılar)/iu.test(source)) return first
  if (new RegExp(`(?<!\\p{L})(?:${PEOPLE})(?:,|\\s+$)`, 'iu').test(m[3]!) || /(?<!\p{L})(?:şüphelinin|zanlının|kişinin|şahsın|birinin|dolandırıcının|sanığın|polisin|saldırganın)(?!\p{L})/iu.test(m[3]!)) return first
  for (const g of m[3]!.matchAll(GENITIVE)) if (!OWNED.test(m[3]!.slice(g.index + g[0].length))) return first
  const place = m[1] ?? ''
  const rest = first.slice(place.length)
  return `${place}${place ? 'bir' : 'Bir'} kişinin ${inner(rest, source)}`
}

export function plainClaim(sentence: string, source: string): string {
  const nowhere = EVENT_NOWHERE.exec(sentence)
  if (nowhere) return `${nowhere[1]} yaşandı${nowhere[2] || '.'}`
  const event = EVENT_CLAIM.exec(sentence)
  if (event && !GENITIVE_SUBJECT.test(event[1]!)) return `${event[1]}${event[2]}${event[3]}${event[4] || '.'}`
  let s = sentence
  const self = SELF_CALLED.exec(s)
  if (self && /kendi(?:si|leri)?ni\s+[^.]*tanıt/iu.test(source)) {
    const role = self[1]!.trim()
    s = `Kendisini ${role.charAt(0).toLocaleLowerCase('tr-TR')}${role.slice(1)} ${self[2]} tanıtan ${self[3]}${s.slice(self[0].length)}`
  }
  const m = bareSubject(s)
  if (!m) return s
  // «uzaklaşmış olduğu» gibi birleşik zaman bareSubject'e girmez; -dığı → -dı, -dıkları → -dılar
  return `İddiaya göre ${inner(m[1]!, source)}${m[2]}${m[3]}${m[4]}${m[5] ?? ''}${m[6] || '.'}`
}
/** «Olayın …», «kavganın … yaşandığı»: başka bir özne var */
const GENITIVE_SUBJECT = /(?<!\p{L})\p{Ll}+(?:n[ıiuü]n)\s+(?:yaşan|meydana gel)$/u
