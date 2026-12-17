/** Şablon galerisinin tek listesi: video, haber kartı, yazı, efekt ve çıkartma aynı biçimde gösterilir. Yeni şablon tanımlamaz. */
import { GALLERY_GROUPS, GALLERY_ITEMS, foldTr, galleryGroupOf, lookPreviewUrl, templateClipUrl, templatePreviewUrl } from '@/lib/reels/templateGallery'
import { isReelTemplateId, type ReelTemplateId } from '@/lib/reels/reelTemplates'
import { LOOK_LABEL, type CategoryLookId } from '@/lib/reels/categoryLook'
import { VIDEO_EFFECTS, VIDEO_EFFECT_CATEGORIES, effectPreviewUrl } from '@/lib/edit/videoEffects'
import { STICKERS, STICKER_CATEGORIES } from '@/lib/edit/stickers'
import { TEXT_PRESETS, TEXT_PRESET_CATEGORIES } from '@/lib/edit/textPresets'

export type TplKind = 'video' | 'kart' | 'yazi' | 'efekt' | 'cikartma'
export type TplSound = 'ses' | 'muzik' | 'orijinal'
export interface Tpl {
  /** Türler arasında tekil: «video:flas» */
  key: string
  id: string
  kind: TplKind
  label: string
  desc: string
  cat: string
  catLabel: string
  sound?: TplSound
  needsVideo?: boolean
  poster?: string
  clip?: string
  find: string
}
export const SOUND_LABEL: Record<TplSound, string> = { ses: 'Seslendirmeli', muzik: 'Müzikli', orijinal: 'Orijinal ses' }
export const KIND_LABEL: Record<TplKind, string> = { video: 'Video şablonları', kart: 'Haber kartı görünümleri', yazi: 'Yazı şablonları', efekt: 'Video efektleri', cikartma: 'Çıkartmalar' }
export const KINDS = Object.keys(KIND_LABEL) as TplKind[]

const LOOK_HINT: Partial<Record<CategoryLookId, string>> = { sondakika: 'Son dakika işaretli haberler', anma: 'Vefat ve anma haberleri', yerel: 'Yerel ve Kıbrıs haberleri', gundem: 'Gündem ve genel haberler' }
const EFFECT_KIND = { vurus: 'Açılışta bir kez', surekli: 'Baştan sona', ritim: 'Aralıklarla tekrar eder' } as const
const name = (list: ReadonlyArray<{ id: string; label: string }>, id: string) => list.find((x) => x.id === id)?.label ?? ''
const make = (t: Omit<Tpl, 'key' | 'find'>, extra = ''): Tpl => ({ ...t, key: `${t.kind}:${t.id}`, find: foldTr(`${t.label} ${t.desc} ${t.catLabel} ${extra}`) })

const VIDEO: Tpl[] = GALLERY_ITEMS.flatMap((it) => {
  if (!isReelTemplateId(it.id)) return []
  const id: ReelTemplateId = it.id
  const cat = galleryGroupOf(id)
  return [make({ id, kind: 'video', label: it.label, desc: it.description, cat, catLabel: name(GALLERY_GROUPS, cat), sound: it.voice ? 'ses' : it.original ? 'orijinal' : 'muzik', needsVideo: it.needsVideo, poster: templatePreviewUrl(id), clip: templateClipUrl(id) }, it.tags.join(' '))]
})
const CARD: Tpl[] = (Object.keys(LOOK_LABEL) as CategoryLookId[]).map((id) => make({ id, kind: 'kart', label: LOOK_LABEL[id], desc: LOOK_HINT[id] ?? `${LOOK_LABEL[id]} haberleri`, cat: '', catLabel: 'Haber kartı', poster: lookPreviewUrl(id), clip: lookPreviewUrl(id, 'mp4') }))
const TEXT: Tpl[] = TEXT_PRESETS.map((p) => make({ id: p.id, kind: 'yazi', label: p.label, desc: `Örnek metin: ${p.sample.replace(/\s*\n\s*/g, ' ')}`, cat: p.category, catLabel: name(TEXT_PRESET_CATEGORIES, p.category) }))
const EFFECT: Tpl[] = VIDEO_EFFECTS.map((e) => make({ id: e.id, kind: 'efekt', label: e.label, desc: `${e.desc}${/[.!?]$/.test(e.desc) ? '' : '.'} ${EFFECT_KIND[e.kind]}.`, cat: e.category, catLabel: name(VIDEO_EFFECT_CATEGORIES, e.category), poster: effectPreviewUrl(e.id, 'jpg'), clip: effectPreviewUrl(e.id) }))
const STICKER: Tpl[] = STICKERS.map((s) => make({ id: s.id, kind: 'cikartma', label: s.label, desc: 'NaHaber için çizilmiş özgün çıkartma.', cat: s.category, catLabel: name(STICKER_CATEGORIES, s.category) }, s.tags ?? ''))

export const TEMPLATES: Record<TplKind, Tpl[]> = { video: VIDEO, kart: CARD, yazi: TEXT, efekt: EFFECT, cikartma: STICKER }
const CATS: Record<TplKind, ReadonlyArray<{ id: string; label: string }>> = { video: GALLERY_GROUPS, kart: [], yazi: TEXT_PRESET_CATEGORIES, efekt: VIDEO_EFFECT_CATEGORIES, cikartma: STICKER_CATEGORIES }
/** Yalnız içinde şablon olan kategoriler, sayısıyla. */
export const categoriesOf = (kind: TplKind) => CATS[kind].map((c) => ({ id: c.id, label: c.label, n: TEMPLATES[kind].filter((t) => t.cat === c.id).length })).filter((c) => c.n > 0)
export const fold = foldTr
