/**
 * NAHABER VOICE EDITOR — seslendirmeden önceki otomatik kalite denetimi (talimat bölüm 10).
 * Tamamı yereldir, yapay zekâ çağrısı yapmaz. Saf modül: sunucu ve ekran aynı sonucu görür.
 * `fail` metnin kullanılmasını engeller, `warn` editöre gösterilir; metni hiçbir denetim değiştirmez.
 */
import { dropsNaming, opensWithOldDate, opensWithOldEvent } from '@/lib/ai/editorial/development'
import { halfVerdict } from '@/lib/ai/editorial/verdict'
import { endsAtOrdinal } from '@/lib/text/sentenceDots'
import { contentStems, fluentFlaws, slowLead, opensWithHook, leadPresentsNews, leadProblem, placeNames, scriptFlaws, sentencesOf, sourceNumbers } from '../director'
import { brokenClaim } from '../claimForm'
import { woundDetail } from '../leadTaste'
import { lostSubject, missingObject, missingSelf } from '../openingFix'
import { guardedFlaws, flowFlaws, flowKind, isStoryFlow } from '../storyFlow'
import { firstPersonLeak } from '../firstPerson'
import { classifySensitivity } from '@/lib/social/sensitiveNews'
import { graphicWord } from './language'
import { newsDepth } from './newsDepth'
import { withoutCall } from './guard'
import { VOICE_CATEGORIES, type VoiceCategoryId } from './options'

export type VoiceSource = { title: string; summary: string; body: string; place?: string | null; category?: VoiceCategoryId; facts?: string; sources?: string[]; categoryId?: string; breaking?: boolean }
export type VoiceCheck = { id: 'sinir' | 'dil' | 'sadakat' | 'tarih' | 'giris' | 'tekrar' | 'grafik' | 'kategori' | 'tts' | 'uydurma' | 'bilgi'; label: string; level: 'ok' | 'warn' | 'fail'; note: string }

const tr = (s: string) => s.toLocaleLowerCase('tr-TR')
const plain = (s: string) => tr(s).replace(/[’`´]/g, "'")
const MONTH = 'ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık'
const DATE = new RegExp(`(?<!\\d)\\d{1,2} (?:${MONTH})(?!\\p{L})|(?<!\\d)\\d{1,2}[./]\\d{1,2}[./]\\d{4}`, 'u')
const DAY = /(?<!\p{L})(?:dün|bugün|bu sabah|bu akşam|gece|sabah|akşam|öğle|pazartesi|salı|çarşamba|perşembe|cuma|cumartesi|pazar|hafta|yarın|geçen|geçtiğimiz)/u
const BUREAUCRATIC = /meydana gelen olayda|edinilen bilgi|alınan bilgi|bildirildi[.!?…]*$|öğrenildi[.!?…]*$|belirtildi[.!?…]*$/iu
const CLAIM_SRC = /iddia|öne sürül|ileri sürül|iddiaya göre/iu
const CLAIM_OUT = /iddia|öne sür|ileri sür|göre|savun|söyledi|anlattı|belirt|açıkla|şüphe|gerçekten/iu
const ENGLISH = /(?<!\p{L})(?:the|and|with|news|breaking|update|because|from)(?!\p{L})/iu

/** Cümle ortasında büyük harfle geçen adlar (cümle başı sayılmaz). */
function midNames(text: string): string[] {
  const out = new Set<string>()
  for (const s of sentencesOf(text)) for (const m of s.matchAll(/(?<=[\p{Ll}\d,'’]\s)(\p{Lu}\p{Ll}{2,})/gu)) out.add(m[1]!)
  return [...out]
}

export function voiceQuality(text: string, o: { limit: number; source?: VoiceSource | null; eventDate?: boolean }): VoiceCheck[] {
  const t = text.replace(/\s+/g, ' ').trim()
  const src = o.source ?? null
  const all = src ? `${src.title} ${src.summary} ${src.body}${src.facts ? ` ${src.facts}` : ''}` : ''
  // Haber metninde hiç geçmeyen şehir (yalnız etiket) metinde aranmaz: ulusal haberde yanlış uyarı verirdi
  const names = src ? placeNames(src.place, src.title, src.summary).filter((n) => leadPresentsNews(all, [n])) : []
  const ss = sentencesOf(t)
  const first = ss[0] ?? ''
  // Güncel asayiş ve kaza haberi akan anlatımın ölçüsüyle denetlenir (yazarla aynı kural)
  const story = src ? { title: src.title, summary: src.summary, body: src.body, place: src.place, categoryId: src.categoryId ?? '', voiceCategory: src.category } : null
  const flow = !!story && isStoryFlow(story)
  const flaws = flow ? flowFlaws(t, story!) : story && flowKind(story) ? [...fluentFlaws(t, names, { ...story, categoryLabel: '' }), ...guardedFlaws(t, story)] : scriptFlaws(t, src ? names : null)
  const has = (k: string) => flaws.some((f) => f.startsWith(`${k}:`))
  const out: VoiceCheck[] = []
  const add = (id: VoiceCheck['id'], label: string, note: string | null | false, ok: string, level: 'warn' | 'fail' = 'warn') => out.push({ id, label, level: note ? level : 'ok', note: note || ok })

  add('sinir', 'Karakter sınırı', t.length > o.limit && `${t.length} karakter, sınır ${o.limit}.`, `${t.length}/${o.limit}`, 'fail')
  const me = ss.map(firstPersonLeak).find(Boolean)
  add('dil', 'Türkçe bütünlüğü', !/[.!?…]["'”’»]?$/u.test(t) ? 'Metin noktayla bitmiyor.' : endsAtOrdinal(t) ? 'Son cümle yarım kalmış görünüyor.' : has('glued') ? 'İki cümle noktasız birleşmiş.' : ss.some(brokenClaim) ? 'İddia cümlesinin öznesi ek almamış; «İddiaya göre …» diye kurun.' : (t.match(/(?:iddia edil(?:di|iyor)|(?:öne|ileri) sürül(?:dü|üyor))[.!]/gu) ?? []).length > 2 ? '«İddia edildi» çok yineleniyor; «İddiaya göre …» diye kurun.' : has('flow_tense') ? 'Güncel olay «-mıştı» diye eski bir olay gibi anlatılmış; «-dı» ile yazın.' : ENGLISH.test(t) ? 'Metinde İngilizce sözcük var.' : me ? `«${me}» sunucunun kendi sözü gibi duyuluyor; sözün sahibini belirtin.` : null, 'Cümleler tam')

  if (src) {
    const known = sourceNumbers(all)
    const badNum = (t.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/[.,]/g, '')).find((n) => !known.has(n) && !known.has(n.replace(/^0+(?=\d)/, '')))
    const lostClaim = CLAIM_SRC.test(all) && CLAIM_SRC.test(`${src.title} ${src.summary}`) && !CLAIM_OUT.test(t)
    add('sadakat', 'Kaynağa sadakat', badNum ? `«${badNum}» sayısı haberde yok.` : lostClaim ? 'Haberdeki iddia, iddia olduğu belirtilmeden anlatılmış.' : null, 'Sayılar ve iddialar haberle uyumlu')
    const noPlace = names.length > 0 && !leadPresentsNews(first, names) && !opensWithHook(sentencesOf(text), names) && !leadPresentsNews(t, names)
    const low = tr(all)
    const noDate = o.eventDate !== false && DATE.test(low) && !DATE.test(tr(t)) && !DAY.test(tr(t))
    add('tarih', 'Tarih ve konum', noPlace ? 'Haberin yeri metinde geçmiyor.' : noDate ? 'Haberde tarih var, metinde zaman bilgisi yok.' : null, 'Yer ve zaman korunmuş')
  }

  // Vurucu giriş gelişmeyi ikinci cümlede verebilir; ilk iki cümle birlikte ölçülür
  const lead = src ? leadProblem([first.replace(/[.!?…]+$/u, ','), ss[1]].filter(Boolean).join(' '), src.title) : null
  if (src) {
    const d = newsDepth(src)
    add('bilgi', 'Haber bilgisi', d.level === 'dusuk' && `Haberin bilgi puanı düşük (${d.score}/100). Araştırıp «Ek bilgi» bölümüne yazın.`, `Bilgi puanı ${d.score}/100`)
  }
  add('giris', 'İlk cümle', has('flow_buried') ? 'Giriş haberi yan cümlede bırakıyor; ne olduğunu yüklemde söyleyin.' : flow ? (has('flow_sweep') ? 'Giriş operasyonun yerini ve sonucunu tam söylemiyor.' : has('flow_project') ? 'Giriş hangi yatırımda ne olduğunu tanıtmıyor.' : has('flow_speaker') ? 'Giriş konuşanı görevi ve tam adıyla tanıtmıyor.' : has('flow_toll') ? 'Giriş afeti ve bilançosunu söylemiyor.' : flaws.includes('flow_ask') ? 'Metin izleyiciye soru sormuyor; ikinci cümlede ve sonda birer soru sorun.' : has('flow_open') ? 'Giriş haberi ünlemsiz, tek tam cümleyle söylemiyor.' : has('flow_case') ? 'Giriş hangi soruşturma olduğunu ve çıkan kararı söylemiyor.' : flaws.includes('flow_cause') ? 'Olayın nedeniyle ilgili şüphe sona kalmış; ikinci cümlede söyleyin.' : flaws.includes('flow_death') ? 'Olayda ölüm var, giriş söylemiyor.' : has('flow_lead') ? 'Giriş yeri, kişiyi ve gelişmeyi tek tam cümlede söylemiyor.' : null) : src && halfVerdict(first, all) ? 'Giriş yalnız beraati söylüyor; haberde başka suçtan ceza da var.' : src && dropsNaming(first, all) ? 'Talep yanlış anlaşılıyor: istenen, adın oraya verilmesi.' : src && (opensWithOldDate(first, src.title) || opensWithOldEvent(ss, src.title, all)) ? 'Giriş önceki olayı yeni olmuş gibi veriyor; başlıktaki gelişmeyle başlayın.' : lostSubject(first) || missingSelf(first) ? 'Giriş eylemi kimin yaptığını söylemiyor.' : missingObject(first) ? 'Giriş eylemin kime yapıldığını söylemiyor.' : BUREAUCRATIC.test(first) ? 'Giriş resmî kalıpla açılıyor; olayın kendisiyle başlayın.' : has('barelead') ? 'Giriş olayı bilinen sayıyor.' : has('noplace') ? 'Giriş yeri söylemiyor.' : lead ? 'Giriş başlıktaki son gelişmeyi söylemiyor.' : has('front') || has('placelead') ? 'Kimden söz edildiği geç geliyor.' : !(story && flowKind(story)) && slowLead(first) ? 'İlk cümle ilk 3 saniyede yakalamıyor; daha kısa ve çarpıcı bir girişle başlayın.' : null, 'Haberin özünü veriyor')
  add('tekrar', 'Tekrarlar', has('repeat') ? 'Aynı bilgi iki kez söyleniyor.' : flaws.includes('flow_claim') ? '«İddiaya göre» yineleniyor, aynı eylem yeniden anlatılıyor.' : flaws.includes('flow_twin') ? 'Aynı olay ilk cümlelerde yeniden anlatılıyor.' : has('event') ? 'Aynı olay iki cümlede anlatılıyor.' : null, 'Tekrar yok')
  const g = graphicWord(t)
  add('grafik', 'Grafik anlatım', g ? `«${g}» yerine daha ölçülü bir ifade seçin.` : woundDetail(first) && 'Giriş yaralama ayrıntısıyla açılıyor; daha ölçülü kurun.', 'Ölçülü')

  const cat = src?.category
  const grave = !!src && (classifySensitivity({ title: src.title, summary: src.summary }).level >= 2 || cat === 'vefat')
  add('kategori', 'Kategori uyumu', grave && t.includes('!') ? 'Ağır haberde ünlem var.' : grave && t.includes('?') ? 'Ağır haberde izleyiciye soru var.' : (withoutCall(t).match(/!/g) ?? []).length > 3 ? 'Üçten fazla ünlem var.' : null, cat ? `${VOICE_CATEGORIES[cat].label}: ${tr(VOICE_CATEGORIES[cat].style)}` : 'Uygun')
  add('tts', 'Ses uyumu', /[#@*_<>[\]]|https?:|\p{Extended_Pictographic}/u.test(t) ? 'Sesin okuyamayacağı işaret var.' : has('long') ? 'Tek nefeste okunamayacak kadar uzun cümle var.' : /[();]/.test(t) ? 'Parantez ya da noktalı virgül sesi yanlış yerde durdurur.' : null, 'Akıcı okunur')

  if (src) {
    const body = plain(`${all} ${src.place ?? ''}`)
    const stems = contentStems(body)
    const odd = midNames(t).filter((n) => !/^(?:Profesör|Doktor|Doçent)$/u.test(n) && !body.includes(plain(n)) && !stems.has(tr(n).slice(0, 5)))
    add('uydurma', 'Eklenmiş bilgi', has('flow_unconfirmed') ? 'Doğrulanmamış iddia okunuyor.' : odd.length ? `Haberde geçmeyen ad: ${odd.slice(0, 3).join(', ')}.` : null, 'Haberde olmayan ad yok')
  }
  return out
}
