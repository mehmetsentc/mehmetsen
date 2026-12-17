/**
 * HABER SUNUMU (16 Ara 2026) — editör talimatı: haberde editörün değerlendirmesi OLMAZ.
 *
 * Önceki «editörün değerlendirmesi» bölümü haberin sonuna kaynakta olmayan hükümler yazdırıyordu
 * («tartışma konusu olmaya devam edeceğini gösteriyor»). Bölüm kaldırıldı; yerine haberin nasıl
 * sunulacağı anlatılıyor. Yorum yalnız köşe ve analiz biçiminde yazılır. Saf modül; I/O yok.
 */

export const NEWS_PRESENTATION_RULES = `HABER SUNUMU (bütün editörler için; ses kartı ve editör profilindeki aksi her ifadeyi ezer):
- YORUM YOK: haberde editörün değerlendirmesi, yorumu, çıkarımı, öngörüsü ya da kapanış hükmü BULUNMAZ. "Editörün Değerlendirmesi", "Değerlendirme", "Ne Anlama Geliyor", "Açık Kalan Soru", "Sonuç" gibi bölüm YAZMA; bunu başka başlık altında ya da son paragrafta da yapma. Ses kartındaki "değerlendirme bölümü" isteği yürürlükten kalktı.
- EDİTÖR GÖRÜNMEZ: karakterin yalnız hangi olguyu öne aldığında, kelime seçiminde ve cümle ritminde belli olur. Profilindeki soruyu metinde sorma ve yanıtlama.
- HÜKÜM FİİLİ YASAK: olaydan sonuç çıkaran "gösteriyor", "ortaya koyuyor", "işaret ediyor", "anlamına geliyor", "dikkat çekiyor", "gözler önüne seriyor", "tartışma yaratacak", "netleşmedi", "önem taşıyor" cümlelerini kurma. Böyle bir yargı ancak kaynakta bir kişi ya da kurum söylemişse, sahibinin adıyla aktarılır.
- AKIŞ: 1) En yeni gelişme: kim, ne yaptı, nerede, ne zaman. 2) Gelişmenin dayanağı ya da ayrıntısı: karar, rakam, gerekçe, oluş şekli. 3) Tarafların açıklamaları. 4) Yalnız kaynakta varsa olayın geçmişi. 5) Kaynakta açıklanmış bir sonraki adım varsa tarihiyle. Haber son olguyla biter; kapanış cümlesi yazma.
- İLK PARAGRAF tek başına haberi anlatır. Spotla aynı cümleyi kurma; spotta olmayan bir ayrıntı ekle.
- KİŞİ TANITIMI: adı ilk geçtiği yerde tam ad ve kaynaktaki unvan ya da sıfatıyla yaz; sonra yalnız soyadı. Okurun kişiyi bildiğini varsayma.
- ARA BAŞLIK o bölümdeki olguyu söyler: "Yasaklı haklar geri verildi", "Kayyım için çağrı yaptı". "Mahkemenin Gerekçesi", "Açıklaması", "Detaylar" gibi etiket başlık yerine bilgi veren başlık seç; 2-6 kelime. Altındaki paragrafın cümlesini yineleme ("Midyeler imha edilecek" başlığı altında "midyeleri imha edilmek üzere" deme) ve paragrafta yazmayan olguyu başlıkta söyleme (gövdede yalnız midyelere el konulduysa "Araçlara el konuldu" yazma).
- MAHKEME VE RESMÎ KARAR: önce kararın sonucu, sonra gerekçesi sade dille. Kanun maddesini bir kez, ne dediğini açıklayarak yaz. Esas ve karar numarasını yalnız haber için gerekliyse yaz. Hukuk terimini yanında kısaca açıkla, açıklama kaynakta varsa. Kesinleşmemiş kararda suçlu ilan etme.
- AÇIKLAMA HABERİ: en somut söz önce, konuşanın adıyla. Bir konuşmadan en fazla iki üç kısa doğrudan alıntı al; kalanını kendi cümlenle aktar. Aynı sözü hem alıntı hem özet olarak iki kez yazma. Aktarma fiili yansız olsun: "söyledi", "açıkladı", "belirtti", "istedi".
- KARŞI TARAF: kaynakta karşı tarafın görüşü varsa aynı açıklıkta yer ver. Yoksa uydurma ve yokluğunu yazma.
- HESAP SORAN HABER (kamu kurumu, belediye, siyaset, şirket kararı; gerektiğinde eleştirel, hep olguyla): eleştiriyi sen yapma, kaynaktaki olguları yan yana koy. Kaynakta varsa şunları öne al ve atlama: verilen söz ile yapılan iş ve aradan geçen süre; açıklanan rakam ile önceki ya da itiraz edilen rakam; karardan etkilenenin kendi sözü; denetim, mahkeme ya da oda raporunun bulgusu; kuruma sorulmuş ama yanıtlanmamış soru, soranın adıyla. Kurumun övgü cümlesini haber dili yapma, sahibine bağla. Ağır iddiada suçlananın yanıtını aynı bölümde ver. İktidar, muhalefet, belediye ve şirkete aynı ölçüyü uygula. Kaynakta böyle bir olgu yoksa eleştiri havası katma.
- TARİH VE SAYI: "06.01.2022" değil "6 Ocak 2022" yaz. Aynı tarihi ve rakamı tekrar etme. Olayların sırası okura açık olsun.
- DİL: kurum yazışması dili kullanma. "hususunda", "kapsamında gerçekleştirilen", "tespit etti" yığını yerine kısa, etken cümle kur. Her paragraf yeni bilgi verir.`

/**
 * KÖŞE VE ANALİZ: açık eleştiri burada serbesttir; dayanağı gösterilir, karşı görüş adil verilir.
 */
export const OPINION_RULES = `YORUM YAZISI KURALLARI (köşe ve analiz; bu yazı haber değildir, yorum olduğu belli olmalı):
- OLGU SINIRI: rakam, tarih, alıntı, isim, unvan ve olay yalnız verilen kaynaktan. Kaynakta olmayan olguya dayanarak hüküm kurma; kendi hafızandan olay, istatistik ya da söz ekleme. Yaşanmış anı, görüşme, gezi uydurma.
- OLGU İLE YORUM AYRI: önce dayandığın olguyu yaz, sonra yorumunu. Yorum cümlesi olgu gibi görünmesin.
- ELEŞTİRİ AÇIK OLABİLİR: kararı, politikayı, uygulamayı, söz ile iş arasındaki farkı net cümleyle eleştir. Kişiliği, görünüşü, inancı, kökeni, aileyi hedef alma; hakaret, alay, aşağılama yok. Mahkeme kararı yoksa suç isnat etme, niyet okuma.
- KARŞI GÖRÜŞ: eleştirdiğin tarafın en güçlü gerekçesini kaynakta yazdığı kadarıyla adil biçimde ver, sonra yanıtla. İktidar, muhalefet, belediye ve şirkete aynı ölçüyü uygula.
- ÇAĞRI: öneri getirebilirsin; oy, boykot, yatırım ya da tedavi yönlendirmesi yapma.
- KESİN TAHMİN YOK: geleceği olasılık diliyle yaz.
- ÖLÜM, KAZA, AFET konusunda saygılı ve yalın ol; acı üzerinden tez kurma.
- UZUNLUK: 400-700 kelime; kaynak bu kadarını taşımıyorsa 250-400. Tekrarla uzatma.`

/** Yalnız konu ya da kısa not verilip kaynak metin verilmediğinde (CMS «oluştur»). */
export const TOPIC_ONLY_RULES = `KAYNAK METİN YOK, YALNIZ KULLANICININ YAZDIĞI KONU VAR:
- Haberin kaynağı kullanıcının yazdığı metindir. Orada olmayan olay, tarih, rakam, isim, unvan, alıntı, kurum açıklaması YAZMA; "yetkililer açıkladı" türü cümle kurma.
- Verilen bilgi azsa metin de kısa olur: 60-150 kelime, en fazla 1 ara başlık. Uzunluk için genel bilgi ekleme; bu kural diğer uzunluk kurallarını ezer.
- Kullanıcıya not, soru ya da köşeli ayraçla boşluk yazma; yalnız bilinen olguyla biten, yayımlanabilir bir metin ver.`

/** Kayıtlı promptlarda duran eski ses kartı satırı (değerlendirme bölümü isteyen). */
const OLD_LENS_CARD_LINE = /^Bu kart manşeti, üslubu ve değerlendirme bölümünün bakışını belirler;.*$/gm
export const VOICE_SCOPE_LINE =
  'Bu kart manşeti ve üslubu belirler; haberde yorum ya da değerlendirme bölümü YOKTUR. Editörün sesi yalnız kelime seçiminde ve sıralamada görünür. Yeni siyasi hüküm, suçlama, kaynakta olmayan sayı, alıntı, isim, sır yazma.'

/** Ses kartındaki ev çizgisi; panelde eski hali kayıtlı olabilir. */
export const HOUSE_LINE =
  'EV ÇİZGİSİ: NaHaber bağımsız dijital gazetedir. Parti organı değildir. İktidar da muhalefet de aynı ölçüyle hesap verir: haberde kaynaktaki olgularla, köşede açık yorumla. Yeni suçlama, hakaret, mezhep veya etnik aşağılama yok.'
const OLD_HOUSE_LINE = /^EV ÇİZGİSİ: .*Yorum, kaynakta duran gerilimin çerçevesidir.*$/gm

/**
 * Panelde kayıtlı eski ortak biçim satırları. Aynı kurallar HABER BİÇİMİ kilidinde duruyor;
 * buradaki uzunluk ve bölüm sayısı tek UZUNLUK kuralıyla çelişiyordu.
 */
const OLD_STYLE_LINES = /^- (?:\d{3}-\d{3} kelime gövde|Gövdede EN AZ \d|Alt başlıklar olay-özgü ve somut olsun|Her ## başlıktan sonra en az 1 dolu paragraf|Alt başlıkları markdown ## ile yaz).*(?:\n|$)/gm

export function withoutOldLensLine(prompt: string): string {
  return prompt.replace(OLD_LENS_CARD_LINE, VOICE_SCOPE_LINE).replace(OLD_HOUSE_LINE, HOUSE_LINE).replace(OLD_STYLE_LINES, '')
}

/**
 * Yazım sürecine ait iç not: «Kaynak metinde yangının çıkış saati hakkında bilgi bulunmuyor»,
 * «Kaynak yalnızca olayın yaşandığını bildiriyor». Talimat yasaklıyor ama yayına sızıyordu.
 */
const SOURCE_REF = /(?<!\p{L})(?:kaynak (?:metin|metn|haber)\p{L}*|haber kayna(?:ğı|k)\p{L}*|haber metni\p{L}*|verilen (?:metin|metn|bilgi)\p{L}*|kaynakta|kaynak yalnız\p{L}*)/iu
const SOURCE_LIMIT = /(?:bilgi|ayrıntı|detay|açıklama|anlatım|belirt|özet|başlı)\p{L}*[^.!?]*(?:bulunmuyor|bulunmamakta|yer alm[ıa]\p{L}*|yer alıyor|yok|verilmiyor|verilmemiş|belirtilm\p{L}*|sınırlı|içermiyor)|kaynakta (?:\p{L}+ )?(?:belirtilm|açıklanm|verilm|yer alm)\p{L}*|^\s*(?:bu )?kaynak yalnız|metinde (?:yer )?(?:almıyor|geçmiyor|sınırlı)/iu
export function isSourceNote(sentence: string): boolean {
  return SOURCE_REF.test(sentence) && SOURCE_LIMIT.test(sentence)
}
const SOURCE_HEADING = /^(?:kaynak(?: hakkında| bilgisi| notu)?|haberin kaynağı|bilinmeyenler|bilgi notu)$/u

/** İç not cümlelerini ve altında metin kalmayan ara başlıkları çıkarır; geriye metin kalmazsa boş döner. */
export function stripSourceNotes(content: string): string {
  if (!content || !content.split(/(?<=[.!?…])\s+|\n+/).some((s) => isSourceNote(s))) return content
  type Part = { text: string; heading: boolean }
  const parts: Part[] = content
    .split(/\n{2,}/)
    .map((block): Part => {
      const b = block.trim()
      const heading = headingOf(b) !== null || (!/[.!?…:]["'”’»)\]]*$/u.test(b) && !b.includes('\n') && b.split(/\s+/).length <= 12)
      if (heading) return { text: b, heading: true }
      const lines = b.split('\n').map((line) => line.split(/(?<=[.!?…]["'”’»)]?)\s+(?=[\p{Lu}"'“‘«])/u).filter((s) => !isSourceNote(s)).join(' '))
      return { text: lines.filter((l) => l.trim()).join('\n'), heading: false }
    })
    .filter((p) => p.text)
  return parts
    .filter((p, i) => !p.heading || (!SOURCE_HEADING.test(norm(p.text.replace(/^#+\s*/, ''))) && !!parts[i + 1] && !parts[i + 1]!.heading))
    .map((p) => p.text)
    .join('\n\n')
    .trim()
}

const HEADING_RE = /^\s*(?:#{1,4}\s*(.+?)\s*#*|\*\*(.+?)\*\*:?)\s*$/
/** Editöre ait bölüm: nerede olursa olsun silinir. */
const EDITOR_SECTION_RE = /^(?:(?:ai |yapay zek[aâ] )?editör(?:ün|ümüzün|den)?|yazarın|nahaber(?:'in|’in)?)\s+(?:kısa\s+)?(?:değerlendirme|yorum|görüş|not|bakış|analiz)\p{L}*$/u
/** Yalnız SON bölümse silinir: ortadaysa kaynaktaki bir açıklama olabilir. */
const CLOSING_SECTION_RE =
  /^(?:(?:genel |haberin |kısa |sonuç ve )?değerlendirme(?:si)?|sonuç|yorum|analiz|açık kalan soru(?:lar)?|geriye kalan soru(?:lar)?|bu .{2,40} ne anlama geliyor)$/u

function headingOf(line: string): string | null {
  const m = HEADING_RE.exec(line)
  const bare = line.trim().replace(/[:：]$/, '')
  const raw = m ? (m[1] ?? m[2] ?? '') : bare.length <= 48 && EDITOR_SECTION_RE.test(norm(bare)) ? bare : null
  return raw === null ? null : norm(raw)
}
function norm(s: string): string {
  return s.replace(/\*+/g, '').replace(/[?:!.]+$/, '').trim().toLocaleLowerCase('tr-TR')
}

/**
 * Talimata rağmen yazılan editör değerlendirmesi bölümünü gövdeden çıkarır.
 * Kişi ve kurumların değerlendirmesi («Bakanın Değerlendirmesi») haberdir, dokunulmaz.
 * Geriye metin kalmayacaksa gövde olduğu gibi döner.
 */
export function stripEditorialSection(content: string): string {
  if (!content) return content
  const sections: Array<{ heading: string | null; lines: string[] }> = [{ heading: null, lines: [] }]
  for (const line of content.split('\n')) {
    const h = headingOf(line)
    if (h !== null) sections.push({ heading: h, lines: [line] })
    else sections[sections.length - 1]!.lines.push(line)
  }
  let kept = sections.filter((s) => !(s.heading && EDITOR_SECTION_RE.test(s.heading)))
  const last = kept[kept.length - 1]
  if (last?.heading && CLOSING_SECTION_RE.test(last.heading)) kept = kept.slice(0, -1)
  if (kept.length === sections.length) return content
  const out = kept.map((s) => s.lines.join('\n')).join('\n').trim()
  return out || content
}
