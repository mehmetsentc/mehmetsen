import { Activity, Bot, Building2, Clapperboard, MapPinned, Newspaper, ScanSearch, Settings2, Share2, type LucideIcon } from 'lucide-react'
import type { WorkspaceId } from '@/lib/admin/workspaces'

/** Çalışma alanının simgeleri: sol menü, telefon menüsü ve komut paleti aynı simgeyi kullanır. */
export const WORKSPACE_ICONS: Record<WorkspaceId, LucideIcon> = {
  operasyon: Activity,
  haber: Newspaper,
  medya: Clapperboard,
  sosyal: Share2,
  rehber: MapPinned,
  kaynak: Bot,
  organizasyon: Building2,
  sistem: Settings2,
  mercek: ScanSearch,
}
