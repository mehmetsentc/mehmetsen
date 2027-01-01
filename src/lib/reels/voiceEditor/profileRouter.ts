/**
 * VOICE DIRECTOR — haberi 50 anlatım profilinden birine yönlendirir (26 Ara 2026 master talimatı, bölüm 11).
 * Öncelik: hassasiyet → olay statüsü → içerik türü → ana kategori → alt kategori. En hassas sınır her zaman kazanır.
 * Site kategorileri değişmez; her birinin karşılığı CATEGORY_PROFILE'da açıkça yazılıdır. Saf modül, AI çağrısı yok.
 */
import { classifySensitivity } from '@/lib/social/sensitiveNews'
import { detectStatus, type StatusGroup, type StatusHit } from './eventStatus'
import type { VoiceCategoryId } from './options'
import { VOICE_PROFILES, type VoiceProfileId } from './profiles'

/** Bölge öneki (yerel-, kibris-) atılmış kategori kimliği → varsayılan profil. Olay türü metinden bulunursa o geçerlidir. */
export const CATEGORY_PROFILE: Record<string, VoiceProfileId> = {
  trend: 'GENERAL_NEWS_NEUTRAL', gundem: 'GENERAL_NEWS_NEUTRAL', 'yerel-haber': 'GENERAL_NEWS_NEUTRAL', 'kibris-haberleri': 'GENERAL_NEWS_NEUTRAL', tekrarlayan: 'GENERAL_NEWS_NEUTRAL',
  'son-dakika': 'BREAKING', asayis: 'POLICE_OPERATION', 'trafik-kazasi': 'TRAFFIC_MINOR', yangin: 'FIRE_ONGOING', deprem: 'DISASTER', sel: 'DISASTER',
  siyaset: 'NATIONAL_POLITICS', dunya: 'DIPLOMACY', duyuru: 'OUTAGE',
  ekonomi: 'HOUSEHOLD_ECONOMY', enerji: 'HOUSEHOLD_ECONOMY', borsa: 'FINANCE', kripto: 'FINANCE', 'finans-piyasa': 'FINANCE', finans: 'FINANCE', 'emlak-konut': 'HOUSING', emlak: 'HOUSING', 'is-kariyer': 'EMPLOYMENT', kariyer: 'EMPLOYMENT',
  teknoloji: 'TECHNOLOGY', 'oyun-espor': 'TECHNOLOGY', otomobil: 'TECHNOLOGY', bilim: 'AI_SCIENCE', bilgi: 'LIFESTYLE', saglik: 'HEALTH', egitim: 'EDUCATION',
  'cevre-iklim': 'ENVIRONMENT', meteoroloji: 'WEATHER', tarim: 'AGRICULTURE', hayvancilik: 'AGRICULTURE', 'din-inanc': 'FAITH',
  magazin: 'MAGAZINE', influencer: 'MAGAZINE', 'sanatci-haberleri': 'MAGAZINE',
  spor: 'OTHER_SPORTS', futbol: 'FOOTBALL_RESULT', 'dunya-kupasi-2026': 'FOOTBALL_RESULT', basketbol: 'OTHER_SPORTS', voleybol: 'OTHER_SPORTS', hentbol: 'OTHER_SPORTS', atletizm: 'OTHER_SPORTS', gures: 'OTHER_SPORTS', tenis: 'OTHER_SPORTS', karate: 'OTHER_SPORTS', yuzme: 'OTHER_SPORTS', 'motor-sporlari': 'OTHER_SPORTS',
  muzik: 'CULTURE', konser: 'CULTURE', kultur: 'CULTURE', sinema: 'CULTURE', 'dizi-tv': 'CULTURE', tiyatro: 'CULTURE', festival: 'CULTURE', etkinlik: 'CULTURE', etkinlikler: 'CULTURE',
  yasam: 'LIFESTYLE', astroloji: 'ASTROLOGY', moda: 'LIFESTYLE', 'anne-cocuk': 'CHILD_FAMILY', dekorasyon: 'LIFESTYLE', iliskiler: 'LIFESTYLE', gastronomi: 'LIFESTYLE', turizm: 'TOURISM', gezi: 'TOURISM', tarih: 'HISTORY',
}

/** Editörün elle seçtiği üslup kategorisi → site kategorisi karşılığı */
const VOICE_CATEGORY_BASE: Record<VoiceCategoryId, string> = {
  asayis: 'asayis', trafik: 'trafik-kazasi', yangin: 'yangin', magazin: 'magazin', spor: 'spor', futbol: 'futbol', siyaset: 'siyaset', ekonomi: 'ekonomi', gundem: 'gundem', turizm: 'turizm', gezi: 'gezi', yerel: 'yerel-haber', insan: 'yasam', saglik: 'saglik', teknoloji: 'teknoloji', kultur: 'kultur', tarih: 'tarih', sondakika: 'son-dakika', afet: 'deprem', hava: 'meteoroloji',
  vefat: 'gundem', duyuru: 'duyuru', egitim: 'egitim', tarim: 'tarim', dunya: 'dunya', bilim: 'bilim', cevre: 'cevre-iklim', din: 'din-inanc', gastronomi: 'gastronomi', otomobil: 'otomobil', oyun: 'oyun-espor', yasam: 'yasam', astroloji: 'astroloji',
}

/** «yerel-asayis» → «asayis»; bölgenin kendisi (yerel-haber) olduğu gibi kalır. */
export function baseCategory(categoryId: string): string {
  const id = categoryId.trim().toLowerCase()
  if (id in CATEGORY_PROFILE) return id
  return id.replace(/^(?:yerel|kibris)-/, '')
}

const r = (src: string) => new RegExp(`(?<!\\p{L})(?:${src})`, 'u')
const RE = {
  suicide: r('intihar|yaşamına son ver|hayatına son ver|canına kıy|kendine zarar ver'),
  wellbeing: r('psikolojik (?:destek|danışma)|ruh sağlığı'),
  death: r('öldü|ölü(?!\\p{L})|ölen|ölüm(?! kalım| grubu)|hayatını kaybe[dt]|yaşamını (?:yitir|kaybe)|vefat|can (?:kaybı|verdi)|ceset|cansız beden|öldürül|toprağa verildi|son yolculuğu'),
  noDeath: r('(?:can kaybı|ölen|ölü|hayatını kaybeden)[^.!?]{0,25}(?:yok|olmadı|yaşanmadı|bulunmuyor)'),
  homicide: r('cinayet|öldürül|katled|silahlı saldırı|bıçak|tabanca|şüpheli ölüm|cansız|ölü bulun|hareketsiz|soruşturma|kavga|tartışma'),
  /** Kaza sonucu ölüm: asayiş kategorisinde olsa da cinayet diliyle okunmaz */
  accident: r('kuyu|boğul|zehirlen|elektrik akım|akıma kapıl|kalp krizi|iş kazası|göçük|yıldırım|uçurum|düşerek|düşen|düştü'),
  violence: r('cinayet|öldürül|katled|saldırı|bıçak|silah|tabanca|şüpheli|gözaltı|tutukla|kavga|tartışma|darp'),
  collapse: r('çöken|çöktü|enkaz'),
  arrest: r('gözaltı|tutukla|şüpheli'),
  court: r('mahkeme|duruşma|dava(?:sı\\p{L}*|da|nın)?(?!\\p{L})|hapis cezası|iddianame|beraat|mahk[uû]m|savcılık mütalaa|yargılan'),
  missing: r('kayıp (?:kişi|kadın|adam|çocuk|genç|yaşlı|kız)|haber alınamayan|kaybolan (?!yıl|para)|kayıp[^.!?]*(?:ara(?:nıyor|ma)|bulundu)|arama kurtarma'),
  cyber: r('siber|oltalama|kimlik avı|sahte (?:mesaj|site|hesap|sms|link|bağlantı|e-posta)|veri sızıntı|hack'),
  recall: r('geri çağ[ıi]?r|toplatıl|taklit (?:ve|veya) tağşiş|tağşiş|gıda zehirlen'),
  factcheck: r('dezenformasyon|iddia(?:sı|ları)? (?:doğru değil|asılsız|gerçeği yansıtm)|yalanlandı mı|iddiasını desteklemiyor|eski (?:bir )?(?:fotoğraf|görüntü|video)\\p{L}*[^.!?]*iddia|doğrulama:|teyit:'),
  conflict: r('savaş(?!tı|ç)|bombardıman|füze|ateşkes|insani (?:yardım|kriz)|hava saldırı|işgal|çatışmalar|yardım kuruluşu[^.!?]*bölgede'),
  disaster: r('deprem|sel (?:felaket|bask|sular)|su baskını|heyelan|çığ (?:düş|altında|faci)|tsunami|afet'),
  weather: r('meteoroloji|hava durumu|kar (?:yağış|geliyor|uyarı|bekleniyor)|sağanak|fırtına|sıcaklık|kuvvetli yağış|yağış uyarı|sarı kod|turuncu kod'),
  fire: r('yangın'),
  traffic: r('trafik kaza|zincirleme kaza|kaza yaptı|(?:otomobil|araç|araca|aracın|pikap|pikab|çekici|kamyon|tır|motosiklet|minibüs|otobüs|traktör|sürücü)\\p{L}*[^.!?]*(?:kaza|çarp|devril|takla)'),
  injured: r('yaralı|yaraland|yaralanan(?! olmadı| yok)|ağır yaralı'),
  police: r('operasyon|gözaltı|tutukla|yakaland|şüpheli|hırsız|uyuşturucu|dolandır|gasp|kaçakç|ele geçiril|el kon|bıçakla|silahla|kavga'),
  outage: r('(?:su|elektrik|doğal ?gaz|internet)[^.!?]{0,20}kesinti|kesinti|yol(?:u|a)? (?:kapa|trafiğe kapa)|trafiğe kapa|sefer(?:ler|leri)? (?:iptal|düzenle|durdur|değiş)'),
  municipal: r('belediye|büyükşehir|muhtarlık'),
  council: r('belediye meclis|il genel meclis|meclis(?:i|e|te)? (?:üye|toplantı)|belediye başkan aday'),
  statement: r('eleştir|tepki göster|yanıt verdi|cevap verdi|sözleri|savundu|suçladı|açıklamasına tepki|dedi(?!\\p{L})'),
  transfer: r('transfer|bonservis|imza(?:yı|ladı| attı)|kadrosuna kat|sözleşme(?:si|sini)? (?:uzat|imzala)|renklerine bağla'),
  preview: r('karşılaşacak|karşı karşıya gelecek|maç(?:ı|ına)? (?:yapacak|çıkacak|oynayacak)|konuk edecek|ağırlayacak|maç(?:ı|ın)? (?:ne zaman|saat kaçta|hangi kanalda)|oynanacak|fikstür|kura çek|deplasmana gid|muhtemel 11|hazırlıklarını'),
  household: r('zam|maaş|asgari ücret|emekli|kira|market|akaryakıt|benzin|motorin|fatura|ücret(?:i|ler|leri|siz)?(?!\\p{L})|vergi|enflasyon|fiyat'),
  finance: r('borsa|bist|hisse|dolar|euro|altın(?! madalya)|kripto|bitcoin|faiz|merkez bankası|endeks|parite'),
  business: r('şirket|fabrika|yatırım|tesis|holding|ihracat|üretici firma|satın al(?:dı|ma)|halka arz'),
  employment: r('personel alım|iş ilan|işçi alım|memur alım|istihdam|iş başvuru|başvuru(?:lar|su|ları)? (?:başla|açıl)|işten çıkar|grev'),
  housing: r('imar|konut|toki|kentsel dönüşüm|gayrimenkul|tapu|kira artış'),
  ai: r('yapay zek[aâ]|araştırma ekib|bilim insan|makale|araştırmacı'),
  animal: r('kedi|köpek|yavru|sahipsiz hayvan|yaban hayat|veteriner|barınak|leylek|kuş(?!ad|ak|at|ku)|ayı(?!\\p{L})|kaplumbağa'),
  rescue: r('kurtar|mahsur|tedavi|sahiplen|bulundu|doğa(?:ya|l yaşam)'),
  human: r('dayanışma|gönüllü|yıl(?:lar)? sonra (?:kavuş|buluş)|hayata tutun|hik[aâ]yesi|yalnızlık|bağış'),
  child: r('çocuk|bebek|minik(?!\\p{L})|okul öncesi|öğrenciye|(?<!\\d)(?:[1-9]|1[0-7]) yaşındaki'),
  health: r('hastalık|salgın|virüs|aşı|kanser|tedavi|ilaç|grip|ameliyat|sağlık bakan|enfeksiyon|teşhis'),
  viral: r('viral|sosyal medyada gündem|görenler|ilginç (?:an|görüntü|olay)|sıra dışı|şaşırt'),
  analysis: r('analiz|köşe yazı|yorum:|neden\\?|nasıl oldu\\?|araştırma dosya'),
  faith: r('ramazan|kurban bayram|bayram namaz|bayramlaşma|kandil|cuma hutbe|diyanet|iftar|sahur'),
  politicalClaim: r('iddia|suçla|öne sür|eleştir|istifa|yolsuzluk'),
}
const SPORT_BASE = new Set(['spor', 'futbol', 'dunya-kupasi-2026', 'basketbol', 'voleybol', 'hentbol', 'atletizm', 'gures', 'tenis', 'karate', 'yuzme', 'motor-sporlari'])
/** Olay türünün (yangın, kaza, operasyon…) metinden arandığı kategoriler; ötekilerde aynı sözcükler çoğu kez mecazdır */
const EVENT_BASE = new Set(['trend', 'gundem', 'yerel-haber', 'kibris-haberleri', 'tekrarlayan', 'son-dakika', 'asayis', 'trafik-kazasi', 'yangin', 'deprem', 'sel', 'dunya', 'duyuru', 'yasam', 'cevre-iklim', 'meteoroloji', 'saglik'])
/** Başlığı ölümü söylemiyorsa konusu kendi kategorisidir */
const EVENT_ELSEWHERE = new Set(['asayis', 'son-dakika', 'siyaset', 'ekonomi', 'dunya'])
/** Kategorisi konuyu söylemeyen haberler: konu metinden aranır */
const OPEN_BASE = new Set(['trend', 'gundem', 'yerel-haber', 'kibris-haberleri', 'tekrarlayan', 'son-dakika'])

export type VoiceRisk = 'LOW' | 'MEDIUM' | 'HIGH'
export type VoiceRoute = {
  profile: VoiceProfileId
  /** Editörün seçtiği profil mi */
  manual: boolean
  /** Hiçbir profile uymadı; nötr profil kullanılıyor */
  fallback: boolean
  status: StatusHit | null
  risk: VoiceRisk
  /** Editör incelemesi gerektiren konular (boşsa gerekmez) */
  review: string[]
  /** Hassas haberde profilin yoğunluğu ve hızı düşürülür */
  intensity: 1 | 2 | 3 | 4
  wpm: readonly [number, number]
  /** Ölüm, çocuk mağdur, intihar, çatışma: ünlem, soru ve yükselen giriş yok */
  grave: boolean
}
export type RouteInput = { categoryId: string; title: string; summary?: string; body?: string | null; breaking?: boolean; profile?: VoiceProfileId | 'auto'; voiceCategory?: VoiceCategoryId | 'auto' }

export function routeVoiceProfile(i: RouteInput): VoiceRoute {
  const base = i.voiceCategory && i.voiceCategory !== 'auto' ? VOICE_CATEGORY_BASE[i.voiceCategory] : baseCategory(i.categoryId || '')
  const local = /^yerel(?:-|$)/.test(i.categoryId || '')
  const text = `${i.title}. ${i.summary ?? ''}`.toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ')
  const is = (k: keyof typeof RE) => RE[k].test(text)
  const sport = SPORT_BASE.has(base)
  const event = EVENT_BASE.has(base) || !(base in CATEGORY_PROFILE)
  const open = OPEN_BASE.has(base) || !(base in CATEGORY_PROFILE)
  const sens = classifySensitivity({ title: i.title, summary: i.summary })
  const suicide = is('suicide') || sens.reasons.includes('intihar')
  const death = is('death') && !is('noDeath') && base !== 'astroloji' && base !== 'tarih'
  const conflict = (event || base === 'siyaset') && is('conflict')
  const headline = i.title.toLocaleLowerCase('tr-TR')
  // «sel uyarısı» hava haberidir, afet değildir: hava haberinde afet sözcüğü başlıkta aranır
  const disaster = event && ((is('disaster') && (!is('weather') || (RE.disaster.test(headline) && !/uyar/u.test(headline)))) || base === 'deprem' || base === 'sel')
  const fire = (event || base === 'yangin') && (is('fire') || base === 'yangin')
  const traffic = event && (is('traffic') || base === 'trafik-kazasi')
  const court = !sport && is('court')

  const status = detectStatus(`${i.title}. ${i.summary ?? ''} ${(i.body ?? '').slice(0, 3000)}`, fire ? 'yangin' : sport ? 'transfer' : base === 'siyaset' ? 'duzenleme' : undefined)
  const fireProfile = (): VoiceProfileId => (status?.group === 'yangin' && status.rank >= 2 ? 'FIRE_CONTROLLED' : 'FIRE_ONGOING')

  const pick = (): VoiceProfileId | null => {
    // 1) hassasiyet
    if (suicide) return 'SUICIDE_PREVENTION'
    if (death) {
      if (court) return 'COURT'
      if (conflict) return 'CONFLICT'
      if (disaster) return 'DISASTER'
      if (traffic) return 'TRAFFIC_SEVERE'
      if (fire) return fireProfile()
      if (!sport && RE.collapse.test(headline)) return 'DISASTER'
      if (is('accident') && !is('violence')) return 'OBITUARY'
      // Ölüm yalnız özette geçiyorsa (miras, eski olay) haberin konusu o değildir; hassasiyet sınırı yine geçerli kalır
      if (RE.death.test(headline) || !(headline && EVENT_ELSEWHERE.has(base))) {
        if (!sport && is('homicide')) return 'HOMICIDE'
        if (base === 'saglik') return 'HEALTH'
        return base === 'asayis' ? 'HOMICIDE' : 'OBITUARY'
      }
      if (!sport && RE.homicide.test(headline.replace(/soruşturma\p{L}*/gu, ''))) return 'HOMICIDE'
    }
    if (i.voiceCategory === 'vefat') return 'OBITUARY'
    if (i.voiceCategory === 'insan') return 'HUMAN_STORY'
    // 2) olay ve statüsü
    if (event && is('missing') && !is('arrest')) return 'MISSING_PERSON'
    if (court) return 'COURT'
    if (!sport && is('recall')) return 'FOOD_RECALL'
    if (!sport && is('cyber')) return 'CYBER_SECURITY'
    if (!sport && is('factcheck')) return 'FACT_CHECK'
    // Diplomasi haberi çatışmayı yalnız özette anıyorsa çatışma haberi değildir
    if (conflict && (base !== 'dunya' || RE.conflict.test(headline))) return 'CONFLICT'
    if (disaster) return 'DISASTER'
    if (fire) return fireProfile()
    if (traffic) return is('injured') ? 'TRAFFIC_SEVERE' : 'TRAFFIC_MINOR'
    if ((base === 'asayis' || open) && is('police')) return 'POLICE_OPERATION'
    if ((open || base === 'saglik' || base === 'yasam') && is('wellbeing')) return 'SUICIDE_PREVENTION'
    // 3-5) içerik türü, ana ve alt kategori
    if (sport) {
      if (is('transfer')) return 'FOOTBALL_TRANSFER'
      // maç sonucu haberi sonraki maçı da yazar: maç öncesi başlıktan anlaşılır
      if (RE.preview.test(headline)) return 'MATCH_PREVIEW'
      return CATEGORY_PROFILE[base]!
    }
    if (base === 'siyaset') return is('statement') ? 'POLITICAL_STATEMENT' : local || is('council') ? 'LOCAL_POLITICS' : 'NATIONAL_POLITICS'
    if (base === 'ekonomi') return is('housing') ? 'HOUSING' : is('employment') ? 'EMPLOYMENT' : is('household') ? 'HOUSEHOLD_ECONOMY' : is('finance') ? 'FINANCE' : is('business') ? 'BUSINESS' : 'HOUSEHOLD_ECONOMY'
    if (base === 'teknoloji') return is('ai') ? 'AI_SCIENCE' : 'TECHNOLOGY'
    if (base === 'yasam') return is('animal') ? 'ANIMAL' : is('human') ? 'HUMAN_STORY' : is('viral') ? 'VIRAL' : is('child') ? 'CHILD_FAMILY' : 'LIFESTYLE'
    if (base === 'cevre-iklim') return is('animal') && is('rescue') ? 'ANIMAL' : 'ENVIRONMENT'
    if (base === 'son-dakika' || (i.breaking && open)) return 'BREAKING'
    if (open) {
      const order: Array<[keyof typeof RE, VoiceProfileId]> = [
        ['weather', 'WEATHER'], ['outage', 'OUTAGE'], ['council', 'LOCAL_POLITICS'], ['employment', 'EMPLOYMENT'], ['housing', 'HOUSING'], ['faith', 'FAITH'], ['analysis', 'ANALYSIS'], ['health', 'HEALTH'],
        ['human', 'HUMAN_STORY'], ['child', 'CHILD_FAMILY'], ['municipal', 'MUNICIPAL'], ['finance', 'FINANCE'], ['household', 'HOUSEHOLD_ECONOMY'], ['viral', 'VIRAL'],
      ]
      if (is('animal') && is('rescue')) return 'ANIMAL'
      return order.find(([k]) => is(k))?.[1] ?? null
    }
    return CATEGORY_PROFILE[base] ?? null
  }

  const auto = pick()
  const manual = !!i.profile && i.profile !== 'auto'
  const profile = manual ? (i.profile as VoiceProfileId) : auto ?? 'GENERAL_NEWS_NEUTRAL'
  const p = VOICE_PROFILES[profile]

  const childHarm = sens.reasons.includes('çocuk mağdur')
  const review = [
    ...(suicide ? ['intihar'] : []),
    ...(death ? ['vefat'] : []),
    ...(!sport && (court || ['COURT', 'HOMICIDE', 'POLICE_OPERATION'].includes(profile) || status?.group === 'adli') ? ['adli isnat'] : []),
    ...(!sport && (is('child') || profile === 'CHILD_FAMILY') ? ['çocuk'] : []),
    ...(profile === 'HEALTH' || (!sport && event && is('health')) ? ['sağlık'] : []),
    ...((base === 'siyaset' || profile === 'POLITICAL_STATEMENT') && is('politicalClaim') ? ['siyasi iddia'] : []),
    ...(conflict || profile === 'CONFLICT' ? ['çatışma'] : []),
    ...(disaster || profile === 'DISASTER' ? ['afet'] : []),
  ]
  // Can kaybı olmayan yaralanmalı kaza ağır haber sayılmaz: ünlem kullanılabilir (kullanıcının 1 Oca 2027 talimatı)
  const injuredOnly = !manual && profile === 'TRAFFIC_SEVERE' && !death
  const grave = suicide || death || childHarm || conflict || sens.level >= 3 || (p.intensity === 1 && !injuredOnly)
  const cap = suicide || death || childHarm || sens.level >= 3
  // En hassas sınır kazanır: profil elle seçilse de ölüm haberinde yoğunluk 1'i, hız ağır haber sınırını aşmaz
  const slow: readonly [number, number] = [Math.min(p.wpm[0], 125), Math.min(p.wpm[1], 148)]
  return { profile, manual, fallback: !manual && auto === null, status, risk: cap ? 'HIGH' : review.length ? 'MEDIUM' : 'LOW', review, intensity: cap ? 1 : p.intensity, wpm: cap ? slow : p.wpm, grave }
}

export const STATUS_GROUP_LABEL: Record<StatusGroup, string> = { yangin: 'Yangın', transfer: 'Transfer', adli: 'Adli süreç', duzenleme: 'Düzenleme' }
