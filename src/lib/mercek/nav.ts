/** MERCEK bölümleri: üst sekmeler. Her gün kullanılanlar önde, kalanlar «Diğer» içinde. */
import type { CmsPermission } from '@/types/cms'

export const MERCEK_ROOT = '/admin/mercek'
export type MercekSectionId = 'merkez' | 'arsiv' | 'belgeler' | 'iliskiler' | 'yorum' | 'reels' | 'dogrulama' | 'butce' | 'takip' | 'ayarlar'
export type MercekSection = { id: MercekSectionId; href: string; label: string; short: string; need: CmsPermission; more?: boolean }

const s = (id: MercekSectionId, label: string, short: string, need: CmsPermission = 'mercek:read', more?: boolean): MercekSection => ({ id, href: id === 'merkez' ? MERCEK_ROOT : `${MERCEK_ROOT}/${id}`, label, short, need, more })

export const MERCEK_SECTIONS: MercekSection[] = [
  s('merkez', 'Başla', 'Başla'),
  s('arsiv', 'Dosyalar', 'Dosyalar'),
  s('reels', 'Videolar', 'Videolar'),
  s('yorum', 'Yazılar', 'Yazılar'),
  s('dogrulama', 'Kontrol bekleyenler', 'Kontrol'),
  s('belgeler', 'Belgeler', 'Belgeler', 'mercek:read', true),
  s('iliskiler', 'İlişki haritası', 'İlişki haritası', 'mercek:read', true),
  s('takip', 'Takip edilen sayfalar', 'Takip edilen sayfalar', 'mercek:read', true),
  s('butce', 'AI ve bütçe', 'AI ve bütçe', 'mercek:read', true),
  s('ayarlar', 'Ayarlar', 'Ayarlar', 'mercek:configure', true),
]
export const mercekSection = (id: string | undefined) => MERCEK_SECTIONS.find((x) => x.id === (id ?? 'merkez')) ?? null
