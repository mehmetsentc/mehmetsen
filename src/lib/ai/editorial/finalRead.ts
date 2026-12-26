/**
 * SON OKUMA (25 Ara 2026, bütün editörler ve seslendirme). Yazan editör onlarca kuralı aynı anda uygularken kimin kime ne
 * yaptığını karıştırabiliyor (ölen gence hapis cezası, babanın sözü ölen oğluna, «arkadaşı» yerine «kişi»). Hata türlerini
 * tek tek yakalamak yetmedi. Bu adım bitmiş metni kaynağın yanına koyar ve yalnız yanlış cümleleri sorar. Öneri körlemesine
 * uygulanmaz: cümle metinde aynen geçmeli, düzeltmenin dayanağı kaynakta bulunmalı, yeni sayı ya da ad eklenmemeli.
 * Saf modül: panel de (director üzerinden) içe aktarır; sunucu çağrısı `finalReadAsk.ts` dosyasındadır.
 */
import { titleLooksIncomplete } from '@/lib/ai/textCompleteness'
import { formatTrDate } from './followUp'
import { onlyTenseChanged, toPastPerfect } from '@/lib/text/pastPerfect'

export type FinalReadFix = { yanlis: string; dogru: string; kanit: string }
export type FinalReadAsk = (system: string, user: string) => Promise<Record<string, unknown>>
type Options = {
  /** Köşe ve analiz: görüş cümlesi silinmez, yalnız yanlış olgu düzelir */
  opinion?: boolean
  /** Gövde bu sözcük sayısının altına cümle silinerek indirilmez */
  minWords?: number
  /** Seslendirme: olayın geçmişini anlatan cümle «-mişti» ile okunur (aynı çağrıda sorulur) */
  spoken?: boolean
}

const TITLES = new Set(['title', 'seoTitle', 'socialHeadline', 'pushTitle', 'videoTitle'])
const MAX_SOURCE = 12_000
const lower = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[’`]/g, "'")
const flat = (s: string) => s.replace(/\s+/g, ' ').trim()
const words = (s: string) => lower(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean)

export const finalReadEnabled = (): boolean => !/^(?:0|off|false)$/i.test(process.env.AI_FINAL_READ ?? '')

export const FINAL_READ_SYSTEM = `Sen NaHaber'in son okuma editörüsün. Yayına hazır METNİ, KAYNAK ile cümle cümle karşılaştırırsın. Üslup, sıra ve sözcük seçimi senin işin değil; yalnız OLGU YANLIŞINI ve BOZUK CÜMLEYİ bulursun.
Her cümle için kendine sor: kim, kime, ne yaptı, ne zaman, nerede, bunu kim söyledi? Kaynak aynısını mı söylüyor?
YANLIŞ SAYILANLAR:
- KİM KİME: eylem yanlış kişiye yüklenmiş. Cezayı alan, tutuklanan, suçlanan sanıktır; ölen ya da yaralanan kişi değildir. ("Hayatını kaybeden gence 2 yıl hapis" → ceza sanığa verilmiştir.)
- SÖZÜN SAHİBİ: söz, talep ya da iddia yanlış kişiye verilmiş; ölen kişi konuşuyor gibi; aynı soyadlı yakını yalnız soyadıyla anılmış ("Sezan söyledi" → "Baba Yusuf Sezan söyledi").
- KİŞİNİN ROLÜ: kaynak yakınlığı ya da görevi yazdığı hâlde "kişi", "şahıs" denmiş ("36 yaşındaki kişi" → "36 yaşındaki arkadaşı"); ya da rol yanlış.
- ZAMAN: eski olay yeni olmuş gibi anlatılmış; haber bugünkü karar, dava, açıklama ya da gelişme iken olayın kendisi yeniymiş gibi duruyor.
- KESİNLİK: iddia kesin bilgi, talep karar, gözaltı tutuklama, beraat talebi beraat gibi yazılmış; ya da kararın yarısı söylenmiş.
- SAYI, YER, TARİH, AD, SKOR kaynakla çelişiyor.
- KAYNAKTA OLMAYAN olgu, neden, sonuç ya da niteleme eklenmiş.
- KAPSAM: "ilk", "tek", "en" gibi iddiayı daraltan sözcük düşmüş ("ilk kez küçük bir uçakla yolculuk yaptı" → "ilk kez uçağa bindi" yanlıştır).
- BOZUK CÜMLE: öznesi düşmüş ("Fethiye'de bir evde yaşandı." → "Olay, Fethiye'de bir evde yaşandı."), öznesi ile yüklemi uyuşmuyor ("Özdemir, bazanın üzerine düştüğü değerlendiriliyor." → "Bazanın Özdemir'in üzerine düştüğü değerlendiriliyor."), iki istek tek yükleme bozuk bağlanmış ("adının okula verilmesini ve şehitlik talep ediyor" → "adının okula verilmesini ve şehitlik unvanı tanınmasını talep ediyor"), ya da aynı şeyi iki kez söylüyor ("değerlendirmeye göre … değerlendiriliyor"). Kanıt olarak kaynağın aynı bilgiyi veren cümlesini yaz. Yalnız kulağa hoş gelmeyen cümle bozuk sayılmaz.
YANLIŞ SAYILMAYANLAR: kısaltma, eş anlamlı söyleyiş, kaynaktaki bir bilginin metinde olmaması, "öldü" yerine "hayatını kaybetti", yuvarlanmış ya da yazıyla yazılmış sayı.
DÜZELTME: cümlenin yalnız yanlış yerini değiştir, gerisi aynı kalsın; üslubu ve uzunluğu koru, yeni bilgi ekleme. Kaynakta hiç dayanağı olmayan cümlede "dogru" boş kalır. Aynı yanlış birkaç cümlede geçiyorsa her birini ayrı yaz. Emin değilsen yazma.
JSON: {"duzeltmeler":[{"yanlis":"metindeki cümle, noktası virgülüne aynen","kanit":"kaynaktan bunu gösteren sözler, aynen","dogru":"düzeltilmiş cümle"}]}
Yanlış yoksa: {"duzeltmeler":[]}`

/** Seslendirmenin son okuması: aynı denetim + geçmişte kalan olayın zaman eki. */
export const FINAL_READ_VOICE_SYSTEM = `${FINAL_READ_SYSTEM}

BU METİN SESLENDİRİLECEK. İKİNCİ GÖREV, "gecmis": metin bugünkü haberi "-di" ile, ondan ÖNCE olup bitmiş olayı "-mişti" ile anlatır. Haberin bugünkü gelişmesini bul (karar, dava, açıklama, çağrı, yakalama, rapor …). Bu gelişmeden önce yaşanmış olayı ya da adımı hâlâ "-di" ile anlatan her cümleyi "gecmis" listesine yaz; "dogru" alanında yalnız zaman ekini değiştir, başka hiçbir sözcüğe dokunma: "Zanlı ateş etti ve kaçtı." → "Zanlı ateş etmiş ve kaçmıştı."; "Eşini öldürdü." → "Eşini öldürmüştü."; "İşlem yapıldı." → "İşlem yapılmıştı."
Listeye YAZMA: bugünkü gelişme ve ona ait ayrıntılar; bugün söylenen sözler ("söyledi", "istedi", "açıkladı"); hâlâ süren durum; zaten "-mişti" olan cümle. Haber olayın KENDİSİNİ ilk kez duyuruyorsa (bugünkü kaza, yangın, maç) olay geçmiş sayılmaz: "gecmis" boş kalır. Tutuklama, gözaltı ve operasyon haberinde aynı olayın ihbar, arama, yakalama, gözaltı ve sevk adımları da geçmiş sayılmaz.
JSON (iki alan da zorunlu): {"duzeltmeler":[…],"gecmis":[{"cumle":"metindeki cümle, aynen","dogru":"yalnız zaman eki değişmiş cümle"}]}`

export function finalReadMessage(fields: Record<string, unknown>, source: string, opinion = false): string {
  const text = Object.entries(fields).filter(([, v]) => typeof v === 'string' && v.trim()).map(([k, v]) => `[${k}]\n${v as string}`).join('\n\n')
  return `KAYNAK:\n${source.trim().slice(0, MAX_SOURCE)}\n\n---\nMETİN:\n${text}${opinion ? '\n\nBu metin bir yorum yazısıdır: görüş ve değerlendirme cümlelerine dokunma, yalnız yanlış olguyu düzelt.' : ''}`
}

const digits = (s: string) => new Set((s.match(/\d+(?:[.,:]\d+)*/g) ?? []).map((d) => d.replace(/[.,:]/g, '')))
/** Cümle içinde büyük harfle başlayan sözcükler, eki atılmış. */
const names = (s: string) => [...s.matchAll(/(?<=[\p{L}\p{N},;:"“”'’)] )["“'‘(]?(\p{Lu}\p{L}+)/gu)].map((m) => lower(m[1]!))

/** Düzeltme kaynağa dayanıyor mu, uydurma sayı ya da ad taşıyor mu? */
function trusted(f: FinalReadFix, source: string): boolean {
  if (f.dogru.length > Math.max(f.yanlis.length * 1.8, f.yanlis.length + 60)) return false
  const known = words(source)
  const vocabulary = new Set(known)
  // Dayanak kaynakta: aynen ya da sözcüklerinin neredeyse tamamıyla
  const proof = words(f.kanit)
  if (proof.length < 3) return false
  if (!known.join(' ').includes(proof.join(' ')) && proof.filter((w) => vocabulary.has(w)).length / proof.length < 0.85) return false
  const allowed = digits(`${source} ${f.yanlis}`)
  if (![...digits(f.dogru)].every((d) => allowed.has(d))) return false
  const pool = [...vocabulary, ...words(f.yanlis)]
  return names(f.dogru).every((n) => pool.some((w) => w === n || (n.length >= 4 && w.length >= 4 && (w.startsWith(n) || n.startsWith(w)))))
}

export function readFixes(j: Record<string, unknown> | null | undefined): FinalReadFix[] {
  const list = Array.isArray(j?.duzeltmeler) ? j.duzeltmeler : []
  return list.slice(0, 12).flatMap((x) => {
    const o = (x ?? {}) as Record<string, unknown>
    const s = (k: string) => (typeof o[k] === 'string' ? flat(o[k] as string) : '')
    return s('yanlis').length >= 12 && s('yanlis') !== s('dogru') ? [{ yanlis: s('yanlis'), dogru: s('dogru'), kanit: s('kanit') }] : []
  })
}

/** Cümlenin metindeki yeri; satır sonu ve boşluk farkı önemsizdir. */
function locate(text: string, sentence: string): [number, number] | null {
  const m = new RegExp(sentence.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+').replace(/['’`]/g, "['’`]"), 'u').exec(text)
  return m ? [m.index, m.index + m[0].length] : null
}

export function applyFinalRead<T extends Record<string, unknown>>(fields: T, fixes: FinalReadFix[], source: string, o: Options = {}): { fields: T; applied: FinalReadFix[] } {
  const next: Record<string, unknown> = { ...fields }
  const applied = new Set<FinalReadFix>()
  for (const f of fixes) {
    if (f.dogru ? !trusted(f, source) : o.opinion) continue
    for (const [k, v] of Object.entries(next)) {
      if (typeof v !== 'string') continue
      const at = locate(v, f.yanlis)
      if (!at) continue
      if (!f.dogru) {
        // Silme: başlık ve ilk cümle silinmez, yarım cümle silinmez, metin boşalmaz
        const whole = /(?:^|[.!?…]["'”’»]?\s+|\n)$/u.test(v.slice(0, at[0])) && /[.!?…]["'”’»]?$/u.test(v.slice(...at))
        const rest = v.slice(0, at[0]) + v.slice(at[1]).replace(/^[ \t]+/, '')
        const left = words(rest).length
        const total = words(v).length
        if (TITLES.has(k) || !v.slice(0, at[0]).trim() || !whole || left < total * 0.7 || (k === 'content' && total >= (o.minWords ?? 0) && left < (o.minWords ?? 0))) continue
        next[k] = rest.replace(/\n{3,}/g, '\n\n').trimEnd()
      } else {
        const right = TITLES.has(k) ? f.dogru.replace(/\.$/, '') : f.dogru
        if (TITLES.has(k) && (right.length > 120 || (k === 'title' && titleLooksIncomplete(right)))) continue
        next[k] = v.slice(0, at[0]) + right + v.slice(at[1])
      }
      applied.add(f)
    }
  }
  return { fields: next as T, applied: [...applied] }
}

const SENTENCE_END = /[.!?…]["'”’»]?(?=\s|$)/gu
/** Geçmişte kalan olayın yüklemi «-mişti» olur. Giriş değişmez; öneri başka sözcüğe dokunduysa yalnız yüklem kuralla çevrilir. */
export function applyPastTense<T extends Record<string, unknown>>(fields: T, j: Record<string, unknown> | null | undefined): { fields: T; applied: FinalReadFix[] } {
  const list = (Array.isArray(j?.gecmis) ? j.gecmis : []).flatMap((x) => {
    const o = (x ?? {}) as Record<string, unknown>
    const cumle = typeof o.cumle === 'string' ? flat(o.cumle) : ''
    return cumle.length >= 8 ? [{ cumle, dogru: typeof o.dogru === 'string' ? flat(o.dogru) : '' }] : []
  })
  const next: Record<string, unknown> = { ...fields }
  const texts = Object.entries(next).filter((e): e is [string, string] => typeof e[1] === 'string' && !TITLES.has(e[0]))
  const total = texts.reduce((n, [, v]) => n + (v.match(SENTENCE_END)?.length ?? 0), 0)
  // Metnin çoğu «geçmiş» sayıldıysa olayın kendisi haberdir: hiçbiri değişmez
  if (!list.length || list.length > total * 0.7) return { fields, applied: [] }
  const applied: FinalReadFix[] = []
  for (const [n, [k]] of texts.entries()) {
    for (const { cumle, dogru } of list) {
      const v = next[k] as string
      const at = locate(v, cumle)
      if (!at || (n === 0 && !v.slice(0, at[0]).trim())) continue
      const now = v.slice(...at)
      const right = onlyTenseChanged(now, dogru) ? dogru : toPastPerfect(now)
      if (right === now) continue
      next[k] = v.slice(0, at[0]) + right + v.slice(at[1])
      applied.push({ yanlis: now, dogru: right, kanit: '' })
    }
  }
  return { fields: next as T, applied }
}

/** Metni kaynakla karşılaştırır. Kaynak kısaysa, kapalıysa ya da çağrı düşerse metin aynen kalır (`checked: false`). */
export async function finalRead<T extends Record<string, unknown>>(fields: T, source: string, ask: FinalReadAsk, o: Options = {}): Promise<{ fields: T; applied: FinalReadFix[]; checked: boolean }> {
  const same = { fields, applied: [] as FinalReadFix[], checked: false }
  if (!finalReadEnabled() || source.trim().length < 150) return same
  try {
    const message = finalReadMessage(fields, source, o.opinion)
    const answer = await ask(o.spoken ? FINAL_READ_VOICE_SYSTEM : FINAL_READ_SYSTEM, o.spoken ? `Bugün: ${formatTrDate(Date.now(), true)}\n${message}` : message)
    const fixes = readFixes(answer)
    const r = applyFinalRead(fields, fixes, source, o)
    const past = o.spoken ? applyPastTense(r.fields, answer) : { fields: r.fields, applied: [] }
    for (const f of r.applied) console.warn(`[son okuma] "${f.yanlis.slice(0, 110)}" → "${f.dogru.slice(0, 110) || '(çıkarıldı)'}"`)
    if (fixes.length > r.applied.length) console.warn(`[son okuma] ${fixes.length - r.applied.length} öneri dayanaksız ya da yeri bulunamadı, uygulanmadı`)
    return { fields: past.fields, applied: [...r.applied, ...past.applied], checked: true }
  } catch (e) {
    console.warn('[son okuma] yapılamadı:', e instanceof Error ? e.message.slice(0, 120) : 'hata')
    return same
  }
}
