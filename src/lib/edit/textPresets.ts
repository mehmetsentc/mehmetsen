/**
 * YAZI ŞABLONLARI (Aralık 2026) — Kurgu editöründe videoya eklenen hazır yazı görünümleri
 * (kontur, 3B derinlik, neon, renk geçişi, etiket / balon / bant zeminleri).
 *
 * Tek çizim kodu iki yerde çalışır: tarayıcıda (editör önizlemesi ve şablon paneli, HTML canvas)
 * ve sunucuda (dışa aktarma, @napi-rs/canvas). Bu yüzden yalnız ortak Canvas 2D API'si kullanılır
 * ve bu dosya sunucuya özgü hiçbir şey içe aktarmaz. Tasarımlar özgündür; başka uygulamanın
 * şablonu ya da markası kopyalanmaz.
 */

export type FontKey = 'black' | 'xb' | 'md' | 'anton' | 'caslon' | 'baloo' | 'pacifico' | 'brush' | 'bebas' | 'lobster' | 'righteous' | 'bungee' | 'courier'

/** Sunucuda reelTheme.ensureFonts, tarayıcıda loadTextPresetFonts aynı adlarla kaydeder. */
export const PRESET_FONT_FAMILY: Record<FontKey, string> = {
  black: 'NaHaberInterBlack',
  xb: 'NaHaberInterXB',
  md: 'NaHaberInterMD',
  anton: 'NaHaberAnton',
  caslon: 'NaHaberCaslonB',
  baloo: 'NaHaberBaloo',
  pacifico: 'NaHaberPacifico',
  brush: 'NaHaberBrush',
  bebas: 'NaHaberBebas',
  lobster: 'NaHaberLobster',
  righteous: 'NaHaberRighteous',
  bungee: 'NaHaberBungee',
  courier: 'NaHaberCourier',
}
/**
 * Yalnız şablonlar için eklenen Google yazı tipleri (SIL OFL, Aralık 2026). Sunucu dosyaları
 * src/lib/reels/assets/fonts/, tarayıcı kopyaları public/fonts/presets/ altındadır; lisanslar yanlarında.
 * Bebas Neue, Courier Prime ve Righteous'ta «₺» yoktur.
 */
export const PRESET_EXTRA_FONT_FILE: Partial<Record<FontKey, string>> = {
  baloo: 'Baloo2-ExtraBold.ttf',
  pacifico: 'Pacifico-Regular.ttf',
  brush: 'CaveatBrush-Regular.ttf',
  bebas: 'BebasNeue-Regular.ttf',
  lobster: 'Lobster-Regular.ttf',
  righteous: 'Righteous-Regular.ttf',
  bungee: 'Bungee-Regular.ttf',
  courier: 'CourierPrime-Bold.ttf',
}
/** Tarayıcı için yazı tipi dosyaları (public/) */
export const PRESET_FONT_URL: Record<FontKey, string> = {
  black: '/fonts/Inter-Black.ttf',
  xb: '/fonts/Inter-ExtraBold.ttf',
  md: '/fonts/Inter-Medium.ttf',
  anton: '/fonts/news/Anton-Regular.ttf',
  caslon: '/fonts/news/LibreCaslonText-Bold.ttf',
  ...Object.fromEntries(Object.entries(PRESET_EXTRA_FONT_FILE).map(([k, f]) => [k, `/fonts/presets/${f}`])),
} as Record<FontKey, string>

/** düz renk ya da renk geçişi (v: yukarıdan aşağı, h: soldan sağa) */
export type Paint = string | { stops: string[]; dir?: 'v' | 'h' }
/** kalınlıklar ve uzaklıklar yazı boyunun katı (em) */
export type Stroke = { color: string; w: number }
export type BgKind = 'box' | 'pill' | 'lines' | 'bar' | 'card' | 'bubble' | 'tag' | 'underline'

export interface PresetSpec {
  font: FontKey
  upper?: boolean
  /** derece; eğik yazı (italik etkisi) */
  skew?: number
  /** derece; tüm yazıyı döndürür */
  rotate?: number
  /** harf aralığı (em) */
  tracking?: number
  lineH?: number
  fill: Paint
  /** en dıştaki önce */
  strokes?: Stroke[]
  /** ikinci (ve çift) satırların farklı görünümü — «iki renkli» başlıklar */
  alt?: { fill: Paint; strokes?: Stroke[] }
  /** 3B derinlik: sağ-alta doğru katman katman */
  extrude?: { color: string; depth: number; dx?: number; dy?: number }
  shadow?: { color: string; blur: number; x: number; y: number }
  /** neon parlama */
  glow?: { color: string; blur: number }
  bg?: {
    kind: BgKind
    paint: Paint
    pad?: number
    radius?: number
    /** bar: sol şerit rengi */
    accent?: string
    border?: Stroke
    /** sert ofset gölge (kart, etiket) */
    drop?: { color: string; x: number; y: number }
    soft?: boolean
  }
  icon?: { kind: 'pin' | 'dot' | 'star' | 'bolt'; color: string }
}

export const TEXT_PRESET_CATEGORIES = [
  { id: 'trend', label: 'Trend' },
  { id: 'haber', label: 'Haber' },
  { id: 'baslik', label: 'Başlık' },
  { id: 'sosyal', label: 'Sosyal medya' },
  { id: 'reklam', label: 'İndirim · reklam' },
  { id: 'neon', label: 'Neon' },
  { id: '3d', label: '3D' },
  { id: 'retro', label: 'Retro' },
  { id: 'etiket', label: 'Etiket · simge' },
  { id: 'el', label: 'El yazısı' },
  { id: 'sade', label: 'Sade · altyazı' },
] as const
export type TextPresetCategory = (typeof TEXT_PRESET_CATEGORIES)[number]['id']

export interface TextPreset {
  id: string
  label: string
  category: TextPresetCategory
  /** şablon panelinde ve eklenince görünen örnek metin */
  sample: string
  /** 1080 px kısa kenara göre varsayılan boyut */
  size: number
  /** varsayılan dikey konum (0..1) */
  y: number
  spec: PresetSpec
}

const P = (id: string, label: string, category: TextPresetCategory, sample: string, spec: PresetSpec, size = 96, y = 0.5): TextPreset => ({ id, label, category, sample, size, y, spec })

export const TEXT_PRESETS: TextPreset[] = [
  // — Trend —
  P('sicak-firsat', 'Sıcak fırsat', 'trend', 'Büyük\nfırsat', { font: 'black', upper: true, rotate: -4, fill: { stops: ['#FFF34D', '#FF9F1C'] }, strokes: [{ color: '#3B0A0A', w: 0.2 }, { color: '#E0283B', w: 0.11 }], extrude: { color: '#3B0A0A', depth: 0.08 } }, 110),
  P('balon', 'Balon', 'trend', 'Harika!', { font: 'black', fill: '#FFFFFF', strokes: [{ color: '#1F1147', w: 0.22 }, { color: '#7C5CFF', w: 0.12 }], extrude: { color: '#1F1147', depth: 0.09 } }, 120),
  P('odak', 'Odak', 'trend', 'Odak', { font: 'black', skew: -8, fill: '#7CFF3B', strokes: [{ color: '#0B3D0B', w: 0.1 }], shadow: { color: 'rgba(124,255,59,0.55)', blur: 0.35, x: 0, y: 0 } }, 120),
  P('pembe-sticker', 'Pembe çıkartma', 'trend', 'Bugün ne\noldu?', { font: 'black', rotate: -3, fill: '#FF4FA3', strokes: [{ color: '#FFFFFF', w: 0.2 }], shadow: { color: 'rgba(0,0,0,0.35)', blur: 0.12, x: 0, y: 0.06 } }, 96),
  P('gunluk', 'Günlük', 'trend', 'Günlük vlog', { font: 'xb', skew: -10, rotate: -5, fill: { stops: ['#FFD23F', '#FF6B6B'] }, strokes: [{ color: '#2B1B3D', w: 0.14 }] }, 100),
  P('iki-renk', 'İki renk', 'trend', 'Bunu\nbiliyor musun?', { font: 'black', upper: true, fill: '#FFFFFF', strokes: [{ color: '#0D1B2A', w: 0.14 }], alt: { fill: '#FFD400', strokes: [{ color: '#0D1B2A', w: 0.14 }] } }, 92),
  P('kocaman', 'Kocaman', 'trend', 'Şok', { font: 'anton', upper: true, fill: '#FFFFFF', strokes: [{ color: '#000000', w: 0.08 }], extrude: { color: '#FF3D7F', depth: 0.1 } }, 150),

  // — Haber —
  P('son-dakika-bant', 'Son dakika bandı', 'haber', 'Son dakika', { font: 'xb', upper: true, fill: '#FFFFFF', bg: { kind: 'bar', paint: '#D90F1C', accent: '#FFFFFF', pad: 0.35 } }, 64, 0.86),
  P('flas', 'Flaş', 'haber', 'Flaş gelişme', { font: 'black', upper: true, rotate: -2, fill: '#111111', bg: { kind: 'box', paint: '#FFD400', pad: 0.3, radius: 0.08 } }, 72, 0.15),
  P('manset', 'Manşet', 'haber', 'Manşet', { font: 'anton', upper: true, fill: '#FFFFFF', shadow: { color: 'rgba(0,0,0,0.85)', blur: 0.18, x: 0, y: 0.05 } }, 130, 0.2),
  P('gundem-kutu', 'Gündem kutusu', 'haber', 'Gündem', { font: 'xb', fill: '#0B1F44', bg: { kind: 'bar', paint: '#FFFFFF', accent: '#D90F1C', pad: 0.32 } }, 64, 0.82),
  P('ekonomi', 'Ekonomi', 'haber', 'Dolar 34,20', { font: 'xb', fill: '#FFFFFF', bg: { kind: 'box', paint: { stops: ['#0F766E', '#134E4A'] }, pad: 0.32, radius: 0.14 } }, 64, 0.8),
  P('alinti', 'Alıntı', 'haber', '“Önce can\ngüvenliği”', { font: 'caslon', fill: '#FFFFFF', bg: { kind: 'card', paint: 'rgba(10,10,10,0.72)', pad: 0.45, radius: 0.12, accent: '#D90F1C' } }, 64, 0.72),

  // — Başlık —
  P('beyaz-kontur', 'Beyaz konturlu', 'baslik', 'Başlık', { font: 'black', upper: true, fill: '#FFFFFF', strokes: [{ color: '#000000', w: 0.12 }] }, 110, 0.22),
  P('altin', 'Altın', 'baslik', 'Altın', { font: 'anton', upper: true, fill: { stops: ['#FFF1A8', '#D4A017', '#8A6100'] }, strokes: [{ color: '#2A1A00', w: 0.07 }], shadow: { color: 'rgba(0,0,0,0.6)', blur: 0.15, x: 0, y: 0.05 } }, 130, 0.22),
  P('krom', 'Krom', 'baslik', 'Krom', { font: 'black', upper: true, fill: { stops: ['#FFFFFF', '#9CA3AF', '#F3F4F6', '#4B5563'] }, strokes: [{ color: '#111827', w: 0.07 }] }, 130, 0.22),
  P('zarif', 'Zarif', 'baslik', 'Bir şehir\nhikâyesi', { font: 'caslon', tracking: 0.02, fill: '#FFFFFF', shadow: { color: 'rgba(0,0,0,0.7)', blur: 0.2, x: 0, y: 0.04 } }, 88),
  P('genis', 'Geniş aralık', 'baslik', 'Hafta sonu', { font: 'md', upper: true, tracking: 0.22, fill: '#FFFFFF', shadow: { color: 'rgba(0,0,0,0.6)', blur: 0.15, x: 0, y: 0.03 } }, 64),
  P('yalniz-kontur', 'Yalnız kontur', 'baslik', 'Kontur', { font: 'black', upper: true, fill: 'rgba(0,0,0,0)', strokes: [{ color: '#FFFFFF', w: 0.035 }] }, 140),

  // — Sosyal medya —
  P('yorum-balonu', 'Konuşma balonu', 'sosyal', 'Sizce doğru mu?', { font: 'xb', fill: '#111111', bg: { kind: 'bubble', paint: '#FFFFFF', pad: 0.4, soft: true } }, 60, 0.3),
  P('takip-et', 'Takip et', 'sosyal', 'Takip et', { font: 'black', fill: '#FFFFFF', bg: { kind: 'pill', paint: '#FF2D55', pad: 0.35, soft: true } }, 64, 0.85),
  P('begeni', 'Beğen · paylaş', 'sosyal', 'Beğen · paylaş', { font: 'xb', fill: '#FFFFFF', bg: { kind: 'pill', paint: { stops: ['#FF7A59', '#FF3D7F'], dir: 'h' }, pad: 0.35 } }, 60, 0.85),
  P('soru-karti', 'Soru kartı', 'sosyal', 'Sence hangisi?', { font: 'xb', fill: '#111111', bg: { kind: 'card', paint: '#FFFFFF', pad: 0.4, radius: 0.1, border: { color: '#111111', w: 0.05 }, drop: { color: '#111111', x: 0.1, y: 0.1 } } }, 64, 0.3),
  P('not-kagidi', 'Not kâğıdı', 'sosyal', 'Bugünün\nnotu', { font: 'caslon', rotate: -3, fill: '#3A2E1E', bg: { kind: 'card', paint: '#FFF3B0', pad: 0.45, radius: 0.04, drop: { color: 'rgba(0,0,0,0.28)', x: 0.06, y: 0.08 } } }, 64, 0.3),
  P('liste', 'Satır zeminli', 'sosyal', '3 madde\nbilmeniz gereken', { font: 'xb', fill: '#FFFFFF', bg: { kind: 'lines', paint: 'rgba(0,0,0,0.72)', pad: 0.25, radius: 0.12 } }, 64),

  // — İndirim · reklam —
  P('yuzde', 'Yüzde indirim', 'reklam', '%50\nindirim', { font: 'black', upper: true, rotate: -6, fill: '#FFE600', strokes: [{ color: '#000000', w: 0.16 }], extrude: { color: '#000000', depth: 0.08 } }, 120),
  P('kampanya', 'Kampanya', 'reklam', 'Kampanya', { font: 'black', upper: true, rotate: -3, fill: '#FFFFFF', bg: { kind: 'box', paint: { stops: ['#FF3D00', '#FF9100'], dir: 'h' }, pad: 0.32, radius: 0.1, drop: { color: '#7A1F00', x: 0.07, y: 0.07 } } }, 90),
  P('fiyat-etiketi', 'Fiyat etiketi', 'reklam', '199 ₺', { font: 'black', rotate: -8, fill: '#111111', bg: { kind: 'tag', paint: '#FFD400', pad: 0.32 } }, 96),
  P('yeni', 'Yeni', 'reklam', 'Yeni', { font: 'black', upper: true, rotate: -8, fill: '#FFFFFF', bg: { kind: 'pill', paint: '#16A34A', pad: 0.3 } }, 80, 0.15),
  P('firsat-iki', 'Fırsat (iki satır)', 'reklam', 'Sadece\nbugün', { font: 'black', upper: true, fill: '#FFFFFF', strokes: [{ color: '#111111', w: 0.12 }], extrude: { color: '#111111', depth: 0.06 }, alt: { fill: '#FFE600', strokes: [{ color: '#111111', w: 0.12 }] } }, 110),

  // — Neon —
  P('neon-pembe', 'Neon pembe', 'neon', 'Gece', { font: 'xb', fill: '#FFE6F4', strokes: [{ color: '#FF2E9A', w: 0.03 }], glow: { color: '#FF2E9A', blur: 0.45 } }, 120),
  P('neon-mavi', 'Neon mavi', 'neon', 'Canlı yayın', { font: 'xb', fill: '#E6FCFF', strokes: [{ color: '#22D3EE', w: 0.03 }], glow: { color: '#22D3EE', blur: 0.45 } }, 100),
  P('neon-yesil', 'Neon yeşil', 'neon', 'Oyun', { font: 'black', upper: true, fill: '#EBFFE6', strokes: [{ color: '#39FF14', w: 0.03 }], glow: { color: '#39FF14', blur: 0.45 } }, 120),
  P('neon-tabela', 'Neon tabela', 'neon', 'Açık', { font: 'caslon', fill: '#FFF4D6', strokes: [{ color: '#FFB800', w: 0.025 }], glow: { color: '#FFB800', blur: 0.5 } }, 120),

  // — 3D —
  P('3d-kirmizi', '3D kırmızı', '3d', 'Dikkat', { font: 'black', upper: true, fill: '#FF3B3B', strokes: [{ color: '#FFFFFF', w: 0.05 }], extrude: { color: '#7A0A0A', depth: 0.14 } }, 120),
  P('3d-mavi', '3D mavi', '3d', 'Merhaba', { font: 'black', fill: '#4DA3FF', strokes: [{ color: '#FFFFFF', w: 0.06 }], extrude: { color: '#0A2A66', depth: 0.13 } }, 120),
  P('3d-sari', '3D sarı', '3d', 'Süper', { font: 'black', upper: true, fill: '#FFE14D', strokes: [{ color: '#3A2400', w: 0.06 }], extrude: { color: '#8A5A00', depth: 0.13 } }, 120),
  P('uzun-golge', 'Uzun gölge', '3d', 'Gölge', { font: 'anton', upper: true, fill: '#FFFFFF', extrude: { color: 'rgba(0,0,0,0.35)', depth: 0.35 } }, 140),

  // — Retro —
  P('gunbatimi', 'Gün batımı', 'retro', 'Yaz\nakşamı', { font: 'anton', upper: true, skew: -6, fill: { stops: ['#FFE66D', '#FF6B6B', '#C9184A'] }, strokes: [{ color: '#2B0A3D', w: 0.09 }], extrude: { color: '#2B0A3D', depth: 0.08 } }, 120),
  P('yetmisler', 'Yetmişler', 'retro', 'Eski\ngünler', { font: 'black', lineH: 1.05, fill: '#FFF1D0', strokes: [{ color: '#1D3557', w: 0.2 }, { color: '#E76F51', w: 0.11 }], extrude: { color: '#1D3557', depth: 0.07 } }, 110),
  P('gazete-kupuru', 'Gazete kupürü', 'retro', 'Arşivden', { font: 'caslon', rotate: 2, fill: '#1A1A1A', bg: { kind: 'box', paint: '#F1E9D2', pad: 0.35, radius: 0.02, drop: { color: 'rgba(0,0,0,0.3)', x: 0.05, y: 0.06 } } }, 72),
  P('pop-art', 'Pop art', 'retro', 'Bam!', { font: 'black', upper: true, rotate: -7, fill: '#FFE600', strokes: [{ color: '#000000', w: 0.14 }], extrude: { color: '#E11D48', depth: 0.1 }, bg: { kind: 'box', paint: '#22D3EE', pad: 0.35, radius: 0.04, border: { color: '#000000', w: 0.06 } } }, 110),

  // — Etiket · simge —
  P('konum', 'Konum', 'etiket', 'Gaziantep', { font: 'xb', fill: '#FFFFFF', bg: { kind: 'pill', paint: 'rgba(17,17,17,0.82)', pad: 0.32 }, icon: { kind: 'pin', color: '#EF4444' } }, 56, 0.12),
  P('canli', 'Canlı', 'etiket', 'Canlı', { font: 'black', upper: true, fill: '#FFFFFF', bg: { kind: 'box', paint: '#E11D48', pad: 0.28, radius: 0.12 }, icon: { kind: 'dot', color: '#FFFFFF' } }, 52, 0.1),
  P('one-cikan', 'Öne çıkan', 'etiket', 'Öne çıkan', { font: 'xb', fill: '#111111', bg: { kind: 'pill', paint: '#FFD400', pad: 0.3 }, icon: { kind: 'star', color: '#111111' } }, 56, 0.12),
  P('flas-simge', 'Flaş simgeli', 'etiket', 'Flaş', { font: 'black', upper: true, fill: '#FFFFFF', bg: { kind: 'box', paint: '#111111', pad: 0.28, radius: 0.1, border: { color: '#FFD400', w: 0.05 } }, icon: { kind: 'bolt', color: '#FFD400' } }, 56, 0.12),

  // — Google yazı tipleriyle (Aralık 2026) —
  P('sekerleme', 'Şekerleme', 'trend', 'Tatlı\nhaber', { font: 'baloo', rotate: -3, lineH: 1.0, fill: '#FFFFFF', strokes: [{ color: '#B3125E', w: 0.2 }, { color: '#FF4F9A', w: 0.11 }], extrude: { color: '#B3125E', depth: 0.08 } }, 120),
  P('blok', 'Blok', 'trend', 'Maç günü', { font: 'bungee', upper: true, fill: '#FFD400', strokes: [{ color: '#111111', w: 0.08 }], extrude: { color: '#111111', depth: 0.1 } }, 100),
  P('dar-manset', 'Dar manşet', 'haber', 'Deprem bölgesinde\nson durum', { font: 'bebas', upper: true, tracking: 0.02, lineH: 1.0, fill: '#FFFFFF', shadow: { color: 'rgba(0,0,0,0.85)', blur: 0.15, x: 0, y: 0.04 } }, 120, 0.22),
  P('daktilo', 'Daktilo', 'haber', 'Muhabir notu:\nsaat 14.30', { font: 'courier', fill: '#1A1A1A', bg: { kind: 'box', paint: '#F5F0E1', pad: 0.4, radius: 0.02, drop: { color: 'rgba(0,0,0,0.3)', x: 0.05, y: 0.06 } } }, 60, 0.3),
  P('ozel-haber', 'Özel haber', 'etiket', 'Özel haber', { font: 'bebas', upper: true, tracking: 0.08, fill: '#111111', bg: { kind: 'box', paint: '#FFFFFF', pad: 0.28, radius: 0.06 }, icon: { kind: 'star', color: '#D90F1C' } }, 64, 0.12),
  P('yuvarlak-balon', 'Yuvarlak balon', 'sosyal', 'Yorumlara yaz', { font: 'baloo', fill: '#111111', bg: { kind: 'bubble', paint: '#FFFFFF', pad: 0.35, soft: true } }, 70, 0.3),
  P('blok-indirim', 'Blok indirim', 'reklam', '%30 indirim', { font: 'bungee', upper: true, rotate: -4, fill: '#FFFFFF', bg: { kind: 'box', paint: '#E11D48', pad: 0.3, radius: 0.04, drop: { color: '#111111', x: 0.08, y: 0.08 } } }, 80),
  P('lokanta', 'Lokanta tabelası', 'retro', 'Lezzet\ndurağı', { font: 'lobster', lineH: 1.05, fill: { stops: ['#FFE29A', '#FF8A3D'] }, strokes: [{ color: '#5A1E00', w: 0.1 }], extrude: { color: '#5A1E00', depth: 0.07 } }, 120),
  P('seksenler', 'Seksenler', 'retro', 'Seksenler', { font: 'righteous', skew: -6, fill: { stops: ['#7CF6FF', '#C86BFA'] }, strokes: [{ color: '#1B0B3A', w: 0.09 }], extrude: { color: '#FF3DA5', depth: 0.07 } }, 110),
  P('neon-el', 'Neon el yazısı', 'neon', 'Cumartesi', { font: 'pacifico', fill: '#FFE6F4', strokes: [{ color: '#FF2E9A', w: 0.02 }], glow: { color: '#FF2E9A', blur: 0.45 } }, 100),
  P('oyun-gecesi', 'Oyun gecesi', 'neon', 'Oyun gecesi', { font: 'bungee', upper: true, fill: '#E6FCFF', strokes: [{ color: '#22D3EE', w: 0.025 }], glow: { color: '#22D3EE', blur: 0.45 } }, 90),
  P('el-yazisi', 'El yazısı', 'el', 'Günaydın', { font: 'pacifico', fill: '#FFFFFF', shadow: { color: 'rgba(0,0,0,0.6)', blur: 0.12, x: 0, y: 0.04 } }, 110),
  P('imza', 'İmza', 'el', 'Sevgilerle', { font: 'pacifico', rotate: -6, fill: '#FFD400', strokes: [{ color: '#111111', w: 0.08 }] }, 100),
  P('firca', 'Fırça', 'el', 'Bunu kaçırma!', { font: 'brush', rotate: -4, fill: '#FFFFFF', strokes: [{ color: '#111111', w: 0.1 }] }, 110),
  P('tebesir', 'Tebeşir', 'el', 'Kısa bir not', { font: 'brush', fill: '#F8FAFC', bg: { kind: 'box', paint: '#1F3A2E', pad: 0.4, radius: 0.04, border: { color: '#8B5A2B', w: 0.12 } } }, 90, 0.3),
  P('kalem-vurgu', 'Kalem vurgusu', 'el', 'Unutmayın', { font: 'brush', rotate: -2, fill: '#111111', bg: { kind: 'underline', paint: 'rgba(255,92,138,0.9)', pad: 0.1 } }, 100, 0.8),

  // — Sade · altyazı —
  P('altyazi-klasik', 'Klasik altyazı', 'sade', 'Klasik altyazı', { font: 'xb', fill: '#FFFFFF', bg: { kind: 'lines', paint: 'rgba(0,0,0,0.62)', pad: 0.22, radius: 0.1 } }, 58, 0.8),
  P('altyazi-sari', 'Sarı altyazı', 'sade', 'Sarı altyazı', { font: 'black', fill: '#FFE600', strokes: [{ color: '#000000', w: 0.1 }] }, 64, 0.8),
  P('fosforlu', 'Fosforlu kalem', 'sade', 'Önemli nokta', { font: 'xb', rotate: -2, fill: '#111111', bg: { kind: 'underline', paint: 'rgba(255,230,0,0.95)', pad: 0.12 } }, 64, 0.8),
  P('sade-golge', 'Sade gölgeli', 'sade', 'Sade yazı', { font: 'md', fill: '#FFFFFF', shadow: { color: 'rgba(0,0,0,0.7)', blur: 0.12, x: 0, y: 0.03 } }, 64),
]

const BY_ID = new Map(TEXT_PRESETS.map((p) => [p.id, p]))
export const textPreset = (id: string | null | undefined): TextPreset | null => (id ? BY_ID.get(id) ?? null : null)
export const isTextPresetId = (v: unknown): v is string => typeof v === 'string' && BY_ID.has(v)

/** şablonun ana yazı rengi; kullanıcının seçtiği renk bundan farklıysa dolgu onunla değişir */
export function presetPrimary(spec: PresetSpec): string {
  return typeof spec.fill === 'string' ? spec.fill : spec.fill.stops[0]!
}

// ───────────────────────── çizim ─────────────────────────

type Ctx = CanvasRenderingContext2D

const rad = (d: number) => (d * Math.PI) / 180

function wrap(ctx: Ctx, text: string, maxW: number, maxLines = 6): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    const words = para.split(/\s+/).filter(Boolean)
    if (!words.length) {
      out.push('')
      continue
    }
    let line = ''
    for (const w of words) {
      const next = line ? `${line} ${w}` : w
      if (line && ctx.measureText(next).width > maxW) {
        out.push(line)
        line = w
      } else line = next
    }
    out.push(line)
  }
  return out.slice(0, maxLines)
}

function setFont(ctx: Ctx, spec: PresetSpec, size: number) {
  ctx.font = `${size}px ${PRESET_FONT_FAMILY[spec.font]}`
  const c = ctx as Ctx & { letterSpacing?: string }
  if ('letterSpacing' in c) c.letterSpacing = `${Math.round((spec.tracking ?? 0) * size)}px`
}

export interface PresetLayout {
  lines: string[]
  widths: number[]
  lh: number
  /** yazı bloğu (simge dahil, zemin dolgusu hariç) */
  bw: number
  bh: number
  iconW: number
  pad: number
  /** dönüş ve eğim dahil, merkeze göre tüm çizimin yarı genişlik/yükseklik sınırı */
  halfW: number
  halfH: number
}

export function layoutPreset(ctx: Ctx, spec: PresetSpec, raw: string, size: number, maxW: number): PresetLayout {
  setFont(ctx, spec, size)
  const text = spec.upper ? raw.toLocaleUpperCase('tr-TR') : raw
  const iconW = spec.icon ? size * 1.05 : 0
  const lines = wrap(ctx, text, Math.max(size, maxW - iconW))
  const widths = lines.map((l) => ctx.measureText(l).width)
  const lh = size * (spec.lineH ?? 1.12)
  const bw = Math.max(1, ...widths) + iconW
  const bh = lines.length * lh
  const pad = (spec.bg?.pad ?? 0) * size
  const maxStroke = Math.max(0, ...(spec.strokes ?? []).map((s) => s.w), ...(spec.alt?.strokes ?? []).map((s) => s.w)) * size
  const ex = spec.extrude ? spec.extrude.depth * size : 0
  const glow = spec.glow ? spec.glow.blur * size * 1.2 : 0
  const sh = spec.shadow ? (spec.shadow.blur + Math.max(Math.abs(spec.shadow.x), Math.abs(spec.shadow.y))) * size : 0
  const drop = spec.bg?.drop ? Math.max(spec.bg.drop.x, spec.bg.drop.y) * size : 0
  const tail = spec.bg?.kind === 'bubble' ? size * 0.5 : 0
  const m = Math.max(maxStroke + ex, glow, sh, drop) + size * 0.08
  const w = bw / 2 + pad + m
  const h = bh / 2 + pad + m + tail
  const skew = Math.abs(Math.tan(rad(spec.skew ?? 0))) * h
  const r = rad(spec.rotate ?? 0)
  const W0 = w + skew
  return {
    lines,
    widths,
    lh,
    bw,
    bh,
    iconW,
    pad,
    halfW: Math.abs(W0 * Math.cos(r)) + Math.abs(h * Math.sin(r)),
    halfH: Math.abs(W0 * Math.sin(r)) + Math.abs(h * Math.cos(r)),
  }
}

function paintOf(ctx: Ctx, p: Paint, x: number, y: number, w: number, h: number): string | CanvasGradient {
  if (typeof p === 'string') return p
  const g = p.dir === 'h' ? ctx.createLinearGradient(x, 0, x + w, 0) : ctx.createLinearGradient(0, y, 0, y + h)
  p.stops.forEach((c, i) => g.addColorStop(p.stops.length === 1 ? 0 : i / (p.stops.length - 1), c))
  return g
}

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + k, y)
  ctx.lineTo(x + w - k, y)
  ctx.arcTo(x + w, y, x + w, y + k, k)
  ctx.lineTo(x + w, y + h - k)
  ctx.arcTo(x + w, y + h, x + w - k, y + h, k)
  ctx.lineTo(x + k, y + h)
  ctx.arcTo(x, y + h, x, y + h - k, k)
  ctx.lineTo(x, y + k)
  ctx.arcTo(x, y, x + k, y, k)
  ctx.closePath()
}

function noShadow(ctx: Ctx) {
  ctx.shadowColor = 'rgba(0,0,0,0)'
  ctx.shadowBlur = 0
  ctx.shadowOffsetX = 0
  ctx.shadowOffsetY = 0
}

function drawIcon(ctx: Ctx, kind: NonNullable<PresetSpec['icon']>['kind'], color: string, cx: number, cy: number, s: number) {
  ctx.fillStyle = color
  ctx.beginPath()
  if (kind === 'dot') {
    ctx.arc(cx, cy, s * 0.2, 0, Math.PI * 2)
  } else if (kind === 'pin') {
    const r = s * 0.27
    const top = cy - s * 0.12
    ctx.arc(cx, top, r, Math.PI * 0.85, Math.PI * 2.15)
    ctx.lineTo(cx, cy + s * 0.42)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.95)'
    ctx.beginPath()
    ctx.arc(cx, top, r * 0.42, 0, Math.PI * 2)
  } else if (kind === 'star') {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const r = i % 2 ? s * 0.16 : s * 0.38
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
    }
    ctx.closePath()
  } else {
    // şimşek
    const pts: Array<[number, number]> = [[0.08, -0.42], [-0.22, 0.05], [-0.02, 0.05], [-0.1, 0.42], [0.22, -0.08], [0.02, -0.08], [0.12, -0.42]]
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(cx + x * s, cy + y * s) : ctx.moveTo(cx + x * s, cy + y * s)))
    ctx.closePath()
  }
  ctx.fill()
}

export interface DrawPresetOptions {
  cx: number
  cy: number
  /** yazı boyu, piksel */
  size: number
  /** satır kaydırma genişliği, piksel */
  maxW: number
  /** kullanıcının seçtiği renk; şablonun ana renginden farklıysa dolguyu değiştirir */
  color?: string | null
}

/** Şablonlu yazıyı (cx, cy) merkezli çizer. Tarayıcı ve sunucu canvas'ında aynı sonucu verir. */
export function drawPreset(ctx: Ctx, spec: PresetSpec, raw: string, o: DrawPresetOptions): PresetLayout {
  const L = layoutPreset(ctx, spec, raw, o.size, o.maxW)
  const s = o.size
  const custom = o.color && o.color.toUpperCase() !== presetPrimary(spec).toUpperCase() ? o.color : null
  const fill: Paint = custom ?? spec.fill
  ctx.save()
  ctx.translate(o.cx, o.cy)
  if (spec.rotate) ctx.rotate(rad(spec.rotate))
  if (spec.skew) ctx.transform(1, 0, Math.tan(rad(spec.skew)), 1, 0, 0)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  setFont(ctx, spec, s)

  const top = -L.bh / 2
  const left = -L.bw / 2
  const bg = spec.bg
  // — zemin —
  if (bg && bg.kind !== 'lines' && bg.kind !== 'underline') {
    const x = left - L.pad
    const y = top - L.pad
    const w = L.bw + L.pad * 2
    const h = L.bh + L.pad * 2
    const radius = bg.kind === 'pill' ? h / 2 : (bg.radius ?? 0.12) * s
    const shape = () => {
      rr(ctx, x, y, w, h, radius)
      if (bg.kind === 'bubble') {
        const tx = x + Math.min(w * 0.22, s * 1.2)
        ctx.moveTo(tx, y + h - 1)
        ctx.lineTo(tx - s * 0.12, y + h + s * 0.45)
        ctx.lineTo(tx + s * 0.55, y + h - 1)
        ctx.closePath()
      }
    }
    if (bg.drop) {
      ctx.save()
      ctx.translate(bg.drop.x * s, bg.drop.y * s)
      ctx.fillStyle = bg.drop.color
      shape()
      ctx.fill()
      ctx.restore()
    }
    if (bg.soft) {
      ctx.shadowColor = 'rgba(0,0,0,0.35)'
      ctx.shadowBlur = s * 0.3
      ctx.shadowOffsetY = s * 0.06
    }
    ctx.fillStyle = paintOf(ctx, bg.paint, x, y, w, h)
    shape()
    ctx.fill()
    noShadow(ctx)
    if (bg.border) {
      ctx.lineWidth = bg.border.w * s
      ctx.strokeStyle = bg.border.color
      shape()
      ctx.stroke()
    }
    if (bg.kind === 'bar') {
      ctx.fillStyle = bg.accent ?? '#FFFFFF'
      ctx.fillRect(x, y, Math.max(2, s * 0.16), h)
    }
    if (bg.kind === 'card' && bg.accent) {
      ctx.fillStyle = bg.accent
      ctx.fillRect(x, y, w, Math.max(2, s * 0.08))
    }
    if (bg.kind === 'tag') {
      ctx.save()
      ctx.globalCompositeOperation = 'destination-out'
      ctx.beginPath()
      ctx.arc(x + L.pad * 0.45, y + h / 2, s * 0.09, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }

  if (spec.icon) drawIcon(ctx, spec.icon.kind, spec.icon.color, left + L.iconW * 0.42, 0, s)

  const textLeft = left + L.iconW
  const textW = L.bw - L.iconW
  L.lines.forEach((line, i) => {
    const w = L.widths[i]!
    const lx = textLeft + (textW - w) / 2
    const ly = top + i * L.lh
    const base = ly + L.lh / 2 + s * 0.36
    const alt = i % 2 === 1 && spec.alt ? spec.alt : null
    const strokes = alt?.strokes ?? spec.strokes ?? []
    const lineFill = alt && !custom ? alt.fill : fill

    if (bg?.kind === 'lines' && line) {
      const p = L.pad
      ctx.fillStyle = paintOf(ctx, bg.paint, lx - p, ly, w + p * 2, L.lh)
      rr(ctx, lx - p * 1.6, ly + L.lh * 0.04, w + p * 3.2, L.lh * 0.96, (bg.radius ?? 0.1) * s)
      ctx.fill()
    }
    if (bg?.kind === 'underline' && line) {
      ctx.fillStyle = paintOf(ctx, bg.paint, lx, ly, w, L.lh)
      rr(ctx, lx - s * 0.16, ly + L.lh * 0.06, w + s * 0.32, L.lh * 0.9, s * 0.05)
      ctx.fill()
    }

    const outer = strokes[0]
    // 3B derinlik
    if (spec.extrude) {
      const depth = spec.extrude.depth * s
      const steps = Math.max(1, Math.min(48, Math.ceil(depth)))
      const dx = spec.extrude.dx ?? 0.55
      const dy = spec.extrude.dy ?? 0.85
      ctx.fillStyle = spec.extrude.color
      ctx.strokeStyle = spec.extrude.color
      for (let k = steps; k >= 1; k--) {
        const off = (depth * k) / steps
        if (outer) {
          ctx.lineWidth = outer.w * s * 2
          ctx.strokeText(line, lx + off * dx, base + off * dy)
        }
        ctx.fillText(line, lx + off * dx, base + off * dy)
      }
    }
    // gölge en dış katmana
    const applyShadow = () => {
      if (spec.shadow) {
        ctx.shadowColor = spec.shadow.color
        ctx.shadowBlur = spec.shadow.blur * s
        ctx.shadowOffsetX = spec.shadow.x * s
        ctx.shadowOffsetY = spec.shadow.y * s
      }
    }
    // neon parlama: aynı yazıyı farklı bulanıklıkla birkaç kez
    if (spec.glow) {
      ctx.shadowColor = spec.glow.color
      ctx.fillStyle = spec.glow.color
      ctx.strokeStyle = spec.glow.color
      ctx.lineWidth = Math.max(1, s * 0.04)
      for (const b of [1, 0.55, 0.25]) {
        ctx.shadowBlur = spec.glow.blur * s * b
        ctx.strokeText(line, lx, base)
        ctx.fillText(line, lx, base)
      }
      noShadow(ctx)
    }
    strokes.forEach((st, k) => {
      if (k === 0) applyShadow()
      ctx.lineWidth = st.w * s * 2
      ctx.strokeStyle = st.color
      ctx.strokeText(line, lx, base)
      noShadow(ctx)
    })
    if (!strokes.length) applyShadow()
    ctx.fillStyle = paintOf(ctx, lineFill, lx, base - s * 0.78, w, s * 0.86)
    ctx.fillText(line, lx, base)
    noShadow(ctx)
  })
  ctx.restore()
  // bazı canvas'larda letterSpacing save/restore ile geri alınmıyor
  const c = ctx as Ctx & { letterSpacing?: string }
  if ('letterSpacing' in c) c.letterSpacing = '0px'
  return L
}
