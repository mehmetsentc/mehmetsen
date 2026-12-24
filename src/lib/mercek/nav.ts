/** MERCEK bölümleri: üst sekmeler ve giriş ekranındaki karolar aynı listeyi okur. */
import type { CmsPermission } from '@/types/cms'

export const MERCEK_ROOT = '/admin/mercek'
export type MercekSectionId = 'merkez' | 'arsiv' | 'belgeler' | 'iliskiler' | 'yorum' | 'reels' | 'dogrulama' | 'butce' | 'takip' | 'ayarlar'
export type MercekSection = { id: MercekSectionId; href: string; label: string; short: string; need: CmsPermission; more?: boolean }

const s = (id: MercekSectionId, label: string, short: string, need: CmsPermission = 'mercek:read', more?: boolean): MercekSection => ({ id, href: id === 'merkez' ? MERCEK_ROOT : `${MERCEK_ROOT}/${id}`, label, short, need, more })

export const MERCEK_SECTIONS: MercekSection[] = [
  s('merkez', 'Yeni araştırma', 'Merkez'),
  s('arsiv', 'Araştırma arşivi', 'Araştırmalar'),
  s('belgeler', 'Belge inceleme', 'Belgeler'),
  s('iliskiler', 'İlişki haritası', 'İlişki haritası'),
  s('yorum', 'Yorum stüdyosu', 'Yorum stüdyosu'),
  s('reels', 'Reels stüdyosu', 'Reels stüdyosu'),
  s('dogrulama', 'Doğrulama', 'Doğrulama'),
  s('butce', 'AI ve bütçe', 'AI ve bütçe'),
  s('takip', 'Takip edilen sayfalar', 'Takip edilen sayfalar', 'mercek:read', true),
  s('ayarlar', 'Ayarlar', 'Ayarlar', 'mercek:configure', true),
]
export const mercekSection = (id: string | undefined) => MERCEK_SECTIONS.find((x) => x.id === (id ?? 'merkez')) ?? null
