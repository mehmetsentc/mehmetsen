/**
 * KATEGORİ ÖNERİLERİ (Aralık 2026) — her haber kategorisi için «önerilen seçim»:
 * video şablonu, video efekti ve müzik. Editör Stüdyo ayarlarında kategori kategori değiştirir;
 * değiştirilmeyen kategori sistemin önerisiyle (defaultTemplateFor + şablonun efekti) çalışır.
 *
 * Arama sırası kategori sesiyle aynıdır (categoryVoiceChain): haberin kendi kategorisi →
 * bölge kökü (yerel / kıbrıs) → konu kategorisi → üst kategori. İlk ayarlanmış alan kazanır,
 * alanlar ayrı ayrı devralınır (ör. Futbol yalnız efekti değiştirdiyse şablonu Spor'dan gelir).
 *
 * Öncelik (reelService): stüdyoda elle seçilen > hassas haber / son dakika güvenlik kuralı >
 * kategori önerisi > AI yönetmen > sistem kuralı. Saf modül: tarayıcıda da kullanılır.
 */
import { getAdminCategoryGroups } from '@/constants/config'
import { categoryVoiceChain } from './categoryVoice'
import { defaultTemplateFor, isReelTemplateId, resolveTemplateId, templateEffect, type ReelTemplateId } from './reelTemplates'
import { isVideoEffectId } from '@/lib/edit/videoEffects'
import { isTrackId } from './musicModel'
import { isStickerId } from '@/lib/edit/stickers'

export type RecipeTemplate = 'auto' | 'kart' | ReelTemplateId
/** 'template' = şablonun kendi efekti · 'none' = efektsiz · efekt kimliği */
export type RecipeEffect = 'template' | 'none' | string
/** 'auto' = sistem kuralı · 'on' / 'off' · müzik deposundaki müziğin kimliği (o müzik çalar) */
export type RecipeMusic = 'auto' | 'on' | 'off' | (string & {})
/** 'auto' = çıkartma yok (10 Ara: otomatik çıkartma kapalı) · 'none' = çıkartma yok · çıkartma kimliği */
export type RecipeSticker = 'auto' | 'none' | string

export interface CategoryRecipe {
  template?: RecipeTemplate
  effect?: RecipeEffect
  music?: RecipeMusic
  sticker?: RecipeSticker
}
export type CategoryRecipes = Record<string, CategoryRecipe>

export interface ResolvedRecipe {
  template: RecipeTemplate
  effect: RecipeEffect
  music: RecipeMusic
  sticker: RecipeSticker
  /** her alan nereden geldi: kategori kimliği ya da 'sistem' */
  from: { template: string; effect: string; music: string; sticker: string }
}

/** kaldırılan şablon kayıtlıysa yerine geçen döner */
const templateOf = (v: unknown): RecipeTemplate | null => (v === 'auto' || v === 'kart' ? v : resolveTemplateId(v))
const isEffect = (v: unknown): v is RecipeEffect => v === 'template' || v === 'none' || isVideoEffectId(v)
const isMusic = (v: unknown): v is RecipeMusic => v === 'auto' || v === 'on' || v === 'off' || isTrackId(v)
const isStickerChoice = (v: unknown): v is RecipeSticker => v === 'auto' || v === 'none' || isStickerId(v)

/** kaydedilen / gönderilen öneriler; geçersiz alanlar atılır, boş kategori tutulmaz */
export function parseCategoryRecipes(raw: unknown): CategoryRecipes {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const out: CategoryRecipes = {}
  for (const [k, v] of Object.entries(r).slice(0, 300)) {
    if (!/^[a-z0-9-]{2,40}$/.test(k) || !v || typeof v !== 'object') continue
    const o = v as Record<string, unknown>
    const rec: CategoryRecipe = {
      ...(templateOf(o.template) ? { template: templateOf(o.template)! } : {}),
      ...(isEffect(o.effect) ? { effect: o.effect } : {}),
      ...(isMusic(o.music) ? { music: o.music } : {}),
      ...(isStickerChoice(o.sticker) ? { sticker: o.sticker } : {}),
    }
    if (Object.keys(rec).length) out[k] = rec
  }
  return out
}

/** sistemin önerisi (ayar yokken): tipik malzemeli (videolu, çok görselli) bir haber için */
export function systemRecipe(categoryId: string | null | undefined): Omit<ResolvedRecipe, 'from'> {
  const d = defaultTemplateFor({ videos: 1, photos: 3, categoryId })
  return { template: d.template, effect: 'template', music: d.music, sticker: 'auto' }
}

export function resolveCategoryRecipe(categoryId: string | null | undefined, recipes: CategoryRecipes | null | undefined): ResolvedRecipe {
  const sys = systemRecipe(categoryId)
  const out: ResolvedRecipe = { ...sys, from: { template: 'sistem', effect: 'sistem', music: 'sistem', sticker: 'sistem' } }
  const chain = categoryVoiceChain(categoryId)
  for (const key of ['template', 'effect', 'music', 'sticker'] as const) {
    for (const id of chain) {
      const v = recipes?.[id]?.[key]
      if (v !== undefined) {
        ;(out as unknown as Record<string, unknown>)[key] = v
        out.from[key] = id
        break
      }
    }
  }
  return out
}

/** önerinin şablonu için etkin efekt kimliği (null = efektsiz) */
export function recipeEffectId(r: Pick<ResolvedRecipe, 'template' | 'effect'>): string | null {
  if (r.effect === 'none') return null
  if (r.effect === 'template') return isReelTemplateId(r.template) ? templateEffect(r.template) : null
  return isVideoEffectId(r.effect) ? r.effect : null
}

/**
 * Haber videosunun çıkartması. Öncelik: stüdyo seçimi > kategori önerisi > konuya göre otomatik.
 * Hassas haberde (ölüm, ağır asayiş, afet) yalnız stüdyoda elle seçilen çıkartma konur.
 */
export function reelStickerFor(input: { studio?: string | null; recipe?: RecipeSticker | null; categoryId?: string | null; breaking?: boolean; sensitive?: boolean }): string | null {
  const pick = input.studio && isStickerChoice(input.studio) ? input.studio : null
  if (pick === 'none') return null
  if (pick && pick !== 'auto') return pick
  if (input.sensitive) return null
  const r = input.recipe ?? 'auto'
  if (r === 'none') return null
  if (r !== 'auto' && isStickerId(r)) return r
  // son dakika şablonu / kartı zaten kırmızı bant taşır: otomatik «son dakika» rozeti tekrar olmasın
  // otomatik çıkartma yok (10 Ara 2026): çıkartma yalnız stüdyoda ya da kategori ayarında elle seçilince
  return null
}

/** Ayar ekranındaki kategori grupları — Kategori sesleri paneliyle aynı liste. */
export type RecipeCategory = { id: string; name: string }
export function recipeGroups(): Array<{ label: string; categories: RecipeCategory[] }> {
  return getAdminCategoryGroups()
    .map((g) => ({ label: g.label, categories: g.categories.filter((c) => c.id !== 'trend' && c.id !== 'tekrarlayan').map((c) => ({ id: c.id, name: c.name })) }))
    .filter((g) => g.categories.length)
}
