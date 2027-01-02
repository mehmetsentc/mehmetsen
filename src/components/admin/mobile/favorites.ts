'use client'

/** Favoriler ve son kullanılanlar: hesaba yazılmaz, bu cihazın tarayıcısında durur. */
import { useCallback, useEffect, useState } from 'react'

const clean = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length < 120))].slice(0, 60) : [])

export function readList(key: string): string[] {
  try {
    return clean(JSON.parse(localStorage.getItem(key) ?? '[]'))
  } catch {
    return []
  }
}
function writeList(key: string, v: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(v))
  } catch {
    /* gizli sekme: seçim yalnız ekran açıkken durur */
  }
}
export const toggled = (list: string[], id: string): string[] => (list.includes(id) ? list.filter((x) => x !== id) : clean([id, ...list]))
export const used = (list: string[], id: string): string[] => clean([id, ...list.filter((x) => x !== id)]).slice(0, 12)

/** `kind`: post, story, reel, video_story, kutuphane. */
export function useFavorites(kind: string): { favorites: string[]; recent: string[]; toggle: (id: string) => void; markUsed: (id: string) => void } {
  const [favorites, setFavorites] = useState<string[]>([])
  const [recent, setRecent] = useState<string[]>([])
  const fk = `nahaber:sablon-favori:${kind}`
  const rk = `nahaber:sablon-son:${kind}`
  useEffect(() => {
    setFavorites(readList(fk))
    setRecent(readList(rk))
  }, [fk, rk])
  const toggle = useCallback((id: string) => {
    const next = toggled(readList(fk), id)
    writeList(fk, next)
    setFavorites(next)
  }, [fk])
  const markUsed = useCallback((id: string) => {
    const next = used(readList(rk), id)
    writeList(rk, next)
    setRecent(next)
  }, [rk])
  return { favorites, recent, toggle, markUsed }
}
