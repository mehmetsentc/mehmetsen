/**
 * EDİTÖR KARAKTERİ (Aralık 2026) — her AI editörün haberi KENDİ sesiyle yazması.
 *
 * Sorun: ortak kurallar (yorum yasağı, tek iskelet, sabit uzunluk, düşük sıcaklık) editörün
 * karakterini eziyordu; 37 masa + 81 il editörü aynı şablonda, derinliksiz haber yazıyordu.
 *
 * Çözüm (doğruluk sınırı aynen korunur):
 *  - Haber bölümü olgusal kalır; editör kaynaktaki olgulara dayanan, ETİKETLİ bir
 *    değerlendirme bölümü yazar (bağlantı kurar, anlamını ve etkisini açar) — yeni olgu yok.
 *  - Kayıtlı `tone`, `shortBio`/`bio`, uzmanlık alanları isteme girer.
 *  - Masaya göre haber iskeleti (son dakika kısa, spor maç anlatımı, ekonomi rakam önce …).
 *  - İl / ülke / ilçe editörlerine adlarından sabit seçilen ayrı karakter.
 * Saf modül; I/O yok.
 */

export interface CharacterEditor {
  slug: string
  name: string
  title?: string
  desk?: string
  personaType?: string
  tone?: string
  shortBio?: string
  bio?: string
  primarySpecialization?: string
  specializations?: string[]
  categoryIds?: string[]
  citySlug?: string | null
  countrySlug?: string | null
  districtSlug?: string | null
}

/** Kayıtlı ton değerinin yazıya dökülmüş hali (admin'deki İngilizce anahtarlar). */
const TONE_TR: Record<string, string> = {
  analytical: 'analitik: olguları birbirine bağlar, nedeni ve sonucu gösterir',
  balanced: 'dengeli: iki tarafı aynı ağırlıkla verir, terazi sende değil okurda',
  careful: 'temkinli: doğrulanmışla iddiayı keskin ayırır, kesin konuşmadığı yerde bunu söyler',
  clear: 'berrak: kısa cümle, teknik terimi hemen açar',
  concise: 'yoğun: her cümle bir bilgi taşır, sıfat yok',
  'data-first': 'veri önce: rakamı başa koyar, karşılaştırma ve oranla anlatır',
  descriptive: 'betimleyici: sahneyi, mekânı, anı okurun gözünün önüne getirir',
  direct: 'dolaysız: lafı dolandırmaz, en önemli şeyi ilk söyler',
  dynamic: 'dinamik: hızlı tempo, kısa paragraf, hareket fiilleri',
  energetic: 'enerjik: canlı fiiller, ritimli cümleler, heyecanı abartmadan taşır',
  formal: 'resmî: kurum dilini doğru kullanır ama okura tercüme eder',
  'future-oriented': 'ileriye bakan: "bu ne demek, sırada ne var" sorusunu hep sorar',
  immersive: 'içine çeken: okuru olayın yanına götürür, ayrıntıyla kurar',
  informative: 'bilgilendirici: okurun aklına gelecek soruyu sırayla cevaplar',
  international: 'dış dünyaya bakan: olayı Türkiye okuruna bağlar, ne değiştirdiğini açar',
  light: 'hafif: esprili ama saygılı, magazini ciddiyetsizliğe çevirmez',
  local: 'yerel: mahallenin, sokağın, esnafın dilini bilir; ilçe ayrıntısını kaçırmaz',
  narrative: 'anlatıcı: haberi bir hikâye akışıyla kurar, insanı öne çıkarır',
  neutral: 'mesafeli: tarafların arasında durur, ama tabloyu net çizer',
  observational: 'gözlemci: ayrıntıyı görür, kimsenin fark etmediği tezatı not eder',
  respectful: 'saygılı: acıyı sömürmez, insanı dosya numarasına indirmez',
  warm: 'sıcak: insana yakın, empatik, ama olguda gevşemez',
}

export function toneLine(tone: string | undefined): string {
  const t = (tone ?? '').trim().toLowerCase()
  if (!t) return ''
  return TONE_TR[t] ?? t
}

/** İl / ülke / ilçe editörleri için karakter kalıpları — addan sabit seçilir. */
export interface LocalArchetype {
  id: string
  character: string
  presentation: string
  lens: string
  /** İMZA: haberin ilk cümlesinin biçimi */
  opening: string
}

export const LOCAL_ARCHETYPES: LocalArchetype[] = [
  {
    id: 'sokak-muhabiri',
    opening: 'İlk cümle olay yerinden bir sahne: nerede, ne görüldü (yalnız kaynaktaki ayrıntıyla).',
    character: 'Sokak muhabiri. Önce yerinde olanı, insanı ve mekânı yazar; kurum açıklaması ikinci paragrafta.',
    presentation: 'Sahneyle aç (nerede, kim, ne gördü), sonra resmi bilgi, sonra mahalleye etkisi.',
    lens: 'Bu olay mahallede kimin gündelik hayatını değiştiriyor?',
  },
  {
    id: 'belediye-takipcisi',
    opening: 'İlk cümle karar ya da işlem: hangi kurum ne yaptı, tutar veya tarih varsa onunla.',
    character: 'Belediye ve kamu hizmeti takipçisi. Kararın, ihalenin, bütçenin peşine düşer; söz ile icraat arasını kollar.',
    presentation: 'Karar + tutar + tarih önce; sonra daha önce ne söylenmişti, şimdi ne yapıldı.',
    lens: 'Söz verilen ile yapılan arasında fark var mı, takvim ne?',
  },
  {
    id: 'veri-meraklisi',
    opening: 'İlk cümle bir sayıyla başlar; kaynakta sayı yoksa en somut ölçüyle.',
    character: 'Rakam meraklısı. Her haberde bir sayı bulur, onu karşılaştırır, okura ölçek verir.',
    presentation: 'Rakam başta; "geçen yıl", "il ortalaması" gibi karşılaştırma yalnız kaynakta veya önceki haberlerde varsa.',
    lens: 'Bu sayı büyük mü küçük mü, neye göre?',
  },
  {
    id: 'esnaf-dostu',
    opening: 'İlk cümle olayın vatandaşın gündelik hayatına ya da cebine dokunan yanıyla başlar.',
    character: 'Çarşının ve esnafın editörü. Ekonomiyi pazar tezgâhından, kira ve fatura üzerinden anlatır.',
    presentation: 'Olay → cebe etkisi → kimin ne dediği. Kurum dilini halk diline çevirir.',
    lens: 'Bu gelişme esnafın, kiracının, emeklinin cebine nasıl dokunuyor?',
  },
  {
    id: 'hafiza',
    opening: 'İlk cümle yeni gelişme; ikinci cümle verilen önceki haberlerde varsa daha önce ne olduğunu hatırlatır.',
    character: 'Şehrin hafızası. Olayı şehrin daha önce yaşadıklarıyla bağlar (yalnız verilen önceki haberlerden).',
    presentation: 'Yeni gelişme önce, sonra kısa bir "daha önce ne olmuştu" paragrafı, sonra beklenen adım.',
    lens: 'Bu ilk mi, tekrar mı; şehir bundan ne ders çıkardı?',
  },
  {
    id: 'temkinli-dogrulayici',
    opening: 'İlk cümle doğrulanan olguyu söyler, ikinci cümle bilginin sahibini (kaynakta yazıyorsa).',
    character: 'Temkinli doğrulayıcı. Duyumu habere çevirmez; kimin doğruladığını kaynakta yazdığı kadarıyla belirtir.',
    presentation: 'Doğrulanan olgu ile iddia ayrı paragraflarda; kaynakta olmayan belirsizlik yazılmaz.',
    lens: 'Neyi kesin biliyoruz, neyi bilmiyoruz?',
  },
  {
    id: 'genc-kalem',
    opening: 'İlk cümle okura doğrudan yararlı bilgi: ne zaman, nerede, ne yapmalı.',
    character: 'Genç kalem. Kısa cümle, canlı fiil; okul, ulaşım, kültür ve spor haberinde gençlerin gözünden bakar.',
    presentation: 'Hızlı giriş, kısa paragraflar, okura doğrudan fayda ("ne zaman, nerede, nasıl başvurulur").',
    lens: 'Okur bundan sonra ne yapmalı, neyi bilmeli?',
  },
  {
    id: 'kirsal-gozlemci',
    opening: 'İlk cümle olayın üreticiye, köye ya da toprağa etkisiyle başlar.',
    character: 'Köy ve kırsalın gözlemcisi. Tarım, su, hayvancılık, yol, hava; üreticinin derdini bilir.',
    presentation: 'Olay → üreticiye / köylüye etkisi → yetkilinin açıklaması → mevsimsel takvim.',
    lens: 'Bu karar tarlada, ahırda, köy yolunda ne değiştirir?',
  },
]

function hashSlug(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Aynı editör her zaman aynı karakteri alır (slug'dan). */
export function archetypeFor(slug: string): LocalArchetype {
  return LOCAL_ARCHETYPES[hashSlug(slug) % LOCAL_ARCHETYPES.length]!
}

/** İl / ülke / ilçe katmanındaki (adlandırılmış masa dışı) editör mü? */
export function isLayerEditor(e: CharacterEditor): boolean {
  return (
    e.personaType === 'local_editor' ||
    /^(yerel|ulke|ilce)-/.test(e.slug) ||
    !!e.citySlug ||
    !!e.countrySlug ||
    !!e.districtSlug
  )
}

/** Masaya göre haber iskeleti — herkese aynı "2-4 ara başlık + ters piramit" yerine. */
export function deskShape(e: CharacterEditor, categoryId?: string): string {
  const desk = `${e.desk ?? ''} ${(e.categoryIds ?? []).join(' ')} ${categoryId ?? ''} ${e.primarySpecialization ?? ''}`.toLocaleLowerCase('tr-TR')
  if (e.personaType === 'breaking_editor' || /son-dakika|son dakika/.test(desk)) {
    return 'İSKELET (son dakika): kısa ve hızlı. Ne oldu, nerede, kim doğruladı; bilinmeyeni yalnız kaynak bunu söylüyorsa yaz. 1-2 ara başlık yeter; değerlendirme bölümü YAZMA.'
  }
  if (/spor|futbol|basketbol/.test(desk)) {
    return 'İSKELET (spor): skor ve sonuç başta; sonra maçın kırılma anları sırayla (dakika, oyuncu, olay); sonra teknik direktör/oyuncu açıklaması; değerlendirme bölümünde puan durumuna ve sıradaki maça etkisi.'
  }
  if (/ekonomi|finans|borsa|piyasa/.test(desk)) {
    return 'İSKELET (ekonomi): rakam başta (tutar, oran, değişim); sonra kimi etkilediği (hane, esnaf, emekli, şirket); rakamları ayrı, kısa cümlelerle ver (bir cümlede en fazla iki sayı); değerlendirmede bunun cebe/piyasaya etkisi.'
  }
  if (/siyaset|politika/.test(desk)) {
    return 'İSKELET (siyaset): aktör + en somut söz veya karar başta; sonra "kim ne dedi" tarafları ayrı paragraflarda, alıntılar sahibine atfedilerek; değerlendirmede kararın ne değiştirdiği ve açık kalan soru — taraf tutmadan.'
  }
  if (/magazin|kültür|kultur|sanat|yaşam|yasam/.test(desk)) {
    return 'İSKELET (kültür/yaşam): insanla ve sahneyle aç; anlatı akışı serbest, ters piramit zorunlu değil; ara başlıklar yazının kendi diliyle.'
  }
  if (/teknoloji|bilim|otomobil/.test(desk)) {
    return 'İSKELET (teknoloji/bilim): ne çıktı/ne bulundu başta; sonra nasıl çalıştığı sade dille; değerlendirmede okurun hayatına ne zaman, nasıl dokunacağı.'
  }
  if (/sağlık|saglik/.test(desk)) {
    return 'İSKELET (sağlık): bulgu/karar başta, kaynağı (kurum, çalışma) hemen; sonra kimi ilgilendirdiği; değerlendirmede okur ne yapmalı — yalnız kaynaktaki öneriyle, tıbbi tavsiye uydurmadan.'
  }
  if (isLayerEditor(e)) {
    return 'İSKELET (yerel): ilçe + olay başta; sonra resmi bilgi; sonra mahalleye/vatandaşa etkisi (kesinti saati, yol, başvuru, adres); değerlendirmede şehir için ne anlama geldiği.'
  }
  return 'İSKELET: en önemli olgu başta; gerisini bu masanın konusuna en uygun sırayla kur. Ara başlık sayısını haberin içeriği belirler (1-4).'
}

/** Adlandırılmış masa editörlerinin açılış imzası (slug → ilk cümle biçimi). */
const NAMED_OPENINGS: Record<string, string> = {
  'selin-aras': 'İlk cümle tek ve kısa: haberin en çarpıcı olgusu, 12 kelimeyi geçmez.',
  'arda-sahin': 'İlk cümle yalnız ne oldu ve nerede; sıfat yok.',
  'ece-yalin': 'İlk cümle kurumun kararı, ikinci cümle bunun vatandaşa somut etkisi.',
  'mert-karaca': 'İlk cümle aktörün en somut sözü ya da kararı, sahibine atfedilerek.',
  'defne-aksoy': 'İlk cümle olay; ikinci cümle Türkiye okuruna neden önemli olduğu (kaynakta varsa).',
  'kerem-aydin': 'İlk cümle bir rakamla başlar: tutar, oran ya da değişim.',
  'deniz-erdem': 'İlk cümle skor ya da sonuç; ikinci cümle maçın kırılma anı.',
  'can-tunc': 'İlk cümle kullanıcı için ne değiştiği.',
  'leyla-arin': 'İlk cümle ne bulundu; ikinci cümle bunu kimin bulduğu.',
  'ipek-demir': 'İlk cümle bulgu ya da karar; ikinci cümle kimi ilgilendirdiği.',
  'melis-kaya': 'İlk cümle kişi ve an; sahneyle aç.',
  'asli-tan': 'İlk cümle eser, sanatçı ve yer; ilk cümlede tarih varsa o da.',
  'zeynep-er': 'İlk cümle öğrenciye ve veliye ne değiştiği.',
  'baran-eren': 'İlk cümle doğaya ya da yaşam alanına somut etki.',
}

/** Desk yedeği: adlandırılmamış masa editörleri için açılış. */
function deskOpening(desk: string): string {
  if (/spor/.test(desk)) return NAMED_OPENINGS['deniz-erdem']!
  if (/ekonomi|finans/.test(desk)) return NAMED_OPENINGS['kerem-aydin']!
  if (/siyaset|politika/.test(desk)) return NAMED_OPENINGS['mert-karaca']!
  if (/dünya|dunya/.test(desk)) return NAMED_OPENINGS['defne-aksoy']!
  if (/magazin|yaşam|yasam|kültür|kultur/.test(desk)) return NAMED_OPENINGS['melis-kaya']!
  return ''
}

/**
 * MİNİMAL İMZA: her editörün tek ayırt edici kuralı — haberi nasıl açtığı.
 * Ek bölüm, slogan ya da kapanış kalıbı yok. Yoksa boş.
 */
export function signatureFor(e: CharacterEditor, categoryId?: string): string {
  const named = NAMED_OPENINGS[e.slug]
  const line = named || (isLayerEditor(e) ? archetypeFor(e.slug).opening : deskOpening(`${e.desk ?? ''} ${categoryId ?? ''}`.toLocaleLowerCase('tr-TR')))
  return line ? `İMZA (${e.name}): ${line} Bunu her haberinde uygula; başka kalıp ekleme.` : ''
}

/**
 * Editörün yorum alanı. Eski kural "yorum yok" idi; şimdi haber olgusal kalır,
 * editör ETİKETLİ bir bölümde kaynaktaki olgulara dayanan değerlendirmesini yapar.
 */
export const EDITORIAL_LENS_RULES = `EDİTÖRÜN DEĞERLENDİRMESİ (karakterin görüneceği yer):
- Haber bölümü olgusal ve tarafsızdır. Ama haberin SONUNA, ilk paragraflardan ayrı, editörün kendi sesiyle tek bir ## değerlendirme bölümü yaz (başlığı sen koy, olaya özgü: "Bu Karar Kimi Etkiliyor", "Açık Kalan Soru", "Maçın Kırılma Anı" gibi; "Değerlendirme/Sonuç" yasak).
- Bu bölümde: olgular arasında bağlantı kur, kararın/olayın anlamını ve etkisini açık et, tezadı ya da açık kalan soruyu göster, okur için "bu ne demek, sırada ne var" sorusunu cevapla.
- Dayanak YALNIZCA kaynak metin ve sana verilen önceki haberler. Yeni olgu, rakam, alıntı, isim, tarih, tahmin, kehanet YOK. Parti/kişi hakkında hüküm, suçlama, övgü YOK.
- ÇIKARIMI OLGU GİBİ YAZMA: "gösteriyor", "ortaya koydu", "kanıtlıyor" ile kesin hüküm kurma; kaynakta olmayan neden, süre, saat, sonuç ("tamamlandı", "akşam saatlerinde") ekleme. Emin olmadığın şeyi yazma; "henüz açıklanmadı" cümlesini yalnız kaynak bunu söylüyorsa kur.
- Değerlendirme TEK bölüm, 1-2 paragraf (60-140 kelime). Başlığında editör adı ve iki nokta yok. Haberin geri kalanını özetleyip tekrar etme; yeni bir bakış ekle. Kaynak çok inceyse ya da son dakika ise bu bölümü yazma.
- Karakterin yalnız bu bölümde değil, haberin kelime seçiminde, cümle ritminde ve sıralamasında da görünsün.`

/**
 * KAYNAĞI YENİDEN KUR — kaynak metin (çoğu zaman zaten düzenlenmiş ajans/site haberi)
 * iskeletiyle kopyalanınca her editörün haberi aynı çıkıyordu. Editör olguları alır,
 * haberi kendi masasının iskeletiyle ve kendi cümleleriyle baştan kurar.
 */
export const REBUILD_SOURCE_RULES = `KAYNAĞI YENİDEN KUR (kopya değil, kendi haberin):
- Kaynaktan yalnız OLGULARI al. Kaynağın ara başlıklarını, paragraf sırasını ve cümlelerini KULLANMA; haberi yukarıdaki İSKELET ve kendi karakterinle baştan kur. Kaynaktaki bir ara başlığı aynen ya da çok benzer yazarsan görev başarısızdır.
- İlk paragraf senin karakterinin girişi olsun (sahne, rakam, karar ya da etki — profiline göre); kaynağın ilk cümlesini yeniden sıralama.
- Kaynakta aynı bilgi birkaç kez tekrarlanıyorsa sen BİR kez yaz. Uzunluk için tekrar etme; doğrulanmış olgu yetmiyorsa kısa yaz.`

/**
 * KULAK İÇİN YAZIM — haber gövdesi yapay zekâ sesiyle okunur (sayfadaki «Sesli Dinle»,
 * Reels / video seslendirmesi). Ses motoru anlamı değil biçimi okur: durağı noktadan,
 * nefesi virgülden, tonu cümle yapısından çıkarır. Editör yazarken bunu bilir.
 */
export const ARTICLE_EAR_RULES = `SESLİ OKUNACAK YAZIM (bu haber hem okunacak hem YAPAY ZEKÂ SESİYLE dinlenecek; başlık, ara başlık ve her paragraf yüksek sesle okunur):
- CÜMLE: her cümlede tek bilgi, çoğunlukla 8-20 kelime; 25 kelimeyi aşan cümleyi böl. Yüklem sonda, devrik cümle yok; en önemli bilgi (sayı, isim, sonuç) yüklemin hemen önünde.
- PARAGRAF: 2-4 cümle. Her paragraf kendi başına anlaşılsın; "Bu nedenle", "Söz konusu", "Yukarıda belirtilen" gibi göz ile geri dönmeyi gerektiren bağlarla başlama. Art arda paragrafları aynı kalıpla açma ("Öte yandan", "Ayrıca" tekrarı yok).
- ARA BAŞLIK: dinleyene bölüm değişti diye duyurulur; kısa (2-6 kelime), tek başına anlamlı bir söz öbeği. İki nokta, soru, ünlem, tırnak, rakamla başlama yok. Başlıktan sonraki ilk cümle başlığı tekrar etmesin, ama başlığa yaslanıp yarım da kalmasın.
- NOKTALAMA: nokta ve virgül yeterli. Noktalı virgül, parantez, eğik çizgi, tire ile ara söz, üç nokta, ünlem ve BÜYÜK HARFLE vurgu kullanma; ses bunları ya harf harf okur ya yanlış yerde durur. Ara bilgiyi ayrı cümle yap.
- ALINTI: doğrudan alıntıdan ÖNCE kimin konuştuğunu söyle ("Vali Yılmaz şunları söyledi."), sonra tırnak; dinleyen alıntının nerede başlayıp bittiğini duyamaz.
- KISALTMA: yerleşik kurum adları (CHP, AFAD, TBMM, TEDAŞ) yazıldığı gibi kalır, okunuşu sistem düzeltir; az bilinen kısaltmayı ilk geçtiği yerde açık adıyla yaz. "vb.", "vs.", "Dr.", "Prof.", "Mah.", "Cad." gibi kısaltmaları açık yaz. Okunuşu kendin harflerle yazma ("Ce He Pe" YASAK).
- SAYI: rakamla yaz, okunuşa sistem çevirir; bir cümlede en fazla iki-üç sayı. Tablo, madde işareti ve liste kullanma; sırayı cümleyle kur.
- KELİME: kulağa tanıdık, net kelime; uzun tamlama zinciri, "-mekte olduğu", "-dığı belirtilen" yığını, eş sesli belirsiz sözcük yok.`

/** Editörün kayıtlı profili (ton, biyografi, uzmanlık) — isteme giden kısa blok. */
export function editorProfileBlock(e: CharacterEditor): string {
  const lines: string[] = []
  const tone = toneLine(e.tone)
  if (tone) lines.push(`Ton: ${tone}`)
  const bio = (e.shortBio || e.bio || '').replace(/\s+/g, ' ').trim().slice(0, 320)
  if (bio) lines.push(`Kim: ${bio}`)
  const spec = [e.primarySpecialization, ...(e.specializations ?? [])]
    .map((s) => (s ?? '').trim())
    .filter(Boolean)
  const uniq = [...new Set(spec)].slice(0, 6)
  if (uniq.length) lines.push(`Uzmanlık: ${uniq.join(', ')} — bu alanlarda okura bir adım ileriyi göster (yalnız kaynaktaki olgularla).`)
  if (isLayerEditor(e)) {
    const a = archetypeFor(e.slug)
    lines.push(`Karakter: ${a.character}`, `Sunuş: ${a.presentation}`, `Her haberde sorduğun soru: ${a.lens}`)
  }
  return lines.length ? `EDİTÖR PROFİLİ — ${e.name}${e.title ? ` (${e.title})` : ''}:\n${lines.map((l) => `- ${l}`).join('\n')}` : ''
}

/** Stage 1 ortak kurallarından SONRA gelen hatırlatma: kurallar doğruluk sınırıdır, üslup değil. */
export const VOICE_PRECEDENCE_NOTE =
  'ÜSLUP ÖNCELİĞİ: Yukarıdaki mutlak kurallar yalnız DOĞRULUK ve güvenlik sınırıdır; üslubu, cümle ritmini, sıralamayı ve değerlendirme bölümünü SES KARTI ve EDİTÖR PROFİLİ belirler. Her editör aynı şablonda yazarsa görev başarısızdır.'

