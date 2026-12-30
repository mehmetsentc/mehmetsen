/** Fotoğrafçı adları ve temsilî görsel notu görüntünün üstünde değil, videonun açıklama metninde durur (saf). */
import { isScene } from '@/lib/mercek/findable'
import { CAPTION_MAX, type EditAsset, type VideoClip } from './editProject'

const SCENES = 'Bazı görseller temsilîdir.'
const HEAD = 'Fotoğraflar (Wikimedia Commons): '
/** Çizelgede kullanılan arşiv fotoğraflarını açıklamanın sonuna tek satır olarak yazar; eski satırın yerine geçer. */
export function withCredits(caption: string, clips: Pick<VideoClip, 'assetId'>[], assets: Pick<EditAsset, 'id' | 'credit' | 'url' | 'name'>[]): string {
  const own = caption.split('\n').filter((l) => !l.startsWith(HEAD) && l !== SCENES).join('\n').trimEnd()
  const used = new Set(clips.map((c) => c.assetId))
  const names = [...new Set(assets.filter((a) => used.has(a.id) && a.credit?.source.startsWith('Wikimedia Commons')).flatMap((a) => (a.credit!.attribution ?? '').split(' • ').map((x) => x.replace(/, Wikimedia Commons$/, ''))).filter(Boolean))]
  const line = [assets.some((a) => used.has(a.id) && isScene(a)) ? SCENES : '', names.length ? HEAD + names.join('; ') : ''].filter(Boolean).join('\n')
  if (!line) return own
  return own ? `${own.slice(0, Math.max(0, CAPTION_MAX - line.length - 2)).trimEnd()}\n\n${line}`.slice(0, CAPTION_MAX) : line.slice(0, CAPTION_MAX)
}
