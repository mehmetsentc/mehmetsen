import { Clapperboard, Film, Image as ImageIcon, Languages, Mic, MonitorPlay, Music, Presentation, Repeat, Smile, Sparkles, UserRound, type LucideIcon } from 'lucide-react'
import type { AiJobType } from '@/lib/aiStudio/model'

/** Katalogdaki gerçek iş türleri (lib/aiStudio/model AI_JOB_TYPES ile bire bir). */
export interface AiTool { id: AiJobType; title: string; desc: string; cover: string; icon: LucideIcon; submit: string }
export const AI_TOOLS: Record<AiJobType, AiTool> = {
  video: { id: 'video', title: 'AI video', desc: 'Yazdığınız tariften 5 saniyelik görüntü', cover: 'ai', icon: Clapperboard, submit: 'Video üret' },
  film: { id: 'film', title: 'Film', desc: 'Hikâyeden sahne sahne, aynı karakterle', cover: 'ai-film', icon: Film, submit: 'Filmi üret' },
  uzun: { id: 'uzun', title: 'Uzun video', desc: 'Konudan 3–30 dakikalık anlatımlı video', cover: 'ai-uzun', icon: MonitorPlay, submit: 'Uzun videoyu üret' },
  v2v: { id: 'v2v', title: 'Video dönüştürme', desc: 'Hareket kalır, görünüm baştan çizilir', cover: 'ai-donusum', icon: Repeat, submit: 'Videoyu dönüştür' },
  sunum: { id: 'sunum', title: 'AI Sunucu ile haber', desc: 'Spiker, haber görselleri ve altyazı bir arada', cover: 'ai-sunum', icon: Presentation, submit: 'Haber videosunu üret' },
  avatar: { id: 'avatar', title: 'Konuşan avatar', desc: 'Metninizi seçtiğiniz kişi okusun', cover: 'sunucu', icon: UserRound, submit: 'Avatar videosu üret' },
  skec: { id: 'skec', title: 'Çizgi skeç', desc: 'Özgün karakterlerle kısa, esprili diyalog', cover: 'ai-skec', icon: Smile, submit: 'Skeçi üret' },
  ceviri: { id: 'ceviri', title: 'Video çevirisi', desc: 'Başka dilde seslendirme ve altyazı', cover: 'ai-ceviri', icon: Languages, submit: 'Videoyu çevir' },
  tts: { id: 'tts', title: 'Seslendirme', desc: 'Metni doğal Türkçe sese çevirin', cover: 'ai-ses', icon: Mic, submit: 'Seslendir' },
  muzik: { id: 'muzik', title: 'Müzik', desc: 'Özgün şarkı ya da enstrümantal parça', cover: 'ai-muzik', icon: Music, submit: 'Müziği üret' },
  image: { id: 'image', title: 'Görsel üretimi', desc: 'Tariften dört adede kadar görsel', cover: 'ai-gorsel', icon: ImageIcon, submit: 'Görsel üret' },
  kalite: { id: 'kalite', title: 'Kalite artırma', desc: 'Bulanık görsel ve videoyu büyütün, netleştirin', cover: 'ai-kalite', icon: Sparkles, submit: 'Kaliteyi artır' },
}
/** Master Talimat s.10: üç üretim türü. Sütun başlıkları türün kendi ekranındaki adlardır (s.10, s.23, s.24). */
export interface AiGroup { id: 'gorsel' | 'video' | 'sunucu'; title: string; desc: string; tools: readonly AiJobType[]; columns: [string, string, string]; approve: string }
export const AI_TOOL_GROUPS: readonly AiGroup[] = [
  { id: 'gorsel', title: 'Görsel / düzenleme', desc: 'Görsel üretimi, kalite artırma', tools: ['image', 'kalite'], columns: ['Üretim türü', 'AI üretim planı', 'Kapasite ve maliyet'], approve: 'Planı onayla' },
  { id: 'video', title: 'Video / animasyon', desc: 'Kısa video, film, uzun video', tools: ['video', 'film', 'uzun', 'v2v'], columns: ['Üretim biçimi', 'Storyboard • sahneler', 'Plan ve üretim'], approve: 'Planı kaydet ve onayla' },
  { id: 'sunucu', title: 'Sunucu / ses', desc: 'Sunucu, avatar, çeviri, ses, müzik', tools: ['sunum', 'avatar', 'skec', 'ceviri', 'tts', 'muzik'], columns: ['Sunucu ve dil', 'Anlatım ve sahne', 'Kimlik ve onay'], approve: 'Metni onayla' },
]
export const aiGroupOf = (t: AiJobType): AiGroup => AI_TOOL_GROUPS.find((g) => g.tools.includes(t))!
