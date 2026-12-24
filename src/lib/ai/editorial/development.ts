/**
 * ESKİ OLAY / YENİ GELİŞME (24 Ara 2026, Ankara): «Zihinsel engelli işçiyi vince asan 3 sanığın davasında mütalaa açıklandı».
 * Olay aylar önceydi; haber savcının mütalaası. Odak denetimi ortak sözcük saydığı için «işçi vince asıldı» cümlesini odak
 * sanıyor, seslendirme de olayı bugün olmuş gibi açıyordu. Manşet yargı, rapor, cenaze ya da taburcu adımını duyuruyorsa
 * haber o adımdır; giriş onu söylemek zorundadır. Saf modül; I/O ve yapay zekâ çağrısı yok.
 */
const lower = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[’`´]/g, "'")
/** Mahkeme adındaki «ceza» gelişme değildir: «87. Asliye Ceza Mahkemesi» */
const clean = (s: string) => lower(s).replace(/(?:ağır|asliye) ceza(?= mahkeme|'|\s*$)/gu, ' ')

export interface Development { id: string; label: string; text: RegExp }
type Step = Development & { title: RegExp; needs?: RegExp }

const ASKS = String.raw`(?:iste(?:di|n|m|r|y)|talep|öngör)`
const COURT = /dava|mahkeme|duruşma|sanı[kğ]|yargı|cinaye|kaza|can kay|öldür|hâkim|hakim|savcı/u
const STEPS: Step[] = [
  { id: 'mutalaa', label: 'savcının mütalaası', title: /mütalaa/gu, text: new RegExp(String.raw`mütalaa|savcı[^.!?]*${ASKS}|(?:beraat|hapis|ceza)[^.!?]*${ASKS}`, 'u') },
  { id: 'iddianame', label: 'iddianame / açılan dava', title: /iddianame|dava aç(?:ıl)?[dt]ı/gu, text: /iddianame|dava aç|hapis|hakim karşı|hâkim karşı/u },
  { id: 'karar', label: 'mahkemenin kararı / ceza', title: /(?<!\p{L})karar(?:ı|ını)?(?!\p{L}|lı)/gu, needs: COURT, text: /(?<!\p{L})karar(?!l)|hapis|müebbet|(?<!\p{L})ceza|beraat|hüküm|mahk[uû]m|bilirkişi/u },
  { id: 'karar', label: 'mahkemenin kararı / ceza', title: /hapis|müebbet|ceza(?:sı)? (?:ver|al|çarptır|iste)|beraat/gu, text: /(?<!\p{L})karar(?!l)|hapis|müebbet|(?<!\p{L})ceza|beraat|hüküm|mahk[uû]m/u },
  { id: 'rapor', label: 'otopsi / bilirkişi raporu', title: /otopsi|bilirkişi|adli tıp/gu, text: /otopsi|bilirkişi|adli tıp|rapor/u },
  { id: 'durusma', label: 'görülen dava', title: /duruşma|(?:hakim|hâkim) karşısına|yargılan(?:ıyor|dı|acak|ma)|dava(?:sı)? (?:başla|görül|ertelen)/gu, text: /dava|duruşma|mahkeme|h[aâ]kim|yargılan|sanı[kğ]|savcı|hapis|ceza|beraat/u },
  { id: 'tutuklama', label: 'tutuklama', title: /tutuklan?(?:dı|dılar|ma)|tutukluluk/gu, text: /tutuk|cezaevi/u },
  { id: 'tahliye', label: 'tahliye', title: /tahliye (?:edil|ol|karar|talep)|serbest (?:bırak|kal)/gu, text: /tahliye|serbest/u },
  { id: 'gozalti', label: 'gözaltı', title: /gözaltı(?:na alındı|nda|(?! ?\p{L}))/gu, text: /gözaltı|yakala|tutuk/u },
  { id: 'cenaze', label: 'cenaze töreni', title: /toprağa veril|son yolculu|cenaze tören|uğurlandı/gu, text: /toprağa|cenaze|son yolculu|uğurla/u },
  { id: 'taburcu', label: 'taburcu olması', title: /taburcu/gu, text: /taburcu|hastaneden (?:ayrıl|çık)/u },
]
/** «hapis cezası bulunan zanlı yakalandı»: adım bir kişiyi niteliyor, haber o değil */
const QUALIFIES = /^\p{L}*(?: \p{L}+)? (?:bulunan|aranan|olan|kesinleş\p{L}*|firari|hükümlü\p{L}*)(?!\p{L})/u

/** Manşetin duyurduğu gelişme: birden çoksa en sonda söylenen (Türkçede haber yüklemdedir). Yoksa null. */
export function developmentOf(title: string | null | undefined): Development | null {
  const t = clean(title ?? '')
  let last: { at: number; step: Step } | null = null
  for (const step of STEPS) {
    if (step.needs && !step.needs.test(t)) continue
    for (const m of t.matchAll(step.title)) {
      if (QUALIFIES.test(t.slice(m.index + m[0].length))) continue
      if (!last || m.index > last.at) last = { at: m.index, step }
    }
  }
  return last && { id: last.step.id, label: last.step.label, text: last.step.text }
}

export const tellsDevelopment = (text: string, d: Development): boolean => d.text.test(clean(text))

/** Manşet bir gelişmeyi duyuruyor, haberde de var, ama bu metin onu söylemiyor. */
export function missesDevelopment(text: string, title: string | null | undefined, body: string | null | undefined): boolean {
  const d = developmentOf(title)
  return !!d && !!text.trim() && !!body && tellsDevelopment(body, d) && !tellsDevelopment(text, d)
}

/** Olayın eski olduğunu kendisi söyleyen cümle: «İşçiyi vince asmışlardı!» */
const PAST_PERFECT = /m[ıiuü]ş(?:lar|ler)?[tdlaeriı]*(?:t[ıiuü]|d[ıiuü])["'”’»]?[.!…]*$/u
/** Giriş eski olayı yeni olmuş gibi veriyor: gelişme ilk cümlede olmalı; ilk cümle «-mıştı» diye geçmişi anlatıyorsa ikincide. */
export function opensWithOldEvent(sentences: string[], title: string | null | undefined, body: string | null | undefined): boolean {
  const [a = '', b = ''] = sentences
  return missesDevelopment(a, title, body) && !(PAST_PERFECT.test(lower(a)) && !!b && !missesDevelopment(b, title, body))
}

const SAME_DAY = new Set(['tutuklama', 'gozalti', 'tahliye', 'taburcu'])
/** Yazara verilen satır; manşet bir gelişme duyurmuyorsa boş. */
export function developmentLine(title: string | null | undefined, body: string | null | undefined): string {
  const d = developmentOf(title)
  if (!d || !body || !tellsDevelopment(body, d)) return ''
  // Tutuklama ve gözaltı olayla aynı gün olabilir: olayın eski olduğu söylenmez
  if (SAME_DAY.has(d.id)) return `YENİ OLAN: ${d.label}. İlk cümle bunu söyler; ona götüren olay ve önceki adımlar sonra gelir.`
  return `BU BİR GELİŞME HABERİDİR. YENİ OLAN: ${d.label}. İlk cümle bunu ve somut sonucunu söyler (kim, ne istedi ya da neye karar verdi; lehte ve aleyhte olan birlikte: beraat yalnız bir suç içinse suçun adı ve öbür suçtan istenen ceza aynı cümlede; mütalaaya ya da karara kendi yorumunu, "çelişkili" gibi bir sıfat ekleme). Olayın kendisi ESKİDİR: bugün olmuş gibi ("asıldı", "kaydedildi", "çöktü") tek başına giriş yapılmaz; ya aynı cümlede sıfat olarak ("işçiyi vince asan üç sanık") ya da sonra "-mişti" diye, haberde varsa tarihiyle anlatılır.`
}
