/** VOICE DIRECTOR (26 Ara 2026 master talimatı, bölüm 18): profil, aşama, iddia, plan ve ses uyarlaması. AI / TTS çağrısı yok. */
import { describe, expect, it } from 'vitest'
import { DEFAULT_CATEGORIES } from '@/constants/config'
import { directReel } from '../director'
import { newsProsodySsml } from '../newsProsody'
import { toSpokenTurkish } from '../ttsNormalize'
import { DEFAULT_PERSONAS } from '../personas'
import { claimLedger, clicheIn, factProblem } from './claims'
import { buildDirection, deliverySupport, directionProblem, directionStyle, pausesFor, voiceCapabilities } from './direction'
import { detectStatus, statusConflict } from './eventStatus'
import { VOICE_DURATIONS, VOICE_DURATION_IDS, VOICE_OPTIONS_DEFAULT, durationProblem, parseVoiceOptions } from './options'
import { CATEGORY_PROFILE, baseCategory, routeVoiceProfile } from './profileRouter'
import { PROFILE_FIXTURES } from './profiles.fixture'
import { VOICE_PROFILES, VOICE_PROFILE_IDS, type VoiceProfileId } from './profiles'
import { voiceEditorBrief } from './prompt'
import { SCENARIOS } from './scenarios.fixture'

type Id = keyof typeof PROFILE_FIXTURES
/** Talimattaki 50 kurgu haberin sitedeki kategorisi; beklenen profil anahtardır. */
const CATEGORY: Record<Id, string> = {
  BREAKING: 'son-dakika', FIRE_ONGOING: 'yerel-yangin', FIRE_CONTROLLED: 'yangin', TRAFFIC_MINOR: 'trafik-kazasi', TRAFFIC_SEVERE: 'yerel-trafik-kazasi', POLICE_OPERATION: 'asayis', COURT: 'gundem', MISSING_PERSON: 'yerel-gundem',
  MUNICIPAL: 'yerel-gundem', OUTAGE: 'yerel-duyuru', LOCAL_POLITICS: 'yerel-siyaset', NATIONAL_POLITICS: 'siyaset', POLITICAL_STATEMENT: 'siyaset', DIPLOMACY: 'dunya', CONFLICT: 'dunya', DISASTER: 'deprem', WEATHER: 'meteoroloji',
  HEALTH: 'saglik', HOUSEHOLD_ECONOMY: 'ekonomi', FINANCE: 'borsa', BUSINESS: 'ekonomi', EMPLOYMENT: 'is-kariyer', TECHNOLOGY: 'teknoloji', AI_SCIENCE: 'bilim', CYBER_SECURITY: 'teknoloji', EDUCATION: 'egitim', FOOTBALL_RESULT: 'futbol',
  FOOTBALL_TRANSFER: 'futbol', MATCH_PREVIEW: 'futbol', OTHER_SPORTS: 'voleybol', MAGAZINE: 'magazin', CULTURE: 'kultur', TOURISM: 'turizm', LIFESTYLE: 'yasam', ASTROLOGY: 'astroloji', ENVIRONMENT: 'cevre-iklim', AGRICULTURE: 'tarim',
  ANIMAL: 'yasam', HISTORY: 'tarih', OBITUARY: 'gundem', ANALYSIS: 'gundem', FACT_CHECK: 'gundem', HUMAN_STORY: 'yasam', CHILD_FAMILY: 'anne-cocuk', FOOD_RECALL: 'saglik', HOMICIDE: 'asayis', SUICIDE_PREVENTION: 'saglik', HOUSING: 'emlak-konut',
  VIRAL: 'yasam', FAITH: 'din-inanc',
}
const route = (categoryId: string, title: string, extra: Partial<Parameters<typeof routeVoiceProfile>[0]> = {}) => routeVoiceProfile({ categoryId, title, ...extra })
const src = (title: string, body = '') => ({ title, summary: '', body })

describe('50 profil', () => {
  it('50 profil ve bir nötr yedek vardır; değerler geçerlidir', () => {
    expect(VOICE_PROFILE_IDS).toHaveLength(51)
    expect(new Set(VOICE_PROFILE_IDS.map((id) => VOICE_PROFILES[id].no)).size).toBe(51)
    for (const id of VOICE_PROFILE_IDS) {
      const p = VOICE_PROFILES[id]
      expect(p.wpm[0]).toBeLessThan(p.wpm[1])
      for (const k of ['label', 'tone', 'hook', 'avoid', 'evidence'] as const) expect(p[k].length).toBeGreaterThan(5)
    }
  })
  it('yetişkin yaşı çocuk sayılmaz, çocuk yaşı sayılır', () => {
    for (const age of [18, 21, 47, 68]) expect(route('yerel-asayis', `${age} yaşındaki sürücü kazada yaralandı`).review).not.toContain('çocuk')
    for (const age of [4, 10, 17]) expect(route('yerel-asayis', `${age} yaşındaki öğrenci kazada yaralandı`).review).toContain('çocuk')
  })
  it.each(Object.keys(PROFILE_FIXTURES) as Id[])('%s: kurgu haber doğru profile gider, planı geçerlidir', (id) => {
    const f = PROFILE_FIXTURES[id]
    const r = route(CATEGORY[id], f.facts, { summary: f.spoken })
    expect(r.profile).toBe(id)
    const d = buildDirection(f.spoken, r, src(f.facts, f.spoken))
    expect(directionProblem(d)).toBeNull()
    expect(d.sentences).toHaveLength(f.sentences)
    expect(d.sentences.at(-1)!.pauseAfterMs).toBe(0)
    expect(d.claims.every((c) => c.status === 'matched')).toBe(true)
    expect(factProblem(f.spoken, src(f.facts, f.spoken))).toBeNull()
    expect(clicheIn(f.spoken)).toBeNull()
  })
  it('sitedeki her kategorinin açık bir karşılığı vardır', () => {
    const missing = DEFAULT_CATEGORIES.map((c) => c.id).filter((id) => !(baseCategory(id) in CATEGORY_PROFILE))
    expect(missing).toEqual([])
  })
  it('bilinmeyen kategori nötr profile düşer ve bildirilir; editör seçebilir', () => {
    expect(route('olmayan-kategori', 'Kentte yeni gelişme')).toMatchObject({ profile: 'GENERAL_NEWS_NEUTRAL', fallback: true })
    expect(route('olmayan-kategori', 'Kentte yeni gelişme', { profile: 'HISTORY' })).toMatchObject({ profile: 'HISTORY', fallback: false, manual: true })
  })
  it('en hassas sınır kazanır: ölümlü haberde elle seçilen enerjik profil yoğunluğu ve hızı yükseltemez', () => {
    const r = route('futbol', 'Eski futbolcu hayatını kaybetti', { profile: 'FOOTBALL_RESULT' })
    expect(r).toMatchObject({ intensity: 1, grave: true, risk: 'HIGH' })
    expect(r.wpm[1]).toBeLessThanOrEqual(148)
    expect(buildDirection('Eski futbolcu hayatını kaybetti. Cenazesi yarın.', r).sentences[0]!.endContour).toBe('fall')
  })
  it('«can kaybı yok» ölüm haberi sayılmaz', () => {
    expect(route('yangin', 'Fabrikada yangın çıktı, can kaybı yok').review).not.toContain('vefat')
  })
  it('inceleme isteyen konular işaretlenir', () => {
    expect(route('asayis', 'Şüpheli gözaltına alındı').review).toContain('adli isnat')
    expect(route('siyaset', 'Muhalefet lideri bakanı yolsuzlukla suçladı').review).toContain('siyasi iddia')
    expect(route('gundem', 'Genç intihar etti').profile).toBe('SUICIDE_PREVENTION')
  })
})

describe('olay aşaması', () => {
  it.each([
    ['Depoda çıkan yangını söndürme çalışmaları sürüyor', 'FIRE_ONGOING'],
    ['Ormandaki yangın kontrol altına alındı', 'FIRE_CONTROLLED'],
    ['Yangın kontrol altına alındı, soğutma sürüyor', 'FIRE_COOLING'],
    ['İtfaiye yangını söndürdü', 'FIRE_EXTINGUISHED'],
    ['Transfer: kulüp genç oyuncuyla ilgileniyor', 'TRANSFER_INTEREST'],
    ['Transfer görüşmeleri başladı', 'TRANSFER_TALKS'],
    ['Transferde kulüp oyuncuyla anlaşmaya vardı', 'TRANSFER_AGREED'],
    ['Yeni transfer sözleşmeyi imzaladı', 'TRANSFER_SIGNED'],
    ['Savcılık soruşturma başlattı', 'JUDICIAL_ALLEGATION'],
    ['Şüpheli gözaltına alındı', 'JUDICIAL_DETAINED'],
    ['Şüpheli tutuklandı', 'JUDICIAL_ARRESTED'],
    ['Mahkeme sanığa 5 yıl hapis cezası verdi', 'JUDICIAL_CONVICTED'],
    ['Kanun teklifi Meclis’e sunuldu', 'LAW_PROPOSAL'],
    ['Kanun teklifi komisyonda görüşülüyor', 'LAW_COMMITTEE'],
    ['Kanun Meclis’te kabul edildi', 'LAW_PASSED'],
    ['Yeni yönetmelik yürürlüğe girdi', 'LAW_IN_FORCE'],
  ])('%s → %s', (t, id) => expect(detectStatus(t)?.id).toBe(id))
  it('istenen ya da beklenen aşama gerçekleşmiş sayılmaz', () => {
    expect(detectStatus('Savcı sanık için 10 yıl hapis cezası istedi')?.id).not.toBe('JUDICIAL_CONVICTED')
    expect(detectStatus('Yangın henüz kontrol altında değil')?.id).not.toBe('FIRE_CONTROLLED')
  })
  it('haberden ileri aşama yakalanır, aynı ya da geri aşama yakalanmaz', () => {
    expect(statusConflict('Yangın söndürüldü.', 'Yangın kontrol altına alındı.')?.said.id).toBe('FIRE_EXTINGUISHED')
    expect(statusConflict('Şüpheli tutuklandı.', 'Polis şüpheliyi gözaltına aldı.')?.said.id).toBe('JUDICIAL_ARRESTED')
    expect(statusConflict('Yangın söndürüldü.', 'İtfaiye yangını kısa sürede söndürdü.')).toBeNull()
    expect(statusConflict('Şüpheli gözaltına alındı.', 'Yakalanan şüpheli tutuklandı.')).toBeNull()
  })
})

describe('iddia denetimi', () => {
  const news = src('Antalya’da depoda yangın', 'Antalya’da 26 Aralık’ta bir depoda yangın çıktı. Zarar yüzde 12 arttı. 30 itfaiyeci görev yaptı. Başkan “Ekiplerimiz sahada çalışıyor” dedi.')
  it.each([
    ['yanlış aşama', 'Depodaki yangın söndürüldü.'],
    ['kaynaksız kamera', 'O anlar kameraya yansıdı.'],
    ['kaynaksız can kaybı yok', 'Olayda can kaybı yok.'],
    ['kaynaksız yaralı yok', 'Yangında yaralanan olmadı.'],
    ['yanlış tarih', 'Yangın 25 Aralık’ta çıktı.'],
    ['yanlış alıntı', 'Başkan “Her şey kontrolümüz altında” dedi.'],
    ['yüzde / miktar karışması', 'Zarar yüzde 30 arttı.'],
  ])('%s durdurulur', (_, t) => expect(factProblem(t, news)).toBeTruthy())
  const seen = (haber: string, metin = 'O anlar kameraya yansıdı.') => factProblem(metin, src('Olay', haber))
  it.each([
    'Yangında 7 kişinin dumandan etkilendiği kaydedildi.',
    'Yetkili, çalışmaların sürdüğünü kaydederek teşekkür etti.',
    'YouTube uygulamasına video oynatma özelliği geldi.',
    'Vali, aileyle telefonda görüntülü görüştü.',
    'Bu haberin videosunu izle. 120 görüntüleme.',
    'Aramada 2 bilgisayar ve 1 kamera kayıt cihazı ele geçirildi.',
    'Otomobil yalnızca kameralara dayalı görüntüleme sistemiyle çalışıyor.',
    'Bakan, kameraların karşısına geçti.',
  ])('kamera kaydı sayılmaz: %s', (h) => expect(seen(h)).toBe('Haberde kamera görüntüsünden söz edilmiyor.'))
  it.each([
    'Kazanın anı güvenlik kamerası tarafından kaydedildi.',
    'Güvenlik kamerasına da yansıyan kazada iki kişi yaralandı.',
    'Operasyon anı kamerada.',
    'Ekipler çevredeki güvenlik kamerası görüntülerini inceledi.',
    'Olayın görüntüleri, işyerlerinin güvenlik kameralarına yansıdı.',
    'O anlar çevredekilerin cep telefonuyla görüntülendi.',
    'Vatandaşın cep telefonuyla kaydettiği görüntüler paylaşıldı.',
    'Kaza anı cep telefonuyla kaydedildi.',
  ])('kamera kaydı sayılır: %s', (h) => expect(seen(h)).toBeNull())
  it('«güvenlik kamerası» diyen metin için haberde kamera geçmeli; aynı iddianın başka söylenişleri de yakalanır', () => {
    const phone = 'Kaza anı cep telefonuyla görüntülendi.'
    expect(seen(phone, 'Kaza güvenlik kamerasına yansıdı.')).toBeTruthy()
    for (const t of ['O anları güvenlik kamerası kaydetti.', 'Kaza güvenlik kamerasına da yansıdı.', 'Kazanın kamera görüntüleri ortaya çıktı.', 'Kaza kameralara yansıdı.']) expect(seen('Kazada iki kişinin yaralandığı kaydedildi.', t)).toBeTruthy()
  })
  it('haberde yazan bilgi durdurulmaz', () => {
    expect(factProblem('Antalya’da 26 Aralık’ta bir depoda yangın çıktı. Zarar yüzde 12 arttı. Başkan "Ekiplerimiz sahada çalışıyor" dedi.', news)).toBeNull()
    expect(factProblem('Kazada can kaybı yaşanmadı.', src('Kaza', 'Kazada can kaybı olmadı.'))).toBeNull()
  })
  it('her cümle haberdeki karşılığıyla eşlenir; dayanaksız cümle işaretlenir', () => {
    const c = claimLedger('Antalya’da bir depoda yangın çıktı. Uzaylılar gökyüzünden yeşil ışıklar saçtı.', news)
    expect(c[0]).toMatchObject({ id: 'c1', status: 'matched' })
    expect(c[1]).toMatchObject({ status: 'unsupported', sourceRef: null })
  })
  it('klişe yakalanır', () => {
    expect(clicheIn('Bomba transfer bitti.')).toBe('bomba transfer')
    expect(clicheIn('Şok cihazıyla hayata döndü.')).toBeNull()
  })
  it('AI metninde dayanaksız ara cümle okunmaz; giriş dayanaksızsa haberden derlenen metin okunur', async () => {
    const input = { title: 'Antalya’da depoda yangın çıktı', summary: 'Antalya’da bir depoda yangın çıktı. Ekipler alevlere müdahale ediyor.', body: 'Yangının çıkış nedeni araştırılıyor. Mahalle sakinleri tahliye edildi.', categoryId: 'yangin', categoryLabel: 'Yangın', place: 'Antalya' }
    const write = (script: string) => directReel(input, DEFAULT_PERSONAS[0]!, async () => JSON.stringify({ style: 'haber', script }))
    const mid = await write('Antalya’da bir depoda yangın çıktı. Ekipler alevlere müdahale ediyor. O anlar kameraya yansıdı. Mahalle sakinleri tahliye edildi. Yangının nedeni araştırılıyor.')
    expect(mid.source).toBe('ai')
    expect(mid.voiceText).not.toMatch(/kamera/)
    const lead = await write('Antalya’da depodaki yangın söndürüldü. Ekipler alevlere müdahale etti. Mahalle sakinleri tahliye edildi. Yangının nedeni araştırılıyor.')
    expect(lead.voiceText).not.toMatch(/söndürüldü/)
  })
})

describe('cümle planı', () => {
  const r = route('yangin', 'Depoda yangın çıktı')
  const text = 'Depoda yangın çıktı. Ekipler alevlere müdahale ediyor. Yangının nedeni henüz belirlenemedi.'
  it('duraklar talimattaki aralıktadır, vurgu metinden seçilir', () => {
    const d = buildDirection(text, r)
    expect(d.sentences.map((s) => s.text).join(' ')).toBe(text)
    expect(d.sentences.map((s) => s.pauseAfterMs)).toEqual([300, 270, 0])
    expect(d.sentences.map((s) => s.startTone)).toEqual(['canli', 'dogal', 'kapanis'])
    for (const s of d.sentences) for (const e of s.emphasis) expect(s.text).toContain(e)
  })
  it('sözleşmeye uymayan plan kullanılmaz', () => {
    const d = buildDirection(text, r)
    expect(directionProblem({ ...d, displayText: 'Başka metin.' })).toBeTruthy()
    expect(directionProblem({ ...d, profileId: 'YOK' as VoiceProfileId })).toBeTruthy()
    expect(directionProblem({ ...d, sentences: d.sentences.map((s) => ({ ...s, startTone: 'cigliks' as never })) })).toBeTruthy()
    expect(directionProblem({ ...d, sentences: d.sentences.map((s) => ({ ...s, emphasis: ['olmayan'] })) })).toBeTruthy()
    expect(directionProblem(buildDirection('[Heyecanlı] Yangın çıktı.', r))).toBeTruthy()
  })
  it('süre tahmini talimattaki hesapla aynıdır (70 sözcük, 155 sözcük/dk, 1,4 sn durak ≈ 28,5 sn)', () => {
    const w = Array.from({ length: 70 }, () => 'ev').join(' ')
    const d = buildDirection(`${w}.`, { ...r, wpm: [150, 160] })
    expect(d.estimatedSeconds).toBe(27)
    expect(Math.abs((70 / 155) * 60 + 1.4 - 28.5)).toBeLessThan(0.1)
  })
  it('süre seçimi: karakter sınırı süreye uyar, tolerans dışı uyarılır', () => {
    for (const id of VOICE_DURATION_IDS) expect(durationProblem(Math.round(VOICE_DURATIONS[id].limit / 14), id)).toBeNull()
    expect(durationProblem(48, 'standard')).toBeNull()
    expect(durationProblem(55, 'standard')).toBeTruthy()
  })
  it('seçenekler yalnız geçerliyse taşınır; varsayılan seçenekler değişmez', () => {
    expect(parseVoiceOptions({})).toEqual(VOICE_OPTIONS_DEFAULT)
    expect(parseVoiceOptions({ profile: 'FIRE_ONGOING', duration: 'flash', pauses: true })).toMatchObject({ profile: 'FIRE_ONGOING', duration: 'flash', pauses: true })
    expect(parseVoiceOptions({ profile: 'constructor', duration: 'x', pauses: 'evet' })).toEqual(VOICE_OPTIONS_DEFAULT)
  })
  it('yazım talimatı profili ve aşamayı taşır', () => {
    const b = voiceEditorBrief({ ...VOICE_OPTIONS_DEFAULT, duration: 'quick' }, 'yangin', r)
    expect(b).toContain(VOICE_PROFILES.FIRE_ONGOING.tone)
    expect(b).toContain('Yangın sürüyor')
    expect(b).toContain('20-30 saniye')
  })
})

describe('ses uyarlaması', () => {
  it('duraklar yalnız istenince ve son cümle dışında eklenir; metin kaçışlıdır', () => {
    const t = 'Birinci <b>cümle</b>. İkinci & cümle. Son cümle.'
    const ssml = newsProsodySsml(t, 'lively', { leadMs: 300, midMs: 9999 })!
    expect(ssml.match(/<break time="\d+ms"\/>/g)).toEqual(['<break time="300ms"/>', '<break time="650ms"/>'])
    expect(ssml).toContain('&lt;b&gt;')
    expect(ssml).toContain('&amp;')
    expect(ssml.replace(/<break[^>]*>|<\/?speak>/g, '')).not.toMatch(/[<>]/)
    expect(newsProsodySsml(t, 'lively')!.match(/<break/g)).toHaveLength(1)
  })
  it('yetenek kaydı: desteklenmeyen ses için «uygulanır» denmez', () => {
    expect(voiceCapabilities('tr-TR-Wavenet-D')).toMatchObject({ ssml: true, breaks: true, emphasis: null })
    expect(voiceCapabilities('tr-TR-Chirp3-HD-Kore')).toMatchObject({ ssml: false, breaks: false })
    expect(voiceCapabilities('api:onysoft|ema/ema-lightning|ema')).toMatchObject({ ssml: false, breaks: false, rate: true })
    expect(voiceCapabilities('api:speechify|simba-3.5|elif').rate).toBe(false)
    expect(voiceCapabilities(null, true)).toMatchObject({ stylePrompt: true, breaks: false })
    expect(deliverySupport(voiceCapabilities('tr-TR-Chirp3-HD-Kore'))).toMatch(/almaz/)
  })
  it('yönetmen notu okunan metne girmez', () => {
    const r = route('asayis', 'Şüpheli gözaltına alındı')
    const d = buildDirection('Şüpheli gözaltına alındı. Soruşturma sürüyor.', r)
    expect(d.spokenText).not.toContain(directionStyle(r))
    expect(d.spokenText).not.toMatch(/Durak|Vurgu|ms/)
    expect(pausesFor(r)).toEqual({ leadMs: 330, midMs: 300 })
  })
  it.each([
    ['Oran %1,2 oldu.', 'yüzde bir virgül iki'],
    ['Toplantı saat 09.30’da başlayacak.', 'dokuz otuz'],
    ['Maç 2-1 bitti.', 'iki bir'],
    ['Tarih 26.12.2026 olarak açıklandı.', 'yirmi altı Aralık iki bin yirmi altı'],
  ])('sayı okunuşu: %s', (t, want) => expect(toSpokenTurkish(t, null, { exact: true })).toContain(want))
})

describe('yanlış profil örnekleri', () => {
  it.each([
    ['meteoroloji', 'Meteoroloji’den sel uyarısı', '', 'WEATHER'],
    ['yerel-gundem', 'İlçede sel felaketi: evleri su bastı', 'Sağanak nedeniyle dereler taştı.', 'DISASTER'],
    ['futbol', 'Galatasaray 2-1 kazandı', 'Sarı kırmızılılar haftaya deplasmana gidecek.', 'FOOTBALL_RESULT'],
    ['magazin', 'Ünlü oyuncu aşk yangınını anlattı', '', 'MAGAZINE'],
    ['ekonomi', 'Akaryakıta zam geldi', '', 'HOUSEHOLD_ECONOMY'],
    ['yerel-asayis', 'Tartışmada bıçaklanan kişi hayatını kaybetti', '', 'HOMICIDE'],
    // 26 Ara 2026 gerçek haber denemesi
    ['yerel-asayis', "Ceviz toplamaya giden 68 yaşındaki çiftçi su kuyusunda hayatını kaybetti", 'Kayıp ihbarı üzerine aranan çiftçi kuyuda hayatını kaybetmiş halde bulundu.', 'OBITUARY'],
    ['yerel-asayis', 'Sobadan sızan gazdan zehirlenen 4 kişilik aile hayatını kaybetti', '', 'OBITUARY'],
    ['yerel-asayis', 'Kuyuda cansız bedeni bulunan kişinin öldürüldüğü belirlendi', 'Bir şüpheli gözaltına alındı.', 'HOMICIDE'],
    ['yerel-asayis', 'Kayıp tamircinin yanmış cansız bedenine ormanlık alanda ulaşıldı', '', 'HOMICIDE'],
    ['futbol', 'Samsunspor, devre arası kampında Young Boys ile hazırlık maçı yapacak', '', 'MATCH_PREVIEW'],
    ['futbol', 'Samsunspor hazırlık maçını 2-0 kazandı', '', 'FOOTBALL_RESULT'],
    ['yerel-asayis', 'Pikabın çarptığı 18 yaşındaki genç kız hayatını kaybetti', 'Sürücü gözaltına alındı.', 'TRAFFIC_SEVERE'],
    ['yerel-asayis', '15 yıl önce kaybolan kadının soruşturmasında 4 şüpheli tutuklandı', '', 'POLICE_OPERATION'],
    ['yerel-asayis', 'Kayıp Alzheimer hastası bulundu', '', 'MISSING_PERSON'],
    ['asayis', 'Sanayicinin mirasında sahte imza iddiası savcılığa taşındı', 'Hayatını kaybeden sanayicinin mirasçıları soruşturma istedi.', 'POLICE_OPERATION'],
    ['dunya', "Erdoğan, Guterres'e teşekkür etti", 'Görüşmede ateşkes çabaları da ele alındı.', 'DIPLOMACY'],
    ['asayis', "Öğrenciye istismar davasında sanık savunma yaptı", '', 'COURT'],
    ['yerel-asayis', 'Çöken binada 3 kişi hayatını kaybetti', 'Firma sahibi gözaltına alındı.', 'DISASTER'],
    ['gundem', 'Otomobil tırla çarpıştı: 2 kişi hayatını kaybetti', '', 'TRAFFIC_SEVERE'],
    ['tarih', 'Atatürk’ün ölümünün yıl dönümünde sergi', '', 'HISTORY'],
  ])('%s: %s → %s%s', (categoryId, title, summary, want) => expect(route(categoryId, title, { summary }).profile).toBe(want))
})

describe('yanlış alarm', () => {
  it.each(SCENARIOS.map((s) => [s.title, s] as const))('%s: doğru taslak durdurulmaz', (_, s) => {
    expect(factProblem(s.draft, { title: s.title, summary: s.summary, body: s.body })).toBeNull()
  })
})

it('mahkeme haberinin AI metninde ünlem kalmaz', async () => {
  const r = await directReel({ title: 'Mahkeme sanığa 5 yıl hapis cezası verdi', summary: 'Bursa’da mahkeme, sanığa 5 yıl hapis cezası verdi.', body: 'Karar oy birliğiyle alındı. Sanığın avukatı karara itiraz edecek.', categoryId: 'gundem', categoryLabel: 'Gündem', place: 'Bursa' }, DEFAULT_PERSONAS[0]!, async () => JSON.stringify({ style: 'haber', script: 'Bursa’da mahkeme, sanığa 5 yıl hapis cezası verdi! Karar oy birliğiyle alındı. Sanığın avukatı karara itiraz edecek.' }))
  expect(r.source).toBe('ai')
  expect(r.voiceText).not.toContain('!')
})
