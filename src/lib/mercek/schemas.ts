/**
 * Claude yanıt biçimleri. Tek tanımdan hem API'nin JSON şeması hem zod denetimi çıkar.
 * API kuralı: her alan zorunlu, fazladan alan yok, sınır anahtarları (min/max) yok; uzunluklar burada kırpılır.
 */
import { z } from 'zod'
import { MUSIC_PRESETS, SCENE_EFFECTS, SCENE_SOUNDS, SHOT_KINDS, TRANSITIONS } from './shots'

type N<T extends z.ZodTypeAny = z.ZodTypeAny> = { zod: T; json: Record<string, unknown> }
const str = (max: number, description?: string): N<z.ZodEffects<z.ZodString, string>> => ({ zod: z.string().transform((s) => s.trim().slice(0, max)), json: { type: 'string', ...(description ? { description } : {}) } })
const nstr = (max: number, description?: string): N<z.ZodEffects<z.ZodNullable<z.ZodString>, string | null>> => ({ zod: z.string().nullable().transform((s) => s?.trim().slice(0, max) || null), json: { type: ['string', 'null'], ...(description ? { description } : {}) } })
const bool = (description?: string): N<z.ZodBoolean> => ({ zod: z.boolean(), json: { type: 'boolean', ...(description ? { description } : {}) } })
const one = <const T extends readonly [string, ...string[]]>(v: T): N<z.ZodEnum<z.Writeable<T>>> => ({ zod: z.enum(v), json: { type: 'string', enum: v } })
const arr = <T extends z.ZodTypeAny>(n: N<T>, max: number): N<z.ZodEffects<z.ZodArray<T>, z.output<T>[], z.input<T>[]>> => ({ zod: z.array(n.zod).transform((a) => a.slice(0, max)), json: { type: 'array', items: n.json } })
const obj = <S extends Record<string, N>>(s: S): N<z.ZodObject<{ [K in keyof S]: S[K]['zod'] }>> => ({
  zod: z.object(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.zod])) as { [K in keyof S]: S[K]['zod'] }),
  json: { type: 'object', properties: Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.json])), required: Object.keys(s), additionalProperties: false },
})
const labels = (d: string) => arr(str(8, d), 30)

export const PLAN = obj({
  title: str(160, 'Araştırma dosyasının kısa başlığı'),
  purpose: str(800, 'Bu araştırma neyi ortaya çıkarmayı amaçlıyor, kamu yararı nerede'),
  scope: str(800, 'Kapsam ve kapsam dışı'),
  questions: arr(str(300), 12),
  sourceTargets: arr(str(240, 'Bakılacak kaynak ya da belge türü'), 12),
  searchQueries: arr(str(160, 'Türkçe arama ifadesi'), 12),
  risks: arr(str(300, 'Hukuki, etik ya da doğrulama riski'), 8),
  missing: arr(str(300, 'Kullanıcının elle sağlaması gereken belge veya bilgi'), 8),
})
export const SEARCH = obj({
  sources: arr(obj({
    url: str(1500, 'Arama sonucunda görülen tam adres'), title: str(300), publisher: str(160), publishedAt: nstr(40, 'YYYY-AA-GG ya da null'),
    kind: one(['OFFICIAL', 'NEWS', 'ACADEMIC', 'COMPANY', 'PRESS_RELEASE', 'SOCIAL', 'OTHER']),
    finding: str(900, 'Bu kaynağın araştırmaya kattığı bilgi'), quote: str(400, 'Bulguyu taşıyan cümle, sayfadaki hâliyle birebir'),
  }), 20),
  openQuestions: arr(str(300), 10),
  enough: bool('Sorular yanıtlandı ve yeni aramaya gerek kalmadı'),
})
export const DOCUMENT = obj({
  documentType: str(160), issuer: nstr(200, 'Belgeyi düzenleyen'), dateText: nstr(60), summary: str(2500),
  facts: arr(obj({ text: str(600), location: str(120, 'Sayfa, madde ya da bölüm'), quote: str(400, 'Belgedeki ifadeyle birebir') }), 30),
  redFlags: arr(str(400, 'Tutarsızlık, eksik imza, belirsizlik ya da doğrulanması gereken nokta'), 12),
  legibility: str(300, 'Okunamayan ya da belirsiz kısımlar'),
})
const evidence = arr(obj({ source: str(8, 'Kaynak etiketi, ör. S3'), quote: str(400, 'Kaynakta geçen, iddiayı taşıyan cümle; birebir') }), 8)
export const ANALYSIS = obj({
  summary: str(4000, 'Ulaşılan tablo; olgu ile değerlendirme ayrılmış'),
  claims: arr(obj({
    existing: nstr(8, 'Dosyadaki aynı iddianın etiketi (ör. C4) ya da null'), text: str(700), kind: one(['FACT', 'CLAIM', 'OPINION']),
    main: bool('Dosyanın ana iddialarından biri'), disputed: bool('Kaynaklar çelişiyor'), evidence, note: str(400),
  }), 60),
  entities: arr(obj({ type: one(['PERSON', 'INSTITUTION', 'COMPANY', 'TENDER', 'EVENT', 'DOCUMENT', 'STATEMENT', 'OFFICE']), name: str(200), note: str(400) }), 60),
  links: arr(obj({ from: str(200, 'entities içindeki ad'), to: str(200, 'entities içindeki ad'), label: str(160, 'Bağın somut açıklaması'), evidence }), 80),
  events: arr(obj({ dateText: str(60), date: nstr(10, 'YYYY-AA-GG; gün bilinmiyorsa null'), title: str(240), detail: str(800), source: nstr(8) }), 80),
  contradictions: arr(obj({ text: str(800), sources: labels('Kaynak etiketi') }), 20),
  counterviews: arr(obj({ text: str(800, 'Karşı tarafın görüşü ya da savunması'), sources: labels('Kaynak etiketi') }), 20),
  openQuestions: arr(str(400), 20),
})
export const VERIFY = obj({
  claims: arr(obj({ claim: str(8, 'İddia etiketi, ör. C2'), verdict: one(['SUPPORTED', 'WEAK', 'CONTRADICTED']), note: str(500) }), 60),
  missingCounterviews: arr(str(400), 10),
  openQuestions: arr(str(400), 10),
})
export const CHAT = obj({ answer: str(6000), sources: labels('Kullanılan kaynak etiketi'), notInFile: bool('Sorunun yanıtı dosyada yok') })
const warnings = arr(str(300, 'Editörün yayından önce denetlemesi gereken somut nokta: çelişen, belgeyle desteklenmeyen ya da eksik bilgi. Yoksa boş liste.'), 10)
export const ARTICLE = obj({
  title: str(200), alternativeTitles: arr(str(200), 4), spot: str(400),
  body: str(24000, 'Düz metin. Paragraflar boş satırla ayrılır; ara başlık satırı "## " ile başlar.'),
  claims: labels('Metinde kullanılan iddia etiketi'), sources: labels('Metinde kullanılan kaynak etiketi'), socialCaption: str(900), warnings,
})
export const SCRIPT_PARTS = ['HOOK', 'EXPLAIN', 'HISTORY', 'DOCUMENTS', 'CONTRADICTION', 'PUBLIC_INTEREST', 'CLOSING'] as const
export const SCRIPT = obj({
  title: str(200), alternativeTitles: arr(str(200), 4), coverText: str(90, 'Kapakta duracak en çok 8 sözcük'),
  scenes: arr(obj({
    part: one(SCRIPT_PARTS), title: str(80, 'Bölümün en çok 6 sözcüklük adı'), text: str(3000, 'Seslendirilecek metin. Sahne notu ya da başlık içermez.'),
    shots: arr(obj({
      kind: one(SHOT_KINDS), add: str(300, 'Editöre tek cümlelik iş: tam olarak hangi görüntüyü eklesin, neresi görünsün'),
      find: str(200, 'Nereden bulunur ya da hangi sözlerle aranır. Malzemedeyse boş'), source: nstr(8, 'Görüntü malzemedeki bir belgeden alınacaksa etiketi, değilse null'),
      at: str(80, 'Görüntü girerken söylenen ilk 2-5 sözcük, text içindeki hâliyle birebir'),
    }), 10),
    transition: one(TRANSITIONS), effect: one(SCENE_EFFECTS), sound: one(SCENE_SOUNDS), music: one(MUSIC_PRESETS),
  }), 200),
  claims: labels('Kullanılan iddia etiketi'), sources: labels('Kullanılan kaynak etiketi'), socialCaption: str(900), warnings,
})
export const VISUALS = obj({
  items: arr(obj({
    n: { zod: z.number().int(), json: { type: 'integer', description: 'Listedeki görüntü numarası' } }, type: one(['PHOTO', 'WORDS', 'CHART', 'MAP', 'TIMELINE', 'NONE']),
    lines: arr(str(90, 'WORDS satırı; değilse liste boş'), 4), prompt: str(700, 'PHOTO için İngilizce sahne tarifi; değilse boş'), title: str(120, 'CHART, MAP ve TIMELINE başlığı, en çok 8 sözcük; değilse boş'),
    bars: arr(obj({ label: str(60), value: str(40, 'Malzemedeki hâliyle, rakamla: "18,5 milyon TL"') }), 5), places: arr(str(80, 'İl ya da "İlçe, İl"'), 6),
    events: arr(obj({ date: str(40, 'Malzemedeki yazımıyla birebir'), title: str(110) }), 5), reason: str(160, 'NONE ise editöre tek cümle: neyin gerçeği gerekiyor; değilse boş'),
  }), 40),
})
