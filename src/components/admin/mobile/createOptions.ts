import { Camera, Clapperboard, Film, LayoutTemplate, Link2, Newspaper, PenLine, Send, Sparkles, Upload, Video, Zap, type LucideIcon } from 'lucide-react'
import type { CmsPermission } from '@/types/cms'

export interface CreateOption {
  href: string
  label: string
  desc: string
  icon: LucideIcon
  perm: CmsPermission
}

/** «Oluştur» ekranının tek listesi. Her satır bugün çalışan bir ekrana gider. */
export const CREATE_GROUPS: ReadonlyArray<{ title: string; options: readonly CreateOption[] }> = [
  {
    title: 'Haber oluştur',
    options: [
      { href: '/admin/news/create', label: 'Manuel haber', desc: 'Başlık ve olay bilgisi', icon: PenLine, perm: 'news:create' },
      { href: '/admin/ai/news', label: 'AI ile haber', desc: 'Notlarından taslak hazırla', icon: Sparkles, perm: 'ai:use' },
      { href: '/admin/olustur/medya', label: 'Fotoğraftan haber', desc: 'Kamera veya galeri', icon: Camera, perm: 'news:create' },
      { href: '/admin/video?olustur=cihaz', label: 'Videodan haber', desc: 'Çek veya yükle', icon: Video, perm: 'social:view' },
      { href: '/admin/news/create?kaynak=1', label: 'Kaynak bağlantısından', desc: 'Kaynağı ekle, metni kendin yaz', icon: Link2, perm: 'news:create' },
    ],
  },
  {
    title: 'Medya oluştur',
    options: [
      { href: '/admin/news?filter=published', label: 'Yayındaki haberden paylaşım', desc: 'Post, Reels, Hikâye, Video hikâye', icon: Send, perm: 'social:view' },
      { href: '/admin/video', label: 'Bağımsız medya projesi', desc: 'Fotoğraf, video, şablon', icon: Clapperboard, perm: 'social:view' },
    ],
  },
  {
    title: 'Diğer başlangıçlar',
    options: [
      { href: '/admin/news/create?mode=breaking', label: 'Son dakika', desc: 'Son dakika bandında yayımlanır', icon: Zap, perm: 'news:create' },
      { href: '/admin/news?filter=raw', label: 'Ham haberden', desc: 'Kaynak haberi seç, AI ile yaz', icon: Newspaper, perm: 'news:read' },
      { href: '/admin/video?start=news', label: 'Anlatımlı haber videosu', desc: 'Seslendirmeli video', icon: Film, perm: 'social:view' },
      { href: '/admin/media-studio', label: 'Videoyu bağlantıdan içe aktar', desc: 'Kullanım hakkı sende olan video', icon: Upload, perm: 'video:read' },
      { href: '/admin/kart-studyosu', label: 'Haber kartı', desc: 'Görsel kart hazırlar', icon: LayoutTemplate, perm: 'social:view' },
    ],
  },
]
