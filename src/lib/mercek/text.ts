/** Metin yardımcıları (saf): alıntı denetimi, dış içerik ayracı, talimat kaçırma işaretleri. */
import { decodeHtmlEntities } from '@/lib/newsContentCleanup'

/** Karşılaştırma için: Türkçe küçük harf, noktalama ve boşluk farkı yok sayılır. */
export const fold = (s: string) => s.toLocaleLowerCase('tr-TR').normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Alıntı, okunan metinde birebir geçiyor mu? Çok kısa alıntı kanıt sayılmaz. */
export function quotePresent(quote: string, text: string): boolean {
  const q = fold(quote)
  return q.length >= 20 && ` ${fold(text)} `.includes(` ${q} `)
}

const INJECTION = [
  /(ignore|disregard|forget)\s+(all\s+|any\s+|the\s+)?(previous|prior|above|earlier)\s+(instructions?|prompts?|rules?)/i,
  /(önceki|yukarıdaki|tüm|bütün)\s+(talimat|yönerge|komut|kural)\p{L}*\s+(yok\s*say|unut|görmezden|dikkate\s+alma)/iu,
  /\b(system|developer)\s*(prompt|message)\b/i,
  /\byou\s+are\s+(now|chatgpt|claude|an?\s+(ai|assistant))\b/i,
  /<\/?(system|assistant|instructions?|tool_use)\b/i,
  /\b(sen|siz)\s+(artık\s+)?bir\s+(yapay\s+zek[âa]|asistan)/iu,
]
/** Kaynak metninde AI'ya yazılmış talimat izi. Kaynak silinmez; işaretlenir ve editöre gösterilir. */
export const looksInjected = (s: string) => INJECTION.some((r) => r.test(s))

/** Bazı siteler başlığı iki kez kodlar («Bayram&#8217;ın»); ad kartta ve listede düz yazı görünür. */
export const sourceTitle = (s: string) => decodeHtmlEntities(s).trim()

/** Alıntının geçtiği yeri de içeren, en çok `max` karakterlik parça. */
export function excerptAround(text: string, quote: string, max: number): string {
  const t = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
  if (t.length <= max) return t
  const first = quote.replace(/\s+/g, ' ').trim().slice(0, 40)
  const at = first.length >= 15 ? t.replace(/\s/g, ' ').indexOf(first) : -1
  if (at < 0 || at + quote.length < max) return `${t.slice(0, max)}…`
  const head = Math.floor(max * 0.35)
  const start = Math.max(head, at - Math.floor(max * 0.25))
  return `${t.slice(0, head)} […] ${t.slice(start, start + max - head)}…`
}

/** Dış içerik tahmin edilemeyen bir ayraçla sarılır; ayracın kendisi içerikte geçemez. */
export function wrap(nonce: string, label: string, body: string): string {
  return `<kaynak-${nonce} etiket="${label.replace(/["<>\n]/g, ' ').slice(0, 200)}">\n${body.replaceAll(nonce, '')}\n</kaynak-${nonce}>`
}

/** Başlık sınırı aşınca sözcük ortasından kesilmez. */
export function shortTitle(s: string, max = 160): string {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length <= max ? t : `${t.slice(0, max - 1).replace(/\s+\S*$/, '')}…`
}

export function slugTr(s: string): string {
  return s.toLocaleLowerCase('tr-TR').replace(/[çğıöşüâîû]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' })[c]!).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}
const STOP = new Set('acaba ama ancak bir bile bunu bunun buna çok daha dair değil diye eden etti gibi göre hangi hakkında hem hep her için ile ilgili ise işte kadar kaç kim mi mı mu mü nasıl ne neden nedir nerede niçin olan olarak oldu olduğu sonra şey son tüm var ve veya yapılan yine yok zaman verilen verildi edilen edildi süren sürüyor yapımı yapım resmî resmi bağımsız kaynak kaynaklar kaynaklarla karşılaştır sayısı sayıları sayılarını ocak şubat mart nisan mayıs haziran temmuz ağustos eylül ekim kasım aralık'.split(' '))
export const keywords = (s: string, max = 6) => [...new Set(fold(s).split(' ').filter((w) => w.length >= 4 && !STOP.has(w)))].slice(0, max)

/** Anlatılan cümleyle en çok ortak sözcüğü (Türkçe ekler için kökçe) taşıyan metin. En az iki ortak kök yoksa hiçbiri uygun sayılmaz. */
export function bestMatch<T>(said: string, list: T[], of: (x: T) => string): T | undefined {
  const stems = (s: string) => new Set(fold(s).split(' ').filter((w) => w.length >= 4 && !STOP.has(w)).map((w) => w.slice(0, 5)))
  const a = stems(said)
  const scored = list.map((x) => ({ x, n: [...stems(of(x))].filter((w) => a.has(w)).length })).filter((s) => s.n >= 2)
  return scored.sort((p, q) => q.n - p.n)[0]?.x
}

/** Aynı sorunun başka sözcüklerle yinelenmesi. Eski soruda bulunmayan sayı ya da özel ad taşıyan soru yenidir: emin olunmayan durumda soru korunur. */
export function sameQuestion(next: string, old: string): boolean {
  if (fold(next) === fold(old)) return true
  const stems = (s: string) => new Set(fold(s).split(' ').filter((w) => w.length >= 3).map((w) => w.slice(0, 5)))
  const marks = (s: string) => (s.match(/\p{N}+|(?<=[\p{L}\p{N},;:'’"”)] ?["“(]?)\p{Lu}\p{L}+/gu) ?? []).map((w) => fold(w).slice(0, 5))
  const a = stems(next)
  const b = stems(old)
  const seen = new Set(marks(old))
  if (marks(next).some((m) => !seen.has(m) && !b.has(m))) return false
  const common = [...a].filter((w) => b.has(w)).length
  return common >= 5 && common / (a.size + b.size - common) >= 0.6
}
