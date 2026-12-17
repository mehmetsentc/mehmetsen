/**
 * REELS-T1 — NaHaber Reels şablonları (pure; safe for client, services and tests).
 *
 * A template = how the sound runs (audioMode) + how the words appear (textStyle) +
 * the theme music. Every template uses the same NaHaber brand (logo, navy, red, fonts);
 * only the storytelling changes, so different kinds of news get different reels.
 */
import type { ReelMusic, ReelStyle } from './reelOptions'
import { sportKind } from './scoreParse'
import { KALIP_DEFS, KALIP_CAT_LABEL } from './kalipCatalog'
import type { MontajStyle } from './montageLayouts'

/**
 * - voice_then_video: the presenter tells the story, then the story's own video sound (≤ 12 s)
 * - video_then_voice: the video's original sound opens the reel, then it is turned down and the presenter tells the story
 * - video_only: no voice-over — the video's original sound only, the story on screen as text
 * - music_only: no voice-over — theme music under on-screen text (photos or muted video)
 */
/** video10_voice_video = Sosyal Haber: ilk 10 sn videonun kendi sesi → seslendirme → kısa orijinal ses → kapanış */
export type ReelAudioMode = 'voice_then_video' | 'video_then_voice' | 'video_only' | 'music_only' | 'video5_then_voice' | 'video10_voice_video'
/**
 * captions = the spoken sentence · typewriter = letters typed one by one · ticker = scrolling news band ·
 * intro = REELS-16: the headline only for the first 3 s, then the clean original video (the story is in the post text) ·
 * clean = REELS-T2: no text at all — full-frame picture with only the faint drifting NaHaber watermark, no end card
 */
/** scenes = (Aralık 2026) haberin bütün video ve fotoğrafları sahne sahne; her sahnede bir haber cümlesi (sol alt, kırmızı imleç) */
export type ReelTextStyle = 'captions' | 'typewriter' | 'ticker' | 'intro' | 'clean' | 'akis' | 'vurgu' | 'gazete' | 'scenes'
  | 'kutulu' | 'ajans' | 'cerceve' | 'bant' | 'skor' | 'magazin' | 'manset' | 'teknoloji'
  | 'kesif' | 'kartpostal' | 'rota' | 'dosya'
  | 'mac_sonucu' | 'futbol_analiz' | 'spor_flas'
  | 'olay_yeri' | 'olay_akisi' | 'olay_haritasi' | 'operasyon' | 'mahkeme' | 'uyari'
  | 'paparazzi' | 'dizi_tv' | 'sanatci' | 'konser' | 'sinema' | 'tiyatro'
  | 'kure' | 'canli_baglanti' | 'zirve' | 'neler_biliyoruz' | 'turkiye_etkisi' | 'kriz_masasi'
  | 'sektor_panosu' | 'doluluk' | 'yatirim' | 'kalkis_panosu' | 'binis_karti' | 'turistik_tabela' | 'polaroid' | 'gezi_rehberi' | 'retro_afis'
  /** KENDİ ŞABLONUN (sürükle-bırak oluşturucu) */
  | 'ozel'
  /** KALIP ŞABLONLARI (10 Ara 2026): ortak düzen + şablon tanımı (kalipCatalog) */
  | 'kalip'

export type ReelTemplateId = 'klasik' | 'sahadan' | 'orijinal' | 'daktilo' | 'sondakika' | 'spor' | 'analiz' | 'temiz' | 'temiz_orijinal' | 'orijinal_filigran' | 'akis' | 'vurgu' | 'gazete' | 'altyazili' | 'altyazili_orijinal' | 'standart' | 'konum'
  | 'akis_muzikli' | 'vurgu_muzikli' | 'gazete_muzikli'
  | 'kutulu' | 'ajans' | 'cerceve' | 'bant' | 'skor' | 'magazin' | 'manset' | 'teknoloji'
  | 'kesif' | 'kartpostal' | 'rota' | 'dosya'
  | 'mac_sonucu' | 'futbol_analiz' | 'spor_flas'
  | 'olay_yeri' | 'olay_akisi' | 'olay_haritasi' | 'operasyon' | 'mahkeme' | 'uyari'
  | 'paparazzi' | 'dizi_tv' | 'sanatci' | 'konser' | 'sinema' | 'tiyatro'
  | 'kure' | 'canli_baglanti' | 'zirve' | 'neler_biliyoruz' | 'turkiye_etkisi' | 'kriz_masasi'
  | 'sektor_panosu' | 'doluluk' | 'yatirim' | 'kalkis_panosu' | 'binis_karti' | 'turistik_tabela' | 'polaroid' | 'gezi_rehberi' | 'retro_afis'
  | 'montaj_cizgili' | 'montaj_konusan' | 'montaj_halka' | 'montaj_gonderi'
  | 'montaj_hizli' | 'montaj_bolunmus' | 'montaj_kaynak' | 'sosyal_haber'
  | `k_${string}`

export type ReelTemplate = {
  id: ReelTemplateId
  label: string
  description: string
  audioMode: ReelAudioMode
  textStyle: ReelTextStyle
  /** Theme music for this template ('auto' = by story style). */
  music: ReelMusic
  /** Needs a story video with real sound; otherwise it falls back (see fallbackTemplate). */
  needsVideoAudio: boolean
  /** sahne şablonunun görünümü (yalnız textStyle 'scenes'): 'konum' = «81 İl / Konum» (harita açılışı, plaka, konum merceği) */
  sceneLook?: 'konum'
  /** MONTAJ (Aralık 2026): hızlı kesim / bölünmüş ekran / kaynak kartı; yalnız textStyle 'scenes' */
  montaj?: MontajStyle
  /** KALIP: şablon tanımının kimliği (textStyle 'kalip') */
  kalip?: string
}

export const REEL_TEMPLATES: ReelTemplate[] = [
  {
    // SOSYAL HABER (12 Ara 2026): global haber sitelerinin sosyal video düzeni — videolu haberde ilk öneri
    id: 'sosyal_haber',
    label: 'Sosyal Haber (Orijinal Ses + Anlatım)',
    description: 'Video tam ekran. İlk 10 saniye haberin kendi sesi ve kalın başlık; başlık harf harf silinir, ardından spiker anlatır, cümleler 2–3 kelimelik altyazıyla akar; anlatım bitince videonun kendi sesiyle kısa bir bölüm ve kapanış. Sağ üstte dikey NaHaber.com.',
    audioMode: 'video10_voice_video',
    textStyle: 'scenes',
    music: 'none',
    needsVideoAudio: true,
    montaj: 'sosyal',
  },
  {
    id: 'montaj_cizgili',
    label: 'Çizgili Manşet',
    description: 'Görüntü tam ekran. Kırmızı çizgi çekilir, gazete yazısıyla başlık kelime kelime soldan gelir ve video boyunca kalır; altında spikerin cümleleri akar. Yatay görüntü kırpılmaz. Video varsa ilk 5 saniye kendi sesi.',
    audioMode: 'video5_then_voice',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
    montaj: 'cizgili',
  },
  {
    id: 'montaj_konusan',
    label: 'Konuşan Kişi',
    description: 'Açıklama ve röportaj videosu için. Önce başlık, sonra kişinin adı ve unvanı gelir; ardından kadraj açılır ve haberin cümleleri altyazı olur. Ses videonun kendi sesi, seslendirme yok. Ad ve unvanı siz yazarsınız.',
    audioMode: 'video_only',
    textStyle: 'scenes',
    music: 'none',
    needsVideoAudio: true,
    montaj: 'konusan',
  },
  {
    id: 'montaj_halka',
    label: 'Dikkat Halkası',
    description: 'Haberin fotoğrafında sizin işaretlediğiniz ayrıntının çevresine kırmızı halka çizilir, görüntü oraya yaklaşır. Gazete yazısıyla başlık, seslendirmeli anlatım. Yer işaretlenmezse halka çizilmez.',
    audioMode: 'voice_then_video',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
    montaj: 'halka',
  },
  {
    id: 'montaj_gonderi',
    label: 'Gönderi Kartı',
    description: 'Resmî açıklama ya da sosyal medya gönderisi, haber görüntüsünün üstünde beyaz kartta büyüyerek gelir; altında spikerin cümleleri akar. Gönderi metnini siz yazarsınız; boşsa kartta haberin özeti yer alır.',
    audioMode: 'video5_then_voice',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
    montaj: 'gonderi',
  },
  {
    id: 'montaj_hizli',
    label: 'Hızlı Kesim + Kelime Altyazı',
    description: 'Seslendirme yok, haber müziği. Haberin videoları ve fotoğrafları hızlı kesimlerle akar; cümleler 2–3 kelimelik parçalar halinde belirir. Sağ üstte NaHaber.com filigranı.',
    audioMode: 'music_only',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
    montaj: 'hizli',
  },
  {
    id: 'montaj_bolunmus',
    label: 'Bölünmüş Ekran',
    description: 'Seslendirme yok, haber müziği. İki görüntü üstten ve alttan gelip ortada beyaz çizgide birleşir; önce kalın başlık, sonra haber cümleleri. Sağ üstte NaHaber.com filigranı.',
    audioMode: 'music_only',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
    montaj: 'bolunmus',
  },
  {
    id: 'montaj_kaynak',
    label: 'Kaynak Kartı',
    description: 'Seslendirme yok, haber müziği. Haber cümlesi beyaz alıntı kartında, görüntünün üstünde; kaynak verilmişse kartın altında. Sağ üstte NaHaber.com filigranı.',
    audioMode: 'music_only',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
    montaj: 'kaynak',
  },
  {
    id: 'standart',
    label: 'Standart Haber',
    description: 'Seslendirmeli ve müzikli sahne haber. Video varsa ilk 5 saniye kendi sesi, sonra spiker anlatır. Fotoğraflarda hareketli Ken Burns geçişleri.',
    audioMode: 'video5_then_voice',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
  },
  {
    id: 'konum',
    label: 'Konum (81 İl)',
    description: 'Noktalı Türkiye haritasında haberin iline iğne düşer, başlık mercan kartta açılır; sahnelerde plaka ve konum merceği. Seslendirmeli, müzikli. Yerel haberler için.',
    audioMode: 'video5_then_voice',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
    sceneLook: 'konum',
  },
  {
    id: 'altyazili',
    label: 'Altyazılı Haber',
    description: 'Seslendirme yok. Haberin bütün videoları ve fotoğrafları sahne sahne akar; her sahnede bir haber cümlesi, altta haber müziği.',
    audioMode: 'music_only',
    textStyle: 'scenes',
    music: 'auto',
    needsVideoAudio: false,
  },
  {
    id: 'altyazili_orijinal',
    label: 'Orijinal Ses + Altyazı',
    description: 'Seslendirme yok. Haberin videoları kendi sesiyle sahne sahne akar, fotoğraflar araya girer; haber cümleleri ekranda.',
    audioMode: 'video_only',
    textStyle: 'scenes',
    music: 'none',
    needsVideoAudio: true,
  },
  {
    id: 'akis',
    label: 'Akış',
    description: 'Tam ekran görüntü; büyük beyaz başlık, ardından ortada kelime kelime akan alt yazı. Yer · tarih damgası, hassas haberde uyarı. Gündem, asayiş, dünya.',
    audioMode: 'voice_then_video',
    textStyle: 'akis',
    music: 'auto',
    needsVideoAudio: false,
  },
  {
    id: 'vurgu',
    label: 'Vurgu',
    description: 'Bir-iki kelimelik dev, vurgulu alt yazı; rakam ve kilit kelime renkli. Hızlı geçişler. Spor, magazin, çarpıcı açıklamalar.',
    audioMode: 'voice_then_video',
    textStyle: 'vurgu',
    music: 'auto',
    needsVideoAudio: false,
  },
  {
    id: 'gazete',
    label: 'Gazete',
    description: 'Beyaz kutularda serif başlık (daktilo), siyah kutulu alt yazı, kategori etiketi. Sakin tempo. Siyaset, ekonomi, analiz, vefat.',
    audioMode: 'voice_then_video',
    textStyle: 'gazete',
    music: 'sakin',
    needsVideoAudio: false,
  },
  // YENİ TARZLAR (Aralık 2026, ekran kayıtlarından — yalnız yerleşim fikri, NaHaber kimliğiyle)
  {
    id: 'kutulu',
    label: 'Kutulu Altyazı',
    description: 'Her altyazı satırı ayrı kırmızı kutuda belirir; sol üstte tarih ve yer etiketi. Yatay video kırpılmaz, bulanık zemin. Dünya, gündem, kaynak videolu haber.',
    audioMode: 'voice_then_video',
    textStyle: 'kutulu',
    music: 'sakin',
    needsVideoAudio: false,
  },
  {
    id: 'ajans',
    label: 'Ajans',
    description: 'Simge + kalın başlık, altında kırmızı çizgili bant (yer · tarih), altta küçük konuşma altyazısı. Açıklama, röportaj, konuşan kişi videoları.',
    audioMode: 'voice_then_video',
    textStyle: 'ajans',
    music: 'sakin',
    needsVideoAudio: false,
  },
  {
    id: 'cerceve',
    label: 'Çerçeveli Kart',
    description: 'Kırmızı-siyah çapraz zemin, üstte büyük harf başlık; video / fotoğraf kırmızı kenarlı kartın içinde. Son dakika, olay, asayiş.',
    audioMode: 'voice_then_video',
    textStyle: 'cerceve',
    music: 'auto',
    needsVideoAudio: false,
  },
  {
    id: 'bant',
    label: 'Marka Bandı',
    description: 'Üstte NaHaber bandı, altta büyük harf kalın başlık; ardından aynı yerde kalın alt yazı. Genel haber.',
    audioMode: 'voice_then_video',
    textStyle: 'bant',
    music: 'auto',
    needsVideoAudio: false,
  },
  {
    id: 'skor',
    label: 'Skor',
    description: 'Ortada tek büyük kelime (sesle eş zamanlı); başlıkta skor varsa skor kartı, tırnaklı söz varsa alıntı kartı, üstte kategori · tarih şeridi. Spor.',
    audioMode: 'voice_then_video',
    textStyle: 'skor',
    music: 'enerjik',
    needsVideoAudio: false,
  },
  {
    id: 'magazin',
    label: 'Magazin',
    description: 'Eğik kalın alt yazı, kilit kelime sarı; köşede NaHaber rozeti. Magazin, yaşam, ünlüler.',
    audioMode: 'voice_then_video',
    textStyle: 'magazin',
    music: 'auto',
    needsVideoAudio: false,
  },
  {
    id: 'manset',
    label: 'Manşet',
    description: 'Fotoğrafın alt yarısında büyük serif manşet, ardından serif alt yazı; üstte kategori · tarih. Fotoğraflı haber.',
    audioMode: 'voice_then_video',
    textStyle: 'manset',
    music: 'sakin',
    needsVideoAudio: false,
  },
  {
    id: 'teknoloji',
    label: 'Teknoloji Kartı',
    description: 'Mor-lacivert zemin, kırmızı başlıklı kart; görsel yoksa kartta parlayan kilit kelime. Altta vurgulu tek kelime. Teknoloji, bilim; görselsiz haber.',
    audioMode: 'voice_then_video',
    textStyle: 'teknoloji',
    music: 'auto',
    needsVideoAudio: false,
  },
  // YENİ ŞABLONLAR (Aralık 2026): mevcut haber tarzlarının seslendirmesiz, müzikli sürümleri. Seslendirme
  // olmadığında bu tarzlar zaten müzik kipine düşüyordu (renderDynamic); burada doğrudan seçilebilir.
  // KATEGORİ TASARIMLARI (Aralık 2026): Turizm (Keşif · Kartpostal · Rota) ve Asayiş (Dosya)
  {
    id: 'kesif',
    label: 'Keşif',
    description: 'Turizm: tam ekran manzara, konum iğnesiyle büyük yer adı, iri başlık ve güneş sarısı çizgi. Gezi, tatil, yerel turizm.',
    audioMode: 'voice_then_video',
    textStyle: 'kesif',
    music: 'akustik',
    needsVideoAudio: false,
  },
  {
    id: 'kartpostal',
    label: 'Kartpostal',
    description: 'Turizm: görüntü beyaz çerçeveli kartpostalda, pul ve posta damgası, kâğıt zemin, el yazısı gibi eğik başlık.',
    audioMode: 'voice_then_video',
    textStyle: 'kartpostal',
    music: 'lofi',
    needsVideoAudio: false,
  },
  {
    id: 'rota',
    label: 'Rota',
    description: 'Turizm: üstte noktalı rota çizgisinde ilerleyen iğne, başlık beyaz kartta, her cümle numaralı bir «durak».',
    audioMode: 'voice_then_video',
    textStyle: 'rota',
    music: 'modern',
    needsVideoAudio: false,
  },
  // TURİZM TASARIMLARI (Aralık 2026) — iş dünyası, güncel, gezi tanıtımı; her birinin kendi sesi
  {
    id: 'sektor_panosu',
    label: 'Sektör Panosu',
    description: 'Turizm iş dünyası: büyük rakam (gelir / ziyaretçi), yüzde değişim çipi, geçen yıl ile bu yılı karşılaştıran çubuklar. Kurumsal erkek spiker.',
    audioMode: 'voice_then_video',
    textStyle: 'sektor_panosu',
    music: 'kurumsal',
    needsVideoAudio: false,
  },
  {
    id: 'doluluk',
    label: 'Doluluk',
    description: 'Turizm sektörü: üstte görüntü, dolan halka göstergede doluluk yüzdesi, bölge ve dönem kutuları. Enerjik kadın spiker.',
    audioMode: 'voice_then_video',
    textStyle: 'doluluk',
    music: 'modern',
    needsVideoAudio: false,
  },
  {
    id: 'yatirim',
    label: 'Yatırım Kartı',
    description: 'Turizm yatırımı: mavi kareli zeminde kendini çizen bina, çerçeveli görüntü, yatırım tutarı, yatak / açılış / istihdam çipleri. Ağırbaşlı erkek spiker.',
    audioMode: 'voice_then_video',
    textStyle: 'yatirim',
    music: 'kurumsal',
    needsVideoAudio: false,
  },
  {
    id: 'kalkis_panosu',
    label: 'Kalkış Panosu',
    description: 'Turizm güncel: harfleri tek tek dönen pano; varış yeri ve durum (sezon açıldı, yeniden başladı, iptal …). Hızlı kadın spiker.',
    audioMode: 'voice_then_video',
    textStyle: 'kalkis_panosu',
    music: 'modern',
    needsVideoAudio: false,
  },
  {
    id: 'binis_karti',
    label: 'Biniş Kartı',
    description: 'Yeni sefer / hat: biniş kartında nereden → nereye, ilerleyen ok, tarih, ulaşım türü ve barkod. Canlı erkek spiker.',
    audioMode: 'voice_then_video',
    textStyle: 'binis_karti',
    music: 'enerjik',
    needsVideoAudio: false,
  },
  {
    id: 'turistik_tabela',
    label: 'Turistik Tabela',
    description: 'Gezilecek yer: kahverengi turistik tabelada yer adı ve simgesi, ziyaret saati ve durum çipleri. Sıcak kadın spiker.',
    audioMode: 'voice_then_video',
    textStyle: 'turistik_tabela',
    music: 'akustik',
    needsVideoAudio: false,
  },
  {
    id: 'polaroid',
    label: 'Polaroid',
    description: 'Gezi tanıtımı: açık zeminde düşen üç polaroid kare (haberde birden çok görsel varsa her karede ayrı), el yazısı notlar, tırnaklı başlık. Samimi kadın spiker.',
    audioMode: 'voice_then_video',
    textStyle: 'polaroid',
    music: 'lofi',
    needsVideoAudio: false,
  },
  {
    id: 'gezi_rehberi',
    label: 'Gezi Rehberi',
    description: 'Gezi tanıtımı: «… ne yapılır?» başlığı, haberden GÖR / YE / KAL / YAP maddeleri. Neşeli kadın spiker.',
    audioMode: 'voice_then_video',
    textStyle: 'gezi_rehberi',
    music: 'akustik',
    needsVideoAudio: false,
  },
  {
    id: 'retro_afis',
    label: 'Retro Afiş',
    description: 'Gezi tanıtımı: eski seyahat afişi; dönen güneş ışınları, iri yer adı, sıcak tonlu görüntü. Sakin erkek spiker.',
    audioMode: 'voice_then_video',
    textStyle: 'retro_afis',
    music: 'sakin',
    needsVideoAudio: false,
  },
  {
    id: 'dosya',
    label: 'Dosya',
    description: 'Asayiş: lacivert dosya panosu, görüntü ataşlı delil kutusunda, kırmızı DOSYA damgası, daktilo başlık. Sakin anlatım.',
    audioMode: 'voice_then_video',
    textStyle: 'dosya',
    music: 'sakin',
    needsVideoAudio: false,
  },
  // ASAYİŞ TASARIMLARI (Aralık 2026) — her birinde spiker kartı ve karaoke altyazı
  {
    id: 'olay_yeri',
    label: 'Olay Yeri',
    description: 'Asayiş: tam ekran gri tonlu görüntü, kayarak gelen sarı «OLAY YERİ · GİRİLMEZ» şeritleri, yer damgası, büyük başlık. Ciddi anlatım.',
    audioMode: 'voice_then_video',
    textStyle: 'olay_yeri',
    music: 'sakin',
    needsVideoAudio: false,
  },
  {
    id: 'olay_akisi',
    label: 'Olay Akışı',
    description: 'Asayiş: lacivert pano, aşağı uzayan zaman çizelgesi; haberdeki saatler adım adım açılır (saat yoksa cümle sırası). Adım adım anlatım.',
    audioMode: 'voice_then_video',
    textStyle: 'olay_akisi',
    music: 'sakin',
    needsVideoAudio: false,
  },
  {
    id: 'olay_haritasi',
    label: 'Olay Haritası',
    description: 'Asayiş / trafik: koyu temsili sokak haritası, düşen kırmızı iğne ve nabız halkası, yer · sokak kartı. Bilgilendirici anlatım.',
    audioMode: 'voice_then_video',
    textStyle: 'olay_haritasi',
    music: 'sakin',
    needsVideoAudio: false,
  },
  {
    id: 'operasyon',
    label: 'Operasyon Raporu',
    description: 'Asayiş: üstte karartılmış görüntü, haberdeki rakamlar kehribar kartlarda sayarak açılır (adres, gözaltı, ele geçirilen). Resmî anlatım.',
    audioMode: 'voice_then_video',
    textStyle: 'operasyon',
    music: 'kurumsal',
    needsVideoAudio: false,
  },
  {
    id: 'mahkeme',
    label: 'Mahkeme Kararı',
    description: 'Adliye: krem kâğıt, bordo serif başlık, alıntı kutusu, damga gibi basılan karar rozeti ve sonraki duruşma tarihi. Ağırbaşlı anlatım.',
    audioMode: 'voice_then_video',
    textStyle: 'mahkeme',
    music: 'none',
    needsVideoAudio: false,
  },
  {
    id: 'uyari',
    label: 'Uyarı / Dolandırıcılık',
    description: 'Kamu uyarısı: turuncu «DİKKAT» bandı, örnek mesaj balonu, sırayla gelen «Nasıl korunursunuz?» maddeleri. Samimi, uyarıcı anlatım.',
    audioMode: 'voice_then_video',
    textStyle: 'uyari',
    music: 'sakin',
    needsVideoAudio: false,
  },
  // DÜNYA TASARIMLARI (Aralık 2026) — her birinin kendi sesi; spiker kartı ve karaoke altyazı
  {
    id: 'kure',
    label: 'Küre',
    description: 'Dünya: dönen küre, olay yerine düşen iğne, ülke ve şehir adı, İstanbul\'a uzaklık. Ciddi erkek spiker.',
    audioMode: 'voice_then_video',
    textStyle: 'kure',
    music: 'kurumsal',
    needsVideoAudio: false,
  },
  {
    id: 'canli_baglanti',
    label: 'Canlı Bağlantı',
    description: 'Dünya: tam ekran görüntü, «canlı bağlantı» çipi, şehir, oranın yerel saati ve Türkiye saati. Canlı muhabir sesi, müziksiz.',
    audioMode: 'voice_then_video',
    textStyle: 'canli_baglanti',
    music: 'none',
    needsVideoAudio: false,
  },
  {
    id: 'zirve',
    label: 'Zirve',
    description: 'Diplomasi: altın çizgili görüntü şeridi, iki ülke karşılıklı, yer ve tarih. Resmi erkek spiker.',
    audioMode: 'voice_then_video',
    textStyle: 'zirve',
    music: 'kurumsal',
    needsVideoAudio: false,
  },
  {
    id: 'neler_biliyoruz',
    label: 'Neler Biliyoruz',
    description: 'Açıklayıcı: açık zemin, başlık ve haberden numaralı üç kısa bilgi. Açıklayıcı kadın spiker.',
    audioMode: 'voice_then_video',
    textStyle: 'neler_biliyoruz',
    music: 'sakin',
    needsVideoAudio: false,
  },
  {
    id: 'turkiye_etkisi',
    label: "Türkiye'ye Etkisi",
    description: "Dünyadaki gelişme ve altında kırmızı kenarlı «Türkiye'ye etkisi» kartı (haberde Türkiye'yi anan cümle). Net kadın spiker.",
    audioMode: 'voice_then_video',
    textStyle: 'turkiye_etkisi',
    music: 'modern',
    needsVideoAudio: false,
  },
  {
    id: 'kriz_masasi',
    label: 'Kriz Masası',
    description: 'Kriz / çatışma: yeşil tonlu görüntü üstünde dönen radar, bölge adı, metne göre 5 dereceli gerilim göstergesi. Derin erkek spiker.',
    audioMode: 'voice_then_video',
    textStyle: 'kriz_masasi',
    music: 'sakin',
    needsVideoAudio: false,
  },
  // MAGAZİN · KÜLTÜR TASARIMLARI (Aralık 2026) — her birinin kendi sesi; spiker kartı ve karaoke altyazı
  {
    id: 'paparazzi',
    label: 'Paparazzi',
    description: 'Magazin: tam ekran görüntü, patlayan foto flaşları ve parıltılar, pembe çerçeve, vurgulu kelimeli büyük başlık. Neşeli kadın spiker.',
    audioMode: 'voice_then_video',
    textStyle: 'paparazzi',
    music: 'modern',
    needsVideoAudio: false,
  },
  {
    id: 'dizi_tv',
    label: 'Bölüm Kartı',
    description: 'Dizi / TV: mor zemin, görüntü TV ekranı çerçevesinde; bölüm numarası, «final / yeni bölüm», yayın saati çipleri. Sıcak erkek anlatıcı.',
    audioMode: 'voice_then_video',
    textStyle: 'dizi_tv',
    music: 'modern',
    needsVideoAudio: false,
  },
  {
    id: 'sanatci',
    label: 'Sanatçı Profili',
    description: 'Sanatçı haberi: siyah-altın, yuvarlak portre ve dönen halka, serif sanatçı adı, tırnaklı söz balonu. Sakin kadın spiker.',
    audioMode: 'voice_then_video',
    textStyle: 'sanatci',
    music: 'akustik',
    needsVideoAudio: false,
  },
  {
    id: 'konser',
    label: 'Sahne Bileti',
    description: 'Konser: sallanan sahne ışıkları, ekolayzer, kalabalık silueti; bilet kartında tarih, saat, mekân, «biletler satışta» damgası. Enerjik erkek spiker.',
    audioMode: 'voice_then_video',
    textStyle: 'konser',
    music: 'enerjik',
    needsVideoAudio: false,
  },
  {
    id: 'sinema',
    label: 'Vizyon',
    description: 'Sinema: film şeridi kenarları, sinema oranında görüntü, iri afiş başlığı; «vizyonda» tarihi, tür ve süre çipleri. Derin fragman sesi.',
    audioMode: 'voice_then_video',
    textStyle: 'sinema',
    music: 'sakin',
    needsVideoAudio: false,
  },
  {
    id: 'tiyatro',
    label: 'Perde',
    description: 'Tiyatro: açılan kırmızı kadife perde, spot ışığı; krem oyun programında sahne, tarih ve yöneten. Ağırbaşlı kadın spiker, müziksiz.',
    audioMode: 'voice_then_video',
    textStyle: 'tiyatro',
    music: 'none',
    needsVideoAudio: false,
  },
  // SPOR TASARIMLARI (Aralık 2026)
  {
    id: 'mac_sonucu',
    label: 'Maç Sonucu',
    description: 'Spor: çim yeşili zemin, üstte büyük skor tabelası (ev sahibi | skor | konuk), görüntü beyaz çerçeveli kartta, altında başlık. Maç sonucu haberleri.',
    audioMode: 'voice_then_video',
    textStyle: 'mac_sonucu',
    music: 'enerjik',
    needsVideoAudio: false,
  },
  {
    id: 'futbol_analiz',
    label: 'Futbol Analiz',
    description: 'Spor: taktik tahtası — tebeşir saha çizgileri ve oklar, «ANALİZ» etiketi, görüntü çerçeveli kartta, cümleler numaralı maddeler. Analiz, yorum, istatistik.',
    audioMode: 'voice_then_video',
    textStyle: 'futbol_analiz',
    music: 'sakin',
    needsVideoAudio: false,
  },
  {
    id: 'spor_flas',
    label: 'Spor Flaş',
    description: 'Spor: tam ekran görüntü, çapraz kayan yeşil-sarı şeritler, eğik iri başlık, nabız gibi «SPOR» etiketi. Son dakika spor haberleri için — «son dakika» yazısı yok.',
    audioMode: 'voice_then_video',
    textStyle: 'spor_flas',
    music: 'enerjik',
    needsVideoAudio: false,
  },
  {
    id: 'akis_muzikli',
    label: 'Akış · Müzikli',
    description: 'Seslendirme yok. Akış düzeni: büyük başlık, ardından ortada kelime kelime akan haber cümleleri; altta haber müziği. Sessiz izlenen akış için.',
    audioMode: 'music_only',
    textStyle: 'akis',
    music: 'auto',
    needsVideoAudio: false,
  },
  {
    id: 'vurgu_muzikli',
    label: 'Vurgu · Müzikli',
    description: 'Seslendirme yok. Bir-iki kelimelik dev vurgulu yazılar, enerjik müzik ve hızlı geçişler. Spor, magazin, müzik haberleri.',
    audioMode: 'music_only',
    textStyle: 'vurgu',
    music: 'enerjik',
    needsVideoAudio: false,
  },
  {
    id: 'gazete_muzikli',
    label: 'Gazete · Sakin Müzik',
    description: 'Seslendirme yok. Gazete düzeninde serif başlık ve kutulu haber cümleleri, altta sakin müzik. Ekonomi, analiz, kültür.',
    audioMode: 'music_only',
    textStyle: 'gazete',
    music: 'sakin',
    needsVideoAudio: false,
  },
  {
    id: 'klasik',
    label: 'Klasik Anlatım',
    description: 'Spiker haberi anlatır, ardından haberin kendi videosu sesiyle oynar.',
    audioMode: 'voice_then_video',
    textStyle: 'captions',
    music: 'auto',
    needsVideoAudio: false,
  },
  {
    id: 'sahadan',
    label: 'Sahadan',
    description: 'Önce videonun orijinal sesi duyulur; sonra ses kısılır ve haber anlatılır.',
    audioMode: 'video_then_voice',
    textStyle: 'captions',
    music: 'none',
    needsVideoAudio: true,
  },
  {
    id: 'orijinal',
    label: 'Orijinal Ses',
    description: 'Seslendirme yok. İlk 3 saniye manşet, sonra haberin orijinal videosu yazısız ve net; haber gönderi açıklamasında.',
    audioMode: 'video_only',
    textStyle: 'intro',
    music: 'none',
    needsVideoAudio: true,
  },
  {
    id: 'daktilo',
    label: 'Daktilo',
    description: 'Seslendirme yok. Müzik eşliğinde başlık ve özet daktilo gibi yazılır.',
    audioMode: 'music_only',
    textStyle: 'typewriter',
    music: 'sakin',
    needsVideoAudio: false,
  },
  {
    id: 'sondakika',
    label: 'Son Dakika',
    description: 'Hızlı anlatım, son dakika müziği ve alt bantta kayan son dakika yazısı.',
    audioMode: 'voice_then_video',
    textStyle: 'ticker',
    music: 'sondakika',
    needsVideoAudio: false,
  },
  {
    id: 'spor',
    label: 'Spor',
    description: 'Önce tribün / saha sesi, sonra enerjik müzikle anlatım.',
    audioMode: 'video_then_voice',
    textStyle: 'captions',
    music: 'enerjik',
    needsVideoAudio: true,
  },
  {
    id: 'analiz',
    label: 'Analiz',
    description: 'Sakin anlatım; cümleler daktilo gibi ekrana yazılır.',
    audioMode: 'voice_then_video',
    textStyle: 'typewriter',
    music: 'sakin',
    needsVideoAudio: false,
  },
  {
    id: 'temiz',
    label: 'Temiz · Seslendirmeli',
    description: 'Ekranda hiç yazı yok. Spiker haberi video üzerinde anlatır, ardından videonun kendi sesi.',
    audioMode: 'voice_then_video',
    textStyle: 'clean',
    music: 'none',
    needsVideoAudio: false,
  },
  {
    id: 'temiz_orijinal',
    label: 'Temiz · Orijinal Ses',
    description: 'Seslendirme ve yazı yok. Videonun tamamı orijinal sesiyle.',
    audioMode: 'video_only',
    textStyle: 'clean',
    music: 'none',
    needsVideoAudio: true,
  },
  {
    // ORİJİNAL VİDEO + FİLİGRAN: kendi yolu vardır (originalOverlay.ts); kare kare çizilmez, süre kısaltılmaz
    id: 'orijinal_filigran',
    label: 'Orijinal Video + Filigran',
    description: 'Haberin videosu kendi sesi, kendi süresi ve kendi oranıyla. Üstünde yalnız NaHaber filigranı ve girişte kısa açıklama yazısı.',
    audioMode: 'video_only',
    textStyle: 'intro',
    music: 'none',
    needsVideoAudio: true,
  },
]

/** KALIP ŞABLONLARI (10 Ara 2026): kategori şablonları — seslendirmeli, kendi müziğiyle */
REEL_TEMPLATES.push(
  ...KALIP_DEFS.map((d): ReelTemplate => ({
    id: d.id,
    label: d.name,
    description: `${KALIP_CAT_LABEL[d.cat]} · ${d.subLabel}: ${d.note}`,
    audioMode: 'voice_then_video',
    textStyle: 'kalip',
    music: d.music,
    needsVideoAudio: false,
    kalip: d.id,
  })),
)

const BY_ID = new Map(REEL_TEMPLATES.map((t) => [t.id, t]))

export function isReelTemplateId(v: unknown): v is ReelTemplateId {
  return typeof v === 'string' && BY_ID.has(v as ReelTemplateId)
}

/**
 * ŞABLON EFEKTİ (Aralık 2026): şablonun varsayılan video efekti (edit/videoEffects.ts).
 * Sakin / ciddi şablonlarda efekt yok; stüdyoda «Efekt» seçimi bunu değiştirir ya da kapatır.
 */
export const TEMPLATE_EFFECT: Partial<Record<ReelTemplateId, string>> = {
  sondakika: 'flas-giris',
  spor: 'zoom-vurus',
  skor: 'zoom-vurus',
  manset: 'zoom-vurus',
  akis: 'zoom-vurus',
  akis_muzikli: 'zoom-vurus',
  vurgu: 'flas-giris',
  vurgu_muzikli: 'flas-giris',
  magazin: 'parlama',
  teknoloji: 'glitch',
  kesif: 'sicak-isik',
  rota: 'sicak-isik',
  kartpostal: 'sicak-isik',
  dosya: 'film-greni',
  olay_yeri: 'film-greni',
  operasyon: 'yavas-zoom',
  paparazzi: 'kamera-flasi',
  kure: 'yavas-zoom',
  retro_afis: 'sicak-isik',
  tiyatro: 'sicak-isik',
  gazete: 'film-greni',
  gazete_muzikli: 'film-greni',
  sahadan: 'zoom-vurus',
  mac_sonucu: 'zoom-vurus',
  spor_flas: 'flas-giris',
}
export const templateEffect = (id: ReelTemplateId): string | null => TEMPLATE_EFFECT[id] ?? null

/**
 * Çıkartmanın yeri. Sağ üst köşesi dolu şablonlar (başlık, rota çizgisi, küre, pul, üst şerit) çıkartmayı
 * görselin sağ kenarına alır. Liste tüm şablonların kareleri üzerinde çıkartma kutusu çizilerek çıkarıldı (9 Ara 2026).
 */
const STICKER_MID: ReadonlySet<ReelTemplateId> = new Set<ReelTemplateId>(['cerceve', 'kartpostal', 'konum', 'rota', 'skor', 'mac_sonucu', 'futbol_analiz', 'teknoloji', 'vurgu', 'vurgu_muzikli'])
export const templateStickerSlot = (id: ReelTemplateId | null | undefined): 'ust' | 'orta' => (id && STICKER_MID.has(id) ? 'orta' : 'ust')

export function reelTemplate(id: ReelTemplateId): ReelTemplate {
  return BY_ID.get(id)!
}

/** True when the template is made without a voice-over (no TTS is spent). */
export function templateHasVoice(t: Pick<ReelTemplate, 'audioMode'>): boolean {
  return t.audioMode === 'voice_then_video' || t.audioMode === 'video_then_voice' || t.audioMode === 'video5_then_voice' || t.audioMode === 'video10_voice_video'
}

/**
 * «Otomatik»: haberin türüne göre şablon (Aralık 2026 — haber tarzları).
 * Son dakika → Son Dakika · spor / magazin → Vurgu · siyaset / ekonomi / analiz / hassas → Gazete ·
 * diğer (gündem, asayiş, dünya, yerel) → Akış.
 */
export function recommendTemplate(s: { breaking?: boolean; style?: ReelStyle | null; hasVideo?: boolean; categoryId?: string | null; sensitive?: boolean }): ReelTemplateId {
  if (s.hasVideo && !s.sensitive) return 'sosyal_haber'
  if (s.breaking) return 'sondakika'
  const c = (s.categoryId ?? '').toLocaleLowerCase('tr').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
  if (s.sensitive) return 'gazete'
  if (s.style === 'spor' || s.style === 'magazin' || /spor|futbol|basketbol|voleybol|magazin/.test(c)) return 'vurgu'
  if (s.style === 'analiz' || /siyaset|ekonomi|finans|borsa|analiz|saglik|egitim/.test(c)) return 'gazete'
  return 'akis'
}

/**
 * When the story has no video with audible sound, a template that needs it is made in
 * the nearest template that works — and the voice rule stays the same (a no-voice template
 * stays without voice-over).
 */
export function fallbackTemplate(id: ReelTemplateId): ReelTemplateId {
  if (id === 'sahadan') return 'klasik'
  // KATEGORİ KURALI (Aralık 2026): videosuz spor haberi sade Klasik yerine fotoğraflı Standart Haber
  if (id === 'spor') return 'standart'
  if (id === 'orijinal') return 'daktilo'
  if (id === 'altyazili_orijinal') return 'altyazili'
  // Sosyal Haber: videoda duyulur ses yoksa seslendirmeli Standart Haber
  if (id === 'sosyal_haber') return 'standart'
  if (id === 'montaj_konusan') return 'altyazili'
  // temiz_orijinal stays clean and without voice-over (photos, no text) when there is no video
  return id
}

/** Reading time for a no-voice reel: ~15 characters per second, 8–40 s. */
export function readingSeconds(text: string): number {
  const chars = text.replace(/\s+/g, ' ').trim().length
  return Math.max(8, Math.min(40, chars / 15 + 2))
}

/**
 * AI MEDYA EDİTÖRÜ (Aralık 2026) — «Otomatik» video tarzı haberin elindeki malzemeye göre seçilir:
 *  - hassas haber (vefat, ağır asayiş): Gazete (sakin, seslendirmeli)
 *  - haberde video varsa: Orijinal Ses + Altyazı (videolar kendi sesiyle; videoda duyulur ses yoksa
 *    render sırasında müzikli Altyazılı Haber'e düşer)
 *  - toplam 3+ görsel / video: Altyazılı Haber (bütün malzeme sahne sahne, müzikle)
 *  - daha az malzeme: null → mevcut kural (kategori kartı / türe göre şablon)
 */
export function chooseVideoStyle(s: { videos: number; photos: number; sensitive?: boolean; breaking?: boolean; categoryId?: string | null }): ReelTemplateId | null {
  const d = defaultTemplateFor(s)
  return d.template === 'kart' ? null : d.template
}

export type DefaultTemplateChoice = {
  template: ReelTemplateId | 'kart'
  /** 'off' = müziksiz (editör onay ekranında açıkça «Müzikli» demedikçe) */
  music: 'on' | 'off'
  /** hassas haber: olay anı videosu kullanılmaz, yalnız fotoğraf / düz kart */
  neutralMedia: boolean
}

function foldCat(c: string | null | undefined): string {
  return (c ?? '').toLocaleLowerCase('tr').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
}

/**
 * KATEGORİ KURALI (Aralık 2026, «Global haber reels şablonları» araştırması): kullanıcı şablon seçmediğinde.
 * Öncelik: hassas → son dakika → siyaset → malzeme yok → kategori → eldeki video / fotoğraf.
 *  - hassas (ölüm, ağır asayiş, afet, çocuk): Kategori Kartı, müziksiz, olay videosu yok
 *  - son dakika: Son Dakika (kayan bant), müziksiz
 *  - siyaset: Klasik, müziksiz (müzik habere yorum katmasın)
 *  - görsel / video yok: Kategori Kartı
 *  - yerel: alt türüne göre (yerel-asayiş → Dosya, yerel-spor → Skor …), yoksa Standart Haber.
 *    Konum (81 İl) otomatik önerilmez (9 Ara 2026: haritalı açılış her yerel habere uymuyor);
 *    yalnız editör seçerse ya da öneri motoru editörün geçmiş seçimlerinden öğrenirse.
 *  - spor: videolu → Spor, değilse Standart
 *  - ekonomi: Analiz · magazin / müzik / kültür-sanat: Vurgu
 *  - diğerleri (genel, videolu, görselli): Standart Haber
 */
export function defaultTemplateFor(s: { videos: number; photos: number; sensitive?: boolean; breaking?: boolean; categoryId?: string | null; headline?: string | null; summary?: string | null }): DefaultTemplateChoice {
  let c = foldCat(s.categoryId)
  const sport = /spor|futbol|basketbol|voleybol|tenis|formula/.test(c)
  const pick = (template: ReelTemplateId | 'kart', music: 'on' | 'off' = 'on', neutralMedia = false): DefaultTemplateChoice => ({ template, music, neutralMedia })
  if (s.sensitive) return pick('kart', 'off', true)
  // SOSYAL HABER (12 Ara 2026): videolu haberde ilk öneri — haberin kendi sesi + anlatım + kendi sesi
  if (s.videos > 0) return pick('sosyal_haber', 'off')
  // SPOR FLAŞ (Aralık 2026): son dakika spor haberi «SON DAKİKA» bandı olmadan, enerjik tasarımla
  if (s.breaking && sport && s.videos + s.photos > 0) return pick('spor_flas', 'off')
  if (s.breaking || c === 'son-dakika') return pick('sondakika', 'off')
  if (/siyaset|secim|meclis/.test(c)) return pick('klasik', 'off')
  // TEKNOLOJİ KARTI görselsiz de çalışır
  if (/teknoloji|bilim|internet|yapay-zeka/.test(c)) return pick('teknoloji')
  if (s.videos + s.photos < 1) return pick('kart')
  // TURİZM (Aralık 2026): Keşif (yerel turizm dahil)
  if (/turizm|gezi|seyahat|tatil/.test(c)) return pick('kesif')
  // YEREL (9 Ara 2026): Konum (81 İl) artık otomatik değil — yerel haber alt türünün kuralına gider
  c = c.replace(/^yerel-/, '')
  // DOSYA (Aralık 2026): asayiş / adliye (hassas olmayan) — sakin, müzik alçak
  if (/^(asayis|polis|adliye)/.test(c)) return pick('dosya')
  // SKOR (Aralık 2026): spor haberi tek kelime + skor / alıntı kartıyla
  if (sport) {
    // SPOR TASARIMLARI: başlıkta skor → Maç Sonucu · analiz / yorum dili → Futbol Analiz · diğer → Skor
    const kind = sportKind(s.headline ?? '', s.summary ?? '')
    return pick(kind === 'sonuc' ? 'mac_sonucu' : kind === 'analiz' ? 'futbol_analiz' : 'skor')
  }
  if (/ekonomi|finans|borsa|piyasa/.test(c)) return pick('analiz')
  if (/magazin|yasam|unlu|eglence|sinema|dizi/.test(c)) return pick('magazin')
  if (/muzik|kultur|sanat/.test(c)) return pick('vurgu')
  // KUTULU ALTYAZI: dünya haberleri
  if (/dunya/.test(c)) return pick('kutulu')
  return pick('standart')
}

/** Stüdyo / paylaşımda seçilebilen video tarzları («auto» = AI medya editörü seçer). */
export const VIDEO_STYLE_CHOICES: Array<{ id: 'auto' | ReelTemplateId | 'kart'; label: string }> = [
  { id: 'auto', label: 'AI önerisi (varsayılan) — habere göre global tasarım' },
  { id: 'orijinal_filigran', label: 'Orijinal Video + Filigran — kendi sesi ve süresi, girişte açıklama' },
  { id: 'sosyal_haber', label: 'Sosyal Haber — orijinal ses + anlatım (videolu haber)' },
  { id: 'standart', label: 'Standart Haber — seslendirmeli, müzikli' },
  { id: 'montaj_cizgili', label: 'Çizgili Manşet — seslendirmeli, gazete yazısı' },
  { id: 'konum', label: 'Konum (81 İl) — haritalı, seslendirmeli' },
  { id: 'altyazili', label: 'Altyazılı Haber — müzikli, seslendirmesiz' },
  { id: 'altyazili_orijinal', label: 'Orijinal Ses + Altyazı' },
  { id: 'kart', label: 'Kategori kartı — seslendirmeli' },
  { id: 'akis', label: 'Akış — seslendirmeli' },
  { id: 'gazete', label: 'Gazete — sakin, seslendirmeli' },
  { id: 'vurgu', label: 'Vurgu — seslendirmeli' },
  { id: 'daktilo', label: 'Daktilo — müzikli, seslendirmesiz' },
  { id: 'akis_muzikli', label: 'Akış · Müzikli — seslendirmesiz' },
  { id: 'vurgu_muzikli', label: 'Vurgu · Müzikli — seslendirmesiz' },
  { id: 'gazete_muzikli', label: 'Gazete · Sakin müzik — seslendirmesiz' },
  { id: 'orijinal', label: 'Orijinal Ses — yazısız video' },
  { id: 'kutulu', label: 'Kutulu Altyazı — seslendirmeli' },
  { id: 'ajans', label: 'Ajans — seslendirmeli, isim bandı' },
  { id: 'cerceve', label: 'Çerçeveli Kart — seslendirmeli' },
  { id: 'bant', label: 'Marka Bandı — seslendirmeli' },
  { id: 'skor', label: 'Skor — spor, seslendirmeli' },
  { id: 'magazin', label: 'Magazin — seslendirmeli' },
  { id: 'manset', label: 'Manşet — serif, seslendirmeli' },
  { id: 'teknoloji', label: 'Teknoloji Kartı — seslendirmeli' },
  { id: 'kesif', label: 'Keşif — turizm, seslendirmeli' },
  { id: 'kartpostal', label: 'Kartpostal — turizm, seslendirmeli' },
  { id: 'rota', label: 'Rota — turizm, seslendirmeli' },
  { id: 'sektor_panosu', label: 'Sektör Panosu — turizm geliri, yüzde değişim' },
  { id: 'doluluk', label: 'Doluluk — otel doluluğu göstergesi' },
  { id: 'yatirim', label: 'Yatırım Kartı — tutar, yatak, açılış' },
  { id: 'kalkis_panosu', label: 'Kalkış Panosu — sezon / durum panosu' },
  { id: 'binis_karti', label: 'Biniş Kartı — yeni sefer, nereden → nereye' },
  { id: 'turistik_tabela', label: 'Turistik Tabela — gezilecek yer, saatler' },
  { id: 'polaroid', label: 'Polaroid — gezi, üç kare' },
  { id: 'gezi_rehberi', label: 'Gezi Rehberi — gör / ye / kal' },
  { id: 'retro_afis', label: 'Retro Afiş — gezi, eski seyahat afişi' },
  { id: 'dosya', label: 'Dosya — asayiş, seslendirmeli' },
  { id: 'olay_yeri', label: 'Olay Yeri — asayiş, sarı şeritli' },
  { id: 'olay_akisi', label: 'Olay Akışı — asayiş, saatli adımlar' },
  { id: 'olay_haritasi', label: 'Olay Haritası — asayiş / trafik, iğneli harita' },
  { id: 'operasyon', label: 'Operasyon Raporu — rakam kartları' },
  { id: 'mahkeme', label: 'Mahkeme Kararı — adliye, karar rozeti' },
  { id: 'uyari', label: 'Uyarı — dolandırıcılık, korunma maddeleri' },
  { id: 'kure', label: 'Küre — dünya haritasında konum' },
  { id: 'canli_baglanti', label: 'Canlı Bağlantı — yerel saat, Türkiye saati' },
  { id: 'zirve', label: 'Zirve — iki ülke karşı karşıya' },
  { id: 'neler_biliyoruz', label: 'Neler Biliyoruz — üç madde' },
  { id: 'turkiye_etkisi', label: "Türkiye'ye Etkisi — dünyadan Türkiye'ye" },
  { id: 'kriz_masasi', label: 'Kriz Masası — radar, gerilim seviyesi' },
  { id: 'paparazzi', label: 'Paparazzi — magazin, foto flaşları' },
  { id: 'dizi_tv', label: 'Bölüm Kartı — dizi / TV' },
  { id: 'sanatci', label: 'Sanatçı Profili — portre, alıntı' },
  { id: 'konser', label: 'Sahne Bileti — konser, tarih ve mekân' },
  { id: 'sinema', label: 'Vizyon — sinema, afiş başlığı' },
  { id: 'tiyatro', label: 'Perde — tiyatro, oyun programı' },
  { id: 'mac_sonucu', label: 'Maç Sonucu — spor, skor tabelası' },
  { id: 'futbol_analiz', label: 'Futbol Analiz — spor, taktik tahtası' },
  { id: 'spor_flas', label: 'Spor Flaş — son dakika spor, yazısız' },
]
