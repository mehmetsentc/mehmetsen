/**
 * KALIP ŞABLONLARI (10 Ara 2026) — onaylanan şablon önerilerinin (reports/sablon-onerileri) video motorundaki karşılığı.
 * Saf modül (istemci + sunucu + test). Her şablon ortak bir düzenin (KalipLayout) kategori rengi ve
 * sabit etiketleriyle tanımıdır; çizim newsStyles9.ts, haberden bilgi kalipFacts.ts.
 *
 * Kural: haber metninde olmayan bilgi çizilmez. Düzen ihtiyacı olan bilgiyi bulamazsa sade alt banda düşer
 * (newsStyles9 → kalipResolve). Polis ışığı şablona bağlı değildir; yalnız cinayet haberinde konu kuralıyla yanar.
 *
 * İlk tur (10 Ara 2026): Asayiş, Futbol, Spor, Meteoroloji, Deprem, Yerel, Ekonomi — 84 şablon.
 * İkinci tur (10 Ara 2026): Siyaset, Magazin, Dünya, Sağlık, Eğitim, Trafik, Resmî Gazete — 84 şablon.
 */

export type KalipCat =
  | 'asayis' | 'futbol' | 'spor' | 'meteo' | 'deprem' | 'yerel' | 'ekonomi'
  | 'siyaset' | 'magazin' | 'dunya' | 'saglik' | 'egitim' | 'trafik' | 'mevzuat'
  | 'is' | 'gastronomi' | 'astroloji' | 'hizmet' | 'teknoloji' | 'oyun' | 'kultur' | 'ozelgun'
  | 'otomotiv' | 'emlak' | 'tarim' | 'hayvan' | 'teyit' | 'ortak' | 'cevre'

/** Ortak düzenler (çizim ailesi). */
export const KALIP_LAYOUTS = [
  'bant', 'flas', 'sade', 'manset', 'soz', 'canli', 'kartpostal', 'plaka', 'kamera', 'muhur', 'polaroid',
  'rakam', 'gosterge', 'grafik', 'gol', 'imza',
  'liste', 'duyuru', 'tablo', 'sira', 'fikstur', 'akis', 'hesap',
  'pano', 'skor', 'karsi', 'harita', 'dosya', 'uyari', 'cubuk', 'alinti', 'hava', 'kayan', 'takvim', 'oncesonra', 'rota', 'kadro',
  // ikinci tur
  'sayac', 'yorum', 'perde', 'mozaik',
  // üçüncü tur
  'burc',
  // NET BAKIŞ (17 Ara 2026): açık zemin, bulanıktan nete (netLayout.ts)
  'net',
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
  siyaset: 'Siyaset',
  magazin: 'Magazin',
  dunya: 'Dünya',
  saglik: 'Sağlık',
  egitim: 'Eğitim',
  trafik: 'Trafik ve ulaşım',
  mevzuat: 'Resmî Gazete',
  is: 'İş dünyası',
  gastronomi: 'Gastronomi',
  astroloji: 'Astroloji',
  hizmet: 'Yerel hizmet',
  teknoloji: 'Teknoloji ve bilim',
  oyun: 'Oyun ve e-spor',
  kultur: 'Kültür-sanat',
  ozelgun: 'Din ve özel günler',
  otomotiv: 'Otomotiv',
  emlak: 'Emlak ve konut',
  tarim: 'Tarım ve hayvancılık',
  hayvan: 'Hayvanlar ve yaşam',
  teyit: 'Doğrulama (teyit)',
  ortak: 'Ortak şablonlar',
  cevre: 'Çevre ve iklim',
}

export const KALIP_LOOK: Record<KalipCat, KalipLook> = {
  asayis: { bg: '#121418', panel: '#2B2F36', accent: '#E0A100', ink: '#FFFFFF', sub: '#C9CDD4' },
  futbol: { bg: '#06140C', panel: '#0A5A2E', accent: '#C6F432', ink: '#FFFFFF', sub: '#D6E8DC' },
  spor: { bg: '#08180F', panel: '#0B7A3B', accent: '#FFC233', ink: '#FFFFFF', sub: '#D6E8DC' },
  meteo: { bg: '#051A33', panel: '#0067C5', accent: '#FFC233', ink: '#FFFFFF', sub: '#CFE2F5' },
  deprem: { bg: '#1A0D08', panel: '#8B2E16', accent: '#FFC233', ink: '#FFFFFF', sub: '#F1D9CF' },
  yerel: { bg: '#1F120A', panel: '#B5541C', accent: '#FFE0B2', ink: '#FFFFFF', sub: '#F3DCC9' },
  ekonomi: { bg: '#0E1116', panel: '#1C222B', accent: '#F2A900', ink: '#FFFFFF', sub: '#C9CDD4' },
  siyaset: { bg: '#16181D', panel: '#3A3F4B', accent: '#8FB3E8', ink: '#FFFFFF', sub: '#CBD2DD' },
  magazin: { bg: '#1D0D17', panel: '#B0306A', accent: '#FFC233', ink: '#FFFFFF', sub: '#F1D3E1' },
  dunya: { bg: '#06222A', panel: '#0F5C6E', accent: '#7FD1C7', ink: '#FFFFFF', sub: '#CFE7E9' },
  saglik: { bg: '#062A33', panel: '#00708A', accent: '#A7F3D0', ink: '#FFFFFF', sub: '#CDEBEE' },
  egitim: { bg: '#0D1733', panel: '#2F4BA0', accent: '#FFC233', ink: '#FFFFFF', sub: '#D3DBF2' },
  trafik: { bg: '#1C0F04', panel: '#B45309', accent: '#FDE68A', ink: '#FFFFFF', sub: '#F3DFC6' },
  mevzuat: { bg: '#0F172A', panel: '#334155', accent: '#FCD34D', ink: '#FFFFFF', sub: '#CBD5E1' },
  is: { bg: '#0B1626', panel: '#1F3A5F', accent: '#C9A227', ink: '#FFFFFF', sub: '#CBD5E1' },
  gastronomi: { bg: '#1C0F08', panel: '#9A3412', accent: '#FCD34D', ink: '#FFFFFF', sub: '#F3D9C6' },
  astroloji: { bg: '#0B0A1A', panel: '#2A1F5C', accent: '#E9C46A', ink: '#FFFFFF', sub: '#D6D0F0' },
  hizmet: { bg: '#062320', panel: '#0F766E', accent: '#FDE68A', ink: '#FFFFFF', sub: '#CDE9E5' },
  teknoloji: { bg: '#0F0B33', panel: '#4B3FD1', accent: '#FFC233', ink: '#FFFFFF', sub: '#D6D3F7' },
  oyun: { bg: '#0A0318', panel: '#7C3AED', accent: '#22D3EE', ink: '#FFFFFF', sub: '#DDD0FB' },
  kultur: { bg: '#1F110A', panel: '#8A4B2A', accent: '#FCD34D', ink: '#FFFFFF', sub: '#EBD9CC' },
  ozelgun: { bg: '#04211F', panel: '#115E59', accent: '#FDE68A', ink: '#FFFFFF', sub: '#CDE7E4' },
  otomotiv: { bg: '#0B1220', panel: '#334155', accent: '#F97316', ink: '#FFFFFF', sub: '#CBD5E1' },
  emlak: { bg: '#1C1917', panel: '#57534E', accent: '#FCD34D', ink: '#FFFFFF', sub: '#E7E5E4' },
  tarim: { bg: '#0F1A05', panel: '#4D7C0F', accent: '#FDE68A', ink: '#FFFFFF', sub: '#DCE8C8' },
  hayvan: { bg: '#1C1203', panel: '#A16207', accent: '#FEF3C7', ink: '#FFFFFF', sub: '#F1E3C2' },
  teyit: { bg: '#0B0F16', panel: '#111827', accent: '#FFC233', ink: '#FFFFFF', sub: '#CBD5E1' },
  ortak: { bg: '#0B1626', panel: '#1F3A5F', accent: '#FFC233', ink: '#FFFFFF', sub: '#CBD5E1' },
  cevre: { bg: '#052E16', panel: '#166534', accent: '#BEF264', ink: '#FFFFFF', sub: '#D1F0D9' },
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
  siyaset: [
    ['bant', 'genel', 'Genel siyaset', 'Meclis manşeti', 'Meclis görüntüsü ve ajans alt bandı.', 'kurumsal', { kicker: 'Meclis' }],
    ['alinti', 'genel', 'Genel siyaset', 'Liderin sözleri', 'Büyük tırnak ve konuşmacı satırı.', 'kurumsal', { kicker: 'Açıklama' }],
    ['karsi', 'genel', 'Genel siyaset', 'İki taraf karşılaştırma', 'İki tarafın görüşü karşı karşıya.', 'kurumsal', { kicker: 'Taraflar' }],
    ['cubuk', 'anket', 'Anket', 'Anket sonuçları', 'Haberdeki yüzdeler çubuklarla.', 'kurumsal', { kicker: 'Anket' }],
    ['canli', 'genel', 'Genel siyaset', 'Canlı bağlantı', 'CANLI rozeti ve yer bandı.', 'kurumsal', { kicker: 'Canlı' }],
    ['rakam', 'oylama', 'Oylama', 'Oylama sonucu', 'Oy sonucu büyük rakamla.', 'kurumsal', { kicker: 'Oylama' }],
    ['plaka', 'yerel', 'Yerel siyaset', 'Belediye meclisi', 'İl plakası ve ilçe etiketi.', 'kurumsal', { kicker: 'Belediye meclisi' }],
    ['soz', 'yerel', 'Yerel siyaset', 'Başkanın açıklaması', 'Görüntü üzerinde söz, altında kimin söylediği.', 'kurumsal', { kicker: 'Yerel siyaset' }],
    ['liste', 'yerel', 'Yerel siyaset', 'Vaat takip', 'Vaatler madde madde.', 'kurumsal', { kicker: 'Vaat takip' }],
    ['yorum', 'yorum', 'Siyaset yorumu', 'Köşe yazısı', 'Yalnız tipografi, açık zemin, yazar satırı.', 'sakin', { kicker: 'Yorum' }],
    ['liste', 'yorum', 'Siyaset yorumu', 'Analiz: neden önemli', 'Önemli noktalar madde madde.', 'kurumsal', { kicker: 'Analiz' }],
    ['akis', 'surec', 'Süreç', 'Gündem zaman çizelgesi', 'Haberdeki tarihlerle süreç.', 'kurumsal', { kicker: 'Süreç' }],
  ],
  magazin: [
    ['manset', 'sanatci', 'Sanatçı haberleri', 'Dergi kapağı', 'Dev harfli kapak manşeti.', 'modern', { kicker: 'Magazin' }],
    ['polaroid', 'sanatci', 'Sanatçı haberleri', 'Polaroid anı', 'Eğik polaroid ve el yazısı not.', 'modern', { kicker: 'Magazin' }],
    ['sade', 'hastalik', 'Sanatçı hastalık', 'Sağlık durumu', 'Sakin, renksiz kart.', 'sakin', { kicker: 'Sağlık durumu' }],
    ['sade', 'vefat', 'Sanatçı ölüm', 'Vefat', 'Siyah zemin, siyah-beyaz görüntü; müzik yok.', 'none', { kicker: 'Vefat' }],
    ['perde', 'sinema', 'Yerli sinema', 'Yerli film vizyonda', 'Sinemaskop bantlar ve film adı.', 'modern', { kicker: 'Yerli yapım' }],
    ['perde', 'sinema', 'Yabancı sinema', 'Yabancı film tanıtımı', 'Sinemaskop görüntü, fragman etiketi.', 'modern', { kicker: 'Fragman' }],
    ['sira', 'sinema', 'Sinema', 'Gişe listesi', 'Haberde sayılan filmler ve izleyici sayısı.', 'modern', { kicker: 'Gişe' }],
    ['takvim', 'dizi', 'Dizi / TV', 'Dizi yeni bölüm', 'Gün-saat etiketiyle bölüm kartı.', 'modern', { kicker: 'Yeni bölüm' }],
    ['takvim', 'konser', 'Konser', 'Konser bileti', 'Tarih, saat ve mekân.', 'modern', { kicker: 'Canlı konser' }],
    ['takvim', 'etkinlik', 'Etkinlik', 'Etkinlik takvimi', 'Takvim yaprağı ve bilgi satırları.', 'modern', { kicker: 'Etkinlik' }],
    ['alinti', 'influencer', 'Influencer', 'Influencer gönderisi', 'Paylaşılan söz büyük tırnakla.', 'modern', { kicker: 'Paylaşım' }],
    ['mozaik', 'etkinlik', 'Etkinlik / sanatçı', 'Kırmızı halı mozaiği', 'Üç kareli kolaj (çok fotoğraflı haber).', 'modern', { kicker: 'Kırmızı halı' }],
  ],
  dunya: [
    ['bant', 'dunya', 'Dünya', 'Küre ve konum', 'Tam ekran görüntü, alt bantta manşet.', 'kurumsal', { kicker: 'Dünya' }],
    ['bant', 'dunya', 'Dünya', 'Dış haber alt bandı', 'Şehir adlı alt bant.', 'kurumsal', { kicker: 'Dış haber' }],
    ['flas', 'sondakika', 'Son dakika', 'Dünyadan son dakika', 'Son dakika bandı ve saat.', 'kurumsal', { kicker: 'Dünyadan son dakika' }],
    ['harita', 'bolge', 'Dünya', 'Bölge haritası', 'Türkiye sınırına yakın olaylarda harita.', 'kurumsal', { kicker: 'Bölge' }],
    ['liste', 'turkiye', 'Türkiye etkisi', "Türkiye'yi nasıl etkiler?", 'Etkiler madde madde.', 'kurumsal', { kicker: 'Türkiye etkisi' }],
    ['alinti', 'diplomasi', 'Diplomasi', 'Liderden açıklama', 'Alıntı kartı.', 'kurumsal', { kicker: 'Açıklama' }],
    ['pano', 'dunya', 'Dünya', 'Rakamlarla', 'Ana rakamlar kartlarda.', 'kurumsal', { kicker: 'Rakamlarla' }],
    ['akis', 'kriz', 'Kriz', 'Olay akışı', 'Haberdeki saat ya da tarihlerle süreç.', 'kurumsal', { kicker: 'Süreç' }],
    ['canli', 'kriz', 'Kriz', 'Kriz masası', 'CANLI rozeti ve yer bandı.', 'kurumsal', { kicker: 'Kriz masası' }],
    ['karsi', 'diplomasi', 'Diplomasi', 'Zirve', 'İki taraf karşı karşıya.', 'kurumsal', { kicker: 'Zirve' }],
    ['liste', 'dunya', 'Dünya', 'Neler biliyoruz', 'Bilinenler madde madde.', 'kurumsal', { kicker: 'Neler biliyoruz' }],
    ['polaroid', 'hafif', 'Dünya', 'Dünya kartı', 'Çerçeveli kart, hafif haberler için.', 'akustik', { kicker: 'Dünya' }],
  ],
  saglik: [
    ['alinti', 'uzman', 'Uzman görüşü', 'Doktor açıklaması', 'Uzmanın sözü ve unvanı.', 'sakin', { kicker: 'Uzman görüşü' }],
    ['liste', 'hastalik', 'Hastalık', 'Belirtiler', 'Belirtiler madde madde.', 'sakin', { kicker: 'Belirtiler' }],
    ['grafik', 'salgin', 'Salgın', 'Vaka grafiği', 'Vaka sayısı ve değişim oku.', 'sakin', { kicker: 'Sağlık' }],
    ['uyari', 'ilac', 'İlaç / ürün', 'Geri çağırma', 'Uyarı kartı ve kapsam etiketleri.', 'sakin', { kicker: 'Geri çağırma', level: 'GERİ ÇAĞIRMA' }],
    ['duyuru', 'hizmet', 'Hizmet', 'Hastane hizmeti', 'Saat, yer ve tarih satırları.', 'sakin', { kicker: 'Yeni hizmet' }],
    ['bant', 'genel', 'Genel', 'Sağlık alt bandı', 'Sade alt bant.', 'sakin', { kicker: 'Sağlık' }],
    ['pano', 'yasam', 'Yaşam', 'Günlük öneriler', 'Rakamlı öneriler kartlarda.', 'sakin', { kicker: 'Sağlıklı yaşam' }],
    ['liste', 'bilgi', 'Bilgilendirme', 'Doğru bilinen yanlışlar', 'Yanlış inanışlar madde madde.', 'sakin', { kicker: 'Doğru bilinen yanlışlar' }],
    ['akis', 'asi', 'Aşı', 'Aşı takvimi', 'Aşı zamanları sırayla.', 'sakin', { kicker: 'Aşı takvimi' }],
    ['liste', 'soru', 'Soru-cevap', 'Uzmana soruldu', 'Sorular ve yanıtlar.', 'sakin', { kicker: 'Soru-cevap' }],
    ['sade', 'hassas', 'Hassas haber', 'Sakin bilgi kartı', 'Renksiz, sakin kart.', 'sakin', { kicker: 'Sağlık' }],
    ['harita', 'hizmet', 'Hizmet', 'Hastane konumu', 'Türkiye haritasında il.', 'sakin', { kicker: 'Sağlık' }],
    ['net', 'tedavi', 'Tedavi ve muayene', 'Net Bakış', 'Açık zemin; görsel bulanıktan nete açılır, başlık soldan, maddeler sağdan girer, yeşil bant ve yeşil kapanış.', 'sakin', { kicker: 'Sağlık' }],
  ],
  egitim: [
    ['sayac', 'sinav', 'Sınav', 'YKS geri sayım', 'Sınav tarihine kalan gün.', 'akustik', { kicker: 'Geri sayım' }],
    ['rakam', 'sonuc', 'Sınav', 'LGS sonuçları', 'Büyük rakam ve sonuç satırları.', 'akustik', { kicker: 'Sınav sonuçları' }],
    ['uyari', 'tatil', 'Okul tatili', 'Okullar tatil mi?', 'Uyarı kartı ve tatil olan iller.', 'akustik', { kicker: 'Okullar tatil', level: 'OKULLAR TATİL' }],
    ['akis', 'tercih', 'Tercih', 'Tercih takvimi', 'Tarihlerle adım adım süreç.', 'akustik', { kicker: 'Tercih takvimi' }],
    ['rakam', 'burs', 'Burs', 'Burs ve KYK', 'Burs tutarı büyük, diğerleri satırda.', 'akustik', { kicker: 'Burs' }],
    ['takvim', 'takvim', 'Okul takvimi', 'Karne günü', 'Takvim yaprağı ve bilgi satırları.', 'akustik', { kicker: 'Okul takvimi' }],
    ['alinti', 'politika', 'Eğitim politikası', 'Bakan açıklaması', 'Büyük tırnak ve konuşmacı.', 'akustik', { kicker: 'Açıklama' }],
    ['bant', 'ogrenci', 'Öğrenci', 'Başarı hikâyesi', 'Görüntü üzerinde başarı bandı.', 'akustik', { kicker: 'Başarı' }],
    ['liste', 'degisiklik', 'Sistem değişikliği', 'Ne değişti?', 'Değişiklikler madde madde.', 'akustik', { kicker: 'Ne değişti' }],
    ['duyuru', 'kayit', 'Kayıt', 'Kayıt duyurusu', 'Tarih, saat ve yer satırları.', 'akustik', { kicker: 'Kayıt duyurusu' }],
    ['tablo', 'sonuc', 'Sınav', 'İl başarı sıralaması', 'Haberdeki sıralama tablo halinde.', 'akustik', { kicker: 'Sıralama' }],
    ['bant', 'genel', 'Genel', 'Eğitim alt bandı', 'Sade alt bant.', 'akustik', { kicker: 'Eğitim' }],
  ],
  trafik: [
    ['harita', 'yol', 'Yol durumu', 'Kapanan yollar', 'Haritada etkilenen iller.', 'modern', { kicker: 'Yol durumu' }],
    ['tablo', 'akaryakit', 'Akaryakıt', 'Akaryakıt panosu', 'Haberdeki fiyatlar tablo halinde.', 'modern', { kicker: 'Akaryakıt' }],
    ['tablo', 'ucret', 'Ücretler', 'Köprü ve otoyol ücretleri', 'Güzergâh ve ücretler tablo halinde.', 'modern', { kicker: 'Geçiş ücretleri' }],
    ['rakam', 'yogunluk', 'Yoğunluk', 'Bayram trafiği', 'Araç sayısı büyük rakamla.', 'modern', { kicker: 'Bayram trafiği' }],
    ['akis', 'hava', 'Hava ulaşımı', 'Uçuş iptalleri', 'Saatlerle iptal edilen seferler.', 'modern', { kicker: 'İptal' }],
    ['gosterge', 'yogunluk', 'Yoğunluk', 'Trafik yoğunluğu', 'Yüzde göstergesi.', 'modern', { kicker: 'Trafik' }],
    ['rota', 'rota', 'Rota', 'Alternatif rota', 'İki nokta arasında güzergâh.', 'modern', { kicker: 'Alternatif rota' }],
    ['duyuru', 'toplu', 'Toplu taşıma', 'Toplu taşıma duyurusu', 'Tarih, saat ve yer satırları.', 'modern', { kicker: 'Toplu taşıma' }],
    ['grafik', 'akaryakit', 'Akaryakıt', 'Akaryakıt zammı', 'Fiyat ve değişim oku.', 'modern', { kicker: 'Akaryakıt' }],
    ['canli', 'canli', 'Canlı', 'Canlı yol durumu', 'CANLI rozeti ve yer bandı.', 'modern', { kicker: 'Canlı' }],
    ['kayan', 'genel', 'Genel', 'Trafik bandı', 'Altta kayan yol durumu satırları.', 'modern', { kicker: 'Yol durumu' }],
    ['liste', 'bilgi', 'Bilgilendirme', 'Yola çıkmadan', 'Kontrol listesi.', 'modern', { kicker: 'Yola çıkmadan' }],
  ],
  mevzuat: [
    ['duyuru', 'resmi', 'Resmî Gazete', 'Yeni düzenleme', 'Yayım, yürürlük ve kapsam satırları.', 'kurumsal', { kicker: 'Resmî Gazete' }],
    ['hesap', 'hesap', 'Hesap', 'Emekli maaşı hesabı', 'Haberdeki tutar ve oranlar.', 'kurumsal', { kicker: 'Hesapla' }],
    ['rakam', 'maas', 'Maaş', 'Memur zammı', 'Zam oranı büyük rakamla.', 'kurumsal', { kicker: 'Memur zammı' }],
    ['rakam', 'maas', 'Maaş', 'Asgari ücret', 'Yeni tutar büyük, eskisi satırda.', 'kurumsal', { kicker: 'Asgari ücret' }],
    ['tablo', 'harc', 'Harç / ceza', 'Harç ve ceza tablosu', 'Kalemler ve tutarlar tablo halinde.', 'kurumsal', { kicker: 'Yeni tutarlar' }],
    ['sayac', 'yururluk', 'Yürürlük', 'Yürürlük sayacı', 'Yürürlük tarihine kalan gün.', 'kurumsal', { kicker: 'Yürürlük' }],
    ['liste', 'degisiklik', 'Değişiklik', 'Ne değişti?', 'Değişiklikler madde madde.', 'kurumsal', { kicker: 'Ne değişti' }],
    ['karsi', 'karsilastirma', 'Karşılaştırma', 'Eski ve yeni', 'Eski ve yeni kural karşı karşıya.', 'kurumsal', { kicker: 'Eski ve yeni' }],
    ['pano', 'kapsam', 'Kapsam', 'Kimler yararlanacak', 'Kapsam rakamları kartlarda.', 'kurumsal', { kicker: 'Kapsam' }],
    ['alinti', 'aciklama', 'Açıklama', 'Bakan açıklaması', 'Büyük tırnak ve konuşmacı.', 'kurumsal', { kicker: 'Açıklama' }],
    ['bant', 'genel', 'Genel', 'Mevzuat alt bandı', 'Sade alt bant.', 'kurumsal', { kicker: 'Resmî Gazete' }],
    ['akis', 'surec', 'Süreç', 'Yasalaşma süreci', 'Tarihlerle adım adım.', 'kurumsal', { kicker: 'Süreç' }],
  ],
  is: [
    ['alinti', 'sirket', 'Şirketler', 'CEO açıklaması', 'Büyük tırnak ve konuşmacı.', 'kurumsal', { kicker: 'Açıklama' }],
    ['rakam', 'bilanco', 'Şirketler', 'Bilanço', 'Kâr ya da ciro büyük rakamla.', 'kurumsal', { kicker: 'Bilanço' }],
    ['harita', 'yatirim', 'Yatırım', 'Fabrika yatırımı', 'Haritada yatırımın yapıldığı il.', 'kurumsal', { kicker: 'Yatırım' }],
    ['tablo', 'sektor', 'Sektörler', 'Sektör panosu', 'Sektörler ve değişimler tablo halinde.', 'kurumsal', { kicker: 'Sektörler' }],
    ['karsi', 'sirket', 'Şirketler', 'Birleşme / satın alma', 'İki şirket karşı karşıya.', 'kurumsal', { kicker: 'Satın alma' }],
    ['cubuk', 'ihracat', 'İhracat', 'İhracat rakamları', 'Haberdeki rakamlar çubuklarla.', 'kurumsal', { kicker: 'İhracat' }],
    ['bant', 'atama', 'Atama / görev', 'Atama', 'Görüntü üzerinde atama bandı.', 'kurumsal', { kicker: 'Atama' }],
    ['rakam', 'girisim', 'Girişim', 'Girişim yatırım turu', 'Yatırım tutarı büyük rakamla.', 'kurumsal', { kicker: 'Girişim' }],
    ['bant', 'genel', 'Genel', 'İş dünyası alt bandı', 'Sade alt bant.', 'kurumsal', { kicker: 'İş dünyası' }],
    ['pano', 'istihdam', 'İstihdam', 'İstihdam', 'İstihdam rakamları kartlarda.', 'kurumsal', { kicker: 'İstihdam' }],
    ['takvim', 'fuar', 'Fuar / etkinlik', 'Fuar takvimi', 'Takvim yaprağı ve bilgi satırları.', 'kurumsal', { kicker: 'Fuar' }],
    ['liste', 'analiz', 'Analiz', 'Neden önemli', 'Önemli noktalar madde madde.', 'kurumsal', { kicker: 'Neden önemli' }],
  ],
  gastronomi: [
    ['liste', 'tarif', 'Yemek tarifi', 'Tarif kartı', 'Malzemeler madde madde.', 'akustik', { kicker: 'Tarif' }],
    ['akis', 'tarif', 'Yemek tarifi', 'Adım adım', 'Yapılış sırayla.', 'akustik', { kicker: 'Yapılışı' }],
    ['rakam', 'sure', 'Yemek tarifi', 'Pişirme süresi', 'Süre büyük rakamla.', 'akustik', { kicker: 'Pişirme süresi' }],
    ['pano', 'beslenme', 'Sağlıklı beslenme', 'Besin değeri', 'Besin değerleri kartlarda.', 'akustik', { kicker: 'Besin değeri' }],
    ['harita', 'yoresel', 'Yöresel mutfak', 'Yöresel lezzet', 'Haritada lezzetin ili.', 'akustik', { kicker: 'Yöresel lezzet' }],
    ['rakam', 'restoran', 'Restoran', 'Restoran değerlendirme', 'Puan büyük rakamla.', 'akustik', { kicker: 'Değerlendirme' }],
    ['alinti', 'sef', 'Şef röportajı', 'Şefin sözü', 'Büyük tırnak ve şefin adı.', 'akustik', { kicker: 'Şefin sözü' }],
    ['tablo', 'menu', 'Menü / mekân', 'Menü tahtası', 'Yemekler ve fiyatlar tablo halinde.', 'akustik', { kicker: 'Menü' }],
    ['liste', 'plan', 'Yemek planı', 'Haftalık menü', 'Günler madde madde.', 'akustik', { kicker: 'Haftalık menü' }],
    ['mozaik', 'festival', 'Festival / derleme', 'Lezzet kolajı', 'Üç kareli kolaj (çok fotoğraflı haber).', 'akustik', { kicker: 'Lezzet' }],
  ],
  astroloji: [
    ['burc', 'koc', 'Koç burcu', 'Koç burcu', 'Ateş grubu · 21 Mart – 19 Nisan. Burç çarkı, burcun rengi ve yorum maddeleri.', 'lofi', { kicker: 'Koç burcu', icon: 'koc', stamp: '21 Mart – 19 Nisan', level: 'Ateş' }],
    ['burc', 'boga', 'Boğa burcu', 'Boğa burcu', 'Toprak grubu · 20 Nisan – 20 Mayıs. Burç çarkı, burcun rengi ve yorum maddeleri.', 'lofi', { kicker: 'Boğa burcu', icon: 'boga', stamp: '20 Nisan – 20 Mayıs', level: 'Toprak' }],
    ['burc', 'ikizler', 'İkizler burcu', 'İkizler burcu', 'Hava grubu · 21 Mayıs – 20 Haziran. Burç çarkı, burcun rengi ve yorum maddeleri.', 'lofi', { kicker: 'İkizler burcu', icon: 'ikizler', stamp: '21 Mayıs – 20 Haziran', level: 'Hava' }],
    ['burc', 'yengec', 'Yengeç burcu', 'Yengeç burcu', 'Su grubu · 21 Haziran – 22 Temmuz. Burç çarkı, burcun rengi ve yorum maddeleri.', 'lofi', { kicker: 'Yengeç burcu', icon: 'yengec', stamp: '21 Haziran – 22 Temmuz', level: 'Su' }],
    ['burc', 'aslan', 'Aslan burcu', 'Aslan burcu', 'Ateş grubu · 23 Temmuz – 22 Ağustos. Burç çarkı, burcun rengi ve yorum maddeleri.', 'lofi', { kicker: 'Aslan burcu', icon: 'aslan', stamp: '23 Temmuz – 22 Ağustos', level: 'Ateş' }],
    ['burc', 'basak', 'Başak burcu', 'Başak burcu', 'Toprak grubu · 23 Ağustos – 22 Eylül. Burç çarkı, burcun rengi ve yorum maddeleri.', 'lofi', { kicker: 'Başak burcu', icon: 'basak', stamp: '23 Ağustos – 22 Eylül', level: 'Toprak' }],
    ['burc', 'terazi', 'Terazi burcu', 'Terazi burcu', 'Hava grubu · 23 Eylül – 22 Ekim. Burç çarkı, burcun rengi ve yorum maddeleri.', 'lofi', { kicker: 'Terazi burcu', icon: 'terazi', stamp: '23 Eylül – 22 Ekim', level: 'Hava' }],
    ['burc', 'akrep', 'Akrep burcu', 'Akrep burcu', 'Su grubu · 23 Ekim – 21 Kasım. Burç çarkı, burcun rengi ve yorum maddeleri.', 'lofi', { kicker: 'Akrep burcu', icon: 'akrep', stamp: '23 Ekim – 21 Kasım', level: 'Su' }],
    ['burc', 'yay', 'Yay burcu', 'Yay burcu', 'Ateş grubu · 22 Kasım – 21 Aralık. Burç çarkı, burcun rengi ve yorum maddeleri.', 'lofi', { kicker: 'Yay burcu', icon: 'yay', stamp: '22 Kasım – 21 Aralık', level: 'Ateş' }],
    ['burc', 'oglak', 'Oğlak burcu', 'Oğlak burcu', 'Toprak grubu · 22 Aralık – 19 Ocak. Burç çarkı, burcun rengi ve yorum maddeleri.', 'lofi', { kicker: 'Oğlak burcu', icon: 'oglak', stamp: '22 Aralık – 19 Ocak', level: 'Toprak' }],
    ['burc', 'kova', 'Kova burcu', 'Kova burcu', 'Hava grubu · 20 Ocak – 18 Şubat. Burç çarkı, burcun rengi ve yorum maddeleri.', 'lofi', { kicker: 'Kova burcu', icon: 'kova', stamp: '20 Ocak – 18 Şubat', level: 'Hava' }],
    ['burc', 'balik', 'Balık burcu', 'Balık burcu', 'Su grubu · 19 Şubat – 20 Mart. Burç çarkı, burcun rengi ve yorum maddeleri.', 'lofi', { kicker: 'Balık burcu', icon: 'balik', stamp: '19 Şubat – 20 Mart', level: 'Su' }],
  ],
  hizmet: [
    ['duyuru', 'eczane', 'Eczane', 'Nöbetçi eczane', 'Tarih, saat ve yer satırları.', 'sakin', { kicker: 'Nöbetçi eczane' }],
    ['duyuru', 'kesinti', 'Kesinti', 'Su kesintisi', 'Tarih, saat ve yer satırları.', 'sakin', { kicker: 'Su kesintisi' }],
    ['uyari', 'kesinti', 'Kesinti', 'Elektrik kesintisi', 'Uyarı kartı ve etkilenen iller.', 'sakin', { kicker: 'Elektrik kesintisi', level: 'ELEKTRİK KESİNTİSİ' }],
    ['sade', 'vefat', 'Vefat', 'Vefat ve taziye', 'Sakin, renksiz kart; müzik yok.', 'none', { kicker: 'Vefat' }],
    ['tablo', 'hal', 'Hal', 'Hal fiyatları', 'Ürünler ve fiyatlar tablo halinde.', 'sakin', { kicker: 'Hal fiyatları' }],
    ['tablo', 'pazar', 'Pazar', 'Pazar fiyatları', 'Ürünler ve fiyatlar tablo halinde.', 'sakin', { kicker: 'Pazar fiyatları' }],
    ['liste', 'belediye', 'Belediye', 'Hizmet saatleri', 'Hizmetler madde madde.', 'sakin', { kicker: 'Hizmet saatleri' }],
    ['harita', 'kesinti', 'Kesinti', 'Doğalgaz kesintisi', 'Haritada etkilenen il.', 'sakin', { kicker: 'Doğalgaz kesintisi' }],
    ['takvim', 'etkinlik', 'Etkinlik', 'Ücretsiz etkinlik', 'Takvim yaprağı ve bilgi satırları.', 'sakin', { kicker: 'Ücretsiz etkinlik' }],
    ['akis', 'ulasim', 'Ulaşım', 'Otobüs saatleri', 'Seferler saat saat.', 'sakin', { kicker: 'Sefer saatleri' }],
    ['liste', 'belediye', 'Belediye', 'Hizmet takibi', 'Yapılan işler madde madde.', 'sakin', { kicker: 'Hizmet takibi' }],
    ['liste', 'bilgi', 'Bilgi', 'Acil numaralar', 'Numaralar madde madde.', 'sakin', { kicker: 'Acil numaralar' }],
  ],
  teknoloji: [
    ['polaroid', 'urun', 'Ürün', 'Ürün tanıtımı', 'Çerçeveli ürün kartı.', 'modern', { kicker: 'Yeni ürün' }],
    ['tablo', 'urun', 'Ürün', 'Fiyat karşılaştırma', 'Modeller ve fiyatlar tablo halinde.', 'modern', { kicker: 'Fiyatlar' }],
    ['liste', 'uygulama', 'Uygulama', 'Uygulama güncellemesi', 'Yenilikler madde madde.', 'modern', { kicker: 'Güncelleme' }],
    ['takvim', 'gokyuzu', 'Gökyüzü', 'Güneş tutulması', 'Takvim yaprağı ve saat.', 'modern', { kicker: 'Gökyüzü' }],
    ['manset', 'yapayzeka', 'Yapay zekâ', 'Yapay zekâ manşeti', 'Dev harfli manşet.', 'modern', { kicker: 'Yapay zekâ' }],
    ['alinti', 'bilim', 'Bilim', 'Bilim insanı sözü', 'Büyük tırnak ve unvan.', 'modern', { kicker: 'Bilim' }],
    ['pano', 'genel', 'Teknoloji', 'Rakamlarla', 'Ana rakamlar kartlarda.', 'modern', { kicker: 'Rakamlarla' }],
    ['sayac', 'gokyuzu', 'Gökyüzü', 'Meteor yağmuru sayacı', 'Olaya kalan gün.', 'modern', { kicker: 'Geri sayım' }],
    ['perde', 'urun', 'Ürün', 'Fragman / lansman', 'Sinemaskop bantlar ve ürün adı.', 'modern', { kicker: 'Lansman' }],
    ['uyari', 'guvenlik', 'Güvenlik', 'Siber güvenlik uyarısı', 'Uyarı kartı.', 'modern', { kicker: 'Siber güvenlik', level: 'GÜVENLİK UYARISI' }],
    ['liste', 'rehber', 'Rehber', 'Nasıl yapılır', 'Adımlar madde madde.', 'modern', { kicker: 'Nasıl yapılır' }],
    ['bant', 'genel', 'Genel', 'Teknoloji alt bandı', 'Sade alt bant.', 'modern', { kicker: 'Teknoloji' }],
  ],
  oyun: [
    ['manset', 'oyun', 'Oyun', 'Yeni oyun çıktı', 'Dev harfli manşet.', 'enerjik', { kicker: 'Yeni oyun' }],
    ['rakam', 'inceleme', 'İnceleme', 'İnceleme puanı', 'Puan büyük rakamla.', 'enerjik', { kicker: 'İnceleme' }],
    ['skor', 'espor', 'E-spor', 'E-spor maç sonucu', 'İki takım ve skor.', 'enerjik', { kicker: 'E-spor' }],
    ['tablo', 'espor', 'E-spor', 'Turnuva ağacı', 'Takımlar ve sonuçlar tablo halinde.', 'enerjik', { kicker: 'Turnuva' }],
    ['sayac', 'espor', 'E-spor', 'Turnuva geri sayım', 'Turnuvaya kalan gün.', 'enerjik', { kicker: 'Geri sayım' }],
    ['imza', 'espor', 'E-spor', 'Oyuncu transferi', 'Süre ve bedel satırları.', 'enerjik', { kicker: 'Transfer' }],
    ['rakam', 'yayin', 'Yayın', 'Yayın rekoru', 'İzleyici sayısı büyük rakamla.', 'enerjik', { kicker: 'Yayın rekoru' }],
    ['sira', 'oyun', 'Oyun', 'En çok oynananlar', 'Haberdeki sıralama.', 'enerjik', { kicker: 'En çok oynananlar' }],
    ['liste', 'oyun', 'Oyun', 'Güncelleme notları', 'Yenilikler madde madde.', 'enerjik', { kicker: 'Güncelleme' }],
    ['liste', 'espor', 'E-spor', 'Oyuncu röportajı', 'Sorular ve yanıtlar.', 'enerjik', { kicker: 'Röportaj' }],
    ['tablo', 'oyun', 'Oyun', 'Fiyat ve indirim', 'Oyunlar ve fiyatlar tablo halinde.', 'enerjik', { kicker: 'İndirim' }],
    ['kayan', 'espor', 'E-spor', 'Canlı maç', 'Altta kayan maç satırları.', 'enerjik', { kicker: 'Canlı' }],
  ],
  kultur: [
    ['manset', 'tiyatro', 'Tiyatro', 'Tiyatro afişi', 'Dev harfli afiş.', 'akustik', { kicker: 'Tiyatro' }],
    ['polaroid', 'sergi', 'Sergi', 'Sergi', 'Çerçeveli eser kartı.', 'akustik', { kicker: 'Sergi' }],
    ['polaroid', 'kitap', 'Kitap', 'Haftanın kitabı', 'Çerçeveli kitap kartı.', 'akustik', { kicker: 'Haftanın kitabı' }],
    ['duyuru', 'muze', 'Müze', 'Müze duyurusu', 'Tarih, saat ve yer satırları.', 'akustik', { kicker: 'Müze' }],
    ['takvim', 'festival', 'Festival', 'Festival', 'Takvim yaprağı ve bilgi satırları.', 'akustik', { kicker: 'Festival' }],
    ['alinti', 'soylesi', 'Söyleşi', 'Sanatçı söyleşisi', 'Büyük tırnak ve sanatçı.', 'akustik', { kicker: 'Söyleşi' }],
    ['sira', 'kitap', 'Kitap', 'En çok satan kitaplar', 'Haberdeki sıralama.', 'akustik', { kicker: 'Çok satanlar' }],
    ['takvim', 'sahne', 'Sahne', 'Opera ve bale bileti', 'Tarih, saat ve sahne.', 'akustik', { kicker: 'Sahne' }],
  ],
  ozelgun: [
    ['tablo', 'ramazan', 'Ramazan', 'İmsakiye', 'Vakitler tablo halinde.', 'sakin', { kicker: 'İmsakiye' }],
    ['sayac', 'ramazan', 'Ramazan', 'İftar sayacı', 'Güne kalan süre.', 'sakin', { kicker: 'Geri sayım' }],
    ['rakam', 'tatil', 'Tatil', 'Bayram tatili', 'Tatil süresi büyük rakamla.', 'sakin', { kicker: 'Bayram tatili' }],
    ['yorum', 'kandil', 'Kandil', 'Kandil kartı', 'Sade, yalnız yazı.', 'sakin', { kicker: 'Kandil' }],
    ['akis', 'tatil', 'Tatil', 'Resmî tatil takvimi', 'Tarihlerle tatiller.', 'sakin', { kicker: 'Resmî tatiller' }],
    ['rakam', 'ramazan', 'Ramazan', 'Fitre ve zekât', 'Tutar büyük rakamla.', 'sakin', { kicker: 'Fitre' }],
    ['takvim', 'etkinlik', 'Etkinlik', 'Ramazan etkinlikleri', 'Takvim yaprağı ve bilgi satırları.', 'sakin', { kicker: 'Etkinlik' }],
    ['alinti', 'bayram', 'Bayram', 'Bayram mesajı', 'Büyük tırnak ve mesajın sahibi.', 'sakin', { kicker: 'Bayram mesajı' }],
  ],
  otomotiv: [
    ['manset', 'tanitim', 'Tanıtım', 'Yeni model', 'Dev harfli manşet.', 'modern', { kicker: 'Yeni model' }],
    ['tablo', 'fiyat', 'Fiyat', 'Fiyat listesi', 'Modeller ve fiyatlar tablo halinde.', 'modern', { kicker: 'Fiyat listesi' }],
    ['karsi', 'kampanya', 'Kampanya', 'Kampanya karşılaştırma', 'İki kampanya karşı karşıya.', 'modern', { kicker: 'Kampanya' }],
    ['cubuk', 'satis', 'Satış', 'Satış verisi', 'Satış rakamları çubuklarla.', 'modern', { kicker: 'Satışlar' }],
    ['hesap', 'vergi', 'Vergi', 'ÖTV hesabı', 'Haberdeki tutar ve oranlar.', 'modern', { kicker: 'ÖTV' }],
    ['gosterge', 'elektrikli', 'Elektrikli', 'Elektrikli menzil', 'Menzil ya da şarj göstergesi.', 'modern', { kicker: 'Elektrikli' }],
    ['sira', 'satis', 'Satış', 'En çok satanlar', 'Haberdeki sıralama.', 'modern', { kicker: 'En çok satanlar' }],
    ['pano', 'inceleme', 'İnceleme', 'Test sürüşü', 'Teknik rakamlar kartlarda.', 'modern', { kicker: 'Test sürüşü' }],
  ],
  emlak: [
    ['hesap', 'kira', 'Kira', 'Kira artış hesabı', 'Haberdeki tutar ve oranlar.', 'kurumsal', { kicker: 'Kira artışı' }],
    ['cubuk', 'satis', 'Satış', 'Konut satışları', 'Satış rakamları çubuklarla.', 'kurumsal', { kicker: 'Konut satışları' }],
    ['tablo', 'fiyat', 'Fiyat', 'm² fiyatları', 'İller ve fiyatlar tablo halinde.', 'kurumsal', { kicker: 'm² fiyatları' }],
    ['oncesonra', 'donusum', 'Dönüşüm', 'Kentsel dönüşüm', 'Önce ve sonra görüntüsü.', 'kurumsal', { kicker: 'Kentsel dönüşüm' }],
    ['rakam', 'kredi', 'Kredi', 'Konut kredisi faizi', 'Faiz oranı büyük rakamla.', 'kurumsal', { kicker: 'Konut kredisi' }],
    ['harita', 'satis', 'Satış', 'İl bazında satış', 'Haritada iller.', 'kurumsal', { kicker: 'İl bazında' }],
    ['takvim', 'toki', 'Sosyal konut', 'TOKİ kurası', 'Takvim yaprağı ve bilgi satırları.', 'kurumsal', { kicker: 'Kura' }],
    ['liste', 'bilgi', 'Bilgi', 'Kiracı hakları', 'Haklar madde madde.', 'kurumsal', { kicker: 'Kiracı hakları' }],
  ],
  tarim: [
    ['rakam', 'hasat', 'Hasat', 'Hasat', 'Üretim miktarı büyük rakamla.', 'akustik', { kicker: 'Hasat' }],
    ['karsi', 'fiyat', 'Fiyat farkı', 'Tarladan rafa', 'Üretici ve market fiyatı karşı karşıya.', 'akustik', { kicker: 'Tarladan rafa' }],
    ['gosterge', 'su', 'Su', 'Baraj doluluk', 'Doluluk oranı göstergesi.', 'akustik', { kicker: 'Baraj doluluk' }],
    ['uyari', 'kuraklik', 'Kuraklık', 'Kuraklık uyarısı', 'Uyarı kartı ve etkilenen iller.', 'akustik', { kicker: 'Kuraklık', level: 'KURAKLIK UYARISI' }],
    ['duyuru', 'destek', 'Destek', 'Destek ödemesi', 'Tarih ve tutar satırları.', 'akustik', { kicker: 'Destek ödemesi' }],
    ['tablo', 'borsa', 'Borsa', 'Ürün fiyatları', 'Ürünler ve fiyatlar tablo halinde.', 'akustik', { kicker: 'Ürün fiyatları' }],
    ['polaroid', 'yasam', 'Yaşam', 'Çiftçi hikâyesi', 'Çerçeveli fotoğraf ve not.', 'akustik', { kicker: 'Çiftçi hikâyesi' }],
    ['cubuk', 'uretim', 'Üretim', 'Rekolte grafiği', 'Üretim rakamları çubuklarla.', 'akustik', { kicker: 'Rekolte' }],
  ],
  hayvan: [
    ['polaroid', 'hikaye', 'Hikâye', 'Sevimli hikâye', 'Çerçeveli fotoğraf ve not.', 'akustik', { kicker: 'Hikâye' }],
    ['duyuru', 'kayip', 'Kayıp', 'Kayıp ilanı', 'Tarih, yer ve bilgi satırları.', 'akustik', { kicker: 'Kayıp ilanı' }],
    ['bant', 'sahiplendirme', 'Sahiplendirme', 'Sahiplendirme', 'Görüntü üzerinde yuva arayan dostumuz.', 'akustik', { kicker: 'Yuva arıyor' }],
    ['yorum', 'iyi', 'İyi haber', 'İyi haber', 'Sade, yalnız yazı.', 'akustik', { kicker: 'İyi haber' }],
    ['liste', 'bakim', 'Bakım', 'Veteriner önerileri', 'Öneriler madde madde.', 'akustik', { kicker: 'Veteriner önerileri' }],
    ['bant', 'doga', 'Doğa', 'Yaban hayatı', 'Tam ekran görüntü, alt bantta manşet.', 'akustik', { kicker: 'Yaban hayatı' }],
    ['pano', 'barinak', 'Barınak', 'Barınak verisi', 'Barınak rakamları kartlarda.', 'akustik', { kicker: 'Barınak' }],
    ['akis', 'kurtarma', 'Kurtarma', 'Kurtarma operasyonu', 'Saatlerle kurtarma süreci.', 'akustik', { kicker: 'Kurtarma' }],
  ],
  teyit: [
    ['muhur', 'yanlis', 'Teyit', 'YANLIŞ damgası', 'İddia görüntüsü üzerinde kırmızı YANLIŞ damgası.', 'kurumsal', { kicker: 'Teyit', stamp: 'YANLIŞ' }],
    ['muhur', 'dogru', 'Teyit', 'DOĞRU damgası', 'İddia görüntüsü üzerinde yeşil DOĞRU damgası.', 'kurumsal', { kicker: 'Teyit', stamp: 'DOĞRU' }],
    ['muhur', 'yaniltici', 'Teyit', 'YANILTICI damgası', 'İddia görüntüsü üzerinde turuncu YANILTICI damgası.', 'kurumsal', { kicker: 'Teyit', stamp: 'YANILTICI' }],
    ['karsi', 'teyit', 'Teyit', 'İddia ve gerçek', 'İddia ve gerçek karşı karşıya.', 'kurumsal', { kicker: 'İddia ve gerçek' }],
    ['oncesonra', 'gorsel', 'Görsel analiz', 'Sahte görsel', 'Asıl ve değiştirilmiş görüntü yan yana.', 'kurumsal', { kicker: 'Görsel analiz' }],
    ['liste', 'yontem', 'Yöntem', 'Nasıl doğruladık', 'Adımlar madde madde.', 'kurumsal', { kicker: 'Nasıl doğruladık' }],
    ['liste', 'yontem', 'Yöntem', 'Kaynak kontrolü', 'Kontrol edilen kaynaklar madde madde.', 'kurumsal', { kicker: 'Kaynak kontrolü' }],
    ['liste', 'ozet', 'Özet', 'Haftanın iddiaları', 'İddialar madde madde.', 'kurumsal', { kicker: 'Haftanın iddiaları' }],
  ],
  ortak: [
    ['liste', 'bulten', 'Bülten', 'Günün özeti', 'Günün başlıkları madde madde.', 'kurumsal', { kicker: 'Günün özeti' }],
    ['akis', 'olay', 'Olay takibi', 'Olayın geçmişi', 'Tarihlerle olayın gelişimi.', 'kurumsal', { kicker: 'Olayın geçmişi' }],
    ['yorum', 'tarih', 'Tarih', 'Tarihte bugün', 'Sade, yalnız yazı.', 'sakin', { kicker: 'Tarihte bugün' }],
    ['liste', 'aciklayici', 'Açıklayıcı', '60 saniyede', 'Konunun özeti madde madde.', 'kurumsal', { kicker: '60 saniyede' }],
    ['liste', 'roportaj', 'Söyleşi', 'Röportaj', 'Sorular ve yanıtlar.', 'kurumsal', { kicker: 'Röportaj' }],
    ['soz', 'okuyucu', 'Vatandaş muhabir', 'Okuyucu videosu', 'Görüntü üzerinde söz, altında kimin söylediği.', 'kurumsal', { kicker: 'Okuyucu videosu' }],
    ['cubuk', 'secim', 'Seçim', 'Seçim gecesi: canlı sonuç', 'Oy oranları çubuklarla.', 'kurumsal', { kicker: 'Seçim sonuçları' }],
    ['harita', 'secim', 'Seçim', 'Seçim gecesi: il haritası', 'Haritada iller.', 'kurumsal', { kicker: 'Seçim' }],
    ['cubuk', 'anket', 'Etkileşim', 'Okuyucu anketi', 'Anket yüzdeleri çubuklarla.', 'kurumsal', { kicker: 'Anket' }],
  ],
  cevre: [
    ['grafik', 'iklim', 'İklim', 'Sıcaklık rekoru', 'Sıcaklık ve değişim oku.', 'akustik', { kicker: 'İklim' }],
    ['uyari', 'yangin', 'Yangın', 'Orman yangını alarmı', 'Uyarı kartı ve etkilenen iller.', 'akustik', { kicker: 'Orman yangını', level: 'ORMAN YANGINI' }],
    ['rakam', 'yangin', 'Yangın', 'Yanan alan', 'Yanan alan büyük rakamla.', 'akustik', { kicker: 'Yanan alan' }],
    ['gosterge', 'su', 'Su ve kuraklık', 'Baraj doluluk', 'Doluluk oranı göstergesi.', 'akustik', { kicker: 'Baraj doluluk' }],
    ['uyari', 'hava', 'Hava kalitesi', 'Hava kirliliği', 'Uyarı kartı.', 'akustik', { kicker: 'Hava kalitesi', level: 'HAVA KİRLİLİĞİ' }],
    ['cubuk', 'emisyon', 'Emisyon', 'Karbon karşılaştırma', 'Emisyon rakamları çubuklarla.', 'akustik', { kicker: 'Emisyon' }],
    ['pano', 'atik', 'Atık', 'Geri dönüşüm', 'Geri dönüşüm rakamları kartlarda.', 'akustik', { kicker: 'Geri dönüşüm' }],
    ['bant', 'doga', 'Doğa', 'Doğa koruma', 'Tam ekran görüntü, alt bantta manşet.', 'akustik', { kicker: 'Doğa koruma' }],
    ['oncesonra', 'iklim', 'İklim etkisi', 'Önce ve sonra', 'Önce ve sonra görüntüsü.', 'akustik', { kicker: 'Önce / sonra' }],
    ['alinti', 'iklim', 'İklim', 'Uzman uyarısı', 'Büyük tırnak ve uzman.', 'akustik', { kicker: 'Uzman uyarısı' }],
    ['liste', 'bilgi', 'Bilgilendirme', 'Ne yapabilirsiniz', 'Öneriler madde madde.', 'akustik', { kicker: 'Ne yapabilirsiniz' }],
    ['karsi', 'diplomasi', 'Diplomasi', 'İklim zirvesi', 'İki taraf karşı karşıya.', 'akustik', { kicker: 'İklim zirvesi' }],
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
const TEYIT = /\biddia|asilsiz|gercegi yansitmiyor|yaniltici|sahte (goruntu|video|haber|hesap)|teyit|dogrulama/
const HAYVAN = /kopek|kedi|barinak|sahiplendir|yaban hayat|veteriner|yavru|sokak hayvan/
const OZELGUN = /ramazan|iftar|imsakiye|kandil|bayram tatili|arife|fitre|zekat|resmi tatil/
const HIZMET = /nobetci eczane|su kesintisi|elektrik kesintisi|dogalgaz kesintisi|hal fiyat|pazar fiyat|otobus saatleri/
const TRAFIK = /trafige kapa|ulasima kapa|yol kapandi|akaryakit|benzin|motorin|kopru ve otoyol|ucus iptal|seferler iptal|trafik yogunlugu|toplu tasima/
const MEVZUAT = /resmi gazete|yonetmelik|yururluge gir|asgari ucret|memur zammi|harc|kanun teklifi/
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
  if (/siyaset|politika|secim/.test(cc)) add('siyaset')
  if (/magazin|muzik|sinema|dizi|televizyon/.test(cc)) add('magazin')
  if (/^(dunya|kibris|dis-haber)/.test(cc)) add('dunya')
  if (/saglik/.test(cc)) add('saglik')
  if (/egitim/.test(cc) || /\b(yks|lgs|kpss|okullar tatil|karne|meb)\b/.test(t)) add('egitim')
  if (/trafik|ulasim/.test(cc) || TRAFIK.test(t)) add('trafik')
  if (/mevzuat|resmi-gazete/.test(cc) || MEVZUAT.test(t)) add('mevzuat')
  if (/is-kariyer|kariyer|is-dunyasi|^is$|enerji/.test(cc) || /\bceo\b|bilanco|ihracat|fabrika yatirim/.test(t)) add('is')
  if (/gastronomi|yemek/.test(cc) || /\btarifi\b|malzemeler/.test(t)) add('gastronomi')
  if (/astroloji|burc/.test(cc) || /burc yorum|gunluk burc|haftalik burc/.test(t)) add('astroloji')
  if (/duyuru|bilgi|hizmet/.test(cc) || HIZMET.test(t)) add('hizmet')
  if (/teknoloji|bilim/.test(cc)) add('teknoloji')
  if (/oyun|espor/.test(cc)) add('oyun')
  if (/kultur|sanat|tiyatro|muze|tarih|festival|kitap|sergi/.test(cc)) add('kultur')
  if (/din|inanc|ozel-gun/.test(cc) || OZELGUN.test(t)) add('ozelgun')
  if (/otomobil|otomotiv/.test(cc)) add('otomotiv')
  if (/emlak|konut/.test(cc) || /kira artis|konut satis|\btoki\b|kentsel donusum/.test(t)) add('emlak')
  if (/tarim|hayvancilik/.test(cc)) add('tarim')
  if (/hayvan/.test(cc) || HAYVAN.test(t)) add('hayvan')
  if (/teyit|dogrulama/.test(cc) || TEYIT.test(t)) add('teyit')
  if (/cevre|iklim/.test(cc) || /orman yangini|iklim degisikligi|hava kirliligi|kuraklik|geri donusum/.test(t)) add('cevre')
  if (local) add('yerel')
  return out
}

const SUB_RULES: Record<KalipCat, Array<[string, RegExp]>> = {
  is: [
    ['bilanco', /bilanco|net kar|ciro|gelir/], ['yatirim', /yatirim|fabrika|tesis/], ['ihracat', /ihracat|ithalat/], ['atama', /atandi|atama|gorevine getirildi|ceo oldu/],
    ['girisim', /girisim|yatirim turu|startup/], ['istihdam', /istihdam|issizlik|calisan/], ['fuar', /fuar/], ['sektor', /sektor/], ['sirket', /ceo|sirket|satin al|birlesme/], ['analiz', /neden onemli|analiz/],
  ],
  gastronomi: [
    ['sure', /dakika pisir|pisirme suresi|firinda .* dakika/], ['tarif', /tarif|malzeme|yapilisi/], ['beslenme', /kalori|protein|besin degeri/], ['yoresel', /yoresel|cografi isaret/],
    ['restoran', /restoran|lokanta/], ['sef', /\bsef/], ['menu', /menu/], ['festival', /festival/], ['plan', /haftalik menu|yemek plani/],
  ],
  astroloji: [
    ['koc', /\bkoc\b/], ['boga', /\bboga\b/], ['ikizler', /ikizler/], ['yengec', /yengec/], ['aslan', /\baslan\b/], ['basak', /\bbasak\b/],
    ['terazi', /terazi/], ['akrep', /akrep/], ['yay', /\byay burc/], ['oglak', /oglak/], ['kova', /\bkova\b/], ['balik', /balik burc/],
  ],
  hizmet: [
    ['eczane', /eczane/], ['kesinti', /kesinti/], ['vefat', /vefat|hayatini kaybetti|taziye/], ['hal', /\bhal\b|hal fiyat/], ['pazar', /pazar fiyat|semt pazari/],
    ['ulasim', /otobus|sefer saat/], ['etkinlik', /ucretsiz etkinlik|etkinlik/], ['belediye', /belediye/], ['bilgi', /acil numara|112|155/],
  ],
  teknoloji: [
    ['gokyuzu', /tutulma|meteor|gokyuzu|dolunay/], ['yapayzeka', /yapay zeka|\bai\b/], ['guvenlik', /siber|guvenlik acigi|dolandiric|kimlik avi/],
    ['uygulama', /uygulama|guncelleme/], ['urun', /tanitti|lansman|yeni model|fiyati/], ['bilim', /bilim|arastirma|universite/], ['rehber', /nasil yapilir|adim adim/],
  ],
  oyun: [
    ['espor', /e-spor|espor|turnuva|takim/], ['inceleme', /inceleme|puan/], ['yayin', /yayin|izleyici|twitch/], ['oyun', /oyun|cikti|guncelleme/],
  ],
  kultur: [
    ['tiyatro', /tiyatro|oyun sahnelen/], ['sergi', /sergi/], ['kitap', /kitap|roman|yazar/], ['muze', /muze/], ['festival', /festival/], ['sahne', /opera|bale|konser/], ['soylesi', /soylesi|roportaj/],
  ],
  ozelgun: [
    ['ramazan', /ramazan|iftar|imsakiye|sahur|fitre|zekat/], ['kandil', /kandil/], ['tatil', /tatil/], ['bayram', /bayram/], ['etkinlik', /etkinlik/],
  ],
  otomotiv: [
    ['elektrikli', /elektrikli|menzil|sarj/], ['vergi', /\botv\b|vergi/], ['kampanya', /kampanya/], ['satis', /satis|en cok satan/], ['fiyat', /fiyat/], ['tanitim', /yeni model|tanitti|lansman/], ['inceleme', /test surusu|inceleme/],
  ],
  emlak: [
    ['kira', /kira/], ['kredi', /kredi|faiz/], ['toki', /\btoki\b|kura|sosyal konut/], ['donusum', /kentsel donusum/], ['satis', /satis/], ['fiyat', /metrekare|m2|fiyat/], ['bilgi', /hak|bilmeniz/],
  ],
  tarim: [
    ['su', /baraj|doluluk/], ['kuraklik', /kurak/], ['destek', /destek|odeme/], ['hasat', /hasat/], ['uretim', /rekolte|uretim/], ['fiyat', /uretici fiyat|tarladan|market/], ['borsa', /borsa|fiyat/], ['yasam', /ciftci/],
  ],
  hayvan: [
    ['kayip', /kayip/], ['sahiplendirme', /sahiplendir|yuva/], ['barinak', /barinak/], ['kurtarma', /kurtar/], ['bakim', /veteriner|bakim|asi/], ['doga', /yaban|doga/], ['iyi', /iyi haber|mutlu son/], ['hikaye', /./],
  ],
  teyit: [
    ['yanlis', /yanlis|asilsiz|gercegi yansitmiyor|sahte/], ['dogru', /dogru oldugu|teyit edildi|dogrulandi/], ['yaniltici', /yaniltici|baglamindan kopar|eski goruntu/],
    ['gorsel', /goruntu|fotograf|video/], ['ozet', /haftanin iddia/], ['yontem', /nasil dogruladik|kaynak/],
  ],
  ortak: [],
  cevre: [
    ['yangin', /yangin/], ['su', /baraj|doluluk/], ['hava', /hava kirliligi|hava kalitesi|partikul/], ['emisyon', /emisyon|karbon/], ['atik', /geri donusum|atik/],
    ['diplomasi', /zirve|cop\d|anlasma/], ['iklim', /iklim|sicaklik rekor|kuresel isinma/], ['doga', /koruma|nesli|orman/], ['bilgi', /neler yapabilir|oneri/],
  ],
  siyaset: [
    ['anket', /anket|oy orani|bugun secim olsa/], ['oylama', /kabul oyu|ret oyu|oylama|yasalasti/], ['yerel', /belediye|baskan|meclis uyesi|il genel meclisi/],
    ['yorum', /yorum|analiz|neden onemli/], ['surec', /takvim|surec|adim adim/],
  ],
  magazin: [
    ['vefat', /hayatini kaybetti|vefat|son yolculug|toprag/], ['hastalik', /yogun bakim|hastaneye kaldirildi|tedavi|ameliyat/],
    ['sinema', /film|vizyon|gise|fragman|sinema/], ['dizi', /dizi|bolum|sezon finali|kanal/], ['konser', /konser|turne|sahne/],
    ['etkinlik', /gala|kirmizi hali|odul toreni|festival|etkinlik/], ['influencer', /influencer|icerik uretici|takipci|sosyal medya/],
  ],
  dunya: [
    ['sondakika', /son dakika/], ['turkiye', /turkiye'?yi|turkiye'?ye etki|turkiye'?ye/], ['kriz', /kriz|catisma|protesto|saldiri|savas/],
    ['diplomasi', /zirve|gorusme|disisleri|diplomasi|anlasma imzala/], ['bolge', /sinir|bolge/],
  ],
  saglik: [
    ['ilac', /geri cagir|toplatil|seri/], ['salgin', /vaka|salgin|basvuru sayisi/], ['asi', /asi takvimi|asisi|asilama/],
    ['hizmet', /hastane|poliklinik|hizmete gir|yatakli/], ['uzman', /uzman|prof|doc\. dr|dr\./], ['hastalik', /belirti|hastalik|grip|enfeksiyon/],
    ['yasam', /oneri|beslenme|uyku|yuruyus/], ['hassas', /organ bagis|bagisla/],
    ['tedavi', /tedavi|ameliyat|muayene|lazer|goz sagligi|check-up/],
  ],
  egitim: [
    ['tatil', /okullar tatil|tatil edildi/], ['tercih', /tercih/], ['burs', /burs|kyk|kredi/], ['kayit', /kayit|basvuru/],
    ['takvim', /karne|yariyil|ders yili/], ['sinav', /yks|lgs|kpss|sinav/], ['degisiklik', /mufredat|yeni sistem|degisti/],
    ['politika', /bakan/], ['ogrenci', /birincisi|basari|odul/],
  ],
  trafik: [
    ['akaryakit', /akaryakit|benzin|motorin|lpg/], ['ucret', /kopru|otoyol|gecis ucret/], ['hava', /ucus|havalimani|sefer.*iptal/],
    ['yol', /kapandi|kapatildi|ulasima kapa/], ['toplu', /metro|otobus|marmaray|toplu tasima|vapur/], ['yogunluk', /yogunluk|bayram trafigi|yogun/],
    ['rota', /alternatif|guzergah/], ['canli', /canli/],
  ],
  mevzuat: [
    ['maas', /asgari ucret|memur zammi|maas/], ['hesap', /hesapla|ne kadar olacak/], ['harc', /harc|ceza tutar|para cezasi/],
    ['yururluk', /yururluge girecek|yururluk/], ['surec', /yasalasma|komisyon|genel kurul/], ['kapsam', /yararlanacak|kapsam/], ['resmi', /resmi gazete|yonetmelik/],
  ],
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
