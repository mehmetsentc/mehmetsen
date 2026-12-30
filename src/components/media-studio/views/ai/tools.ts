import { Clapperboard, FileText, Film, Image as ImageIcon, Languages, LayoutGrid, Mic, MonitorPlay, Music, Presentation, Repeat, Smile, Sparkles, UserRound, type LucideIcon } from 'lucide-react'
import type { AiJobType, MusicKind } from '@/lib/aiStudio/model'

/** Katalogdaki gerçek iş türleri (lib/aiStudio/model AI_JOB_TYPES ile bire bir). */
export interface AiTool { id: AiJobType; title: string; desc: string; cover: string; icon: LucideIcon; submit: string }
export const AI_TOOLS: Record<AiJobType, AiTool> = {
  video: { id: 'video', title: 'AI video', desc: 'Yazdığınız tariften 5 saniyelik görüntü', cover: 'studyo-metv', icon: Clapperboard, submit: 'Video üret' },
  film: { id: 'film', title: 'Film', desc: 'Hikâyeden sahne sahne, aynı karakterle', cover: 'studyo-film', icon: Film, submit: 'Filmi üret' },
  uzun: { id: 'uzun', title: 'Uzun video', desc: 'Konudan 3–30 dakikalık anlatımlı video', cover: 'studyo-uzun', icon: MonitorPlay, submit: 'Uzun videoyu üret' },
  v2v: { id: 'v2v', title: 'Video dönüştürme', desc: 'Hareket kalır, görünüm baştan çizilir', cover: 'studyo-v2v', icon: Repeat, submit: 'Videoyu dönüştür' },
  sunum: { id: 'sunum', title: 'AI Sunucu ile haber', desc: 'Spiker, haber görselleri ve altyazı bir arada', cover: 'studyo-sunum', icon: Presentation, submit: 'Haber videosunu üret' },
  avatar: { id: 'avatar', title: 'Konuşan avatar', desc: 'Metninizi seçtiğiniz kişi okusun', cover: 'studyo-avatar', icon: UserRound, submit: 'Avatar videosu üret' },
  skec: { id: 'skec', title: 'Çizgi skeç', desc: 'Özgün karakterlerle kısa, esprili diyalog', cover: 'studyo-skec', icon: Smile, submit: 'Skeçi üret' },
  ceviri: { id: 'ceviri', title: 'Video çevirisi', desc: 'Başka dilde seslendirme ve altyazı', cover: 'studyo-cevir', icon: Languages, submit: 'Videoyu çevir' },
  tts: { id: 'tts', title: 'Seslendirme', desc: 'Metni doğal Türkçe sese çevirin', cover: 'studyo-ses', icon: Mic, submit: 'Seslendir' },
  muzik: { id: 'muzik', title: 'Müzik', desc: 'Özgün şarkı ya da enstrümantal parça', cover: 'studyo-sarki', icon: Music, submit: 'Müziği üret' },
  image: { id: 'image', title: 'Görsel üretimi', desc: 'Tariften dört adede kadar görsel', cover: 'studyo-metg', icon: ImageIcon, submit: 'Görsel üret' },
  kalite: { id: 'kalite', title: 'Kalite artırma', desc: 'Bulanık görsel ve videoyu büyütün, netleştirin', cover: 'studyo-kalite', icon: Sparkles, submit: 'Kaliteyi artır' },
  yazi: { id: 'yazi', title: 'Yazıya dökme', desc: 'Kayıttaki konuşmadan metin ve altyazı', cover: 'studyo-ses', icon: FileText, submit: 'Yazıya dök' },
}
/* ── Ekranlar ──────────────────────────────────────────────────────────────
 * Soldaki beş bölüm ve altlarındaki sekmeler. Bir iş türü birden çok sekmede açılabilir (müzik: şarkı, sözsüz, jingle, efekt).
 * `planned`: bağlı servis olmadığı için üretimi kapalı araç; nedeni ekranda yazar, iş göndermez. */
export type SectionId = 'ses' | 'muzik' | 'gorsel' | 'video' | 'arac'
export const SECTIONS: ReadonlyArray<{ id: SectionId; label: string; icon: LucideIcon }> = [
  { id: 'ses', label: 'Ses', icon: Mic },
  { id: 'muzik', label: 'Müzik', icon: Music },
  { id: 'gorsel', label: 'Görsel', icon: ImageIcon },
  { id: 'video', label: 'Video', icon: Clapperboard },
  { id: 'arac', label: 'Araçlar', icon: LayoutGrid },
]
export type ScreenId = 'tts' | 'klon' | 'yazi' | 'sarki' | 'enst' | 'jingle' | 'efekt' | 'metg' | 'duz' | 'metv' | 'gorv' | 'refv' | 'avatar' | 'yuz' | 'dudak' | 'kalite' | 'v2v' | 'ceviri' | 'sunum' | 'film' | 'uzun' | 'skec'
export interface Screen {
  id: ScreenId
  section: SectionId
  /** İş türü; `planned` ekranlarda yalnız adresin dayandığı komşu tür */
  tool: AiJobType
  /** Sekme adı */
  name: string
  title: string
  desc: string
  cover: string
  /** Üretimin neden kapalı olduğu */
  planned?: string
}
const of = (tool: AiJobType) => ({ tool, title: AI_TOOLS[tool].title, desc: AI_TOOLS[tool].desc, cover: AI_TOOLS[tool].cover })
export const SCREENS: readonly Screen[] = [
  { id: 'tts', section: 'ses', name: 'Seslendir', ...of('tts') },
  { id: 'klon', section: 'ses', name: 'Ses klonla', tool: 'tts', title: 'Ses klonlama', desc: 'İzinli kayıttan kendi sesinizi oluşturun', cover: 'studyo-klon', planned: 'Kayıt, izin ve onay sağdaki ekranda yapılır. Klon sesi üretmek ve okutmak için ekran kartı ya da Kaggle bağlantısı gerekir; ikisi de henüz kurulmadı.' },
  { id: 'yazi', section: 'ses', name: 'Yazıya dök', ...of('yazi') },
  { id: 'sarki', section: 'muzik', name: 'Şarkı', ...of('muzik'), title: 'Sözlü şarkı', desc: 'Sözleriniz ve tarzınızla özgün şarkı' },
  { id: 'enst', section: 'muzik', name: 'Sözsüz', ...of('muzik'), title: 'Sözsüz müzik', desc: 'Fon müziği, vokalsiz' },
  { id: 'jingle', section: 'muzik', name: 'Jingle', ...of('muzik'), title: 'Jingle', desc: '10–30 saniyelik kısa açılış müziği' },
  { id: 'efekt', section: 'muzik', name: 'Ses efekti', ...of('muzik'), title: 'Ses efekti', desc: 'Alkış, siren, kapı gibi tek ses' },
  { id: 'metg', section: 'gorsel', name: 'Metinden', ...of('image'), title: 'Metinden görsel' },
  { id: 'duz', section: 'gorsel', name: 'Görselden', tool: 'image', title: 'Görselden görsel', desc: 'Yüklediğiniz görseli tarifle değiştirin', cover: 'studyo-metg', planned: 'Görselden görsel üreten bağlı servis yok. Ekran kartı bağlanınca burada açılacak.' },
  { id: 'metv', section: 'video', name: 'Metinden', ...of('video'), title: 'Metinden video' },
  { id: 'gorv', section: 'video', name: 'Görselden', ...of('video'), title: 'Görselden video', desc: 'Yüklediğiniz kare hareketlenir', cover: 'studyo-gorv' },
  { id: 'refv', section: 'video', name: 'Referanslı', tool: 'video', title: 'Referanslı video', desc: 'Kişi, hareket ve sesi örnekten alır', cover: 'studyo-metv', planned: 'Çoklu referansla video üreten bağlı servis yok. Ekran kartı bağlanınca burada açılacak.' },
  { id: 'avatar', section: 'arac', name: 'Konuşan avatar', ...of('avatar') },
  { id: 'yuz', section: 'arac', name: 'Yüz değiştirme', tool: 'avatar', title: 'Yüz değiştirme', desc: 'Özgün bir yüzü sahneye taşır', cover: 'studyo-yuz', planned: 'Yüz değiştiren bağlı servis yok ve kullanılacak model henüz seçilmedi.' },
  { id: 'dudak', section: 'arac', name: 'Dudak eşitleme', tool: 'avatar', title: 'Dudak eşitleme', desc: 'Ağız hareketini sese uydurur', cover: 'studyo-dudak', planned: 'Dudak eşitleyen bağlı servis yok. Ekran kartı bağlanınca burada açılacak.' },
  { id: 'kalite', section: 'arac', name: 'Kalite artırma', ...of('kalite') },
  { id: 'v2v', section: 'arac', name: 'Video dönüştürme', ...of('v2v') },
  { id: 'ceviri', section: 'arac', name: 'Video çevirisi', ...of('ceviri') },
  { id: 'sunum', section: 'arac', name: 'AI Sunucu', ...of('sunum') },
  { id: 'film', section: 'arac', name: 'Film', ...of('film') },
  { id: 'uzun', section: 'arac', name: 'Uzun video', ...of('uzun') },
  { id: 'skec', section: 'arac', name: 'Çizgi skeç', ...of('skec') },
]
export const screenOf = (id: ScreenId): Screen => SCREENS.find((s) => s.id === id)!
/** Adresteki iş türü ve form durumundan açık ekran. */
export function screenFor(tab: AiJobType, o: { musicKind: MusicKind; instrumental: boolean; fromImage: boolean }): Screen {
  if (tab === 'muzik') return screenOf(o.musicKind === 'muzik' ? (o.instrumental ? 'enst' : 'sarki') : o.musicKind)
  if (tab === 'video') return screenOf(o.fromImage ? 'gorv' : 'metv')
  return SCREENS.find((s) => s.tool === tab && !s.planned)!
}
/** Bir bölümün sonuç alanında gösterilen iş türleri. */
export const stageTypes = (s: Screen): readonly AiJobType[] => (s.section === 'arac' ? [s.tool] : s.id === 'yazi' ? ['yazi'] : [...new Set(SCREENS.filter((x) => x.section === s.section && !x.planned && x.id !== 'yazi').map((x) => x.tool))])
