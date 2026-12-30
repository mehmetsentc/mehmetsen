import { AlertTriangle, BarChart3, Clapperboard, Coins, History, KeyRound, LayoutDashboard, Mic2, Plug, Route, Server, Settings, ShieldCheck, Sparkles, type LucideIcon } from 'lucide-react'

export const API_MERKEZI_ROOT = '/admin/api-merkezi'
export const API_SECTIONS = [
  { id: 'genel-bakis', label: 'Genel Bakış', icon: LayoutDashboard },
  { id: 'ai-servisleri', label: 'AI servisleri', icon: Sparkles },
  { id: 'saglayicilar', label: 'API Sağlayıcıları', icon: Server },
  { id: 'kasa', label: 'Güvenli Anahtar Kasası', icon: KeyRound },
  { id: 'gorsel-video', label: 'Görsel ve video', icon: Clapperboard },
  { id: 'modeller', label: 'Modeller ve Sesler', icon: Mic2 },
  { id: 'kotalar', label: 'Kullanım ve Kotalar', icon: BarChart3 },
  { id: 'maliyet', label: 'Bakiye ve Maliyet', icon: Coins },
  { id: 'yonlendirme', label: 'Akıllı Yönlendirme', icon: Route },
  { id: 'servisler', label: 'Bağlı Servisler', icon: Plug },
  { id: 'islem-gecmisi', label: 'İşlem Geçmişi', icon: History },
  { id: 'uyarilar', label: 'Sistem Uyarıları', icon: AlertTriangle },
  { id: 'guvenlik', label: 'Güvenlik ve Yetkiler', icon: ShieldCheck },
  { id: 'ayarlar', label: 'Ayarlar', icon: Settings },
] as const satisfies ReadonlyArray<{ id: string; label: string; icon: LucideIcon }>
export type ApiSectionId = (typeof API_SECTIONS)[number]['id']
export const isApiSection = (s: string): s is ApiSectionId => API_SECTIONS.some((x) => x.id === s)
