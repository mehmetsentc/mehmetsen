/**
 * Ayar ekranı için: bu kategorideki sıradan (fotoğraflı, hassas olmayan) bir haberde hangi müzik çalar?
 * reelService'teki sırayla aynıdır: kategoride seçilen müzik > müziksiz kuralı > kategorinin depo müziği >
 * varsayılan depo müziği > hazır müzik. Saf modül.
 */
import { resolveCategoryRecipe, type CategoryRecipes } from './categoryRecipe'
import { lookIdFor } from './categoryLook'
import { candidatesFor, isTrackId, type LibraryTrack } from './musicModel'
import { defaultTemplateFor } from './reelTemplates'
import { autoVoiceForCategory, resolveVoiceTone, type VoiceToneOverrides } from './voiceTones'

export type CategoryMusic = { kind: 'off' } | { kind: 'tracks'; tracks: LibraryTrack[] } | { kind: 'builtin'; music: string }

export function categoryMusic(categoryId: string, recipes: CategoryRecipes, tones: VoiceToneOverrides, tracks: LibraryTrack[]): CategoryMusic {
  const live = tracks.filter((t) => t.active && t.url)
  const find = (id: string | undefined) => (isTrackId(id) ? live.find((t) => t.id === id) : undefined)
  const recipe = resolveCategoryRecipe(categoryId, recipes)
  // sistem önerisi videolu haber içindir (kendi sesi duyulur); burada yalnız editörün seçimi sayılır
  const chosen = recipe.from.music === 'sistem' ? 'auto' : recipe.music
  const own = find(chosen)
  if (own) return { kind: 'tracks', tracks: [own] }
  if (chosen === 'off') return { kind: 'off' }
  const tone = resolveVoiceTone(autoVoiceForCategory(categoryId).toneId, tones)
  const toneTrack = find(tone.musicTrackId)
  if (toneTrack) return { kind: 'tracks', tracks: [toneTrack] }
  // 'son-dakika' kategorisi editörde son dakika haberidir
  if (chosen !== 'on' && defaultTemplateFor({ videos: 0, photos: 3, categoryId, breaking: categoryId === 'son-dakika' }).music === 'off') return { kind: 'off' }
  const look = lookIdFor(categoryId)
  const lib = candidatesFor(live, look)
  if (tone.music === 'none') {
    const special = lib.filter((t) => t.categories.includes(look))
    return special.length ? { kind: 'tracks', tracks: special } : { kind: 'off' }
  }
  return lib.length ? { kind: 'tracks', tracks: lib } : { kind: 'builtin', music: tone.music }
}

export function categoryMusicText(m: CategoryMusic, builtin: Record<string, string>): string {
  if (m.kind === 'off') return 'Müziksiz'
  if (m.kind === 'builtin') return m.music === 'auto' ? 'Hazır müzik' : `Hazır: ${builtin[m.music] ?? m.music}`
  return m.tracks.length === 1 ? m.tracks[0]!.name : `${m.tracks.length} müzik sırayla`
}
