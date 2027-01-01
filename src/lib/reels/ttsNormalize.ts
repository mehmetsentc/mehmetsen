/**
 * REELS-10 — writes text the way a Turkish TTS voice should SAY it (pure, no I/O).
 *
 * Google / Gemini TTS read «19.20» as «on dokuz nokta yirmi», «%15» oddly, «Dr.» as
 * «de re», «CHP» as one word. Every reel / digest / preview voice goes through
 * `toSpokenTurkish` right before synthesis, so the on-screen text stays as written and
 * only the audio changes. Punctuation is kept or turned into commas so the voice pauses
 * where a newsreader would.
 */

import { neutralizeSocialText } from '@/lib/social/sensitiveNews'
import { attachSuffix, decimalToTurkish, prepareNumbers } from './spokenNumbers'

const ONES = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz']
const TENS = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan']
const SCALES: Array<[number, string]> = [
  [1e12, 'trilyon'],
  [1e9, 'milyar'],
  [1e6, 'milyon'],
  [1e3, 'bin'],
]

function under1000(n: number): string {
  const h = Math.floor(n / 100)
  const t = Math.floor((n % 100) / 10)
  const o = n % 10
  return [h ? (h === 1 ? 'yüz' : `${ONES[h]} yüz`) : '', TENS[t]!, ONES[o]!].filter(Boolean).join(' ')
}

/** 2026 → «iki bin yirmi altı», 1000 → «bin», 0 → «sıfır». */
export function numberToTurkish(n: number): string {
  if (!Number.isFinite(n)) return ''
  if (n < 0) return `eksi ${numberToTurkish(-n)}`
  n = Math.floor(n)
  if (n === 0) return 'sıfır'
  const parts: string[] = []
  let rest = n
  for (const [size, name] of SCALES) {
    const q = Math.floor(rest / size)
    if (q) {
      parts.push(size === 1e3 && q === 1 ? 'bin' : `${numberToTurkish(q)} ${name}`)
      rest %= size
    }
  }
  if (rest) parts.push(under1000(rest))
  return parts.join(' ')
}

/** Digits as written: «05» → «sıfır beş», «12» → «on iki». */
function digitsToTurkish(d: string): string {
  // alan kodu: 0212 → «sıfır iki yüz on iki»
  if (/^0[1-9]\d\d$/.test(d)) return `sıfır ${numberToTurkish(Number(d))}`
  if (/^0\d/.test(d)) return [...d].map((c) => numberToTurkish(Number(c))).join(' ')
  return numberToTurkish(Number(d))
}

const ORDINAL_SUFFIX: Record<string, string> = {
  bir: 'birinci', iki: 'ikinci', üç: 'üçüncü', dört: 'dördüncü', beş: 'beşinci', altı: 'altıncı',
  yedi: 'yedinci', sekiz: 'sekizinci', dokuz: 'dokuzuncu', on: 'onuncu', yirmi: 'yirminci',
  otuz: 'otuzuncu', kırk: 'kırkıncı', elli: 'ellinci', altmış: 'altmışıncı', yetmiş: 'yetmişinci',
  seksen: 'sekseninci', doksan: 'doksanıncı', yüz: 'yüzüncü', bin: 'bininci', milyon: 'milyonuncu',
  milyar: 'milyarıncı',
}

/** 2 → «ikinci», 15 → «on beşinci». */
export function ordinalToTurkish(n: number): string {
  const w = numberToTurkish(n).split(' ')
  const last = w.pop()!
  return [...w, ORDINAL_SUFFIX[last] ?? `${last}inci`].join(' ')
}

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']

/** Turkish letter names for spelled acronyms (newsreader style: Ce He Pe, Ka Pe Se Se). */
const LETTER: Record<string, string> = {
  A: 'A', B: 'Be', C: 'Ce', Ç: 'Çe', D: 'De', E: 'E', F: 'Fe', G: 'Ge', Ğ: 'Yumuşak ge', H: 'He',
  I: 'I', İ: 'İ', J: 'Je', K: 'Ka', L: 'Le', M: 'Me', N: 'Ne', O: 'O', Ö: 'Ö', P: 'Pe', Q: 'Kü',
  R: 'Re', S: 'Se', Ş: 'Şe', T: 'Te', U: 'U', Ü: 'Ü', V: 'Ve', W: 'Dabılyu', X: 'İks', Y: 'Ye', Z: 'Ze',
}
/**
 * Harf harf okunuş TEK SÖZCÜK olarak yazılır (10 Ara 2026): «CHP» → «Cehepe», «CHP'li» → «Cehepeli».
 * Ayrık hece («Ce He Pe») bazı seslerde İngilizce harf adı gibi («si», «se») okunuyor, Gemini ise
 * kısaltmayı görünce açılımına başlayıp («Cumhuriyet…») harflere dönüyordu. Tek Türkçe sözcük her seste
 * aynı okunur. Ekran yazısı değişmez (`screenCaptions` «CHP»ye çevirir).
 */
const spell = (w: string) => {
  const joined = [...w].map((c) => (LETTER[c] ?? c).replace(/\s+/g, '').toLocaleLowerCase('tr-TR')).join('')
  return joined.charAt(0).toLocaleUpperCase('tr-TR') + joined.slice(1)
}
const LETTER_NAMES = new Set(Object.values(LETTER).map((n) => n.replace(/\s+/g, '').toLocaleLowerCase('tr-TR')))

/** «cehepe» gibi bitişik harf adları dizisi mi (en az 2 harf adı)? */
function isJoinedLetters(word: string): boolean {
  const w = word.toLocaleLowerCase('tr-TR')
  const ok: boolean[] = new Array(w.length + 1).fill(false)
  const count: number[] = new Array(w.length + 1).fill(0)
  ok[0] = true
  for (let i = 0; i < w.length; i++) {
    if (!ok[i]) continue
    for (const n of LETTER_NAMES) {
      if (w.startsWith(n, i) && (!ok[i + n.length] || count[i + n.length] < count[i] + 1)) {
        ok[i + n.length] = true
        count[i + n.length] = count[i] + 1
      }
    }
  }
  return ok[w.length] && count[w.length] >= 2 && /[bcçdfghjklmnprsştvyz]/.test(w)
}

/** «Ce He Pe», «ce he pe», «Cehepe»: yalnız harf adlarından oluşan öbek (harf harf okunuş). */
export function isSpelledLetters(s: string): boolean {
  const parts = s.trim().split(/[\s-]+/).filter(Boolean)
  if (parts.length >= 2) return parts.every((p) => LETTER_NAMES.has(p.toLocaleLowerCase('tr-TR')))
  return parts.length === 1 && /^\p{Lu}\p{Ll}+$/u.test(parts[0]!) && isJoinedLetters(parts[0]!)
}

/** Ayrık hece okunuşu («Ce He Pe») — eski seslendirme metinlerini altyazıda geri çevirmek için. */
export function spacedSpelling(w: string): string {
  return [...w].map((c) => LETTER[c] ?? c).join(' ')
}

/** Acronyms that are read as a word even though they could be spelled. */
const READ_AS_WORD = new Set([
  'NATO', 'UEFA', 'FIFA', 'TÜİK', 'ODTÜ', 'TOKİ', 'ASELSAN', 'HAVELSAN', 'ROKETSAN', 'FETÖ', 'DEAŞ', 'IŞİD',
  'MİT', 'İYİ', 'DEM', 'MEB', 'AFAD', 'NASA', 'OPEC', 'UNESCO', 'UNICEF', 'İSKİ', 'ASKİ', 'İZSU', 'BOTAŞ',
  'TEDAŞ', 'GESTAŞ', 'İETT', 'EGO', 'ÖSYM', 'TÜBİTAK', 'TOGG', 'AŞTİ', 'İŞKUR', 'KOSGEB', 'TÜSİAD', 'MÜSİAD',
  'DİSK', 'TÜRK-İŞ', 'SADAT',
])
/** Acronyms with vowels that newsreaders still spell. */
const SPELL_ALWAYS = new Set(['ABD', 'AB', 'AKP', 'İBB', 'AVM', 'AİHM', 'AİHS', 'ATM', 'GSYİH', 'KDV', 'ÖTV', 'İHA', 'SİHA', 'TCDD'])

/**
 * Yabancı kuruluş kısaltmaları: Türk spikerler bunları İngilizce harf adlarıyla okur
 * («Bi Bi Si», «Si En En»). Türkçe ekler de bu okunuşa göre yazılır («BBC'nin», «CNN'e»),
 * bu yüzden Türkçe harf adı («Be Be Ce», «Ce Ne Ne») hem yanlış hem ekle uyumsuz duyulur.
 */
const FOREIGN_ACRONYMS: Record<string, string> = {
  BBC: 'Bi Bi Si', CNN: 'Si En En', CNBC: 'Si En Bi Si', NBC: 'En Bi Si', CBS: 'Si Bi Es', ABC: 'Ey Bi Si',
  MSNBC: 'Em Es En Bi Si', HBO: 'Eyç Bi O', FBI: 'Ef Bi Ay', CIA: 'Si Ay Ey', NSA: 'En Es Ey',
  NBA: 'En Bi Ey', NFL: 'En Ef El', NHL: 'En Eyç El', UFC: 'Yu Ef Si', MLS: 'Em El Es', WWE: 'Dabılyu Dabılyu İ',
  NYT: 'Niyu York Tayms', NPR: 'En Pi Ar', ESPN: 'İ Es Pi En', UCLA: 'Yu Si El Ey',
  NYPD: 'En Way Pi Di', BBCNEWS: 'Bi Bi Si Niyuz', CEO: 'Si İ O', SUV: 'Es Yu Vi',
}

/** Kullanıcının istediği ayrık okunuş (1 Oca 2027 talimatı): bu üçü bitişik yazılınca sözcük gibi duyuluyor. */
const SAY_SPACED: Record<string, string> = { DNA: 'De Ne A', AVM: 'A Ve Me', TV: 'Ti Vi' }

export function acronym(w: string): string {
  if (SAY_SPACED[w]) return SAY_SPACED[w]!
  const foreign = FOREIGN_ACRONYMS[w]
  if (foreign) return foreign
  if (READ_AS_WORD.has(w)) return w.charAt(0) + w.slice(1).toLocaleLowerCase('tr-TR')
  if (SPELL_ALWAYS.has(w) || !/[AEIİOÖUÜ]/.test(w)) return spell(w)
  return w.charAt(0) + w.slice(1).toLocaleLowerCase('tr-TR')
}

/** Sık geçen yabancı yer / kurum adlarının Türkçe okunuşu (ekran yazısı aynı kalır). */
const FOREIGN_NAME_LIST: Array<[string, string]> = [
  ['Covid', 'Kovid'], ['COVID', 'Kovid'],
  ['Phu Quoc', 'Fu Kuok'], ['Ho Chi Minh', 'Ho Çi Min'], ['Hanoi', 'Hanoy'],
  ['Phuket', 'Puket'], ['Phnom Penh', 'Pınom Pen'], ['Thailand', 'Tayland'], ['Shanghai', 'Şanghay'],
  ['Washington', 'Vaşington'], ['New York', 'Niyu York'], ['New Jersey', 'Niyu Cörsi'], ['Chicago', 'Şikago'],
  ['Los Angeles', 'Los Ancelıs'], ['San Francisco', 'San Fransisko'], ['Silicon Valley', 'Silikon Vadisi'],
  ['Wall Street', 'Vol Strit'], ['White House', 'Vayt Haus'], ['Downing Street', 'Dauning Strit'],
  ['Manchester', 'Mançester'], ['Chelsea', 'Çelsi'], ['Liverpool', 'Liverpul'], ['Tottenham', 'Totınım'],
  ['Champions League', 'Şampiyonlar Ligi'], ['Reuters', 'Roytırs'], ['Bloomberg', 'Blumberg'],
  ['The Guardian', 'Dı Gardiın'], ['Guardian', 'Gardiın'], ['Washington Post', 'Vaşington Post'],
  ['Wall Street Journal', 'Vol Strit Curnıl'], ['Financial Times', 'Faynenşıl Tayms'], ['Times', 'Tayms'],
  ['Deutsche Welle', 'Doyçe Velle'], ['Al Jazeera', 'El Cezire'], ['Euronews', 'Yuroniyuz'],
  ['Associated Press', 'Asoşieytıd Pres'], ['Sky News', 'Skay Niyuz'], ['Fox News', 'Foks Niyuz'],
  // 10 Ara 2026: «Nyu» hecesi Türkçe seste «ne-yor-k» diye bölünüyordu → «Niyu». Sık geçen yabancı adlar:
  ['New York Times', 'Niyu York Tayms'], ['Le Monde', 'Lö Mond'], ['Le Figaro', 'Lö Figaro'], ['Der Spiegel', 'Der Şpigel'],
  ['Politico', 'Politiko'], ['Axios', 'Aksios'], ['The Economist', 'Di İkonomist'], ['Economist', 'İkonomist'],
  ['Google', 'Gugıl'], ['Apple', 'Epıl'], ['Microsoft', 'Maykrosoft'], ['OpenAI', 'Opın Ey Ay'], ['ChatGPT', 'Çet Ci Pi Ti'],
  ['Facebook', 'Feysbuk'], ['WhatsApp', 'Vatsap'], ['YouTube', 'Yutub'], ['Twitter', 'Tivitır'], ['iPhone', 'Ayfon'],
  ['Nvidia', 'Envidya'], ['Spotify', 'Spotifay'], ['Airbnb', 'Erbienbi'], ['PlayStation', 'Pleysteyşın'],
  ['Trump', 'Tramp'], ['Biden', 'Baydın'], ['Kamala Harris', 'Kamala Herris'], ['Musk', 'Mask'], ['Zelensky', 'Zelenski'],
  ['Netanyahu', 'Netanyahu'], ['Macron', 'Makron'], ['Starmer', 'Starmır'], ['Pentagon', 'Pentagon'],
  ['Premier League', 'Premiır Lig'], ['Europa League', 'Avrupa Ligi'], ['Conference League', 'Konferans Ligi'],
  ['Manchester United', 'Mançester Yunaytıd'], ['Manchester City', 'Mançester Siti'], ['Arsenal', 'Arsenal'],
  ['Hollywood', 'Holivud'], ['Oscar', 'Oskar'], ['Grammy', 'Gremi'], ['Super Bowl', 'Super Bol'],
]
const FOREIGN_NAMES: Array<[RegExp, string]> = FOREIGN_NAME_LIST
  .sort((a, b) => b[0].length - a[0].length)
  .map(([w, say]) => [new RegExp(`(?<![\\p{L}])${w.replace(/ /g, '\\s+')}(?![\\p{L}])`, 'gu'), say])

const ABBREVIATIONS: Array<[RegExp, string]> = [
  [/\bYrd\.\s*Doç\./g, 'Yardımcı Doçent'],
  [/\bProf\.\s*Dr\./g, 'Profesör Doktor'],
  [/\bDoç\.\s*Dr\./g, 'Doçent Doktor'],
  [/\bDr\.\s*Öğr\.\s*Üyesi\b/g, 'Doktor Öğretim Üyesi'],
  [/\bProf\./g, 'Profesör'],
  [/\bDoç\./g, 'Doçent'],
  [/\bDr\./g, 'Doktor'],
  [/\bOp\./g, 'Operatör'],
  [/\bUzm\./g, 'Uzman'],
  [/\bAv\./g, 'Avukat'],
  [/\bOrg\./g, 'Orgeneral'],
  [/\bKoram\./g, 'Korgeneral'],
  [/\bT\.C\./g, 'Türkiye Cumhuriyeti'],
  [/(?<!\p{L})Öğr\.\s*Gör\./gu, 'Öğretim Görevlisi'],
  [/(?<!\p{L})Müh\./gu, 'Mühendis'],
  [/\bSn\./g, 'Sayın'],
  [/\bHz\./g, 'Hazreti'],
  [/\bAlb\./g, 'Albay'],
  [/\bYzb\./g, 'Yüzbaşı'],
  [/\bSt\.\s(?=\p{Lu})/gu, 'Sen '],
  [/(?<!\p{L})M\.\s?Ö\./gu, 'milattan önce'],
  [/(?<!\p{L})M\.\s?S\./gu, 'milattan sonra'],
  [/(?<!\p{L})(?:Ö|ö)rn\./gu, 'örneğin'],
  [/\b[Bb]kz\./g, 'bakınız'],
  [/\bvd\./g, 've diğerleri'],
  [/\byy\./g, 'yüzyıl'],
  [/\bLtd\.\s*Şti\./g, 'Limited Şirketi'],
  [/\bvb\./g, 've benzeri'],
  [/\bvs\./g, 'vesaire'],
  [/\bMah\./g, 'Mahallesi'],
  [/\bCad\./g, 'Caddesi'],
  [/\bSok\./g, 'Sokağı'],
  [/\bBulv\./g, 'Bulvarı'],
  [/\bNo\s*:\s*/g, 'numara '],
  [/\bAK Parti\b/g, 'Ak Parti'],
]

/** İyelikle biten kurum adına ek: «Kurumu» + «ya» → «Kurumuna», «Şirketi» + «nin» → «Şirketinin». */
function possessiveSuffix(stem: string, suf: string | undefined): string | null {
  if (!suf) return stem
  const s = suf.toLocaleLowerCase('tr-TR')
  if (/^y?l[ae]$/.test(s)) return attachSuffix(stem, 'yla')
  const core = /^(?:[yn]?([ae])|[yn]?([ıiuü])|n?([ıiuü]n)|n?([dt][ae]n?(?:ki)?))$/u.exec(s)
  const tail = core?.slice(1).find(Boolean)
  return tail ? attachSuffix(`${stem}n`, tail) : null
}
const ROLE_BEFORE = '(?:[Şş]üpheli|[Ss]ürücü|[Ss]anık|[Zz]anlı|[Mm]ağdur|[Yy]aralı|[Tt]utuklu|[Öö]ğrenci|[Kk]adın|[Çç]ocuk|[Yy]olcu)'
/** Açık adıyla okunan kısaltmalar. «Şüpheli A.Ş.» kişidir, «Enerjisa A.Ş.» şirkettir. */
function spokenInstitutions(text: string): string {
  return text
    .replace(/(?<!\p{L})SGK(?:'(\p{L}+))?(?!\p{L})/gu, (m, suf?: string) => possessiveSuffix('Sosyal Güvenlik Kurumu', suf) ?? m)
    .replace(new RegExp(`(?<=\\p{Lu}[\\p{L}]*\\s)(?<!${ROLE_BEFORE}\\s)A\\.\\s?Ş(?:\\.(?:'(\\p{L}+))?|(?!\\p{L}))`, 'gu'), (m, suf: string | undefined, at: number, all: string) => {
      const say = possessiveSuffix('Anonim Şirketi', suf)
      if (!say) return m
      // «… A.Ş. Genel Müdürü» ve cümle sonu: nokta kısaltmanındır, yalnız metnin sonunda cümleyi de bitirir
      return !suf && /^\s*$/.test(all.slice(at + m.length)) ? `${say}.` : say
    })
    .replace(/(?<!\p{L})A[Ll][Oo] (\d{2,4})(?:'(\p{L}+))?(?!\d)/gu, (_m, n: string, suf?: string) => `Alo ${titled(attachSuffix(numberToTurkish(Number(n)), suf))}`)
    .replace(/(?<!\p{L})(\p{Lu}\p{Ll}+)-(\d{1,3})(?![\d\p{L}.,:-])/gu, (_m, w: string, n: string) => `${w} ${titled(numberToTurkish(Number(n)))}`)
}
const titled = (t: string): string => t.split(' ').map((w) => w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1)).join(' ')

/** «19.20'de» → «on dokuz yirmide», «saat 09.00» → «saat dokuz». */
function sayTime(h: string, m: string): string {
  const hh = Number(h) === 0 ? 'sıfır sıfır' : numberToTurkish(Number(h))
  if (m === '00') return hh
  return `${hh} ${m.startsWith('0') ? `sıfır ${numberToTurkish(Number(m))}` : numberToTurkish(Number(m))}`
}

/** Main entry: everything a TTS voice should hear instead of what is written. */
/** Yabancı ad / kısaltma → Türkçe harflerle okunuş (yapay zekâdan gelir; doğrulanmış). */
export type SpokenLexicon = Record<string, string>

const SPOKEN_RE = /^[A-Za-zÇĞİÖŞÜçğıöşüâîû' -]+$/u
const TR_LOCAL_ACRONYM = /^[A-ZÇĞİÖŞÜ]{2,}$/u
/** Türkiye kısaltmaları: yapay zekâ yanlışlıkla İngilizce okunuş verse de dokunulmaz. */
const TR_ACRONYMS = new Set([
  'CHP', 'AKP', 'MHP', 'HDP', 'DEM', 'İYİ', 'TBMM', 'TSK', 'THY', 'TFF', 'TRT', 'AA', 'DHA', 'İHA', 'YSK', 'HSK', 'AYM',
  'SGK', 'BDDK', 'SPK', 'EPDK', 'RTÜK', 'TCMB', 'MEB', 'YÖK', 'KKTC', 'PKK', 'PYD', 'YPG', 'PTT', 'MGK', 'BM', 'AP',
  'TC', 'KYK', 'MSB', 'EGM', 'JGK', 'DSİ', 'TEİAŞ', 'TPAO', 'TÜPRAŞ', 'BİST', 'TOBB', 'TESK', 'KPSS', 'YKS', 'LGS',
  'ALES', 'TUS', 'ÖSYM', 'SSK', 'BAĞKUR', 'MASAK', 'HSYK', 'CMK', 'TCK', 'İİK', 'ÇAYKUR', 'TMO', 'TİGEM', 'ATV', 'NTV',
  'TV', 'HD', 'GS', 'FB', 'BJK', 'TS', 'MKE', 'TAI', 'TUSAŞ', 'ASELSAN', 'İGA', 'DHMİ', 'TCDD', 'TMSF', 'GSYH', 'BES',
])

/**
 * Yapay zekânın verdiği sözlüğü süzer: anahtar metinde birebir geçmeli, büyük harfle
 * başlamalı (özel ad / kısaltma); Türkiye kısaltmaları (CHP, MİT…) ve Türkçe sözcükler
 * dokunulmaz; okunuş yalnızca harf, boşluk, kesme ve tire içerir, makul uzunluktadır.
 */
export function sanitizeLexicon(raw: unknown, text: string): SpokenLexicon {
  const out: SpokenLexicon = {}
  const items = Array.isArray((raw as { items?: unknown })?.items) ? (raw as { items: unknown[] }).items : []
  for (const it of items.slice(0, 30)) {
    const w = typeof (it as { w?: unknown })?.w === 'string' ? (it as { w: string }).w.trim() : ''
    const say = typeof (it as { s?: unknown })?.s === 'string' ? (it as { s: string }).s.replace(/\s+/g, ' ').trim() : ''
    if (w.length < 2 || w.length > 40 || !say || say === w) continue
    if (!/^\p{Lu}/u.test(w) || !SPOKEN_RE.test(say) || say.length > Math.max(14, w.length * 4)) continue
    if (READ_AS_WORD.has(w) || SPELL_ALWAYS.has(w) || TR_ACRONYMS.has(w.replace(/'.*$/, ''))) continue
    // «Ce He Pe» gibi zaten harf harf yazılmış okunuşa yeni (İngilizce) okunuş verilmez
    if (isSpelledLetters(w)) continue
    if (TR_LOCAL_ACRONYM.test(w) && /[ÇĞİÖŞÜ]/u.test(w)) continue
    if (!new RegExp(`(?<![\\p{L}\\d])${escapeRe(w)}(?![\\p{L}\\d])`, 'u').test(text)) continue
    out[w] = say
  }
  return out
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Sözlükteki adları metinde okunuşla değiştirir (uzun ad önce; Türkçe ek korunur). */
export function applyLexicon(text: string, lex: SpokenLexicon | null | undefined): string {
  if (!lex) return text
  let t = text
  for (const w of Object.keys(lex).sort((a, b) => b.length - a.length)) {
    t = t.replace(new RegExp(`(?<![\\p{L}\\d])${escapeRe(w).replace(/ /g, '\\s+')}(?![\\p{L}\\d])`, 'gu'), lex[w]!)
  }
  return t
}

export type SpokenOptions = {
  /** Editörün onayladığı metin: sözcük değişmez, yalnız okunuş (sayı, saat, kısaltma, yabancı ad) çevrilir. */
  exact?: boolean
  /**
   * Gemini gibi çok dilli yapay zekâ sesleri «Ce He Pe» yazımını İngilizce okuyabiliyor
   * («Si He Pi»). Bu seslere kısaltma yazıldığı gibi (CHP) gider; nasıl okunacağı
   * `pronunciationPrompt` notuyla söylenir.
   */
  keepAcronyms?: boolean
  /**
   * Parti kısaltması (CHP, MHP, HDP, AKP) her geçişte tam adıyla söylenir. Gemini sesi
   * «Mehepenin»i yarıda açıp «Milliyetçi MHP» diyordu (15 Ara 2026).
   */
  partyFullEvery?: boolean
}

/**
 * PARTİ ADLARI (10 Ara 2026): Gemini sesi «CHP»yi (ve «Cehepe»yi) görünce açılımına başlayıp yarıda
 * harflere dönüyordu («Cumhuriyet CHP»). Metinde İLK geçişte tam ad söylenir («Cumhuriyet Halk
 * Partisi»), sonraki geçişler harf harf («Cehepe»). Ek uyumu yalnız sık ekler için; tanınmayan
 * ekli biçim kısaltma olarak kalır. Ekran yazısı değişmez.
 */
const PARTY_FULL: Record<string, { stem: string; poss: boolean }> = {
  CHP: { stem: 'Cumhuriyet Halk Partisi', poss: true },
  MHP: { stem: 'Milliyetçi Hareket Partisi', poss: true },
  HDP: { stem: 'Halkların Demokratik Partisi', poss: true },
  AKP: { stem: 'Ak Parti', poss: false },
}
function partyWithSuffix(stem: string, poss: boolean, suf: string): string | null {
  const s = suf.toLocaleLowerCase('tr-TR')
  const base = poss ? stem.slice(0, -1) : stem // «… Partis» / «Ak Parti»
  const P = poss ? `${stem}n` : `${stem}y` // ek kaynaştırma: Partisi+n+e / Parti+y+e
  if (!s) return stem
  if (/^n?[iıuü]n$/.test(s)) return `${stem}nin`
  if (/^y?[ea]$/.test(s)) return `${P}e`
  if (/^y?[iıuü]$/.test(s)) return `${P}i`
  if (/^[dt][ea]$/.test(s)) return poss ? `${stem}nde` : `${stem}de`
  if (/^[dt][ea]n$/.test(s)) return poss ? `${stem}nden` : `${stem}den`
  if (/^y?l[ea]$/.test(s)) return `${stem}yle`
  const li = /^l[iı](ler|lar)?$/.exec(s)
  if (li) return `${poss ? base.slice(0, -1) : base}li${li[1] ? 'ler' : ''}`
  return null
}
/**
 * PARANTEZLİ KISALTMA (13 Ara 2026): «Cumhuriyet Halk Partisi (CHP)» iki kez okunuyordu
 * («Cumhuriyet Halk Partisi, Cumhuriyet Halk Partisi»). Açılımın hemen ardındaki parantezli
 * kısaltma düşer; açılımı metinde zaten geçen parti bir daha tam ada açılmaz.
 */
function initialsOf(phrase: string): string {
  return phrase
    .split(/\s+/)
    .filter((w) => w && !/^(ve|ile|de|da)$/iu.test(w))
    .map((w) => w.charAt(0).toLocaleUpperCase('tr-TR'))
    .join('')
}
export function dropParenAcronyms(text: string): string {
  return text.replace(/((?:\p{Lu}[\p{L}'’]*\s+){1,7}\p{Lu}[\p{L}'’]*)\s*\(\s*([A-ZÇĞİÖŞÜ]{2,8})\s*\)/gu, (m, full: string, acr: string) => {
    const words = full.trim().split(/\s+/)
    // açılım kısaltmanın harf sayısı kadar kelimeyle biter («İstanbul Cumhuriyet Halk Partisi (CHP)»)
    for (let k = Math.min(words.length, acr.length + 2); k >= 2; k--) {
      const tail = words.slice(-k).join(' ')
      if (initialsOf(tail) === acr.toLocaleUpperCase('tr-TR')) return full
    }
    const party = PARTY_FULL[acr]
    if (party && full.trim().endsWith(party.stem)) return full
    return m
  })
}
/**
 * YAŞ (13 Ara 2026): haber dilinde ad + parantezli yaş («Berat Çakar (10)», «A.T. (10)»)
 * sesli okunurken «Berat Çakar, on» / «A Te, on» oluyordu. Sese «10 yaşındaki Berat Çakar»
 * gider; yalnız baş harfi verilen kişi (çoğunlukla çocuk) adıyla değil yaşıyla söylenir.
 */
export function spokenAges(text: string): string {
  let t = text.replace(/(?<![\p{L}\d.])((?:[A-ZÇĞİÖŞÜ]\.\s?){1,4})\s*\(\s*(\d{1,3})\s*\)/gu, (_m, _ini: string, n: string) => {
    const age = Number(n)
    return `${n} yaşındaki ${age < 18 ? 'çocuk' : 'kişi'}`
  })
  // ad + soyad (en az iki büyük harfli kelime); tek kelime («Fenerbahçe (3)») yaş sayılmaz
  t = t.replace(/(^|[.!?]\s+|\s)((?:\p{Lu}[\p{Ll}'’]+\s+){1,3}\p{Lu}[\p{Ll}]+)\s*\(\s*(\d{1,3})\s*\)/gu, (m, pre: string, name: string, n: string) => {
    const age = Number(n)
    if (age < 1 || age > 110) return m
    const words = name.split(/\s+/)
    // cümle başındaki büyük harfli sözcük (ör. «Kazada») addan sayılmaz
    const sentenceStart = pre === '' || /[.!?]/.test(pre)
    const lead = sentenceStart && words.length >= 3 ? `${words.shift()} ` : ''
    return `${pre}${lead}${n} yaşındaki ${words.join(' ')}`
  })
  return t
}

/**
 * `every` (15 Ara 2026): Gemini sesi metinde kalan «MHP'nin»i de yarıda açıp harflere dönüyordu
 * («Milliyetçi MHP»). Bu seslere kısaltma hiç gitmez; partinin her geçişi tam adıyla söylenir.
 */
export function expandFirstParty(text: string, every = false): string {
  const done = new Set<string>()
  // açılımı metinde zaten geçen parti tekrar tam ada açılmaz
  if (!every) for (const [k, v] of Object.entries(PARTY_FULL)) if (text.includes(v.stem.slice(0, -1))) done.add(k)
  return text.replace(/(?<![\p{L}])(CHP|MHP|HDP|AKP)(?:['’](\p{L}+))?(?![\p{L}])/gu, (m, w: string, suf: string | undefined) => {
    if (done.has(w)) return m
    const p = PARTY_FULL[w]!
    const out = partyWithSuffix(p.stem, p.poss, suf ?? '')
    if (!out) return m
    if (!every) done.add(w)
    return out
  })
}

/**
 * PLAKA OKUNMAZ: «34 GAR 334 plakalı otomobil» → «otomobil». Plakanın kendisi özne ya da nesneyse «araç» denir.
 * «12 CHP 45 MHP milletvekili» ve «25 TIR 300 ton» plaka değildir.
 */
const PLATE = String.raw`(?:0[1-9]|[1-7]\d|8[01]) ?(?:[A-Z] ?\d{4,5}|[A-Z]{2} ?\d{3,4}|[A-Z]{3} ?\d{2,3})(?!\d|[.,]\d)`
const NOT_PLATE = new Set(['TIR', 'TL', 'KM', 'KG', 'CM', 'MM', 'USD', 'EUR', 'GB', 'MB', 'TB', 'KW', 'MW', 'GW'])
const VEHICLE = { gen: 'aracın', dat: 'araca', acc: 'aracı', loc: 'araçta', abl: 'araçtan' } as const
export function dropPlates(text: string): string {
  const real = (plate: string) => {
    const letters = /[A-Z]+/.exec(plate)![0]
    return !NOT_PLATE.has(letters) && !TR_ACRONYMS.has(letters)
  }
  const up = (s: string) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1)
  const opens = (at: number, all: string) => /(?:^|[.!?…]\s*)$/u.test(all.slice(0, at))
  return text
    .replace(new RegExp(String.raw`(?<![\p{L}\d])(?:${PLATE}(?:,| ve)? ?)+plakalı (\p{L})`, 'gu'), (_m, c: string, at: number, all: string) => (opens(at, all) ? up(c) : c))
    .replace(new RegExp(String.raw`(?<!\p{L})[Pp]lakası (?:${PLATE}) olan (\p{L})`, 'gu'), (_m, c: string, at: number, all: string) => (opens(at, all) ? up(c) : c))
    .replace(new RegExp(String.raw`\s*\(\s*${PLATE}\s*\)`, 'gu'), (m) => (real(m) ? '' : m))
    .replace(new RegExp(String.raw`(?<![\p{L}\d.,])(${PLATE})(?:['’](\p{L}+))?`, 'gu'), (m, plate: string, suf: string | undefined, at: number, all: string) => {
      if (!real(plate)) return m
      const s = (suf ?? '').toLocaleLowerCase('tr-TR')
      const word = !s ? 'araç' : /^n?[ıiuü]n$/u.test(s) ? VEHICLE.gen : /^y?[ae]$/u.test(s) ? VEHICLE.dat : /^y?[ıiuü]$/u.test(s) ? VEHICLE.acc : /^[dt][ae]$/u.test(s) ? VEHICLE.loc : /^[dt][ae]n$/u.test(s) ? VEHICLE.abl : null
      return word ? (opens(at, all) ? up(word) : word) : m
    })
}

const DAY_WORD = /gece|sabah|şafak|imsak|sahur|öğle|ikindi|akşam/iu
const dayPart = (h: number): string => (h < 5 || h >= 22 ? 'gece' : h < 12 ? 'sabah' : h < 14 ? 'öğle' : h < 17 ? 'öğleden sonra' : 'akşam')
/**
 * GÜNÜN BÖLÜMÜ (1 Oca 2027 talimatı): «saat 17.00'de» → «akşam saat 17.00'de» (seste «akşam saat beşte»). Aralıkta, hemen
 * önünde günün bölümü söylenmiş saatte ve saat olduğu belli olmayan sayıda («10.45 saniye») metin değişmez.
 */
export function dayHours(text: string): string {
  const T = String.raw`([01]?\d|2[0-4])[.:][0-5]\d`
  const alone = new RegExp(`^\\s*${T}\\s*$`).exec(text)
  if (alone) return `${dayPart(Number(alone[1]) % 24)}${Number(alone[1]) >= 22 ? '' : ' saat'} ${text.trim()}`
  const RANGE_AFTER = new RegExp(String.raw`^(?:['’]\p{L}+)?\s*(?:[-–]|ile|ila|ve)\s*(?:saat\s+)?${T}`, 'u')
  const RANGE_BEFORE = new RegExp(String.raw`${T}(?:['’]\p{L}+)?\s*(?:[-–]|ile|ila|ve)\s*$`, 'u')
  return text.replace(new RegExp(String.raw`(?<![\d.,\p{L}])(?:([Ss])aat )?${T}(?![\d]|[.,:]\d)`, 'gu'), (m, s: string | undefined, h: string, at: number, all: string) => {
    const before = all.slice(Math.max(0, at - 30), at)
    const after = all.slice(at + m.length)
    const clock = s || /^(?:['’]n?(?:[dt][ae]n?|y?[ae]|[ıiuü]n)(?!\p{L})| (?:sıralarında|sularında|civarında|itibarıyla))/u.test(after)
    if (!clock || DAY_WORD.test(before) || RANGE_AFTER.test(after) || RANGE_BEFORE.test(before)) return m
    const part = dayPart(Number(h) % 24)
    return `${s === 'S' ? part.charAt(0).toLocaleUpperCase('tr-TR') + part.slice(1) : part} saat ${m.replace(/^[Ss]aat /, '')}`
  })
}

/**
 * Seste yapılan SÖZCÜK değişiklikleri (nötr dil, parti tam adı, yaş, parantezli kısaltma). Onay ekranında metin
 * bunlar uygulanmış hâliyle gösterilir; editörün onayladığı metne sonradan uygulanmaz (`exact`).
 */
export function spokenWording(text: string, partyFullEvery = false): string {
  return expandFirstParty(spokenAges(dropParenAcronyms(dayHours(nightHours(dropPlates(neutralizeSocialText(text)))))), partyFullEvery)
}

/**
 * GECE SAATİ (22 Ara 2026): «saat 03.00'te» → «gece saat 03.00'te» (seste «gece saat üçte»). 01.00-04.59 arası;
 * cümlede günün bölümü zaten söyleniyorsa ya da saat aralığıysa dokunulmaz. Yalnız «03.00» yazılıysa o da saattir.
 */
export function nightHours(text: string): string {
  const T = '0?[1-4][.:][0-5]\\d'
  if (new RegExp(`^\\s*${T}\\s*$`).test(text)) return `gece saat ${text.trim()}`
  return text.replace(/[^.!?]*(?:[.!?](?=\d)[^.!?]*)*(?:[.!?]+|$)/gu, (sent) =>
    /gece|sabah|şafak|imsak|sahur|öğle|akşam/iu.test(sent) || new RegExp(`${T}\\s*(?:[-–]|ile)\\s*\\d`, 'iu').test(sent)
      ? sent
      : sent.replace(new RegExp(`(?<!\\p{L})([Ss])aat (?=${T}(?!\\d))`, 'u'), (_m, s: string) => (s === 'S' ? 'Gece saat ' : 'gece saat ')),
  )
}

export function toSpokenTurkish(input: string, lexicon?: SpokenLexicon | null, opts: SpokenOptions = {}): string {
  // Ölüm / intihar dili seslendirmede asla söylenmez (kullanıcı kararı 26.11.2026).
  let t = ` ${applyLexicon(opts.exact ? input : spokenWording(input, !!opts.partyFullEvery), lexicon)} `
  // 1. noise the voice must not read
  t = t
    .replace(/https?:\/\/\S+|www\.\S+/g, ' ')
    .replace(/[#@][\p{L}\d_]+/gu, ' ')
    .replace(/\p{Extended_Pictographic}|️/gu, ' ')
    .replace(/\*\*|__|[*#`]/g, '')
    .replace(/\[(?:[^\]\d]{0,60})\]|\((?:fon )?(?:müzi[kğ]|vurgu|efekt|duraks|sessizlik|nefes|alkış|jenerik)[^)]{0,40}\)/giu, ' ')
    .replace(/[“”"«»]/g, '')
    .replace(/[’‘`´ʼ′]/g, "'")
  t = spokenInstitutions(t)
  // 2. abbreviations
  for (const [re, w] of ABBREVIATIONS) t = t.replace(re, w)
  // 2a. tarih ve sayı yazımları (ondalık nokta, kuruş, birim, aralık, eksi, kod, Roma rakamı)
  //     dates 21.10.2026 / 21/10/2026 → 21 Ekim 2026
  t = t.replace(/(?<!\d)(\d{1,2})[./](\d{1,2})[./](\d{4})(?!\d)/g, (all, d, m, y) => {
    const mi = Number(m)
    return mi >= 1 && mi <= 12 && Number(d) >= 1 && Number(d) <= 31 ? `${Number(d)} ${MONTHS[mi - 1]} ${y}` : all
  })
  t = prepareNumbers(t)
  // 2b. initials «Y.D.», «A. Yılmaz», «M.K.A.»: the voice reads a lone capital + dot as a
  //     Roman ordinal (D. → «beş yüzüncü», C. → «yüzüncü»), so spell them as letters.
  t = t.replace(/(?<![\p{L}\d.])((?:[A-ZÇĞİÖŞÜ]\.\s?)+[A-ZÇĞİÖŞÜ]?)(?!\p{L})/gu, (m) => {
    const letters = m.replace(/[^A-ZÇĞİÖŞÜ]/g, '')
    // kişi baş harfleri ayrık okunur («Ye De»); kurum kısaltması değil
    return ` ${spacedSpelling(letters)} `
  })
  // 2c. yabancı adlar: Türkçe ses «Phu Quoc»u «Pe He Hu Quoc» diye okur. Önce sözlük,
  //     sonra Türkçede olmayan harf öbekleri (ph → f, q → k). Yalnızca ses değişir.
  for (const [re, w] of FOREIGN_NAMES) t = t.replace(re, w)
  t = t.replace(/(?<![\p{L}])[\p{L}]*\p{Ll}[\p{L}]*(?![\p{L}])/gu, (w) =>
    // Türkçe harfli kelime yabancı ad değildir («şüpheli» → «şüfeli» oluyordu)
    /[pP][hH]|[qQ]/.test(w) && !/[çğıöşüÇĞİÖŞÜ]/.test(w)
      ? w.replace(/Ph/g, 'F').replace(/PH/g, 'F').replace(/ph/g, 'f').replace(/Qu/g, 'Ku').replace(/qu/g, 'ku').replace(/Q/g, 'K').replace(/q/g, 'k')
      : w,
  )
  // 4a. günün bölümü söylenen saat on ikilik okunur: «akşam saat 17.00'de» → «akşam saat beşte»
  t = t.replace(/(?<!\p{L})(gece|sabah|öğle|öğleden sonra|akşam)( saat)? ([01]?\d|2[0-4])[.:]([0-5]\d)(?![\d]|[.,:]\d)(?:'(\p{L}+))?/giu, (_a, part: string, at: string | undefined, h: string, m: string, suf?: string) =>
    `${part}${at ?? ''} ${attachSuffix(sayTime(String(Number(h) % 12 || 12), m), suf)}`)
  // 4. clock times 19.20 / 19:20 (+ suffix) — two-digit minutes, hour ≤ 24
  t = t.replace(/(?<![\d.,])([01]?\d|2[0-4])[.:]([0-5]\d)(?!\d)(?![.,]\d)(?:'(\p{L}+))?/gu, (_a, h, m, suf) => {
    return attachSuffix(sayTime(h, m), suf)
  })
  // 5. percent: %15 / %3,5 / % 15 → yüzde ...
  t = t.replace(/%\s?(\d+(?:,\d+)?)(?:'(\p{L}+))?/gu, (_a, n, suf) => `yüzde ${n}${suf ? `'${suf}` : ''}`)
  // 6. scores / ranges 2-1, 10 - 15 → «2 1» (newsreader reads scores as two numbers)
  t = t.replace(/(?<![\d.,])(\d{1,3})\s?[-–]\s?(\d{1,3})(?!\d)(?![.,]\d)/g, '$1 $2')
  // 7. ordinals: «2. lig», «3. sırada», «15'inci»
  t = t.replace(/(?<![\d.,])(\d{1,4})\.\s+(?=(?:\p{Ll}|(?:Lig|Dünya|Kat|Ordu|Bölge|Etap|Tur)\b))/gu, (_a, n) => `${ordinalToTurkish(Number(n))} `)
  t = t.replace(/(?<![\d.,])(\d+)'(?:inci|ıncı|uncu|üncü|nci|ncı|ncu|ncü)\b/gu, (_a, n) => ordinalToTurkish(Number(n)))
  // 8. numbers (thousands with dots, decimals with comma) + suffix. Ölçüm değeri (yüzde, deprem
  //    büyüklüğü) «virgül» ile, miktar ve süre «buçuk» ile okunur: 1,5 yıl → «bir buçuk yıl».
  t = t.replace(/(?<![\p{L}\d])(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?(?:'?(\p{L}+))?/gu, (_a, int: string, dec: string | undefined, suf: string | undefined, at: number, all: string) => {
    const digits = int.replace(/\./g, '')
    if (!dec) return attachSuffix(digitsToTurkish(digits), suf)
    const before = all.slice(Math.max(0, at - 40), at)
    const after = all.slice(at + _a.length)
    const exact =
      /yüzde\s*$/iu.test(before) ||
      (/yüzde [^.!?]*\s(?:ile|ila|ve|veya)?\s*$/iu.test(before) && !/^\s\p{L}/u.test(after)) ||
      (/yüzde \S+(?: (?:ile|ila|ve|veya))? $/iu.test(before)) ||
      /^\s(?:büyüklü|şiddet)/u.test(after)
    return attachSuffix(decimalToTurkish(digits, dec, digitsToTurkish, { exact, nounFollows: !suf && /^\s\p{Ll}/u.test(after) }), suf)
  })
  // 9. acronyms (2+ capitals, incl. Turkish letters)
  t = t.replace(/(?<!\p{L})([A-ZÇĞİÖŞÜ]{2,}(?:-[A-ZÇĞİÖŞÜ]{2,})?)(?=('\p{L}+)?(?!\p{L}))/gu, (w) =>
    opts.keepAcronyms ? w : acronym(w),
  )
  // 9b. REELS-17: suffix apostrophe joins the word. Chirp/Neural voices read «Yılmaz'ın»
  //     as «Yılmaz… ı ı n» (the suffix spelled out after a pause); written Turkish attaches
  //     the suffix anyway, so the voice hears «Yılmazın», «Kurum'un» → «Kurumun»,
  //     «Ce He Pe'nin» → «Ce He Penin», «yüzde 15'i» → «yüzde 15i». Screen text is untouched.
  t = opts.keepAcronyms
    ? t.replace(/(?<![A-ZÇĞİÖŞÜ])(\p{L}|\d)'(?=\p{L})/gu, '$1')
    : t.replace(/(\p{L}|\d)'(?=\p{L})/gu, '$1')
  // 9c. sözcükler arasındaki kısa çizgi okunmaz: «Öz Orman-İş» → «Öz Orman İş»
  t = t.replace(/(?<=\p{L})-(?=\p{L})/gu, ' ')
  // 9d. SIFIR RAKAM GÜVENCESİ: yukarıdaki kuralların tanımadığı biçimde kalan her rakam («TV8», «737-800») sözcüğe çevrilir
  t = t.replace(/(\p{L})?(\d+)(?:[.,:/-](?=\d))?(\p{L})?/gu, (_m, a: string | undefined, d: string, b: string | undefined) => `${a ? `${a} ` : ''}${digitsToTurkish(d)} ${b ?? ''}`)
  // 10. symbols and pauses
  t = t
    .replace(/\s&\s/g, ' ve ')
    .replace(/\s\+\s/g, ' artı ')
    .replace(/(\p{L})\s?\/\s?(\p{L})/gu, '$1, $2')
    .replace(/\s*[()[\]]\s*/g, ', ')
    .replace(/\s*;\s*/g, ', ')
    .replace(/\s*[–—]\s*/g, ', ')
    .replace(/\.{3,}|…/g, '…')
    .replace(/\s+([,.!?…:])/g, '$1')
    .replace(/,\s*,+/g, ',')
    .replace(/([,.!?…:])(?=\p{L})/gu, '$1 ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^,\s*/, '')
  if (t && !/[.!?…]$/.test(t)) t += '.'
  return t
}
