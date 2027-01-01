/**
 * AKAN OLAY ANLATIMI (26 Ara 2026, kullanıcının yazdığı Mardin metni): güncel asayiş ve kaza haberinde ölçü o metindir.
 * Önceki kurallar (en çok 70 karakterlik kanca, cümlede tek bilgi, özne hep başta, olayın kendisi «-mişti») birbirine
 * bağlanmayan kısa cümleler ve tekrar üretiyor, aynı metin yapay zekâdan gelse bile girişini siliyordu. Eski olayın dava /
 * karar haberi ve öbür kategoriler kendi kurallarıyla kalır. Saf modül; yapay zekâ çağrısı yok.
 */
import { SAME_DAY, developmentOf } from '@/lib/ai/editorial/development'
import { DEATH_LANGUAGE_RULE } from '@/lib/social/sensitiveNews'
import { oldStory } from '@/lib/text/freshTense'
import { actorMissing, echoedPhrase, hollowEvent, listedNotTold, readsList, vagueTime } from '@/lib/text/wordOrder'
import { CLAIM_RULE } from './claimForm'
import type { DirectorInput } from './director'
import { contentStems, leadPresentsNews, nums, placeNames, scriptFlaws, sentencesOf } from './director'
import { LEAD_TASTE_RULE } from './leadTaste'
import { SPOKEN_SCRIPT_RULES } from './spokenScriptRules'
import { VOICE_OPTIONS_DEFAULT, detectVoiceCategory, type VoiceCategoryId } from './voiceEditor/options'

const low = (s: string) => s.toLocaleLowerCase('tr-TR')
const DAY = 86_400_000
const MONTHS = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık']

/** Önceki haberlerimiz de son on günün: olay hâlâ güncel, eski sayılmaz. Tarihi bilinmeyen geçmiş eski sayılır. */
export function recentHistory(history: string | null | undefined, now = Date.now()): boolean {
  const rows = (history ?? '').split('\n').filter((x) => x.startsWith('- '))
  return rows.length > 0 && rows.every((r) => {
    const m = /^- (\d{1,2}) (\p{L}+) (\d{4})/u.exec(r)
    const month = m ? MONTHS.indexOf(low(m[2]!)) : -1
    return month >= 0 && now - new Date(Number(m![3]), month, Number(m![1])).getTime() <= 10 * DAY
  })
}
export const oldHistory = (history: string | null | undefined): boolean => !!history?.trim() && !recentHistory(history)

type FlowInput = Pick<DirectorInput, 'title' | 'summary' | 'categoryId'> & Partial<Pick<DirectorInput, 'sourceTitle' | 'body' | 'breaking' | 'history' | 'voice' | 'voiceCategory' | 'action'>>
/** Haberin manşeti bir suç, kaza ya da yakalama olayını duyuruyor (tanık sözü, kurtarma öyküsü, yasa haberi değil) */
const INCIDENT = /öldür|hayatını kaybe|saldır|bıçak|vur(?:du|ul|an)|silah|kavga|darb|yarala|tutukla|gözaltı|yakalan|yakaladı|operasyon|ele geçir|kaza|çarp(?!ıc)|devril|takla|dolandır|hırsız|soygun|gasp|cinaye|kaçakçı|uyuşturucu|yangın|alev|kundak|yandı|tutuş|yıldırım (?:düş|isabet|çarp)|yıldırım [^.]{1,40}düş|çöktü|göçük|zehirlen|patla(?:dı|ma)/u
/** Soruşturma dosyasında kişilerin durumu: tahliye, ev hapsi, tutuklama, gözaltı (binanın ya da köyün tahliyesi değil) */
const CASE_STEP = /ev hapsi|adli kontrol|konutu terk|tahliye|serbest bırak|tutuklan|gözaltı/u
const CASE_FILE = /soruşturma(?:sı|sında|da|nın)?(?!\p{L})|savcılı|cezaevi/u
const DOSSIER: ReadonlySet<string> = new Set(['gundem', 'siyaset', 'ekonomi', 'sondakika', 'yerel'])
/** incident: suç ve kaza olayı; dossier: çok kişili soruşturma haberi; null: kategori kendi kurallarıyla yazılır */
export type FlowKind = 'incident' | 'dossier' | 'general' | 'pocket' | 'disaster' | 'speech' | 'project' | 'sweep' | 'world' | 'followup' | 'sport' | 'show' | 'travel' | 'medical' | 'human'
/** İnsan hikâyesi: işini özveriyle yapan ya da iyilik eden kişi */
const HUMAN_CATEGORY = new Set<VoiceCategoryId>(['insan', 'yasam', 'saglik', 'egitim', 'yerel', 'gundem', 'kultur', 'tarim'])
const HUMAN_WHO = /(?<!\p{L})(?:hemşire|ebe|doktor|öğretmen|muhtar|gönüllü|çoban|usta|itfaiyeci|kurye|esnaf|emekli|çiftçi|öğrenci|anne|baba|dede|nine)\p{L}*/u
const HUMAN_DOES = /[ıiuü]yor(?:lar)?(?!\p{L})|fedak[aâ]r|özveri|iyilik|umut ol|yardımına koş/u
/** Başarılı ameliyat, nakil ve tedavi haberi */
const MEDICAL_CATEGORY = new Set<VoiceCategoryId>(['saglik', 'bilim', 'teknoloji', 'dunya', 'insan', 'yerel', 'gundem'])
const MEDICAL = /ameliyat|(?:organ|böbrek|karaciğer|kalp|yüz|kol|ilik) nakl?i|protez|(?:çene|kalp|kol|bacak|kulak) takıl|sağlığına kavuş/u
const MALPRACTICE = /ihmal|şikayet|dava|soruştur|hatalı|öl(?:dü|en|üm)|yaşamını|kaza|yaralan|saldır|bıçak|vurul/u
/** Tatil ve gezi haberi: liste, rota, ziyaretçi */
const TRAVEL_CATEGORY = new Set<VoiceCategoryId>(['turizm', 'gezi', 'gastronomi', 'kultur', 'ekonomi', 'yerel', 'gundem'])
const TRAVEL = /destinasyon|tatil (?:yer|merkez|liste|rota|bölge)|(?<!\p{L})rota(?:sı|ları|lar)?(?!\p{L})|gezilecek|görülmesi gereken|turist (?:akın|rekor|sayı)|en (?:popüler|güzel|çok ziyaret)/u
/** Birçok ilde ya da ülke genelinde operasyon */
const SWEEP_AREA = /(?<!\p{L})\d+ il(?:de|deki|e)?(?!\p{L})|ülke genelinde|yurt genelinde/u
const SWEEP_ACT = /operasyon|darbe|ele geçir|şüpheli|gözaltı|yakalan|baskın/u
/** Bir yatırımın önünü açan ya da kesen karar: dondurma, iptal, durdurma, ruhsat, onay */
const PROJECT = /proje|yatırım|otel|tesis|santral|(?<!\p{L})(?:hes|res|ges|avm)(?!\p{L})|maden|baraj|imar plan|havalimanı|liman/u
const PROJECT_STEP = /dondur|durdur|iptal|askıya|ruhsat|çed(?!\p{L})|onaylan|onay çık|reddedil|mühürlen|yeniden başla|tahsis/u
/** Bir siyasetçinin ya da yetkilinin konuşması: başlık sözü aktarıyor, metin konuşmanın yapıldığını söylüyor */
const SPEECH_CATEGORY: ReadonlySet<string> = new Set(['siyaset', 'gundem', 'yerel', 'ekonomi', 'sondakika'])
const SAID = /(?:söyledi|belirtti|açıkladı|duyurdu|vurguladı|kaydetti|dile getirdi|ifade etti|bildirdi|aktardı)(?=[.!?]|$)/u
/** «Kılıçdaroğlu, Tugay'ın beraat kararını sorguladı»: karar haberi değil, siyasetçinin sözüdür */
const CRITIC = /sorguladı|eleştirdi|(?<!\p{L})tepki(?:si)?(?!\p{L})|yüklendi/u
const SPEECH_HEAD = /(?<!\p{L})tepki(?:si)?(?!\p{L})|sorgula|tepki göster|sert (?:çık|söz)|yüklen(?:di|en)|['’](?:e|a|ye|ya) göre|hitap et|söyledi|açıkladı|duyurdu|konuştu|seslendi|vurguladı|eleştirdi|çağrı(?:sı)? yap|müjde|mesaj|^[^:]{2,40}:\s/u
const SPEECH_TEXT = /konuşma(?:sı|yap|da|nda|lar)|konuşan|konuştu|hitap (?:et|ed)|seslen(?:di|en)|toplantısında|mitingi|töreninde|programında/u
const SPEAKER = /(?<!\p{L})(?:cumhurbaşkanı|bakan(?:ı|lar)?|başkan(?:ı)?|milletvekili|vali(?:si)?|kaymakam(?:ı)?|sözcü(?:sü)?)(?!\p{L})/u
/** Can kaybı olmayan afetin bilançosu: hasar, tahliye, barınma. Ölüm varsa ünlemli ve sorulu anlatım kullanılmaz. */
const DISASTER = /deprem|sarsıntı|(?<!\p{L})sel(?:in|de|den|ler\p{L}*)?(?!\p{L})|su baskın|heyelan|(?<!\p{L})çığ(?!\p{L})|hortum|fırtına/u
const AFTERMATH = /hasar|yıkı[kl]|bilanço|konteyner|çadır|zarar|evsiz|depremzede|afetzede/u
const LOSS = /hayatını kaybe|yaşamını yitir|can (?:kaybı|verdi)|öldü|(?<!\p{L})ölü(?!\p{L})|cenaze/u
/** «Can kaybı yaşanmadı», «ölen olmadı»: ölüm yok demektir */
const NO_LOSS = /(?:can kayb\p{L}*|ölen|hayatını kaybeden|ölü)[^.!?]{0,50}(?:yaşanma|olmad|bulunm|yok(?!\p{L}))\p{L}*/gu
const NOT_DISASTER: ReadonlySet<string> = new Set(['spor', 'magazin', 'futbol'])
/** Dinleyenin cebini ilgilendiren zam, ücret ve maaş haberi: izleyiciyle konuşan anlatım */
const POCKET_CATEGORY: ReadonlySet<string> = new Set(['ekonomi', 'gundem', 'yasam', 'yerel'])
const POCKET = /(?<!\p{L})zam(?:m\p{L}*|lar\p{L}*|lan\p{L}*)?(?!\p{L})|(?:ücret|harç|harc|vergi|fiyat|maaş|fatura|kira|tarife)\p{L}*[^.!?]*(?:artış|artıyor|artacak|arttı|yüksel|ne kadar|kaç (?:lira|tl)|yeni yıl)/u
/** Olay haberi olmayan düz haber: ödül, açılış, yatırım, etkinlik, tanıtım, araştırma */
const GENERAL: ReadonlySet<string> = new Set(['turizm', 'gezi', 'gastronomi', 'kultur', 'ekonomi', 'teknoloji', 'otomobil', 'egitim', 'tarim', 'cevre', 'bilim', 'saglik', 'yerel', 'yasam'])
/** Dava / çağrı gibi gelişme haberi, «Bakan: …» diye söze dayanan haber ve eski olayın devamı kendi kurallarıyla kalır */
const general = (i: FlowInput, chosen: string): FlowKind | null =>
  GENERAL.has(chosen) && ![i.sourceTitle, i.title].some((t) => developmentOf(t) || /^[^:]{2,40}:\s/u.test(t ?? '')) && !oldHistory(i.history) && !oldStory(i.title, '')
    ? PROJECT.test(low(i.title)) && PROJECT_STEP.test(low(i.title)) ? 'project' : 'general'
    : null
/**
 * Kullanıcının örnek metin verdiği anlatım: denetimi de bu dosyadadır. Örneği olmayan türlerde (mahkeme ve eski olayın
 * devamı, spor, magazin, öbür kategoriler) yazım talimatı yenidir ama director.ts'teki doğruluk denetimleri çalışmayı sürdürür.
 */
export const isStoryFlow = (i: FlowInput): boolean => sampledKind(i) !== null
/** Bütün kategorilerin yazım anlatımı; yalnız editör eylemi, kısa metin ve özel sunum tarzı kendi istemiyle kalır. */
export function flowKind(i: FlowInput): FlowKind | null {
  const sampled = sampledKind(i)
  if (sampled || !openToFlow(i)) return sampled
  const chosen = chosenOf(i)
  // Burç yorumu haber değildir; kendi talimatıyla yazılır
  if (/astroloji|burc/.test(`${chosen} ${i.categoryId}`)) return null
  if (chosen === 'spor' || chosen === 'futbol') return 'sport'
  if (chosen === 'magazin' || chosen === 'oyun') return 'show'
  return [i.sourceTitle, i.title].map(developmentOf).some((d) => d && d.id !== 'cagri') || oldHistory(i.history) || oldStory(i.title, '') ? 'followup' : 'general'
}
const openToFlow = (i: FlowInput): boolean => {
  const v = i.voice ?? VOICE_OPTIONS_DEFAULT
  return !i.action && v.strongLead && v.limit >= 500 && ['haber', 'reels'].includes(v.style)
}
const chosenOf = (i: FlowInput): VoiceCategoryId => {
  const v = i.voice ?? VOICE_OPTIONS_DEFAULT
  return i.voiceCategory ?? (v.category !== 'auto' ? v.category : detectVoiceCategory(i))
}
function sampledKind(i: FlowInput): FlowKind | null {
  if (!openToFlow(i)) return null
  const chosen = chosenOf(i)
  const fresh = ![i.sourceTitle, i.title].map(developmentOf).some((d) => d && !SAME_DAY.has(d.id)) && !oldHistory(i.history) && !oldStory(i.title, '')
  const head = low(`${i.title} ${i.summary}`)
  if (!NOT_DISASTER.has(chosen) && DISASTER.test(head) && AFTERMATH.test(head) && !LOSS.test(low(`${i.title}. ${i.summary} ${i.body ?? ''}`).replace(NO_LOSS, ' ')) && (!/^[^:]{2,40}:\s/u.test(i.title) || DISASTER.test(low(i.title.split(':')[0]!))) && ![i.sourceTitle, i.title].some((t) => developmentOf(t)) && !oldHistory(i.history) && !oldStory(i.title, '')) return 'disaster'
  if (fresh && !NOT_DISASTER.has(chosen) && chosen !== 'dunya' && SWEEP_AREA.test(head) && SWEEP_ACT.test(low(i.title)) && !LOSS.test(low(i.title))) return 'sweep'
  if (fresh && MEDICAL_CATEGORY.has(chosen) && MEDICAL.test(low(i.title)) && !hasLoss(i) && !MALPRACTICE.test(low(`${i.title} ${i.summary}`)) && !/^[^:]{2,40}:\s/u.test(i.title)) return 'medical'
  if (fresh && HUMAN_CATEGORY.has(chosen) && !hasLoss(i) && !INCIDENT.test(low(i.title)) && !MALPRACTICE.test(low(i.title)) && !/^[^:]{2,40}:\s/u.test(i.title) && HUMAN_WHO.test(low(i.title)) && HUMAN_DOES.test(low(i.title))) return 'human'
  if (fresh && chosen === 'dunya' && !/^[^:]{2,40}:\s/u.test(i.title)) return 'world'
  if (fresh && TRAVEL_CATEGORY.has(chosen) && TRAVEL.test(low(i.title)) && !hasLoss(i) && !/^[^:]{2,40}:\s/u.test(i.title)) return 'travel'
  if (POCKET_CATEGORY.has(chosen) && POCKET.test(low(i.title)) && !/^[^:]{2,40}:\s/u.test(i.title) && ![i.sourceTitle, i.title].some((t) => developmentOf(t)) && !oldHistory(i.history)) return 'pocket'
  if (SPEECH_CATEGORY.has(chosen) && SPEECH_HEAD.test(low(i.title)) && SPEAKER.test(low(`${i.title} ${i.summary}`)) && (CRITIC.test(low(i.title)) || SPEECH_TEXT.test(low(`${i.summary} ${i.body ?? ''}`))) && !LOSS.test(low(i.title)) && (CRITIC.test(low(i.title)) || ![i.sourceTitle, i.title].some((t) => developmentOf(t))) && !oldHistory(i.history)) return 'speech'
  if (DOSSIER.has(chosen)) {
    const text = low(`${i.summary}\n${i.body ?? ''}`)
    const step = [i.sourceTitle, i.title].map(developmentOf).every((d) => !d || SAME_DAY.has(d.id))
    return step && CASE_STEP.test(low(i.title)) && CASE_FILE.test(text) && /tutuk|gözaltı/u.test(text) && !/bina|köy|yangın|sel(?!\p{L})|deprem/u.test(low(i.title)) && !oldStory(i.title, '') ? 'dossier' : general(i, chosen)
  }
  if (GENERAL.has(chosen)) return general(i, chosen)
  if (!['asayis', 'trafik', 'yangin'].includes(chosen)) return null
  if (!INCIDENT.test(low(i.sourceTitle?.trim() || i.title))) return null
  const steps = [i.sourceTitle, i.title].map(developmentOf).filter((d) => d !== null)
  return steps.every((d) => SAME_DAY.has(d.id) || d.id === 'cenaze') && !oldHistory(i.history) && !oldStory(`${i.title}. ${i.sourceTitle ?? ''}. ${i.summary}`, `${i.summary}\n${i.body ?? ''}`) ? 'incident' : null
}

const EXAMPLE =
  "Mardin'de, eşi tarafından önce araçla çarpılan, ardından bıçaklanarak hayattan koparılan Esra Özkan cinayetinde, sıcak bir gelişme yaşandı. Olay, Artuklu ilçesi Yalım Mahallesi'nde meydana geldi. İddiaya göre, 30 yaşındaki Veli Özkan, bir süre önce ailesinin yanına dönen 25 yaşındaki eşi Esra Özkan'ı, Ankara'dan Mardin'e gelerek takip etmeye başladı. Yolda yürüyen eşine ve 19 yaşındaki kardeşine, kiraladığı hafif ticari araçla çarpan saldırgan, ardından araçtan inerek, yaralı haldeki eşini bıçakladı. Esra Özkan olay yerinde hayatını kaybederken, yaralanan kardeşi hastaneye kaldırıldı. Kiralık aracı bırakıp kaçan zanlı ise, kıyafetlerindeki kan lekelerinin fark edilmesi üzerine, Mardin Havalimanı'nda kıskıvrak yakalandı. Emniyetteki işlemlerinin ardından adliyeye sevk edilen şüpheli, eşe karşı kasten öldürme suçundan tutuklanarak cezaevine gönderildi. Talihsiz kadın ise, Artuklu'da kılınan cenaze namazının ardından, gözyaşlarıyla son yolculuğuna uğurlandı."

/** Kullanıcının yazdığı ikinci örnek (Diyarbakır, 26 Ara 2026): kısa cümleli, iki cümlelik giriş */
const EXAMPLE_TWO =
  "Diyarbakır Organize Sanayi Bölgesi'nde, eski çalışan fabrika sahiplerine silahla saldırdı. Olayda 1 kişi hayatını kaybetti, 1 kişi yaralandı. Saldırı, Yenişehir ilçesindeki bir kablo fabrikasında meydana geldi. İddiaya göre eski çalışan Ferhat, fabrikaya gelerek iş yeri sahiplerine tabancayla ateş açtı. Ağır yaralanan Remziye Cengiz, kaldırıldığı hastanede tüm müdahalelere rağmen kurtarılamadı. Yaralanan ağabeyi Veysi ise tedavi altına alındı. Olayın ardından kaçan zanlının, Kayapınar ilçesindeki bir evde saklandığı belirlendi. Polis Özel Harekat ekiplerinin de katıldığı 3,5 saatlik ikna çalışması sonucu teslim olan şüpheli, gözaltına alındı."

/** Kullanıcının dördüncü örneği (oto galeri yangını, 26 Ara 2026) */
const EXAMPLE_FIRE =
  "Antalya'da bir oto galerinin önündeki 4 otomobil, gece yarısı aynı anda alev aldı. Olayda kundaklama şüphesi araştırılıyor. Yangın, saat 03.00 sıralarında Muratpaşa ilçesi Işıklar Caddesi'ndeki bir apartmanın alt katında bulunan oto galerinin önünde çıktı. Apartman sakinlerinin ihbarı üzerine bölgeye sevk edilen itfaiye ekipleri, alevleri söndürdü. Yangında 4 araçtan 3'ü kullanılamaz hale gelirken, üst kattaki avukatlık bürosu ve apartmanın dış cephesi de zarar gördü. Araçların aynı anda tutuşması üzerine kundaklama ihtimali üzerinde duran Kaçakçılık ve Organize Suçlarla Mücadele ekipleri, soruşturma başlattı."

export const FLOW_RULES =
  'AKAN OLAY ANLATIMI (öncelik sırasıyla):\n' +
  '1) GİRİŞ (80-190 karakterlik bir cümle; gerekirse sonucu veren kısa bir ikinci cümle): ili, olayı ve en ağır sonucunu ya da bugünkü gelişmeyi söyler. Ölüm varsa ilk iki cümlede söylenir, "yaralandı" deyip ölümü sonraya bırakma. Dinleyen olayı ilk kez duyuyor: olayı bilinen sayarak açma ("Yangın söndürüldü", "Kaza saat 21.00\'de oldu" YANLIŞ). Giriş "İddiaya göre" ile başlamaz; can kaybı varsa ünlemle bitmez. Olayın nedeniyle ilgili önemli bir şüphe (kundaklama, ihmal) varsa onu sona bırakma, kısa ikinci cümlede söyle: "Olayda kundaklama şüphesi araştırılıyor." "Eşini öldüren zanlı tutuklandı." gibi yeri ve kişisi olmayan başlık cümlesiyle açma. Girişte söylediğini ikinci ve üçüncü cümlede başka sözcüklerle yineleme.\n' +
  '2) SONRA OLAYI BAŞTAN, OLUŞ SIRASIYLA ANLAT: yer; olaydan önce ne vardı; olay anı; sonucu ve yaralılar; kaçış ve yakalanma; adliye ve son durum. Geri dönme, sırayı bozma. Tutuklama ya da gözaltının ayrıntısı kendi sırasında, sonda gelir. YAKALAMA VE OPERASYON haberinde sıra: girişte il, suç, ceza ve yakalanma (cezayı yuvarla: "14 yılın üzerinde"); hangi ekiplerin ne için çalıştığı; yerin nasıl belirlendiği ve cezanın tam süresi; operasyon ve teslim edildiği cezaevi. Haber zaten kısaysa bu adımları atlayıp iki cümleye indirme.\n' +
  '3) CÜMLELERİ BİRBİRİNE BAĞLA: birbirinin devamı olan iki eylemi tek akıcı cümlede söyle ("çarpan saldırgan, ardından araçtan inerek … bıçakladı", "hayatını kaybederken, … hastaneye kaldırıldı", "zanlı ise …", "… üzerine", "… ardından"). Cümleler çoğunlukla 12-26 sözcük; art arda kopuk kısa cümle kurma.\n' +
  '4) ZAMAN EKİ "-dı": bu olay GÜNCELDİR. Olay, kaçış, yakalama, tedavi, cenaze ve tutuklama hep "-dı" ile anlatılır: "yaşandı", "saldırdı", "kaybetti", "yakalandı". "yaşanmıştı, saldırmıştı, kaybetmişti, yakalanmıştı" YANLIŞ. "-mıştı" yalnız olaydan aylar ya da yıllar önceki bir bilgi için, en çok bir kez.\n' +
  '5) KİŞİLERİ KARIŞTIRMA: herkesi ilk geçtiği yerde haberde yazdığı adı, yaşı ve yakınlığıyla tanıt; sonra "saldırgan", "zanlı", "şüpheli", "genç kadın" gibi değişen ama kimi gösterdiği açık sözcüklerle an. Kimin kimin eşi, kardeşi olduğu belli olsun. "30 yaşındaki adam" deyip bırakma; olaydaki yakınlığını söyle.\n' +
  '6) ANLAMLI AYRINTIYI SEÇ: olayı açıklayan ayrıntı girer (neden orada olduğu, nasıl yakalandığı, hangi suçtan tutuklandığı). Haberi anlamaya yaramayan bilgi (cami adı, havalimanının uzun resmî adı, eski evlilik tarihi) girmez; metin böyle bir bilgiyle bitmez. "İhbar üzerine ekipler sevk edildi", "Soruşturma sürüyor", "Aranan şahıslara yönelik çalışmalar sürüyor" gibi her haberde olan cümleleri ve hastanenin uzun resmî adını yazma ("hastaneye kaldırıldı" yeter). "İddiaya göre" metinde en çok bir kez geçer; saldırıyı kimin yaptığını ikinci kez anlatma. İhbarı ve müdahaleyi tek cümlede, sonucuyla söyle ("… ihbarı üzerine gelen itfaiye ekipleri, alevleri söndürdü."). Kurumun uzun resmî adını kısalt ("Kaçakçılık ve Organize Suçlarla Mücadele ekipleri"); yer tarifinde mahalle ya da caddeden biri yeter.\n' +
  '7) KAPANIŞ: haberin son durumu (tutuklama, cenaze, tedavi ya da soruşturma). "henüz açıklanmadı", "bilinmiyor", "belirlenemedi" gibi bilgi vermeyen cümleyle bitirme; haberde yazmayan bir belirsizlik uydurma.\n' +
  '8) HER CÜMLE TEK BAŞINA DOĞRU OLSUN: yer ayrı ve tam bir cümledir ("Olay, Artuklu ilçesinde meydana geldi."); "Olay" ile başlayan cümleyi başka bir öznenin eylemiyle bitirme. Eylemi kimin yaptığı her cümlede belli olsun: "Düzenlenen operasyonda gözaltına alındı." YANLIŞ, "Zanlı, düzenlenen operasyonda gözaltına alındı." DOĞRU. Haberde yazmıyorsa "bugün", "dün" ekleme. Yazınca metni bir kez sesli okur gibi denetle, takılan cümleyi düzelt.\n' +
  '9) TON: ağırbaşlı, duyarlı, sürükleyici haber sunucusu. Can kaybı varsa ünlem ve soru yok; yoksa önemli anlarda ünlem kullanılabilir. "hayattan koparıldı", "kıskıvrak yakalandı", "son yolculuğuna uğurlandı" gibi yerleşik haber sözleri kullanılabilir; haberde olmayan olay, neden, söz ve sayı eklenemez.\n' +
  `ÖRNEK (yalnız akışını, bağlaçlarını ve tonunu al; adlarını, yerlerini ve olaylarını ASLA başka habere taşıma): ${EXAMPLE}\nÖRNEK İKİ (kısa cümleli olay; aynı kural): ${EXAMPLE_TWO}`
/** Kullanıcının düzeltmesi (Şemdinli, 29 Ara 2026): aynı bilgilerle bizim kopuk metnimiz ve olması gereken */
const EXAMPLE_LIGHTNING =
  "Hakkari'nin Şemdinli ilçesine bağlı Güzelkonak köyünde yıldırım isabet eden 3 evde yangın çıktı. Olay, akşam saatlerinde Hamza Demir'e ait eve yıldırım düşmesiyle meydana geldi. Şiddetli sarsıntıyla evlerin camları kırılırken, iki katlı binadaki iki ev ile yanındaki tek katlı evde yangın başladı. Evlerde bulunan 15 kişi büyük panik yaşasa da can kaybı yaşanmadı. Köy sakinlerinin müdahale ettiği yangın sonucu 3 evde maddi hasar meydana geldi."
/** Kullanıcının düzeltmesi (Sancaktepe, 29 Ara 2026); baş harfli ad «sürücü» diye söylenir */
const EXAMPLE_CHASE =
  "İstanbul'un Sancaktepe ilçesinde polisin dur ihtarına uymayarak plakasız motosikletiyle kaçan sürücü, dron takibiyle yakalandı. Olay, Abdurrahmangazi Mahallesi'nde meydana geldi. Ekiplerin ihtarına uymayıp kaçan şüpheli, havadan dron ile Sancaktepe'den Sultanbeyli'ye kadar takip edildi. Motosikletini Hasanpaşa Mahallesi'ndeki evine saklayan sürücü, kıyafetlerini değiştirmeye çalışırken polis ekiplerince yakalandı. Kaçış sırasında ters yöne girdiği ve kırmızı ışık ihlali yaptığı belirlenen sürücüye, 8 ayrı ihlalden toplam 477 bin lira ceza kesildi. Aday sürücü belgesi kalıcı olarak iptal edilen ve motosikleti trafikten men edilen şüpheli hakkında adli işlem başlatıldı."
const CHASE_EXAMPLE = `\nÖRNEK ÜÇ (kaçış, yakalanma, ceza; aynı kural): ${EXAMPLE_CHASE}`
/** Kullanıcının düzeltmesi (Siverek, 29 Ara 2026): yaralılar liste gibi okunmaz */
const EXAMPLE_FIGHT =
  "Şanlıurfa'nın Siverek ilçesinde komşu aileler arasında çıkan taşlı sopalı kavgada, olaya müdahale eden 1 polis memuru dahil 5 kişi yaralandı. Olay, Haliliye Mahallesi'nde meydana geldi. Aralarında daha önceden husumet bulunan iki komşu aile arasındaki tartışma kısa sürede taşlı ve sopalı kavgaya dönüştü. Çıkan arbedede polis memuru İbrahim Halil Akşin ile 47 yaşındaki Gazal Kuran, 24 yaşındaki Ümit Kuran, 34 yaşındaki Mehmet Turan ve 30 yaşındaki Ayten Turan yaralandı. Ambulanslarla Siverek Devlet Hastanesi'ne kaldırılan yaralılar tedavi altına alınırken, polis kavgaya karışan 2 kişiyi gözaltına aldı."
const FIGHT_EXAMPLE = `\nÖRNEK ÜÇ (kavga, birden çok yaralı; aynı kural): ${EXAMPLE_FIGHT}`
const FIRE_EXAMPLE = `\nÖRNEK ÜÇ (yangın; aynı kural): ${EXAMPLE_FIRE}\nÖRNEK DÖRT (can kaybı olmayan kısa olay: neden, sonuç ve hasar birer kez, birbirine bağlı): ${EXAMPLE_LIGHTNING}\nKÖTÜ: "Yıldırım üç eve düştü, yangın çıktı ve can kaybı yaşanmadı. Olay, akşam saatlerinde köyde meydana geldi. Yıldırım, bir eve düştü. … can kaybı yaşanmadı." Söz dizimi devrik, can kaybı bilgisi iki kez, ikinci cümle boş.`

/** Kullanıcının yazdığı üçüncü örnek (Fon Soruşturması, 26 Ara 2026) */
const EXAMPLE_CASE =
  "Kamuoyunda Fon Soruşturması olarak bilinen dosyada, peş peşe tahliye kararları verildi. Soruşturma kapsamında 26 Ekim'de tutuklanan eski AK Parti Ankara Milletvekili Ertan Aydın, 60 gün sonra ev hapsi şartıyla tahliye edildi. 11 Kasım'da tutuklanan eski Takasbank Genel Müdürü Yunus Arıncı da, konutu terk etmeme şartıyla serbest bırakıldı. Aynı dosya kapsamında tutuklu bulunan Tera Portföy Genel Müdürü Alper Öztürk ile eski Tarım ve Orman Bakan Yardımcısı Mustafa Aksu ise, yurt dışına çıkış yasağı ve imza yükümlülüğüyle tahliye edildi. Öte yandan eski Aile Bakanı Fatma Betül Sayan Kaya da, geçtiğimiz ay ev hapsiyle serbest bırakılmıştı."

export const CASE_RULES =
  'SORUŞTURMA HABERİ ANLATIMI (öncelik sırasıyla):\n' +
  '1) GİRİŞ DOSYAYI TANITIR (60-170 karakter, tek cümle): hangi soruşturma ya da dosya ve bugün o dosyada ne oldu ("… olarak bilinen dosyada, peş peşe tahliye kararları verildi."). Birden çok kişi varsa giriş tek kişinin adıyla açılmaz; hepsini kapsayan gelişmeyi söyler. Tek kişi varsa görevi, adı ve kararı birlikte söylenir. Ünlem yok.\n' +
  '2) SONRA KİŞİ KİŞİ, HER KİŞİYE BİR TAM CÜMLE: ne zaman tutuklandığı, görevi, adı soyadı ve bugünkü durumu aynı cümlededir. Bir kişinin tutuklanmasını ve tahliyesini iki ayrı cümleye bölme.\n' +
  '3) AYNI KARARI ALANLARI TEK CÜMLEDE BİRLEŞTİR: "… ile … ise, yurt dışına çıkış yasağı ve imza yükümlülüğüyle tahliye edildi."\n' +
  '4) CÜMLELERİ BAĞLA: "soruşturma kapsamında", "da / de", "aynı dosya kapsamında", "ise", "öte yandan". En çok tanınan ya da başlıktaki kişi önce, daha önceki gelişme en sonda.\n' +
  '5) TARİHİ AZ KULLAN: metinde en çok üç takvim günü geçer, o da tutuklanma günü gibi süreyi anlatan tarihtir. Bugünkü ve dünkü kararın gününü yazma; geçen ayki gelişme için "geçtiğimiz ay" de.\n' +
  '6) ZAMAN EKİ: bugünkü kararlar "-dı" ("tahliye edildi", "serbest bırakıldı"). "-mıştı" yalnız haftalar önceki gelişmede ve en çok bir kez.\n' +
  '7) DOĞRULANMAMIŞ BİLGİYİ ALMA: bir televizyonda söylenen, resmî açıklamayla doğrulanmayan iddia ve onu söyleyen kişi metne girmez. Kimseyi suçlu gösterme; suçlama haberde nasıl geçiyorsa öyle ve sahibine bağlanarak söylenir.\n' +
  '8) UNVANI haberdeki gibi yaz; "eski" sözcüğünü düşürme. Kişiyi yalnız soyadıyla anma, her kişi bir kez ve tam adıyla geçer.\n' +
  '9) TON: ağırbaşlı, tarafsız ana haber sunucusu. Son cümle bir bilgi versin; "süreç takip ediliyor", "henüz açıklanmadı" gibi boş kapanış yok.\n' +
  `ÖRNEK (yalnız akışını al; adlarını ve olaylarını ASLA başka habere taşıma): ${EXAMPLE_CASE}`

/** Kullanıcının yazdığı yedinci örnek (turizm ödülü, 26 Ara 2026) */
const EXAMPLE_GENERAL =
  "Jolly, Emirates Havayolları'nın En Çok Yükseliş Gösteren Acente ödülünü, üst üste ikinci kez kazandı. Emirates Havayolları'nın iş ortaklarının 2026 yılı satış performanslarını değerlendirdiği Golden Night gecesi, İstanbul'da düzenlendi. Geçtiğimiz yıl da aynı kategoride zirvede yer alan Jolly, sergilediği güçlü büyüme ve satış başarısıyla bu yıl da ödüle layık görüldü. Gecede Jolly adına ödülü, Jolly ve Glob DMC Bilet Operasyon Direktörü Gökberk Özbuğutu teslim aldı. Havayolu iş ortaklıklarını seyahat deneyiminin önemli bir parçası olarak gören Jolly, Emirates ile uzun yıllara dayanan iş birliğini 2027 yılında da geliştirerek sürdürmeyi hedefliyor."

/** Kullanıcının düzeltmesi (Başkale, 29 Ara 2026): karar ve duyuru haberi */
const EXAMPLE_NOTICE =
  "Van'ın Başkale ilçesinde yoğun kar yağışı nedeniyle taşımalı eğitime 29 Aralık Salı günü 1 gün ara verildi. Başkale Kaymakamlığından yapılan açıklamaya göre, olumsuz hava koşulları ve ulaşımda yaşanabilecek aksaklıklar göz önüne alınarak ilçedeki taşımalı eğitim kapsamındaki okullarda eğitime ara verilmesi kararlaştırıldı. Kararın yalnızca taşımalı eğitim gören öğrencileri kapsadığı belirtilirken, il genelindeki olumsuz hava şartları nedeniyle Muradiye ve Erciş ilçelerinde de eğitime ara verildiği hatırlatıldı."

export const GENERAL_RULES =
  'AKICI HABER ANLATIMI (öncelik sırasıyla):\n' +
  '1) GİRİŞ TEK VE TAM BİR CÜMLEDİR (70-190 karakter): kim, neyi yaptı ya da ne oldu; haberin asıl yeniliği tam adıyla ve sayısıyla. Haber bir ile aitse il girişte ya da ikinci cümlede geçer. Soru, "İddiaya göre" ve "sahibini buldu" gibi süs yok. Olayı bilinen sayarak açma.\n' +
  '2) SONRA BAĞLAMI KUR: nerede, hangi etkinlik ya da çalışma kapsamında, neye göre. Girişte söyleneni başka sözcüklerle yineleme; her cümle yeni bir bilgi getirir.\n' +
  '3) KISA CÜMLELERİ BİRLEŞTİR: aynı kişi ya da kurumla ilgili iki bilgiyi tek cümlede ver ("Geçtiğimiz yıl da aynı kategoride zirvede yer alan Jolly, … bu yıl da ödüle layık görüldü." ; "… gören Jolly, … sürdürmeyi hedefliyor."). Art arda "Acente …", "Şirket …" diye başlayan kopuk cümle kurma. Cümleler çoğunlukla 12-26 sözcük.\n' +
  '4) ZAMAN EKİ "-dı". Önceki yılı ya da adımı "-mıştı" ile ayrı cümle yapma; "geçen yıl da … alan" diye asıl cümleye bağla.\n' +
  '5) KİŞİYİ GÖREVİ, ADI VE SOYADIYLA bir kez tanıt. Kurum ve ödül adını haberdeki gibi tam yaz.\n' +
  '6) TARİHİ AZ KULLAN: haberi anlamaya yaramayan gün adını yazma. Rakamların yalnız önemlilerini seç.\n' +
  '7) KAPANIŞ: sonraki adım, hedef ya da dinleyeni ilgilendiren pratik bilgi; haberde varsa. "Çalışmalar sürüyor", "henüz açıklanmadı" gibi boş kapanış yok.\n' +
  '8) TON: akıcı, sıcak ama ölçülü haber sunucusu. Reklam dili ve haberde olmayan övgü yok; her cümle tek başına doğru, öznesi belli.\n' +
  `ÖRNEK (yalnız akışını al; adlarını ve olayını ASLA başka habere taşıma): ${EXAMPLE_GENERAL}\nÖRNEK İKİ (karar, duyuru, hizmet haberi; aynı kural): ${EXAMPLE_NOTICE}`

/** Kullanıcının yazdığı sekizinci örnek (yeni yıl zamları, 26 Ara 2026) */
const EXAMPLE_POCKET =
  "Yeni yıla sayılı günler kala cebimizi yakacak zam oranları konuşulmaya başlandı. Peki 2027'de pasaporttan köprüye, ehliyetten telefona her şeye ne kadar zam gelecek? Cumhurbaşkanı farklı bir oran belirlemezse, 1 Ocak itibarıyla maktu vergi, harç ve cezalar tam yüzde 27,83 artacak. Bu hesaba göre yurt dışından telefon getirmenin bedeli, yani IMEI kayıt harcı 69 bin 358 liraya fırlıyor! Pasaport, sürücü belgesi, noter ve tapu harçları da bu artıştan payını alacak. Kulislerde ekonomi yönetiminin zam oranını yüzde 21'de tutabileceği konuşulsa da, köprü ve otoyol geçiş ücretlerinde de benzer bir artış kapıda. Peki açıklanacak bu yeni rakamlar, vatandaşın bütçesini nasıl etkileyecek? Sizce yüzde 21'lik bir sınır yeterli olur mu?"

export const POCKET_RULES =
  'KONUŞAN ANLATIM, ZAM VE BÜTÇE HABERİ (öncelik sırasıyla):\n' +
  '1) GİRİŞ İKİ CÜMLEDİR: önce konuyu izleyicinin hayatına bağlayan kısa bir cümle, hemen ardından haberin yanıtlayacağı TEK soru ("Peki 2027\'de pasaporttan köprüye, ehliyetten telefona her şeye ne kadar zam gelecek?").\n' +
  '2) SONRA YANITI VER: hangi oran, ne zaman, hangi koşulla. Koşulu düşürme: "Cumhurbaşkanı farklı bir oran belirlemezse". Kesinleşmemiş artışı kesinleşmiş gibi söyleme; beklenti beklenti, kulis kulis olarak kalır.\n' +
  '3) EN ÇARPICI TEK RAKAMI günlük dille açıkla: resmî terimi önce sade anlat, sonra adını söyle ("yurt dışından telefon getirmenin bedeli, yani IMEI kayıt harcı"). Metinde bir ünlem kullanılabilir, o da burada. Para birimi "lira" diye okunur.\n' +
  '4) ÖBÜR KALEMLERİ TEK CÜMLEDE TOPLA; ilgili iki bilgiyi bağla, tek bilgilik kısa cümleleri art arda dizme ("Tam bilet 25 liraya çıkarken öğrenci bileti 10 lira oldu."). Gerekçeyi ve kimlerin etkilenmediğini haberde varsa söyle. Aynı oranı ikinci kez söyleme; "tarife henüz açıklanmadı", "net rakamlar belli olacak" gibi cümle yazma.\n' +
  '5) KAPANIŞ İZLEYİCİYE SORUDUR: haberdeki ikileme dayanan bir ya da iki kısa soru ("Sizce yüzde 21\'lik bir sınır yeterli olur mu?").\n' +
  '6) TON: sohbet eder gibi, canlı ve anlaşılır; cümleler 8-22 sözcük. "Cebimizi yakacak", "kapıda", "fırlıyor" gibi günlük sözler kullanılabilir. Siyasi yorum, suçlama ve haberde olmayan rakam yok.\n' +
  `ÖRNEK (yalnız akışını ve tonunu al; rakamlarını ASLA başka habere taşıma): ${EXAMPLE_POCKET}`

/** Kullanıcının yazdığı dokuzuncu örnek (Muradiye depremleri, 26 Ara 2026) */
const EXAMPLE_DISASTER =
  "Van'ın Muradiye ilçesinde peş peşe yaşanan depremlerin acı bilançosu ortaya çıktı! Tam 1308 bağımsız bölüm ağır hasarlı ya da yıkık. 20 ve 21 Aralık'ta 5,7 ve 5,4 büyüklüğündeki sarsıntılarla sallanan Muradiye'de, hasar tespit çalışmaları tüm hızıyla sürüyor. Van Valiliği, AFAD ve Büyükşehir Belediyesi koordinasyonunda sahaya inen yaklaşık 300 ekip, ev, ahır ve eklentileri tek tek inceliyor. Şu ana kadar 12 bin binada, 15 bin 644 bağımsız bölüm kontrol edildi. Ortaya çıkan tablo ise sarsıntının şiddetini gözler önüne serdi: 1170 binadaki 1308 bağımsız bölüm ağır hasarlı veya yıkık durumda. Bölgede depremzedeler için 206 konteyner kurulurken, barınma ve temel ihtiyaçlar için çalışmalar aralıksız devam ediyor. Peki kış şartları ağırlaşırken, bölgedeki konteyner ve barınma desteği sizce yeterli hıza ulaşabilecek mi?"

export const DISASTER_RULES =
  'AFET BİLANÇOSU ANLATIMI (öncelik sırasıyla):\n' +
  '1) GİRİŞ: il ve ilçe, hangi afet ve bilançosunun belli olduğu tek cümlede; hemen ardından EN ÇARPICI TEK RAKAM kısa bir cümleyle ("Tam 1308 bağımsız bölüm ağır hasarlı ya da yıkık."). Ünlem yalnız ilk cümlede kullanılabilir, metinde bir tanedir.\n' +
  '2) OLAYI HATIRLAT: ne zaman, hangi büyüklükte ya da şiddette; haberde varsa. Yoksa sayı uydurma, geç.\n' +
  '3) SAHAYI ANLAT: hangi kurumlar, kaç ekip, neyi inceliyor; sonra kaç yapının incelendiği ve ortaya çıkan tablo. Girişteki rakam burada bağlamıyla bir kez daha geçebilir. "Açıklamasına göre", "bildirildi" gibi resmî yazı kalıplarını kullanma.\n' +
  '4) İNSANLARI ANLAT: barınma, konteyner, tahliye ve ihtiyaçlar; haberde ne varsa.\n' +
  '5) KAPANIŞ İZLEYİCİYE TEK SORUDUR: haberdeki somut ihtiyaca dayanır, kurum suçlamaz.\n' +
  '6) RAKAMLARI KARIŞTIRMA: bina, bağımsız bölüm, incelenen ve hasarlı sayıları neyi sayıyorsa öyle söyle.\n' +
  '7) TON: duyarlı, canlı, akıcı; panik ve tahmin yok. Cümleler 8-26 sözcük, birbirine bağlı; olay "-dı", süren çalışma "-iyor" ile.\n' +
  `ÖRNEK (yalnız akışını al; adlarını, rakamlarını ve olayını ASLA başka habere taşıma): ${EXAMPLE_DISASTER}`

/** Kullanıcının yazdığı onuncu örnek (İzmir konuşması, 26 Ara 2026) */
/** Kullanıcının yirmi birinci örneği (Erbakan, tahliye kararlarına tepki, 27 Ara 2026) */
const EXAMPLE_CRITIC =
  "Yeniden Refah Partisi Genel Başkanı Fatih Erbakan, \"Fon Soruşturması\" kapsamında peş peşe verilen tahliye kararlarına sert tepki gösterdi. ANKA Haber Ajansı'nın aktardığına göre sosyal medya hesabından açıklama yapan Erbakan, dosyada Yunus Arıncı, Ertan Aydın, Alper Öztürk ve Mustafa Aksu'nun tahliye edilmesini eleştirdi. Mağdur yatırımcıların hesap sorulmasını beklediğini belirten Erbakan, \"Lideri belli olmayan örgütün tutuklu üyesi de kalmayacak anlaşılan. 2026 fon yılınız oldu, 2027 son yılınız olacak\" ifadelerini kullandı. Öte yandan Cumhuriyet ve Evrensel gazetelerinin haberine göre, İzmir'deki miting alanına girerek seslerini duyurmak isteyen bazı fon mağdurlarının da pankartlarına el konularak alana alınmadığı aktarıldı. Peki soruşturmadaki bu tahliye kararlarını siz nasıl değerlendiriyorsunuz?"
/** Kullanıcının on altıncı örneği (Özgür Özel Kırşehir, 26 Ara 2026) */
const EXAMPLE_SPEECH_TWO =
  "Yeni Parti Genel Başkanı Özgür Özel, Kırşehir Cacabey Meydanı'nda vatandaşlara hitap etti. Özel konuşmasında, Yeni Parti'yi keyiften değil, bir zaruretten ve iktidar hedefiyle kurduklarını ifade etti. Genel başkan seçilmesinin ardından 4 ay içinde yapılan yerel seçimlerde 47 yıl sonra birinci parti olduklarını belirten Özel, AK Parti'yi kuruluşundan bu yana ilk kez seçimde yenilgiye uğrattıklarını kaydetti. Partinin vatandaşların koyduğu isimle ve milletin oluşturduğu bütçeyle kurulduğunu vurgulayan Özel, Kırşehir'in nüfusuna oranla en fazla üye kaydedilen il olduğunu da sözlerine ekledi. Peki Özgür Özel'in Kırşehir'den verdiği bu mesajları nasıl değerlendiriyorsunuz?"
const EXAMPLE_SPEECH =
  "Cumhurbaşkanı Recep Tayyip Erdoğan, İzmir Büyükşehir Belediye Başkanı Cemil Tugay'ın AK Parti'ye katılmasının ardından İzmir'de ilk kez halka seslendi. Konak Meydanı'nda konuşan Erdoğan, kentin siyasi partilerin kalesi sayılmasını eleştirerek, \"İzmir'in tapusu hiçbir siyasi partinin genel merkezinde değildir\" ifadelerini kullandı. 2027 yılını İzmir için kentsel dönüşüm yılı ilan eden Erdoğan, riskli evini yenileyenlere 875 bin lira hibe ve 875 bin lira kredi desteği verileceğini açıkladı. Erdoğan ayrıca Buca'ya 1.800 yataklı ikinci bir şehir hastanesi yapılacağını, Kuzeydoğu Çevre Otoyolu ile Karşıyaka Stadı ihalelerinin ise yakında gerçekleştirileceğini duyurdu. Peki açıklanan bu yeni projeler ve kentsel dönüşüm destekleri İzmir'de nasıl karşılanacak?"

export const SPEECH_RULES =
  'KONUŞMA HABERİ ANLATIMI (öncelik sırasıyla):\n' +
  '1) GİRİŞ TEK VE TAM BİR CÜMLEDİR (80-200 karakter): konuşan kişi görevi, adı ve soyadıyla; nerede ve hangi gelişmenin ardından konuştuğu. Kişiyi yalnız soyadıyla açma, ünlem kullanma.\n' +
  '2) EN DİKKAT ÇEKEN SÖZ: haberde tırnak içinde varsa bir kez, kelimesi kelimesine tırnakla ver; yoksa dolaylı anlat, tırnak ve söz uydurma. Sözün neye karşı söylendiğini aynı cümlede açıkla.\n' +
  '3) AÇIKLAMALARI GRUPLA: ilgili iki üç vaadi ya da projeyi tek cümlede topla ("Erdoğan ayrıca Buca\'ya … yapılacağını, … ihalelerinin ise yakında gerçekleştirileceğini duyurdu."). Art arda "söyledi", "belirtti", "açıkladı", "duyurdu" ile biten cümle dizme; metinde bu fiiller en çok üç kez geçer.\n' +
  '4) SEÇ: vatandaşı en çok ilgilendiren üç dört açıklamayı al; geçmiş yatırım toplamı, kilometre ve açılış sayısı gibi ayrıntıları bırak. Tarihi kesinleşmemiş işi kesinleşmiş gibi söyleme.\n' +
  '5) KAPANIŞ İZLEYİCİYE TEK, TARAFSIZ SORUDUR: açıklanan proje ya da kararın nasıl karşılanacağı. Övgü, eleştiri ve taraf yok.\n' +
  '6) TON: tarafsız, akıcı haber sunucusu. Vaadi ve iddiayı haberin kendi bilgisi gibi değil konuşanın sözü olarak ver. Cümleler 12-30 sözcük.\n' +
  'TEPKİ HABERİ: giriş "Görevi, adı soyadı, neye tepki gösterdi" sırasıyla kurulur ve tepkiyi YÜKLEMDE söyler; "… tepki gösteren X, açıklama yaptı" diye açma. Açıklamanın nerede yapıldığını ve haberde yazıyorsa hangi kuruluşun aktardığını ikinci cümlede söyle.\n' +
  'SUÇLAMA: bir siyasetçinin başkası hakkındaki sözü iddiadır; "öne sürdü, iddia etti, savundu" ile sahibine bağla, haberin kendi bilgisi gibi yazma. Girişte konuşanı görevi ve tam adıyla, kimden söz ettiğini de görevi ve adıyla söyle; "Beraatı sorguladı, otomobili işaret etti." gibi öznesiz, bilmeceli giriş YANLIŞ.\n' +
  '7) CÜMLE BAŞLARI: art arda aynı adla başlama ("Özel, … Özel, …"); "… belirten Özel, … kaydetti" gibi iki açıklamayı tek cümlede bağla. Girişin ardından konuşmanın ana mesajı gelir. "… böyle anlatıldı" gibi boş kapanış yok.\n' +
  `ÖRNEKLER (yalnız akışını al; adlarını, sözlerini ve rakamlarını ASLA başka habere taşıma):\n1. ${EXAMPLE_SPEECH}\n2. ${EXAMPLE_SPEECH_TWO}\n3. ${EXAMPLE_CRITIC}`

/** Kullanıcının yazdığı on birinci örnek (Gazipaşa oteli, 26 Ara 2026) */
const EXAMPLE_PROJECT =
  "Antalya Gazipaşa'da planlanan dev turizm yatırımında kritik bir gelişme yaşandı! 700 yataklı otel projesinde, tahsis süresi resmen donduruldu. Koru Mahallesi'nde hayata geçirilmesi planlanan proje için daha önce verilen \"ÇED Gerekli Değildir\" kararı, mahkemece iptal edilmişti. Kararı istinafa taşıyan yatırımcı şirket, yargı sürecinde zaman kaybı yaşamamak için Kültür ve Turizm Bakanlığı'na başvurdu. Bakanlık talebi onayladı ve dondurma kararını şirkete tebliğ etti. Böylece dev otel projesi, istinaf mahkemesinden çıkacak karara kadar resmen beklemeye alınmış oldu. Peki sizce yargı süreci sonunda bu dev yatırım hayata geçecek mi, yoksa proje tamamen rafa mı kalkacak?"

export const PROJECT_RULES =
  'PROJE VE YATIRIM GELİŞMESİ ANLATIMI (öncelik sırasıyla):\n' +
  '1) GİRİŞ İKİ CÜMLEDİR: önce il ve ilçe ile hangi yatırımda gelişme olduğu (70-190 karakter, ünlem yalnız burada kullanılabilir), hemen ardından kararın kendisi kısa ve net ("700 yataklı otel projesinde, tahsis süresi resmen donduruldu.").\n' +
  '2) BU NOKTAYA NASIL GELİNDİ: önceki kararı bir cümleyle ver; yalnız bu eski adımda "-mişti" kullanılabilir. Sonra kimin neden başvurduğunu ve kararı kimin verdiğini oluş sırasıyla, birbirine bağlayarak anlat.\n' +
  '3) NE ANLAMA GELİYOR: kararın sonucunu günlük dille bir cümlede söyle ("Böylece proje, … karara kadar beklemeye alınmış oldu."). Haberden çıkmayan sonuç yazma.\n' +
  '4) BIRAK: ada ve parsel numarası, KAP bildirimi, ortaklık ve iştirak adları, "gelişmeler paylaşılacak" cümlesi. Şirkete "yatırımcı şirket" de.\n' +
  '5) KAPANIŞ İZLEYİCİYE TEK SORUDUR: haberdeki belirsizliğe dayanır, taraf tutmaz.\n' +
  '6) TON: anlaşılır, canlı, ölçülü; aynı kararı ikinci kez anlatma. Cümleler 9-26 sözcük. Yatırım tavsiyesi ve suçlama yok.\n' +
  `ÖRNEK (yalnız akışını al; adlarını ve olayını ASLA başka habere taşıma): ${EXAMPLE_PROJECT}`

/** Kullanıcının on ikinci ve on üçüncü örnekleri (81 ilde içki, Isparta merkezli operasyon; 26 Ara 2026) */
const EXAMPLE_SWEEP =
  "Yılbaşı öncesi 81 ilde kaçak ve sahte içkiye büyük darbe vuruldu! Operasyonlarda 122 şüpheli hakkında işlem yapıldı. İçişleri Bakanlığı'nın paylaştığı bilgilere göre, Emniyet Genel Müdürlüğü Kaçakçılık ve Organize Suçlarla Mücadele ekipleri ile başsavcılıkların koordinesinde ülke genelinde eş zamanlı operasyonlar düzenlendi. Baskınlarda 13 yasa dışı içki imalathanesi deşifre edildi. Yapılan aramalarda 35 bin 920 litre etil alkol, 32 bin 890 litre kaçak içki ve 24 bin 423 sahte bandrol ele geçirildi. Operasyonla hem halk sağlığını tehdit eden zehir tacirlerine geçit verilmedi hem de yaklaşık 103 milyon liralık vergi kaybı önlendi. Denetimlerin aralıksız süreceği vurgulandı."
const EXAMPLE_SWEEP_TWO =
  "Isparta merkezli 6 ilde düzenlenen kaçak medikal ürün operasyonunda, aralarında 11 uzman doktorun da bulunduğu 21 şüpheli gözaltına alındı! Soruşturma, şehre kargoyla gönderilen kaçak ürünlerin tespitiyle başladı. Araç aramalarında bulunan not ve paralar üzerine, örgüt kurma, rüşvet ve kamu zararına dolandırıcılık suçlarından dosya açıldı. Tanık beyanları, dijital incelemeler ve MASAK tespitlerinin ardından düğmeye basıldı. Isparta, İstanbul, Antalya, Burdur, Konya ve Ankara'da 23 adrese eş zamanlı baskın düzenlendi. Gözaltına alınanlar arasında 11 beyin ve sinir cerrahisi uzmanı, 2 kamu görevlisi ve 8 medikal firma yetkilisi bulunuyor. Soruşturma çok yönlü olarak sürdürülüyor."

export const SWEEP_RULES =
  'ÇOK İLDE OPERASYON ANLATIMI (öncelik sırasıyla):\n' +
  '1) GİRİŞ (70-190 karakter): kaç ilde, neye karşı operasyon ve sonucu; şüpheli ya da gözaltı sayısı ilk iki cümlede. Şüpheliler arasında dikkat çeken meslek varsa aynı cümlede ("aralarında 11 uzman doktorun da bulunduğu 21 şüpheli"). Ünlem yalnız ilk cümlede olabilir.\n' +
  '2) NASIL BAŞLADI: haberde varsa soruşturmayı başlatan bulgu ve suçlamalar; yoksa hangi birimlerin çalıştığı tek cümlede.\n' +
  '3) BASKIN: iller, adres sayısı, eş zamanlı operasyon; ele geçirilenleri TEK cümlede sırala.\n' +
  '4) KİMLER / ETKİSİ: gözaltına alınanların dağılımı ya da önlenen zarar; haberde ne varsa.\n' +
  '5) KAPANIŞ: soruşturmanın ya da denetimin durumu, en çok bir kısa cümle. Soru yok.\n' +
  '6) Bir sayıyı iki kez verme. "Amaç … önlemekti" gibi açıklama cümlesi, "bildirdi, belirtti" dizisi yok. Şüpheliden suçlu diye söz etme. Cümleler 9-28 sözcük, birbirine bağlı.\n' +
  `ÖRNEKLER (yalnız akışını al; adlarını ve rakamlarını ASLA başka habere taşıma):\n1. ${EXAMPLE_SWEEP}\n2. ${EXAMPLE_SWEEP_TWO}`

/** Kullanıcının on dördüncü örneği (Bangladeş, 26 Ara 2026) */
const EXAMPLE_WORLD =
  "Bangladeş'te devrik Başbakan Şeyh Hasina'nın pazartesi günü ülkeye dönüş planı öncesinde sokaklar karıştı! Yasaklı Awami Birliği partisinin binlerce destekçisi, Faridpur bölgesindeki ana yollara barikat kurdu. Kapatılan yollar nedeniyle güneydeki 20'den fazla ilçenin başkent Dakka ile kara bağlantısı kesildi. Çıkan olaylarda 3 araç ateşe verilirken, 2 kişi de silahla yaralandı. Güvenlik güçleri ise Hasina'nın giriş yapacağı Benapole sınır kapısı çevresinde tam 43 kontrol noktası kurdu. Gıyabında idam cezasına çarptırılan Hasina, kararın kendisini korkutmadığını açıkladı. Peki pazartesi günü sınırda neler yaşanacak?"

export const WORLD_RULES =
  'DÜNYA HABERİ ANLATIMI (öncelik sırasıyla):\n' +
  '1) GİRİŞ TEK CÜMLEDİR (70-190 karakter): ülke, kişinin kim olduğu ("devrik Başbakan") ve bugünkü gelişme. Can kaybı yoksa ünlem kullanılabilir.\n' +
  '2) NE OLDU: kim, nerede, ne yaptı ve bunun sonucu; art arda gelen iki bilgiyi bağla ("Kapatılan yollar nedeniyle …").\n' +
  '3) KARŞI TARAF: yetkililerin ya da öbür tarafın adımı. "Açıkladı, bildirdi, belirtti" dizisi yerine olayı anlat; doğrulanmamış iddiayı söyleyeniyle ver.\n' +
  '4) TANIT: yabancı yer ve kişiyi iki sözcükle tanıt ("başkent Dakka", "Benapole sınır kapısı"). Haberde olmayan sahiplik, unvan ya da neden ekleme.\n' +
  '5) KAPANIŞ: can kaybı yoksa sırada ne olacağını soran TEK soru; can kaybı varsa sorusuz, son durum.\n' +
  '6) Aynı gerginliği ikinci kez anlatma. Taraf tutma. Cümleler 9-28 sözcük.\n' +
  `ÖRNEK (yalnız akışını al; adlarını ve olayını ASLA başka habere taşıma): ${EXAMPLE_WORLD}`

/** Kullanıcının on sekizinci örneği (Bodrum, TUI listesi, 27 Ara 2026) */
const EXAMPLE_TRAVEL =
  "Türkiye'nin gözde tatil merkezi Bodrum, Avrupa'nın turizm devi TUI İngiltere'nin \"2027'nin En Popüler 10 Tatil Destinasyonu\" listesine girdi! Zanzibar, Phuket ve Costa del Sol gibi dünyaca ünlü rotaların yer aldığı listede, Bodrum Türkiye'yi temsil eden tek adres oldu. TUI'nin seyahat uzmanı Lara Rawcliffe, ilçeyi altın rengi plajları, sakin koyları ve tarihi çarşısıyla \"Türk Ege'sinin en iyi örneği\" olarak öne çıkardı. Ayrıca İngiliz tur operatörü, 2027 yazında Manchester-Bodrum uçuşlarını da yeniden başlatarak bölgeye yaklaşık 10 bin koltuk kapasitesi sunmaya hazırlanıyor. Peki sizce Bodrum, 2027 yazında yabancı turist rekoru kırabilir mi?"
/** Kullanıcının yirmi ikinci örneği (hemşire Vahide Yakut, 27 Ara 2026) */
const EXAMPLE_HUMAN =
  "Hakkari'nin Yüksekova ilçesinde görev yapan hemşire Vahide Yakut, kar kalınlığının yarım metreyi bulduğu kış şartlarında kapı kapı dolaşarak köylülere şifa dağıtıyor! İlçe merkezine 10 kilometre uzaklıktaki Yoncalık Sağlık Evi'nde 3 yıldır görev yapan Yakut, zorlu hava koşulları nedeniyle sağlık ocağına gelemeyen hastaları yalnız bırakmıyor. Yoncalık ve Çevreli köylerinde yaşayan yaklaşık 500 kişinin sağlığı ona emanet. Kar demeden yola koyulan fedakâr hemşire, yaşlıların tansiyonunu ölçüyor, kronik hastaları kontrol ediyor, bebeklerin aşılarını ve gebelerin takibini yapıyor. \"Artık ailelerinin bir parçası gibiyim\" diyen Vahide hemşire, zorlu coğrafyadaki özverisiyle takdir topluyor!"
export const HUMAN_RULES =
  'İNSAN HİKÂYESİ ANLATIMI (öncelik sırasıyla):\n' +
  '1) GİRİŞ TEK CÜMLEDİR (80-210 karakter): il ve ilçe, kişinin mesleği ve tam adı, hangi zor koşulda ne yaptığı. "Bölgede", "ilçede" gibi adı söylenmeyen yerle açma. Ünlem burada kullanılabilir.\n' +
  '2) KİŞİYİ TANIT: nerede, ne kadar süredir çalışıyor ve kimleri yalnız bırakmıyor; tek bağlı cümle.\n' +
  '3) ÖLÇÜ: kaç kişiye, kaç köye ulaştığı; haberde varsa kısa ve vurucu bir cümle.\n' +
  '4) NE YAPIYOR: yaptığı işleri tek cümlede, gözde canlanan eylemlerle sırala; uzun kurum adını ve resmî ayrıntıyı bırak.\n' +
  '5) SÖZÜ: haberde tırnak içinde varsa en içten kısa sözü aynen ver ("… diyen Vahide hemşire"). "Belirtti, ifade etti, söyledi" ile biten cümle dizme.\n' +
  '6) KAPANIŞ: kişinin emeğini anlatan sıcak bir cümle. Kapanışta soru gerekmez.\n' +
  '7) TON: sıcak, saygılı, "-yor" ile süren anlatım. Haberde olmayan duygu, söz, ödül ya da sayı ekleme.\n' +
  `ÖRNEK (yalnız akışını al; adlarını ve rakamlarını ASLA başka habere taşıma): ${EXAMPLE_HUMAN}`
/** Kullanıcının yirminci örneği (Torino, titanyum çene, 27 Ara 2026); haberde olmayan «yapay zeka» sözü örnekten çıkarıldı */
const EXAMPLE_MEDICAL =
  "İtalya'nın Torino kentinde tıp dünyası adına mucizevi bir operasyon gerçekleştirildi! Hayatı boyunca ağzını açamayan 18 yaşındaki genç, kişiye özel üretilen titanyum çeneyle sağlığına kavuştu. Nadir görülen doğumsal bir kemik bozukluğu nedeniyle alt çenesi gelişmeyen genç, çocukluğundan beri yalnızca pipetle beslenebiliyordu. Torino'daki Molinette Hastanesi uzmanları, hastanın radyolojik görüntüleri üzerinden 3 boyutlu modelleme yaparak anatomisine tam uyumlu titanyum bir çene tasarladı. Yaklaşık 8 saat süren zorlu ameliyatla kafa tabanına kaynamış kemikler ayrıldı ve titanyum protez başarıyla yerleştirildi. Operasyon sonrası 18 yaşındaki genç, hayatında ilk kez ağzını açabildi. Sizce 3 boyutlu teknolojiler tıpta daha neleri başaracak?"
export const MEDICAL_RULES =
  'BAŞARILI AMELİYAT VE TEDAVİ ANLATIMI (öncelik sırasıyla):\n' +
  '1) GİRİŞ BİR YA DA İKİ CÜMLEDİR: ülke ya da il ve şehir (yabancı şehri ülkesiyle söyle: "İtalya\'nın Torino kentinde"), sonra hastanın yaşı, yaşadığı sorun ve kavuştuğu sonuç. İlk cümlede ünlem kullanılabilir. Hastane adı ve hastalık adıyla açma.\n' +
  '2) HASTANIN HİKÂYESİ: sorun günlük yaşamını nasıl etkiliyordu; tek bağlı cümle.\n' +
  '3) NASIL YAPILDI: hazırlık ve ameliyat, herkesin anlayacağı sözcüklerle iki cümle.\n' +
  '4) TIP TERİMİNİ TÜRKÇELEŞTİR: "malformasyon" yerine "doğuştan gelen bozukluk", "ağız hijyeni" yerine "ağız bakımı", "simülasyon" yerine "bilgisayarda modelleme". Çeviri kokan ya da anlamı belirsiz sözcük bırakma ("pipa" değil "pipet").\n' +
  '5) SONUÇ: hastanın bugünkü durumu. Doktorun genel ve resmî sözüyle bitirme.\n' +
  '6) KAPANIŞ: tıp ya da teknolojinin geleceğine dair tek kısa izleyici sorusu; haberde geçmeyen teknolojiyi anma.\n' +
  '7) SINIR: umut veren bir dil kullan ama kesin tedavi vaadi, "artık herkes iyileşecek" gibi genelleme yok. Cümleler 10-28 sözcük.\n' +
  `ÖRNEK (yalnız akışını al; adlarını ve rakamlarını ASLA başka habere taşıma): ${EXAMPLE_MEDICAL}`
export const TRAVEL_RULES =
  'TURİZM VE GEZİ ANLATIMI (öncelik sırasıyla):\n' +
  '1) GİRİŞ TEK CÜMLEDİR (80-210 karakter): yer adıyla açılır, neyin olduğunu yüklemde söyler ("… listesine girdi"). Listeyi ya da kurumu yapanın kim olduğunu iki üç sözcükle tanıt. Ünlem bu cümlede kullanılabilir. "Bodrum, listede." gibi yüklemsiz ya da yarım giriş yok.\n' +
  '2) LİSTEYİ OKUMA: öbür yerlerden herkesin bildiği iki üçünü an, hepsini sıralama; bizim için anlamını söyle (Türkiye\'den tek yer, kaçıncı sıra) ama yalnız haberde yazıyorsa.\n' +
  '3) NEDEN SEÇİLDİ: uzman ya da kurumun gerekçesini tek akıcı cümlede ver; tırnaklı söz haberde varsa aynen.\n' +
  '4) İZLEYİCİYE SOMUT BİLGİ: uçuş, kapasite, tarih ya da fiyat; en önemlisini seç. Otelin restoran ve bar sayısı gibi reklam ayrıntısı girmez.\n' +
  '5) KAPANIŞ: yere ya da sezona dair tek kısa izleyici sorusu. Girişi yineleyen cümleyle ("Bodrum, listede yer alıyor.") bitirme.\n' +
  '6) TON: sıcak, davetkâr; haberde olmayan övgü ve üstünlük yok. Cümleler 10-28 sözcük.\n' +
  `ÖRNEK (yalnız akışını al; adlarını ve rakamlarını ASLA başka habere taşıma): ${EXAMPLE_TRAVEL}`

const FLUENT =
  'CÜMLELERİ BAĞLA: aynı kişi ya da konuyla ilgili iki bilgiyi tek cümlede ver ("… ardından", "… ederken", "… olan X"). Tek bilgilik kısa cümleleri art arda dizme, "söyledi, belirtti, açıkladı" ile biten cümleleri sıralama. Cümleler çoğunlukla 10-26 sözcük. Girişte söyleneni yineleme. "HABERİN ODAĞI" verildiyse giriş onu söyler; önceki haberlerin bilgisini bugünün haberi gibi verme.\n'
export const FOLLOWUP_RULES =
  'DAVA VE GELİŞME HABERİ ANLATIMI (öncelik sırasıyla):\n' +
  '1) GİRİŞ TEK VE TAM CÜMLEDİR (70-200 karakter): BUGÜNKÜ gelişme; karar, talep, tahliye ya da yeni bulgu; kimin için ve hangi olayda. Ünlem ve soru yok.\n' +
  '2) KARARI EKSİK SÖYLEME: ceza, beraat ya da talep hangi suçtan ve kime, birlikte. Talebi karar gibi, iddiayı kesin gibi anlatma.\n' +
  '3) ESKİ OLAYI BİR İKİ CÜMLEYLE HATIRLAT: ne zaman, ne olmuştu; yalnız bu bölümde "-mıştı" kullan.\n' +
  '4) SONRA DURUŞMA / SÜREÇ: kişileri tek tek, sırayla; savunma ya da aile sözünü sahibine bağla.\n' +
  `5) ${FLUENT}` +
  '6) KAPANIŞ: sıradaki adım ya da kişilerin son durumu; haberde varsa. TON: ölçülü, saygılı, tarafsız.'
/** Kullanıcının on beşinci örneği (üç kulübün paylaşımı, 26 Ara 2026) */
const EXAMPLE_SPORT =
  "Türk futbolunun üç büyük kulübü Beşiktaş, Galatasaray ve Fenerbahçe'den aynı akşam peş peşe gizemli paylaşımlar geldi! Kulüpler, kuruluş yıllarını simgeleyen 19.03, 19.05 ve 19.07 saatlerinde stadyumlarının üzerinde parlayan bir yıldız videosu yayımladı. Beşiktaş \"Semtte bir ışık var\" derken, Galatasaray \"Tanıdık bir yıldız yarın akşam geliyor\" ifadelerini kullandı. Fenerbahçe ise Kadıköy'e ışıkları takip ederek gelen bir isme işaret etti. Sosyal medyayı sallayan bu hamle dev bir transfer sürprizi mi, yoksa üç kulübün ortak sponsorluk projesi mi? Sizce yarın akşam ne açıklanacak?"
export const SPORT_RULES =
  'SPOR HABERİ ANLATIMI (öncelik sırasıyla):\n' +
  '1) GİRİŞ (60-190 karakter): sonuç ya da asıl gelişme; takım / sporcu, rakip ve skor doğru sırayla. Ünlem bir kez, burada kullanılabilir.\n' +
  '2) MAÇ OLUŞ SIRASIYLA: goller dakikası ve sahibiyle, kırılma anı; hepsini tek tek cümle yapma, ilgilileri birleştir. Transfer ya da açıklama haberinde önce gelişme, sonra ayrıntı.\n' +
  `3) ${FLUENT}` +
  '4) NE ANLAMA GELİYOR: puan, sıralama, sıradaki maç; haberde varsa.\n' +
  '5) KULÜP, TRANSFER VE PAYLAŞIM HABERİ: kulüplerin yaptığını tek tek "duyurdu, bildirdi, ifade etti" diye sıralama; ortak yanı bir cümlede söyle, farkları "… derken, … ise …" ile bağla. Çarpıcı kısa söz aynen verilebilir.\n' +
  '6) KAPANIŞ: sıradaki maç ya da haberdeki merak; belirsizliği "henüz açıklanmadı" diye bitirme, izleyiciye en çok iki kısa soruyla sor. Haberde olmayan ihtimali yalnız soru olarak söyle, bilgi gibi verme. TON: tempolu, coşkulu, tarafsız; haberde olmayan övgü yok.\n' +
  `ÖRNEK (yalnız akışını al; adlarını ve olayını ASLA başka habere taşıma): ${EXAMPLE_SPORT}`
export const SHOW_RULES =
  'MAGAZİN ANLATIMI (öncelik sırasıyla):\n' +
  '1) GİRİŞ (60-190 karakter): kişi tam adıyla ve haberin asıl merak uyandıran gelişmesi; "bomba", "olay oldu" gibi boş söz yok.\n' +
  '2) SONRA HİKÂYE: ne oldu, nerede, kim ne dedi; en çarpıcı söz bir kez, haberde tırnaktaysa aynen.\n' +
  `3) ${FLUENT}` +
  '4) İDDİAYI SAHİBİNE BAĞLA; özel hayat, sağlık ve ilişki hakkında haberde olmayan yorum yok.\n' +
  '5) KAPANIŞ: haberdeki meraka dayanan tek izleyici sorusu ya da son durum. TON: sıcak, enerjik, saygılı.'

/** Ortak ses kuralları; kopuk cümle ve yersiz «-mişti» üreten satırlar bu anlatımlarda yoktur (kendi kuralları var) */
const livelyRules = SPOKEN_SCRIPT_RULES.replace('Her cümlede bir ana bilgi; çoğunlukla 8-22 kelime. 25 kelimeyi', 'Çoğunlukla 9-26 kelime. 32 kelimeyi').split('\n').filter((x) => !/^- (?:ESKİ OLAY|GEÇMİŞİN ZAMAN EKİ|OLAY ZİNCİRİ)/u.test(x)).join('\n')
const spokenRules = SPOKEN_SCRIPT_RULES.split('\n')
  .filter((x) => !/^- (?:ESKİ OLAY|GEÇMİŞİN ZAMAN EKİ|SORU EN FAZLA|SORU İŞARETİ|ÜNLEM|TON VE NÜKTE|OLAY ZİNCİRİ)/u.test(x))
  .map((x) => (x.startsWith('- NOKTA') ? '- NOKTA = tam durak, inen ton. 30 sözcüğü aşan cümle kurma.' : x.startsWith('- VİRGÜL') ? '- VİRGÜL = kısa nefes. Uzun özneden, yer ve zaman öbeğinden ve ara yan cümleden sonra koy; bir cümlede en fazla 4 virgül.' : x))
  .join('\n')

/** Ortak ses kurallarındaki «kısa yapı kullan» satırları akan anlatımla çelişip kopuk cümle yazdırıyordu (26 Ara 2026 denemesi) */
const flowing = (rules: string): string =>
  rules.split('\n').map((x) => (x.startsWith('- RİTİM') ? '- RİTİM: çoğu cümle iki bilgiyi bağlar; araya tek tük kısa cümle girer. Art arda iki cümleyi aynı adla başlatma.' : x.startsWith('- Dil tutuk') ? '- Uzun ad tamlaması zinciri ve "-mekte olduğu" kurma; bağlı cümle doğal konuşma gibi aksın.' : x)).join('\n')
const JOIN_CHECK =
  'YER ADI: ilçeyi "Muğla\'nın bu ilçesi" diye anma; adını yaz ya da "ilçe" de.\n' +
  'YANITLAMADAN ÖNCE BİRLEŞTİR (en sık yapılan hata budur): metni baştan oku; aynı kişi, kurum ya da konuyu anlatan iki kısa cümle art arda geliyorsa tek cümle yap. 10 sözcükten kısa cümle metinde en çok iki kez geçer, toplam 5-8 cümle olur.\n' +
  'KÖTÜ: "Baraj 3 ilin suyunu karşılıyor. Doluluk yüzde 12\'ye düştü. Belediye kesinti kararı aldı. Kesinti gece uygulanacak."\n' +
  'İYİ: "3 ilin suyunu karşılayan barajda doluluk yüzde 12\'ye düşünce belediye, geceleri uygulanacak su kesintisi kararı aldı."\n' +
  'Birleştirirken bilgi ekleme; bir kişinin sözünü ya da işini başkasına bağlama; bir cümleye üçten fazla bilgi yığma.'
export const hasLoss = (i: FlowInput): boolean => LOSS.test(low(`${i.title} ${i.summary}`).replace(NO_LOSS, ' '))
const CHASE = /ihtar|kaç(?:an|tı|arken|mak|ış)|kovalamaca|takib|yakalandı|ceza(?:sı)? kesil/u
/** Hangi örnek metnin ekleneceği: yangın ve yıldırım (true), kaçış ve yakalanma ('chase') */
export const isFire = (i: FlowInput): boolean | 'chase' | 'fight' => /yangın|alev|kundak|yandı|tutuş|(?<!\p{L})yıldırım(?!\p{L}).*düş/u.test(low(i.title)) || (hasLoss(i) ? false : /kavga|arbede/u.test(low(i.title)) ? 'fight' : CHASE.test(low(i.title)) ? 'chase' : false)
/** Kullanıcının on yedinci örneği (Cide, kaza sonucu ölüm, 27 Ara 2026) */
const EXAMPLE_LOSS =
  "Kastamonu'nun Cide ilçesinde odun kesmek için ormana giden 62 yaşındaki Recep Genç, kestiği ağacın altında kalarak hayatını kaybetti. Olay, Baltacı köyü Müdüron Mahallesi'nde meydana geldi. Öğle saatlerinde evine dönmeyen ve telefonlarına yanıt vermeyen Recep Genç'ten haber alamayan eşi, endişelenerek ormanlık alana gitti. Talihsiz adam, eşi tarafından kestiği ağacın altında hareketsiz halde bulundu. İhbar üzerine bölgeye sevk edilen sağlık ekipleri, Genç'in olay yerinde yaşamını yitirdiğini belirledi. Cenaze Cide Devlet Hastanesi morguna kaldırılırken, jandarma olayla ilgili soruşturma başlattı."
export function flowSystem(o: { kind: FlowKind; fire?: boolean | 'chase' | 'fight'; limit: number; lo: number; hi: number; persona: { name: string; title: string }; social: string; style: string; toneHint?: string; structure?: string; linked?: boolean; loss?: boolean }): string {
  return [
    "Sen NaHaber'in deneyimli haber sunucusu ve seslendirme metni yazarısın. Verilen haberi, kameraya karşı okunacak akıcı bir Türkçe haber metnine dönüştür. Haberin cümlelerini kısaltıp sıralama; olayı anla ve baştan anlat.",
    o.kind === 'human' ? HUMAN_RULES : o.kind === 'medical' ? MEDICAL_RULES : o.kind === 'travel' ? TRAVEL_RULES : o.kind === 'sweep' ? SWEEP_RULES : o.kind === 'world' ? WORLD_RULES : o.kind === 'followup' ? FOLLOWUP_RULES : o.kind === 'sport' ? SPORT_RULES : o.kind === 'show' ? SHOW_RULES : o.kind === 'project' ? PROJECT_RULES : o.kind === 'speech' ? SPEECH_RULES : o.kind === 'disaster' ? DISASTER_RULES : o.kind === 'pocket' ? POCKET_RULES : o.kind === 'general' ? GENERAL_RULES : o.kind === 'dossier' ? CASE_RULES : o.fire ? FLOW_RULES + (o.fire === 'chase' ? CHASE_EXAMPLE : o.fire === 'fight' ? FIGHT_EXAMPLE : FIRE_EXAMPLE) : FLOW_RULES,
    ...(o.loss ? ['CAN KAYBI VAR: ünlem ve izleyiciye soru yok; ton ağırbaşlı ve saygılı. Hayatını kaybedenler girişte sayıyla söylenir, adları haberde varsa bir kez, sonra. Tek kişi öldüyse giriş onu yaşı ve adıyla tanıtır ve ölümü YÜKLEMDE söyler ("… hayatını kaybetti"); "hayatını kaybeden X, 62 yaşındaydı" diye açma. Ölümü "durum doğrulandı" gibi kapalı sözle geçme.' + (o.kind === 'general' || (o.kind === 'incident' && o.fire !== true) ? `\nCAN KAYBI ÖRNEĞİ (yalnız akışını al; adını ve olayını ASLA başka habere taşıma): ${EXAMPLE_LOSS}` : '')] : []),
    ...(o.linked ? ['BU KESİN OLARAK BİR TAKİP HABERİDİR: daha önce yayınladığımız haberler aşağıda. Metin bugünkü gelişmeyle açılır; eski olay en çok bir iki cümleyle hatırlatılır, bugün olmuş gibi anlatılmaz.'] : []),
    `UZUNLUK: ${o.lo}-${o.hi} karakter (yaklaşık ${Math.round(o.lo / 14)}-${Math.round(o.hi / 14)} saniye); ${o.limit} karakteri kesinlikle aşma. Bilgi azsa kısa bırak, doldurma.`,
    `DOĞRULUK: yalnız verilen haberdeki bilgi. Rakamları rakamla ve haberdeki gibi yaz. Haberde bulunmayan unvan, neden, kamera kaydı "can kaybı yok" ya da "kimse yaralanmadı" ekleme. Süslü benzetme yok ("yürekleri ağza getiren", "neye uğradığını şaşıran"); haberde yoksa korku ve panik de yazma. Ünlü bir ayrıntıyı bile haberde yoksa yazma. ${CLAIM_RULE}${LEAD_TASTE_RULE}${DEATH_LANGUAGE_RULE} Mahkemenin suç adı ("kasten öldürme suçundan tutuklandı") haberde yazdığı gibi söylenebilir.`,
    o.social,
    `SUNUM TARZI (yukarıdaki anlatımı değiştirmez): ${o.style}`,
    // Kategorinin kendi sınırları (sağlıkta korku dili, ekonomide yatırım tavsiyesi yok …) korunur
    ...(!['incident', 'dossier', 'speech', 'disaster', 'sweep'].includes(o.kind) && o.structure?.trim() ? [`KATEGORİYE GÖRE YAPI (içerik sırası ve yasaklar için; cümle kuruluşunda yukarıdaki anlatım geçerli): ${o.structure.trim()}`] : []),
    ...(o.toneHint ? [`KATEGORİ TALİMATI (yukarıdaki kurallarla çelişirse yukarıdaki geçerli): ${o.toneHint}`] : []),
    `Sunucu: ${o.persona.name} (${o.persona.title}).`,
    flowing(o.kind === 'incident' || o.kind === 'dossier' || o.kind === 'general' ? spokenRules : livelyRules),
    JOIN_CHECK,
    'Yanıtı yalnızca JSON ver: {"style":"haber","facts":{"kisiler":"her kişi: adı, yaşı, kimin nesi","sira":["olaylar oluş sırasıyla"],"son_durum":"tek cümle"},"script":"..."}',
  ].filter(Boolean).join('\n\n')
}
/** Önceki haberlerimiz yalnız bilgi olarak verilir; «eskiyi yeniden anlatma» kuralı bu anlatımda geçmez. */
export const flowHistory = (history: string): string =>
  `AYNI OLAYIN SON GÜNLERDEKİ HABERLERİMİZ (dinleyen bunları bilmiyor; olayı baştan anlat):\n${history.split('\n').filter((x) => x.startsWith('- ')).join('\n')}`

const HAD = /(?<!\p{L})\p{L}{2,}m[ıiuü]ş(?:l[ae]r)?[dt][ıiuü](?:l[ae]r)?(?!\p{L})/gu
const verbOf = (s: string) => low(s).replace(/[^\p{L}]+$/u, '').split(/\s+/).pop() ?? ''
/** Cümlenin içeriğinin ne kadarı hemen ardından gelen cümlelerde yeniden söyleniyor (ek farkı sayılmaz) */
function retold(s: string, next: string): number {
  const [X, Y] = [[...contentStems(s)], [...contentStems(next)]]
  return X.filter((w) => Y.some((v) => w === v || (!/\d/.test(w + v) && (w.startsWith(v) || v.startsWith(w))))).length / Math.max(1, X.length)
}
/** «Zanlı tutuklandı. Esra'yı önce çarpıp bıçaklamıştı. Eşini çarpıp bıçaklayan adam tutuklandı.»: aynı olay üç kez açılıyor */
export function retoldOpening(ss: string[]): number {
  if (ss.length < 5) return -1
  return [0, 1].find((k) => {
    const s = ss[k]!
    // ikinci cümlede girişin söylediği de sayılır (kuralla konan girişten sonra kalan eski giriş)
    const next = [...ss.slice(0, k), ...ss.slice(k + 1, k + 4)]
    if (s.length > 90 || !nums(s).every((n) => nums(next.join(' ')).includes(n))) return false
    return retold(s, next.join(' ')) >= 0.8 || (k === 0 && s.length <= 60 && next.slice(0, 2).some((x) => verbOf(x) === verbOf(s) && retold(s, x) >= 0.4))
  }) ?? -1
}
export function dropRetoldOpening(script: string): string {
  let ss = sentencesOf(script)
  for (let k = retoldOpening(ss); k >= 0; k = retoldOpening(ss)) ss = ss.filter((_, n) => n !== k)
  return ss.join(' ')
}

const names = (i: FlowInput & { place?: string | null }) => placeNames(i.place, i.title, i.summary)
/** Giriş: yeri söyleyen, olayı ve gelişmeyi taşıyan tam cümle */
export const flowLead = (first: string, i: FlowInput & { place?: string | null }): boolean =>
  flowKind(i) === 'sweep' ? first.length >= 60 && first.length <= 210 && SWEEP_AREA.test(low(first)) && !/^gözaltına/iu.test(first) && !/darbe,/u.test(low(first)) : ['world', 'followup', 'sport', 'show', 'travel', 'medical', 'human'].includes(flowKind(i) ?? '') ? first.length >= (['sport', 'show'].includes(flowKind(i) ?? '') ? 35 : 50) && first.length <= 230 : flowKind(i) === 'project' ? first.length >= 70 && first.length <= 200 && !first.trim().endsWith('?') : flowKind(i) === 'speech' ? first.length >= 70 && first.length <= 230 && !/[!?]$/.test(first.trim()) && SPEAKER.test(low(first)) : flowKind(i) === 'disaster' ? first.length >= 50 && first.length <= 200 && DISASTER.test(low(first)) : flowKind(i) === 'pocket' ? first.length >= 40 && first.length <= 200 : flowKind(i) !== 'incident' ? first.length >= 60 && first.length <= 230 && (!/!/.test(first) || (flowKind(i) === 'general' && !hasLoss(i))) :
  first.length >= 60 && !/meydana gelen (?:bir )?olayda|(?:edinilen|alınan) bilgi/iu.test(first) && first.length <= 230 && leadPresentsNews(first, names(i))

const DEATH = /hayatını kaybe|hayattan kopar|kurtarılama|can verdi|(?<!\p{L})öl(?:ü|dü|en|üm|dür)|cinaye|cenaze|son yolculu/u
/** Her haberde olan, bilgi taşımayan cümle */
const ROUTINE = /ihbar(?:ı|ın)? (?:üzerine|ardından)[^.]*(?:sevk edil|yönlendiril|geldi)|^soruşturma (?:sürüyor|devam ediyor)|^(?:olayla|kazayla) ilgili (?:soruşturma|inceleme|çalışma)[^.]{0,20}(?:sürüyor|devam ediyor|başlatıldı)|ekipler\p{L}* çalışma başlat|yönelik çalışmalar(?:ı|ının)? (?:sürüyor|devam ediyor)/u
const DATE = /(?<!\d)\d{1,2} (?:ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık)/gu
const UNCONFIRMED = /doğrulanma(?:dı|mış)|resm[iî] (?:bir )?açıklama(?:yla)? (?:yapılmadı|doğrulan|gelmedi)|teyit edilme/u
export function flowFlaws(script: string, i: FlowInput & { place?: string | null }): string[] {
  const ss = sentencesOf(script)
  const had = (script.match(HAD) ?? []).length
  const kind = flowKind(i)
  const dossier = kind !== 'incident'
  const dates = new Set((low(script).match(DATE) ?? [])).size
  const loose = ss.filter((x) => UNCONFIRMED.test(low(x)))
  // «İddiaya göre yangın kundaklama sonucu çıktı» metnin sonunda: girişte söylenmesi gereken neden
  const cause = /kundak/u.test(low(`${i.title} ${i.summary}`)) && /kundak/u.test(low(script)) && !/kundak/u.test(low(ss.slice(0, 2).join(' ')))
  const died = !dossier && DEATH.test(low(i.title)) && ss.length > 2 && !DEATH.test(low(ss.slice(0, 2).join(' ')))
  const claims = (low(script).match(/iddiaya göre|iddialara göre/gu) ?? []).length
  const routine = ss.filter((x) => ROUTINE.test(low(x)))
  const words = ss.reduce((n, s) => n + s.split(/\s+/).length, 0) / Math.max(1, ss.length)
  // Giriş gelişmeyi duyurur, ayrıntısı kendi sırasında gelir: tekrar yalnız girişten sonraki cümlelerde aranır
  const later = new Set(scriptFlaws(ss.slice(1).join(' ')).filter((f) => f.startsWith('event:')))
  return [
    ...(flowLead(ss[0] ?? '', i) ? [] : [`${kind === 'dossier' ? 'flow_case' : kind === 'sweep' ? 'flow_sweep' : kind === 'project' ? 'flow_project' : ['world', 'followup', 'sport', 'show', 'travel', 'medical', 'human'].includes(kind ?? '') ? 'flow_open' : kind === 'speech' ? 'flow_speaker' : kind === 'disaster' ? 'flow_toll' : kind === 'general' || kind === 'pocket' ? 'flow_open' : 'flow_lead'}:${ss[0] ?? ''}`]),
    ...(retoldOpening(ss) >= 0 ? ['flow_twin'] : []),
    ...(kind === 'pocket' && !(ss.slice(0, 3).some((x) => x.includes('?')) && (ss.at(-1) ?? '').includes('?')) ? ['flow_ask'] : []),
    ...(kind === 'project' && /\d+ ada|parsel|(?<!\p{L})kap[’']a|kamuyu aydınlatma/u.test(low(script)) ? ['flow_paper'] : []),
    ...((kind === 'speech' || kind === 'world') && ss.filter((x) => SAID.test(low(x))).length > 3 || kind === 'human' && ss.filter((x) => SAID.test(low(x))).length > 2 || sameStart(ss) ? ['flow_said'] : []),
    ...((kind === 'disaster' || kind === 'speech' || kind === 'project' || kind === 'travel' || kind === 'medical' || (kind === 'world' && !LOSS.test(low(`${i.title} ${i.summary} ${i.body ?? ''}`).replace(NO_LOSS, ' ')))) && !(ss.at(-1) ?? '').includes('?') ? ['flow_close'] : []),
    ...buriedNews(ss),
    ...(cause ? ['flow_cause'] : []),
    ...ss.slice(1, 3).filter(hollowEvent).map((x) => `flow_hollow:${x}`),
    ...(kind === 'incident' && listedNotTold(ss) ? ['flow_listed'] : []),
    ...(kind === 'incident' ? ss.filter(readsList).slice(0, 1).map((x) => `flow_roster:${x}`) : []),
    ...(kind === 'general' || kind === 'incident' ? [echoedPhrase(ss)].filter((x) => x !== null).map((x) => `flow_echo:${x}`) : []),
    ...ss.map(vagueTime).filter((x) => x !== null).slice(0, 1).map((x) => `flow_when:${x}`),
    ...ss.filter(actorMissing).slice(0, 2).map((x) => `flow_actor:${x}`),
    ...(!dossier && hasLoss(i) && /!/.test(ss[0] ?? '') ? ['flow_shout'] : []),
    ...(died ? ['flow_death'] : []),
    ...(claims >= 2 ? ['flow_claim'] : []),
    ...(routine.length >= 2 ? [`flow_routine:${routine.join(' ')}`] : []),
    ...(dossier && dates > 3 ? ['flow_dates'] : []),
    ...(dossier && loose.length ? [`flow_unconfirmed:${loose.join(' ')}`] : []),
    ...(had >= (dossier ? 3 : 2) ? [`flow_tense:${(script.match(HAD) ?? []).slice(0, 4).join(', ')}`] : []),
    ...(ss.length >= 6 && words < 9.5 ? [`flow_choppy:${shortPairs(ss)}`] : []),
    ...scriptFlaws(script).filter((f) => /^(?:repeat|glued|person|alias|barelead):/.test(f) || (!dossier && later.has(f))),
    ...ss.filter((s) => s.split(/\s+/).length > 36).map((s) => `long:${s}`),
  ]
}
/** Düzeltme isteğinde adıyla gösterilen, art arda gelen kısa cümle çiftleri (en çok üç) */
const shortPairs = (ss: string[]): string => {
  const len = (s: string) => s.split(/\s+/).length
  const out: string[] = []
  for (let k = 1; k < ss.length - 1 && out.length < 3; k++) if (len(ss[k]!) + len(ss[k + 1]!) <= 22 && !ss[k + 1]!.includes('?')) out.push(`"${ss[k]} ${ss[++k]}"`)
  return out.join(' ; ')
}
/** «Özel, … Özel, … Özel, …»: aynı adla açılan dört cümle */
const sameStart = (ss: string[]): boolean => {
  const n = new Map<string, number>()
  for (const s of ss) { const w = /^\p{Lu}[\p{L}]+/u.exec(s)?.[0] ?? ''; if (w) n.set(w, (n.get(w) ?? 0) + 1) }
  return Math.max(0, ...n.values()) >= 4
}
/** Dinleyenin anlamayacağı ya da çeviriden kalan sözcük */
const JARGON = /(?<!\p{L})(?:malformasyon|pipa(?!\p{L})|konjenital|anomali|prognoz|etiyoloji|komorbid)\p{L}*/giu
/** «Muğla'nın bu ilçesi»: dinleyen hangi ilçe olduğunu bilemez */
const VAGUE_PLACE = /['’]n?[ıiuü]n (?:bu|söz konusu) (?:il|ilçe|kent|belde|köy|mahalle|şehir|bölge)(?:si|sı|i|ı|ü|u)?(?!\p{L})/iu
/** «Bodrum, 2027 listesinde yer alıyor.»: söyleneni yineleyen kısa kapanış yapay zekâya sorulmadan çıkar */
export function dropEchoClosing(ss: string[]): string[] {
  const last = ss.at(-1) ?? ''
  if (ss.length < 5 || last.includes('?') || last.split(/\s+/).length > 7) return ss
  const before = ss.slice(0, -1).join(' ')
  if ((last.match(/\d+/g) ?? []).some((n) => !before.includes(n))) return ss
  return retold(last, before) >= 0.75 ? ss.slice(0, -1) : ss
}
/** Haberi yan cümleye gömen giriş («hayatını kaybeden X, 62 yaşındaydı») ve ölümü örten söz («durum doğrulandı») */
const buriedNews = (ss: string[]): string[] => [
  ...(/^(?:Bölgede|İlçede|Kentte|Şehirde|Köyde|İlde|Mahallede|Beldede)(?!\p{L})/u.test(ss[0] ?? '') ? [`flow_where:${ss[0]}`] : []),
  ...[...new Set(ss.join(' ').match(JARGON) ?? [])].slice(0, 1).map((w) => `flow_jargon:${w}`),
  ...ss.filter((s) => VAGUE_PLACE.test(s)).slice(0, 1).map((s) => `flow_ref:${s}`),
  ...(/(?:hayatını kaybeden|yaşamını yitiren|ölen|öldürülen|yaralanan|tutuklanan|yakalanan)(?!\p{L}).*(?:yaşındaydı|yaşında|biriydi)[.!]$/u.test(low(ss[0] ?? '')) ? [`flow_buried:${ss[0]}`] : []),
  ...(/(?:tepki gösteren|eleştiren|çağrı yapan|değerlendiren)(?!\p{L}).*(?:açıklama yaptı|açıklamada bulundu|açıklamalarda bulundu|konuştu|paylaşım yaptı)[.!]$/u.test(low(ss[0] ?? '')) ? [`flow_wrap:${ss[0]}`] : []),
  ...ss.filter((s) => /durum(?:u)? (?:doğrulandı|teyit edildi|kesinleşti)/u.test(low(s))).slice(0, 1).map((s) => `flow_vague:${s}`),
]
/** Örneği olmayan türlerde director denetimlerine eklenen anlatım kusurları */
export const guardedFlaws = (script: string, i: FlowInput): string[] => {
  const ss = sentencesOf(script)
  const words = ss.reduce((n, s) => n + s.split(/\s+/).length, 0) / Math.max(1, ss.length)
  const light = !hasLoss(i) && ['sport', 'show'].includes(flowKind(i) ?? '')
  return [...buriedNews(ss), ...(flowLead(ss[0] ?? '', i) || flowKind(i) === 'general' ? [] : [`flow_open:${ss[0] ?? ''}`]), ...(ss.length >= 6 && words < 9.5 ? [`flow_choppy:${shortPairs(ss)}`] : []),
    ...(ss.filter((x) => SAID.test(low(x))).length > (light ? 2 : 3) || sameStart(ss) ? ['flow_said'] : []),
    // Karar ve duyuru haberi («eğitime ara verildi») bu yoldan geçer: boş, yinelenen ve belirsiz söz burada da düzelttirilir
    ...ss.slice(1, 3).filter(hollowEvent).map((x) => `flow_hollow:${x}`),
    ...(flowKind(i) === 'general' ? [...[echoedPhrase(ss)].filter((x) => x !== null).map((x) => `flow_echo:${x}`), ...ss.map(vagueTime).filter((x) => x !== null).slice(0, 1).map((x) => `flow_when:${x}`)] : []),
    ...(light && /(?:açıklanmadı|bilinmiyor|paylaşılmadı|netleşmedi)[.!]?$/u.test(low(ss.at(-1) ?? '')) ? ['flow_close'] : [])]
}
export function flowFix(code: string): string | null {
  const k = code.indexOf(':')
  const v = k < 0 ? '' : code.slice(k + 1)
  switch (k < 0 ? code : code.slice(0, k)) {
    case 'flow_lead': return `giriş haberi sunmuyor: "${v}" İlk cümle 90-190 karakterlik tam bir cümle olsun; ili, kimin başına ne geldiğini ve bugünkü gelişmeyi birlikte söylesin.`
    case 'flow_twin': return 'aynı olay ilk üç cümlede yeniden yeniden açılıyor. Girişte bir kez söyle; ikinci cümleden sonra olayı baştan, oluş sırasıyla anlat.'
    case 'flow_tense': return `olay günceldir ama eski bir olay gibi "-mıştı" ile anlatılmış (${v}). Hepsini "-dı" ile yaz.`
    case 'flow_case': return `giriş dosyayı tanıtmıyor: "${v}" İlk cümle hangi soruşturma olduğunu ve bugün ne kararı çıktığını ünlemsiz, tek tam cümleyle söylesin; kişiler sonra sırayla gelsin.`
    case 'flow_open': return `giriş haberi tam söylemiyor: "${v}" İlk cümle 70-190 karakterlik, ünlemsiz, tek tam cümle olsun; kimin ne yaptığını tam adıyla söylesin.`
    case 'flow_ask': return 'izleyiciyle konuşmuyor. İkinci cümlede haberin yanıtlayacağı tek soruyu sor, sonra yanıtla; metni haberdeki ikileme dayanan kısa bir izleyici sorusuyla bitir.'
    case 'flow_toll': return `giriş afeti ve bilançosunu söylemiyor: "${v}" İlk cümle il ve ilçeyi, hangi afet olduğunu ve bilançonun belli olduğunu söylesin; en çarpıcı rakam hemen ardından kısa bir cümleyle gelsin.`
    case 'flow_close': return 'metin resmî bir cümleyle bitiyor. Haberdeki somut ihtiyaca dayanan, kurum suçlamayan kısa bir izleyici sorusuyla bitir.'
    case 'flow_speaker': return `giriş konuşmayı tanıtmıyor: "${v}" İlk cümle konuşanın görevini, adını ve soyadını, nerede ve hangi gelişmenin ardından konuştuğunu tek tam cümleyle söylesin.`
    case 'flow_said': return 'her açıklama ayrı cümlede "söyledi, belirtti, açıkladı" diye dizilmiş. İlgili açıklamaları tek cümlede topla, bu fiilleri en çok üç kez kullan, cümlelere hep aynı adla başlama, ayrıntı rakamları bırak.'
    case 'flow_project': return `giriş gelişmeyi tanıtmıyor: "${v}" İlk cümle il ve ilçeyle hangi yatırımda gelişme olduğunu tam cümleyle söylesin; karar hemen ardından kısa bir cümleyle gelsin ve bir daha anlatılmasın.`
    case 'flow_paper': return 'resmî evrak ayrıntısı var (ada, parsel, KAP bildirimi). Çıkar; yerine kararın neden alındığını ve ne anlama geldiğini söyle.'
    case 'flow_where': return `giriş neresi olduğunu söylemiyor: "${v}" "Bölgede", "ilçede" yerine il ve ilçenin adını yaz.`
    case 'flow_jargon': return `"${v}" sözcüğünü dinleyen anlamaz; herkesin bildiği Türkçe karşılığını yaz ("malformasyon" → "doğuştan gelen bozukluk", "pipa" → "pipet").`
    case 'flow_ref': return `şu cümlede yer dolambaçlı söylenmiş: "${v}" "X'in bu ilçesi" deme; adını yaz ("Bodrum") ya da yalnız "ilçe" de.`
    case 'flow_buried': return `girişte haber yan cümlede kalmış, yüklem yaşı söylüyor: "${v}" Kişiyi il, ilçe, yaş ve adıyla tanıt, olayı yüklemde söyle ("… hayatını kaybetti").`
    case 'flow_wrap': return `giriş yalnız "açıklama yaptı" diyor, asıl haber yan cümlede: "${v}" Kişiyi görevi ve tam adıyla başa al, tepkiyi yüklemde söyle ("… kararlarına tepki gösterdi").`
    case 'flow_vague': return `şu cümle ne olduğunu söylemiyor: "${v}" Neyin belirlendiğini açıkça yaz ("… olay yerinde yaşamını yitirdiği belirlendi").`
    case 'flow_sweep': return `giriş operasyonu tanıtmıyor: "${v}" İlk cümle kaç ilde, neye karşı operasyon düzenlendiğini tam cümleyle söylesin; şüpheli ya da gözaltı sayısı ilk iki cümlede olsun.`
    case 'flow_dates': return 'çok fazla tarih var. En çok üç gün adı kalsın; bugünkü kararların gününü yazma.'
    case 'flow_unconfirmed': return `doğrulanmamış iddiayı metinden çıkar: "${v}"`
    case 'flow_cause': return 'olayın nedeniyle ilgili şüphe (kundaklama) sona kalmış. İkinci cümlede kısaca söyle; sonda yalnız soruşturmayı kimin yürüttüğünü anlat.'
    case 'flow_hollow': return `şu cümle yeni bilgi vermiyor: "${v}" Zamanı, olayın nasıl olduğunu anlatan sonraki cümleye bağla ("Olay, akşam saatlerinde … eve yıldırım düşmesiyle meydana geldi.").`
    case 'flow_listed': return 'haberin cümlelerini bağlamadan sıralamışsın. Olayı kendi cümlelerinle 5-6 cümlede baştan anlat; aynı kişinin art arda eylemlerini tek cümlede bağla ("… saklayan sürücü, … çalışırken yakalandı"). Kişinin nasıl yakalandığı gibi olayın en canlı ayrıntısını atlama.'
    case 'flow_echo': return `"${v}" sözü iki cümlede de geçiyor. Aynı bilgiyi iki kez söyleme; ikinci cümleyi yeni bilgiyle kur ya da iki cümleyi birleştir ("Kararın yalnızca … kapsadığı belirtilirken, … de ara verildiği hatırlatıldı.").`
    case 'flow_when': return `"${v}" belirsiz bir zaman. Haberdeki tarihi söyle; tarih yoksa zamanı hiç söyleme.`
    case 'flow_roster': return `kişiler haber gibi anlatılmıyor, liste okunuyor: "${v}" Olayı yüklemde söyle ("Çıkan arbedede polis memuru … ile …, … ve … yaralandı."); tedaviyi ve gözaltını bir sonraki cümlede birbirine bağla ("Hastaneye kaldırılan yaralılar tedavi altına alınırken, polis … gözaltına aldı.").`
    case 'flow_actor': return `şu cümlede eylemi kimin yaptığı yok: "${v}" Özneyi ekle ya da "… saklayan sürücü" diye sonraki eyleme bağla.`
    case 'flow_shout': return 'ilk cümle ünlemle bitiyor. Nokta koy, ağırbaşlı söyle.'
    case 'flow_death': return 'olayda ölüm var ama girişte söylenmiyor. İlk iki cümlede kaç kişinin hayatını kaybettiğini, kaç kişinin yaralandığını söyle.'
    case 'flow_claim': return '"İddiaya göre" birden çok kez geçiyor, aynı eylem yeniden anlatılıyor. Bir kez kullan, olayı bir kez anlat.'
    case 'flow_routine': return `her haberde olan cümleleri çıkar: "${v}" Yerine haberdeki somut ayrıntıyı ver; son cümle zanlının ya da yaralının son durumu olsun.`
    case 'flow_choppy': return `cümleler kopuk ve kısa.${v ? ` Şu cümle çiftlerini birer cümleye indir: ${v}.` : ''} Birbirinin devamı olan bilgileri "… olan", "… ederken", "ardından", "… üzerine", "… belirten X" ile bağla; toplam cümle sayısı en az iki azalsın, hiçbir bilgi değişmesin. Bir kişinin sözünü ya da işini başkasına bağlama; ilgisiz iki bilgi ayrı kalsın.`
    default: return null
  }
}
