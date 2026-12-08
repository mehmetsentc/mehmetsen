/**
 * KENDİ ŞABLONUN (9 Ara 2026): stüdyoda sürükle-bırak ile kurulan özel video şablonu.
 * Saf modül: tarayıcıdaki oluşturucu ve sunucudaki çizim aynı veriyi kullanır.
 *
 * Koordinatlar 1080×1920 video karesindedir. Ögeler dizi sırasıyla çizilir (sonraki öge üstte).
 *  • photo    — haberin fotoğrafı / videosu bu kutuya oturur (en çok bir tane; yoksa tam ekran)
 *  • headline — haber başlığı (kutuya sığacak en büyük yazı)
 *  • caption  — seslendirmeyle eş zamanlı altyazı
 *  • chip     — küçük etiket; {kategori} {yer} {tarih} yer tutucuları
 *  • text     — sabit yazı ({kategori} {yer} {tarih} kullanılabilir)
 *  • shape    — renkli dikdörtgen / bant
 *  • logo     — NaHaber işareti
 */

export const CUSTOM_W = 1080
export const CUSTOM_H = 1920
export const CUSTOM_TEMPLATE_COLLECTION = 'reelCustomTemplates'
export const CUSTOM_LIMITS = { elements: 16, name: 40, text: 80 } as const

export const CUSTOM_KINDS = ['photo', 'headline', 'caption', 'chip', 'text', 'shape', 'logo'] as const
export type CustomKind = (typeof CUSTOM_KINDS)[number]
export const CUSTOM_KIND_LABEL: Record<CustomKind, string> = {
  photo: 'Fotoğraf / video',
  headline: 'Başlık',
  caption: 'Altyazı',
  chip: 'Etiket',
  text: 'Yazı',
  shape: 'Şekil / bant',
  logo: 'Logo',
}

export const CUSTOM_FONTS = ['inter', 'anton', 'serif'] as const
export type CustomFont = (typeof CUSTOM_FONTS)[number]
export const CUSTOM_FONT_LABEL: Record<CustomFont, string> = { inter: 'Kalın (Inter)', anton: 'Dar manşet (Anton)', serif: 'Gazete (Serif)' }

export const CUSTOM_AUDIO = ['voice', 'music'] as const
export type CustomAudio = (typeof CUSTOM_AUDIO)[number]

export interface CustomElement {
  id: string
  kind: CustomKind
  x: number
  y: number
  w: number
  h: number
  /** yazı / dolgu rengi */
  color: string
  /** arka plan bandı (yoksa null) */
  bg: string | null
  font: CustomFont
  /** en büyük yazı boyu (px, 1080 genişlikte) */
  size: number
  align: 'left' | 'center' | 'right'
  upper: boolean
  radius: number
  /** çerçeve (fotoğraf / şekil) */
  border: string | null
  borderW: number
  opacity: number
  /** chip / text içeriği */
  text: string
}

export interface CustomTemplate {
  id: string
  name: string
  bg: { color1: string; color2: string }
  /** fotoğraf kutusunun dışı: düz zemin mi, bulanık / karartılmış fotoğraf mı */
  backdrop: 'zemin' | 'foto'
  audio: CustomAudio
  elements: CustomElement[]
  updatedAt: number | null
  updatedBy: string | null
}

const HEX = /^#[0-9a-f]{6}$/i
const hex = (v: unknown, d: string) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : d)
const hexOrNull = (v: unknown) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : null)
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(lo, Math.min(hi, v))) : d)
const oneOf = <T extends string>(list: readonly T[], v: unknown, d: T): T => (typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : d)
const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '')

export const isCustomTemplateId = (v: unknown): v is string => typeof v === 'string' && /^c_[a-z0-9]{6,24}$/.test(v)

/** Yeni ögenin varsayılanları (oluşturucunun «ekle» düğmeleri). */
export function newElement(kind: CustomKind, id: string): CustomElement {
  const base: CustomElement = { id, kind, x: 90, y: 300, w: 900, h: 200, color: '#ffffff', bg: null, font: 'inter', size: 64, align: 'left', upper: false, radius: 0, border: null, borderW: 0, opacity: 100, text: '' }
  switch (kind) {
    case 'photo':
      return { ...base, x: 90, y: 360, w: 900, h: 680, radius: 24, border: '#ffffff', borderW: 8 }
    case 'headline':
      return { ...base, w: 840, y: 1080, h: 260, size: 76, upper: true, font: 'anton' }
    case 'caption':
      return { ...base, w: 840, y: 1400, h: 200, size: 48, bg: '#000000', radius: 14 }
    case 'chip':
      return { ...base, y: 230, w: 360, h: 64, size: 32, bg: '#e31b23', radius: 10, upper: true, text: '{kategori}' }
    case 'text':
      return { ...base, w: 840, y: 1560, h: 60, size: 34, color: '#e5e7eb', text: '{yer} · {tarih}' }
    case 'shape':
      return { ...base, x: 0, y: 1060, w: 1080, h: 12, color: '#e31b23', opacity: 100 }
    case 'logo':
      return { ...base, x: 860, y: 200, w: 130, h: 130 }
  }
}

/** Hazır başlangıç düzeni: çerçeveli fotoğraf, altında başlık ve altyazı. */
export function starterTemplate(id: string): CustomTemplate {
  const els: CustomElement[] = [
    newElement('photo', 'e1'),
    newElement('chip', 'e2'),
    newElement('logo', 'e3'),
    newElement('shape', 'e4'),
    newElement('headline', 'e5'),
    newElement('caption', 'e6'),
  ]
  return { id, name: 'Yeni şablon', bg: { color1: '#101828', color2: '#1e293b' }, backdrop: 'zemin', audio: 'voice', elements: els, updatedAt: null, updatedBy: null }
}

function sanitizeElement(v: unknown, i: number): CustomElement | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const kind = oneOf(CUSTOM_KINDS, o.kind, 'text')
  if (o.kind !== kind) return null
  const d = newElement(kind, `e${i + 1}`)
  const x = num(o.x, -200, CUSTOM_W - 20, d.x)
  const y = num(o.y, -200, CUSTOM_H - 20, d.y)
  return {
    id: typeof o.id === 'string' && /^[a-z0-9_-]{1,16}$/i.test(o.id) ? o.id : d.id,
    kind,
    x,
    y,
    w: num(o.w, 20, CUSTOM_W + 400, d.w),
    h: num(o.h, 8, CUSTOM_H + 400, d.h),
    color: hex(o.color, d.color),
    bg: o.bg === null ? null : hexOrNull(o.bg) ?? d.bg,
    font: oneOf(CUSTOM_FONTS, o.font, d.font),
    size: num(o.size, 16, 180, d.size),
    align: oneOf(['left', 'center', 'right'] as const, o.align, d.align),
    upper: typeof o.upper === 'boolean' ? o.upper : d.upper,
    radius: num(o.radius, 0, 400, d.radius),
    border: o.border === null ? null : hexOrNull(o.border) ?? d.border,
    borderW: num(o.borderW, 0, 40, d.borderW),
    opacity: num(o.opacity, 5, 100, d.opacity),
    text: txt(o.text, CUSTOM_LIMITS.text) || d.text,
  }
}

/** Gelen veriyi temizler; geçersizse null. En çok bir fotoğraf kutusu kalır. */
export function sanitizeCustomTemplate(v: unknown, idFallback?: string): CustomTemplate | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const id = isCustomTemplateId(o.id) ? o.id : idFallback && isCustomTemplateId(idFallback) ? idFallback : null
  if (!id) return null
  const raw = Array.isArray(o.elements) ? o.elements.slice(0, CUSTOM_LIMITS.elements) : []
  let photo = false
  const elements: CustomElement[] = []
  raw.forEach((e, i) => {
    const el = sanitizeElement(e, i)
    if (!el) return
    if (el.kind === 'photo') {
      if (photo) return
      photo = true
    }
    if (elements.some((x) => x.id === el.id)) el.id = `e${i + 1}x`
    elements.push(el)
  })
  if (!elements.some((e) => e.kind === 'headline' || e.kind === 'caption')) return null
  const bg = (o.bg && typeof o.bg === 'object' ? o.bg : {}) as Record<string, unknown>
  return {
    id,
    name: txt(o.name, CUSTOM_LIMITS.name) || 'Özel şablon',
    bg: { color1: hex(bg.color1, '#101828'), color2: hex(bg.color2, '#1e293b') },
    backdrop: oneOf(['zemin', 'foto'] as const, o.backdrop, 'zemin'),
    audio: oneOf(CUSTOM_AUDIO, o.audio, 'voice'),
    elements,
    updatedAt: typeof o.updatedAt === 'number' ? o.updatedAt : null,
    updatedBy: typeof o.updatedBy === 'string' ? o.updatedBy.slice(0, 64) : null,
  }
}

/** {kategori} {yer} {tarih} yer tutucularını doldurur; boş kalanlar ve fazla ayraç temizlenir. */
export function fillPlaceholders(text: string, v: { category?: string | null; place?: string | null; dateLabel?: string | null }): string {
  return text
    .replace(/\{kategori\}/g, v.category ?? '')
    .replace(/\{yer\}/g, v.place ?? '')
    .replace(/\{tarih\}/g, v.dateLabel ?? '')
    .replace(/\s*[·|•-]\s*(?=$|[·|•-])/g, '')
    .replace(/^\s*[·|•-]\s*/, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** Fotoğraf kutusu (yoksa tam ekran). */
export function customPhotoBox(t: CustomTemplate): { x: number; y: number; w: number; h: number; full: boolean } {
  const p = t.elements.find((e) => e.kind === 'photo')
  return p ? { x: p.x, y: p.y, w: p.w, h: p.h, full: false } : { x: 0, y: 0, w: CUSTOM_W, h: CUSTOM_H, full: true }
}

/** Platform arayüzünün kapladığı bölgeye taşan yazı ögeleri (oluşturucuda uyarı). */
export function safeZoneWarnings(t: CustomTemplate): string[] {
  const out: string[] = []
  for (const e of t.elements) {
    if (e.kind === 'photo' || e.kind === 'shape') continue
    if (e.y < 140) out.push(`${CUSTOM_KIND_LABEL[e.kind]} üstte uygulama çubuğunun altında kalabilir`)
    else if (e.y + e.h > CUSTOM_H - 300) out.push(`${CUSTOM_KIND_LABEL[e.kind]} altta açıklama / düğmelerin altında kalabilir`)
    else if (e.x + e.w > CUSTOM_W - 120 && e.kind !== 'logo') out.push(`${CUSTOM_KIND_LABEL[e.kind]} sağda beğen / yorum düğmelerinin altında kalabilir`)
  }
  return [...new Set(out)]
}
