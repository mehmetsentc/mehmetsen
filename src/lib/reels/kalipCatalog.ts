/**
 * KALIP ŞABLONLARI (10 Ara 2026) — onaylanan şablon önerilerinin (reports/sablon-onerileri) video motorundaki karşılığı.
 * Saf modül (istemci + sunucu + test). Her şablon ortak bir düzenin (KalipLayout) kategori rengi ve
 * sabit etiketleriyle tanımıdır; çizim newsStyles9.ts, haberden bilgi kalipFacts.ts.
 *
 * Kural: haber metninde olmayan bilgi çizilmez. Düzen ihtiyacı olan bilgiyi bulamazsa sade alt banda düşer
 * (newsStyles9 → kalipResolve). Polis ışığı şablona bağlı değildir; yalnız cinayet haberinde konu kuralıyla yanar.
 *
 * İlk tur (10 Ara 2026): Asayiş, Futbol, Spor, Meteoroloji, Deprem, Yerel, Ekonomi — 84 şablon.
 */

export type KalipCat = 'asayis' | 'futbol' | 'spor' | 'meteo' | 'deprem' | 'yerel' | 'ekonomi'

/** Ortak düzenler (çizim ailesi). */
export const KALIP_LAYOUTS = [
  'bant', 'flas', 'sade', 'manset', 'soz', 'canli', 'kartpostal', 'plaka', 'kamera', 'muhur', 'polaroid',
  'rakam', 'gosterge', 'grafik', 'gol', 'imza',
  'liste', 'duyuru', 'tablo', 'sira', 'fikstur', 'akis', 'hesap',
  'pano', 'skor', 'karsi', 'harita', 'dosya', 'uyari', 'cubuk', 'alinti', 'hava', 'kayan', 'takvim', 'oncesonra', 'rota', 'kadro',
] as const
export type KalipLayout = (typeof KALIP_LAYOUTS)[number]

export type KalipLook = { bg: string; panel: string; accent: string; ink: string; sub: string }

export type KalipDef = {
  /** şablon kimliği: k_{kategori}_{sıra} */
  id: `k_${string}`
  cat: KalipCat
  /** alt tür anahtarı (öneri için) */
  sub: string
  /** galeride görünen alt tür adı */
  subLabel: string
  name: string
  note: string
  layout: KalipLayout
  /** düzenin sabit yazıları (etiket, damga metni, sütun başlıkları …) */
  opt?: { kicker?: string; stamp?: string; cols?: string[]; level?: string; icon?: string }
  music: 'sakin' | 'modern' | 'akustik' | 'kurumsal' | 'enerjik' | 'lofi' | 'none'
}

export const KALIP_CAT_LABEL: Record<KalipCat, string> = {
  asayis: 'Asayiş',
  futbol: 'Futbol',
  spor: 'Spor',
  meteo: 'Meteoroloji',
  deprem: 'Deprem',
  yerel: 'Yerel haberler',
  ekonomi: 'Ekonomi',
}

export const KALIP_LOOK: Record<KalipCat, KalipLook> = {
  asayis: { bg: '#121418', panel: '#2B2F36', accent: '#E0A100', ink: '#FFFFFF', sub: '#C9CDD4' },
  futbol: { bg: '#06140C', panel: '#0A5A2E', accent: '#C6F432', ink: '#FFFFFF', sub: '#D6E8DC' },
  spor: { bg: '#08180F', panel: '#0B7A3B', accent: '#FFC233', ink: '#FFFFFF', sub: '#D6E8DC' },
  meteo: { bg: '#051A33', panel: '#0067C5', accent: '#FFC233', ink: '#FFFFFF', sub: '#CFE2F5' },
  deprem: { bg: '#1A0D08', panel: '#8B2E16', accent: '#FFC233', ink: '#FFFFFF', sub: '#F1D9CF' },
  yerel: { bg: '#1F120A', panel: '#B5541C', accent: '#FFE0B2', ink: '#FFFFFF', sub: '#F3DCC9' },
  ekonomi: { bg: '#0E1116', panel: '#1C222B', accent: '#F2A900', ink: '#FFFFFF', sub: '#C9CDD4' },
}

type Row = [layout: KalipLayout, sub: string, subLabel: string, name: string, note: string, music: KalipDef['music'], opt?: KalipDef['opt']]

const ROWS: Record<KalipCat, Row[]> = {
  asayis: [
    ['bant', 'cinayet', 'Cinayet', 'Olay yeri', 'Tam ekran görüntü, alt bantta başlık ve yer; cinayet haberinde polis ışığı.', 'sakin', { kicker: 'Olay yeri' }],
    ['dosya', 'cinayet', 'Cinayet', 'Soruşturma dosyası', 'Dosya kartında olay, yer, şüpheli ve durum satırları.', 'sakin', { kicker: 'Soruşturma' }],
    ['akis', 'cinayet', 'Cinayet', 'Saat saat olay', 'Haberde geçen saatlerle olay akışı.', 'sakin', { kicker: 'Olay akışı' }],
    ['sade', 'olum', 'Ölüm', 'Sade vefat bildirimi', 'Müziksiz, sade siyah kart; renk ve efekt yok.', 'none'],
    ['harita', 'kaza', 'Ölüm / trafik kazası', 'Kaza konumu', 'Türkiye haritasında olay yerinin ili.', 'sakin', { kicker: 'Kaza' }],
    ['kamera', 'hirsizlik', 'Hırsızlık', 'Güvenlik kamerası', 'Gri tonlu görüntü, kayıt çerçevesi ve tarih.', 'sakin', { kicker: 'Hırsızlık' }],
    ['muhur', 'hirsizlik', 'Hırsızlık', 'Gözaltı mührü', 'Görüntü üzerine çapraz «GÖZALTI» mührü.', 'sakin', { kicker: 'Operasyon', stamp: 'GÖZALTI' }],
    ['rakam', 'uyusturucu', 'Uyuşturucu', 'Ele geçirilen miktar', 'Büyük rakam (kg, adet) ve operasyon satırları.', 'sakin', { kicker: 'Uyuşturucu operasyonu' }],
    ['pano', 'uyusturucu', 'Uyuşturucu', 'Operasyon bilançosu', 'Haberdeki rakamlar dört kartta.', 'sakin', { kicker: 'Operasyon bilançosu' }],
    ['alinti', 'adliye', 'Adliye', 'Mahkeme kararı', 'Kararın tırnaklı cümlesi, mahkeme adı.', 'sakin', { kicker: 'Karar' }],
    ['bant', 'genel', 'Genel asayiş', 'Asayiş alt bandı', 'Sade alt bant: başlık ve tek satır ayrıntı.', 'sakin', { kicker: 'Asayiş' }],
    ['liste', 'genel', 'Genel asayiş', 'Neler biliyoruz', 'Olay hakkında bilinenler, madde madde.', 'sakin', { kicker: 'Neler biliyoruz' }],
  ],
  spor: [
    ['skor', 'basketbol', 'Basketbol', 'Basketbol skor', 'İki takım ve skor; kazanan vurgulu.', 'enerjik', { kicker: 'Basketbol' }],
    ['skor', 'voleybol', 'Voleybol', 'Voleybol set skoru', 'Set sonucu skor tabelasında.', 'enerjik', { kicker: 'Voleybol' }],
    ['skor', 'tenis', 'Tenis', 'Tenis maç sonucu', 'Oyuncular ve set skoru.', 'enerjik', { kicker: 'Tenis' }],
    ['sira', 'motor', 'Motor sporları', 'Yarış sıralaması', 'Haberde sayılan ilk sıralar.', 'enerjik', { kicker: 'Sıralama' }],
    ['rakam', 'atletizm', 'Atletizm', 'Rekor', 'Rekor derecesi büyük, eski rekorla birlikte.', 'enerjik', { kicker: 'Rekor' }],
    ['alinti', 'genel', 'Genel spor', 'Sporcu açıklaması', 'Sporcunun sözü büyük tırnakla.', 'enerjik', { kicker: 'Açıklama' }],
    ['muhur', 'transfer', 'Transfer', 'Resmî transfer', 'Görüntü üzerine «RESMİ» mührü.', 'enerjik', { kicker: 'Transfer', stamp: 'RESMİ' }],
    ['tablo', 'genel', 'Genel spor', 'Madalya tablosu', 'Haberdeki sıralama tablo halinde.', 'enerjik', { kicker: 'Tablo' }],
    ['manset', 'genel', 'Genel spor', 'Spor flaş', 'Dev harfli manşet, tek satır ayrıntı.', 'enerjik', { kicker: 'Spor flaş' }],
    ['fikstur', 'genel', 'Genel spor', 'Bugünün maçları', 'Saat ve eşleşmeler.', 'enerjik', { kicker: 'Program' }],
    ['karsi', 'genel', 'Genel spor', 'Maç önü', 'İki taraf karşı karşıya.', 'enerjik', { kicker: 'Maç önü' }],
    ['bant', 'genel', 'Genel spor', 'Spor alt bandı', 'Sade alt bant.', 'enerjik', { kicker: 'Spor' }],
  ],
  futbol: [
    ['skor', 'sonuc', 'Maç sonucu', 'Maç sonucu', 'Skor tabelası: takımlar, skor, kazanan vurgulu.', 'enerjik', { kicker: 'Maç sonucu' }],
    ['kayan', 'canli', 'Canlı skor', 'Canlı skor', 'Başlık ve altta kayan maç olayları.', 'enerjik', { kicker: 'Canlı' }],
    ['gol', 'gol', 'Gol', 'Gol anı', 'Dakika, skor ve golcü.', 'enerjik', { kicker: 'Gol' }],
    ['tablo', 'puan', 'Puan durumu', 'Puan durumu', 'Haberdeki sıralama tablo halinde.', 'enerjik', { kicker: 'Puan durumu' }],
    ['kadro', 'kadro', 'Kadro', 'İlk 11', 'Sahada diziliş (haberde 11 isim varsa).', 'enerjik', { kicker: 'İlk 11' }],
    ['cubuk', 'istatistik', 'İstatistik', 'Maç istatistikleri', 'Yüzdeli istatistikler çubuklarla.', 'enerjik', { kicker: 'İstatistik' }],
    ['imza', 'transfer', 'Transfer', 'Transfer resmîleşti', 'İmza kartı: oyuncu, süre, bedel.', 'enerjik', { kicker: 'Transfer' }],
    ['soz', 'basin', 'Basın toplantısı', 'Teknik direktör', 'Görüntü üzerinde sözü, altında kimin söylediği.', 'enerjik', { kicker: 'Basın toplantısı' }],
    ['fikstur', 'fikstur', 'Fikstür', 'Haftanın maçları', 'Gün-saat ve eşleşmeler.', 'enerjik', { kicker: 'Fikstür' }],
    ['karsi', 'maconcesi', 'Maç önü', 'Derbi öncesi', 'İki takım karşı karşıya.', 'enerjik', { kicker: 'Derbi' }],
    ['kamera', 'var', 'Hakem / VAR', 'VAR kararı', 'Kayıt çerçeveli görüntü, karar başlığı.', 'enerjik', { kicker: 'VAR incelemesi' }],
    ['sira', 'golkral', 'Gol krallığı', 'Gol krallığı', 'İsim ve gol sayısı sıralı.', 'enerjik', { kicker: 'Gol krallığı' }],
  ],
  ekonomi: [
    ['grafik', 'borsa', 'Borsa', 'BIST günü', 'Endeks değeri ve günlük değişim oku.', 'kurumsal', { kicker: 'Borsa' }],
    ['pano', 'borsa', 'Borsa', 'Hisse ısı haritası', 'Haberdeki yüzdeler kartlarda; artış yeşil, düşüş kırmızı.', 'kurumsal', { kicker: 'Borsa' }],
    ['sira', 'borsa', 'Borsa', 'En çok yükselenler', 'Haberde sayılan hisseler sıralı.', 'kurumsal', { kicker: 'Yükselenler' }],
    ['grafik', 'kripto', 'Kripto', 'Bitcoin fiyatı', 'Fiyat ve 24 saatlik değişim.', 'kurumsal', { kicker: 'Kripto' }],
    ['tablo', 'kripto', 'Kripto', 'Kripto piyasa tablosu', 'Varlık ve fiyat satırları.', 'kurumsal', { kicker: 'Kripto' }],
    ['uyari', 'kripto', 'Kripto', 'Kripto alarm', 'Sarı alarm kutusu, öne çıkan rakamlar.', 'kurumsal', { kicker: 'Piyasa alarmı', level: 'PİYASA ALARMI' }],
    ['tablo', 'doviz', 'Döviz / yatırım', 'Döviz panosu', 'Döviz ve altın satırları.', 'kurumsal', { kicker: 'Piyasalar' }],
    ['rakam', 'altin', 'Yatırım', 'Gram altın', 'Fiyat büyük, değişim oklu.', 'kurumsal', { kicker: 'Altın' }],
    ['rakam', 'faiz', 'Yatırım', 'Faiz kararı', 'Politika faizi büyük, önceki ve beklenti.', 'kurumsal', { kicker: 'Merkez Bankası' }],
    ['cubuk', 'enflasyon', 'Enflasyon', 'Enflasyon verisi', 'Aylara göre oranlar çubuklarla.', 'kurumsal', { kicker: 'Enflasyon' }],
    ['kayan', 'genel', 'Genel', 'Piyasa alt bandı', 'Başlık ve altta kayan piyasa bandı.', 'kurumsal', { kicker: 'Ekonomi' }],
    ['hesap', 'kisisel', 'Kişisel ekonomi', 'Hesap kartı', 'Kalem kalem hesap ve sonuç.', 'kurumsal', { kicker: 'Hesapla' }],
  ],
  yerel: [
    ['kartpostal', 'gundem', 'Yerel gündem', 'Şehir kartpostalı', 'İl adı dev harflerle, kartpostal çerçevesi.', 'akustik'],
    ['harita', 'gundem', 'Yerel gündem', 'Konum pini', 'Türkiye haritasında ilin pini.', 'akustik', { kicker: 'Konum' }],
    ['plaka', 'asayis', 'Yerel asayiş', 'Yerel asayiş', 'Plaka rozeti, il ve başlık.', 'sakin'],
    ['skor', 'spor', 'Yerel spor', 'Amatör maç', 'Skor tabelası.', 'enerjik', { kicker: 'Yerel spor' }],
    ['soz', 'yasam', 'Yerel yaşam', 'Sokak röportajı', 'Görüntü üzerinde vatandaşın sözü.', 'akustik', { kicker: 'Yerel yaşam' }],
    ['oncesonra', 'yasam', 'Yerel yaşam', 'Önce / sonra', 'İki görsel yan yana (haberde iki görsel varsa).', 'akustik', { kicker: 'Önce / sonra' }],
    ['takvim', 'etkinlik', 'Yerel etkinlik', 'Şehir etkinliği', 'Takvim yaprağı ve bilgi satırları.', 'akustik', { kicker: 'Etkinlik' }],
    ['duyuru', 'genel', 'Yerel genel', 'Belediye duyurusu', 'Duyuru kartı: tarih, saat, yer.', 'akustik', { kicker: 'Duyuru' }],
    ['bant', 'gundem', 'Yerel gündem', 'Yerel ajans bandı', 'Plaka ve il etiketli alt bant.', 'akustik', { kicker: 'Yerel' }],
    ['polaroid', 'yasam', 'Yerel yaşam', 'Esnaf hikâyesi', 'Polaroid kare, el yazısı not.', 'akustik'],
    ['rota', 'genel', 'Yerel genel', 'Mahalle rotası', 'İki nokta arası hat ve süre.', 'akustik', { kicker: 'Ulaşım' }],
    ['liste', 'gundem', 'Yerel gündem', 'Yerel gündem özeti', 'Şehirde öne çıkan gelişmeler.', 'akustik', { kicker: 'Şehirde bugün' }],
  ],
  deprem: [
    ['rakam', 'buyukluk', 'Deprem', 'Büyüklük kartı', 'Büyüklük dev rakamla, merkez ve derinlik.', 'none', { kicker: 'Deprem' }],
    ['flas', 'son', 'Deprem', 'Son dakika deprem', 'Kırmızı-turuncu flaş bandı ve saat.', 'none', { kicker: 'Deprem' }],
    ['harita', 'merkez', 'Deprem', 'Merkez üssü haritası', 'Haritada merkez ve hissedilen iller.', 'none', { kicker: 'Merkez üssü' }],
    ['tablo', 'iller', 'Deprem', 'Hissedilen iller', 'Haberde geçen iller tabloda.', 'none', { kicker: 'Hissedilen iller' }],
    ['pano', 'artci', 'Deprem', 'Artçı sayacı', 'Artçı sayısı ve büyüklükleri kartlarda.', 'none', { kicker: 'Artçılar' }],
    ['tablo', 'olcum', 'Deprem', 'İki kurum verisi', 'AFAD ve Kandilli ölçümleri.', 'none', { kicker: 'Ölçümler' }],
    ['liste', 'neyapmali', 'Deprem', 'Deprem anında ne yapmalı', 'Hayat kurtaran maddeler.', 'none', { kicker: 'Hayat kurtarır' }],
    ['pano', 'hasar', 'Deprem', 'Hasar durumu', 'Hasar tespit rakamları.', 'none', { kicker: 'Hasar tespiti' }],
    ['canli', 'canli', 'Deprem', 'Bölgeden canlı', 'CANLI etiketi, yer ve muhabir.', 'none', { kicker: 'Bölgeden' }],
    ['alinti', 'uzman', 'Deprem', 'Bilim insanı açıklaması', 'Uzmanın sözü büyük tırnakla.', 'none', { kicker: 'Uzman' }],
    ['duyuru', 'toplanma', 'Deprem', 'Toplanma alanı', 'Toplanma noktaları satır satır.', 'none', { kicker: 'Toplanma alanları' }],
    ['akis', 'surec', 'Deprem', 'Saat saat deprem', 'Depremden sonraki saatler.', 'none', { kicker: 'Süreç' }],
  ],
  meteo: [
    ['hava', 'yerel', 'Yerel meteoroloji', 'Bugün hava', 'İl, büyük sıcaklık, durum ve nem / rüzgâr.', 'lofi', { kicker: 'Bugün' }],
    ['hava', 'yerel', 'Yerel meteoroloji', '5 günlük tahmin', 'Haberde geçen günler ve dereceler.', 'lofi', { kicker: 'Tahmin' }],
    ['harita', 'genel', 'Genel meteoroloji', 'Türkiye haritası', 'Haberde geçen iller haritada.', 'lofi', { kicker: 'Türkiye geneli' }],
    ['uyari', 'kar', 'Kar', 'Kar uyarısı', 'Uyarı seviyesi rengiyle, etkilenen iller.', 'sakin', { kicker: 'Kar', level: 'UYARI · KAR' }],
    ['rakam', 'kar', 'Kar', 'Kar kalınlığı', 'Kar kalınlığı büyük rakamla.', 'lofi', { kicker: 'Kar' }],
    ['uyari', 'yagmur', 'Yağmur', 'Sağanak uyarısı', 'Uyarı kutusu, etkilenen iller.', 'sakin', { kicker: 'Yağmur', level: 'UYARI · SAĞANAK' }],
    ['cubuk', 'yagmur', 'Yağmur', 'Saatlik yağış', 'Haberdeki yağış miktarları çubuklarla.', 'lofi', { kicker: 'Yağış' }],
    ['hava', 'sicak', 'Sıcak hava', 'Sıcak hava dalgası', 'Büyük sıcaklık, hissedilen ve UV.', 'lofi', { kicker: 'Sıcak hava' }],
    ['grafik', 'sicak', 'Sıcak hava', 'Mevsim normali karşılaştırma', 'Sıcaklık ve mevsim normalinden fark.', 'lofi', { kicker: 'Mevsim normali' }],
    ['gosterge', 'firtina', 'Genel meteoroloji', 'Fırtına göstergesi', 'Rüzgâr hızı gösterge halkasında.', 'sakin', { kicker: 'Fırtına' }],
    ['bant', 'genel', 'Genel meteoroloji', 'Meteoroloji alt bandı', 'Sade alt bant.', 'lofi', { kicker: 'Hava durumu' }],
    ['liste', 'genel', 'Genel meteoroloji', 'Haftalık genel tahmin', 'Hafta boyunca beklenenler.', 'lofi', { kicker: 'Bu hafta hava' }],
  ],
}

export const KALIP_DEFS: KalipDef[] = (Object.keys(ROWS) as KalipCat[]).flatMap((cat) =>
  ROWS[cat].map(([layout, sub, subLabel, name, note, music, opt], i): KalipDef => ({
    id: `k_${cat}_${String(i + 1).padStart(2, '0')}`,
    cat,
    sub,
    subLabel,
    name,
    note,
    layout,
    music,
    ...(opt ? { opt } : {}),
  })),
)

const BY_ID = new Map<string, KalipDef>(KALIP_DEFS.map((d) => [d.id, d]))
export const isKalipId = (v: unknown): v is KalipDef['id'] => typeof v === 'string' && BY_ID.has(v)
export const kalipById = (id: string | null | undefined): KalipDef | null => (id ? BY_ID.get(id) ?? null : null)

const fold = (s: string) =>
  s
    .toLocaleLowerCase('tr-TR')
    .replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/â/g, 'a').replace(/î/g, 'i')

const DEPREM = /\b(deprem|artci|sarsinti)|buyuklugunde/
const FUTBOL = /futbol|super lig|\bgol|derbi|teknik direktor|\bfk\b|\bsk\b|bonservis|penalti|\bvar\b|sampiyonlar ligi|1\. lig|milli takim/
const HAVA = /meteoroloji|hava durumu|kar yagis|saganak|yagmur|firtina|sicak hava|hava sicaklig|derece|kuvvetli ruzgar|lodos|don olay|kar kalinlig/

/** Haberin kalıp kategorileri (öncelik sırasıyla). Kategori ve başlık / özetten. */
export function kalipCatsFor(s: { categoryId?: string | null; headline?: string | null; summary?: string | null }): KalipCat[] {
  const c = fold(s.categoryId ?? '').replace(/[^a-z0-9]+/g, '-')
  const t = fold(`${s.headline ?? ''} ${s.summary ?? ''}`)
  const out: KalipCat[] = []
  const add = (k: KalipCat) => !out.includes(k) && out.push(k)
  if (DEPREM.test(t)) add('deprem')
  const local = c.startsWith('yerel')
  const cc = c.replace(/^yerel-/, '')
  if (/^(asayis|polis|adliye)/.test(cc)) add('asayis')
  if (/futbol/.test(cc) || (/spor/.test(cc) && FUTBOL.test(t))) add('futbol')
  if (/spor|basketbol|voleybol|tenis|atletizm|gures|motor|yuzme/.test(cc)) add('spor')
  if (/ekonomi|finans|borsa|piyasa|kripto|doviz|altin/.test(cc)) add('ekonomi')
  if (/meteoroloji|hava/.test(cc) || (!out.length && HAVA.test(t) && !/spor|ekonomi/.test(cc))) add('meteo')
  if (local) add('yerel')
  return out
}

const SUB_RULES: Record<KalipCat, Array<[string, RegExp]>> = {
  asayis: [
    ['cinayet', /cinayet|oldurul|oldurdu|katil|silahli saldiri|bicakli saldiri|olu bulundu|cesedi/],
    ['kaza', /kaza|carpis|devril|sarampol|zincirleme/],
    ['olum', /hayatini kaybetti|vefat|son yolculug|topraga veril|cenaze/],
    ['uyusturucu', /uyusturucu|narkotik|skunk|kokain|eroin|metamfetamin|uyusturucu hap/],
    ['hirsizlik', /hirsiz|soygun|gasp|calinti|caldi|dolandiric|kablo/],
    ['adliye', /mahkeme|durusma|hapis cezasi|beraat|iddianame|savci|tutuklan/],
  ],
  futbol: [
    ['canli', /canli|ilk yari|devre arasi|\d+\. dakika/],
    ['gol', /\bgol(u|unu|le|cu)?\b|golunu|attigi gol/],
    ['transfer', /transfer|imza att|sozlesme|bonservis|kiralik/],
    ['kadro', /ilk 11|kadro|forma giyecek/],
    ['puan', /puan durumu|zirve|lider|siralama/],
    ['istatistik', /istatistik|topla oynama|isabetli sut/],
    ['var', /\bvar\b|hakem|penalti karari|iptal edildi/],
    ['basin', /basin toplantisi|teknik direktor|aciklama yapti|konustu/],
    ['maconcesi', /derbi|mac onu|bu aksam|karsi karsiya/],
    ['fikstur', /fikstur|haftanin maclari|program/],
    ['golkral', /gol kral/],
    ['sonuc', /\d+\s*[-–]\s*\d+|yendi|kazandi|maglup|berabere/],
  ],
  spor: [
    ['basketbol', /basketbol|potada/], ['voleybol', /voleybol|file/], ['tenis', /tenis|raket/],
    ['motor', /formula|motor sporlari|ralli|motogp|pilot/], ['atletizm', /atletizm|rekor|metre/], ['transfer', /transfer|imza/],
  ],
  ekonomi: [
    ['kripto', /bitcoin|kripto|ethereum|altcoin/], ['borsa', /borsa|bist|hisse|endeks/], ['altin', /altin|ons/],
    ['faiz', /faiz|merkez bankasi|ppk/], ['enflasyon', /enflasyon|tufe|ufe/], ['doviz', /dolar|euro|doviz|kur/],
    ['kisisel', /maas|emekli|asgari ucret|kira|zam orani|hesapla/],
  ],
  yerel: [
    ['asayis', /gozalti|yakalandi|hirsiz|kaza|polis|jandarma/], ['spor', /mac|lig|gol|takim/],
    ['etkinlik', /festival|etkinlik|konser|fuar|sergi|senlik/], ['yasam', /vatandas|esnaf|usta|yasam|sakinler/],
  ],
  deprem: [
    ['artci', /artci/], ['hasar', /hasar|yikil|enkaz/], ['toplanma', /toplanma|cadir/], ['olcum', /kandilli.*afad|afad.*kandilli/],
    ['uzman', /prof|uzman|jeolog|bilim insani/], ['canli', /canli|bolgeden|muhabir/], ['neyapmali', /ne yapmali|cok, kapan|dikkat edilmesi/],
    ['merkez', /merkez ussu|merkezli/], ['buyukluk', /buyuklugunde/],
  ],
  meteo: [
    ['kar', /kar yagis|kar kalinlig|tipi|\bkar\b/], ['yagmur', /saganak|yagmur|sel|taskin/], ['sicak', /sicak hava|sicaklik rekor|kavurucu|hissedilen/],
    ['firtina', /firtina|lodos|kuvvetli ruzgar/], ['yerel', /bugun hava|hava nasil/],
  ],
}

/** Haberin bir kategorideki alt türü (yoksa null). */
export function kalipSubFor(cat: KalipCat, s: { headline?: string | null; summary?: string | null }): string | null {
  const t = fold(`${s.headline ?? ''} ${s.summary ?? ''}`)
  for (const [sub, re] of SUB_RULES[cat]) if (re.test(t)) return sub
  return null
}

/** Bu haberin kategorisine ait kalıp şablonları: alt türü tutan önce. */
export function kalipsForNews(s: { categoryId?: string | null; headline?: string | null; summary?: string | null }): Array<{ def: KalipDef; subMatch: boolean }> {
  const out: Array<{ def: KalipDef; subMatch: boolean }> = []
  for (const cat of kalipCatsFor(s)) {
    const sub = kalipSubFor(cat, s)
    const defs = KALIP_DEFS.filter((d) => d.cat === cat)
    for (const d of defs) out.push({ def: d, subMatch: !!sub && d.sub === sub })
  }
  return out.sort((a, b) => Number(b.subMatch) - Number(a.subMatch))
}
