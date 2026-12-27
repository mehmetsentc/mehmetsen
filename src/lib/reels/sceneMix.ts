/**
 * ÇOKLU VİDEO (27 Ara 2026): «videolarla birlikte fotoğrafları da kullan».
 * Fotoğraflar video sahnelerinin arasına ve sona serpiştirilir; ilk sahne her zaman video.
 * Her iki liste de kendi sırasını korur. Saf fonksiyon; test: sceneMix.test.ts
 */
export const MIX_MAX_IMAGES = 6

export function mixScenes<V, I>(videos: V[], images: I[], maxImages = MIX_MAX_IMAGES): Array<V | I> {
  const pics = images.slice(0, Math.max(0, maxImages))
  if (!videos.length) return [...pics]
  if (!pics.length) return [...videos]
  // boşluk = her videodan sonra bir yer (sonuncusu dahil); fotoğraflar boşluklara eşit, baştan fazla
  const slots = videos.length
  const base = Math.floor(pics.length / slots)
  const extra = pics.length % slots
  const out: Array<V | I> = []
  let at = 0
  for (const [i, v] of videos.entries()) {
    out.push(v)
    const take = base + (i < extra ? 1 : 0)
    out.push(...pics.slice(at, at + take))
    at += take
  }
  return out
}
