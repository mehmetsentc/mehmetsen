'use client'

/**
 * Ayar ekranlarının ortak müzik seçimi: editörün Müzik deposuna yüklediği müzikler + hazır müzikler.
 * Değer, depodaki müziğin kimliği (mu…) ya da hazır müziğin adıdır. Depodaki müzik yanındaki düğmeyle dinlenir.
 */
import { useEffect, useRef, useState } from 'react'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { isTrackId, type LibraryTrack } from '@/lib/reels/musicModel'
import { ListenButton } from './voiceBits'

export type MusicTracks = { list: LibraryTrack[] | null; error: boolean }

/** `active` yeniden true olunca (ekrana dönülünce) liste tazelenir: yeni yüklenen müzik hemen görünür. */
export function useMusicTracks(active = true): MusicTracks {
  const [s, setS] = useState<MusicTracks>({ list: null, error: false })
  useEffect(() => {
    if (!active) return
    let on = true
    void reelsCall<{ tracks: LibraryTrack[] }>('GET', '/api/admin/social/reels/music').then((r) => on && setS((old) => (r.ok ? { list: r.data.tracks, error: false } : { ...old, error: true })))
    return () => { on = false }
  }, [active])
  return s
}

/** Seçili müziğin okunur adı (kart ve liste özetleri). */
export function musicName(tracks: MusicTracks, value: string | null | undefined, builtin: Record<string, string>): string {
  if (!isTrackId(value)) return builtin[value ?? ''] ?? value ?? ''
  const t = tracks.list?.find((x) => x.id === value)
  return t ? `${t.name}${t.active ? '' : ' (kapalı)'}` : tracks.list ? 'Silinmiş müzik' : 'Depodaki müzik'
}

/** <select> içeriği: depo grubu + hazır müzikler. Seçili müzik silinmiş ya da kapalıysa yine adıyla görünür. */
export function MusicOptions({ tracks, value, builtin, builtinLabel = 'Hazır müzikler' }: { tracks: MusicTracks; value: string | null | undefined; builtin: Array<[string, string]>; builtinLabel?: string }) {
  const live = (tracks.list ?? []).filter((t) => t.active && t.url)
  const lost = isTrackId(value) && !live.some((t) => t.id === value)
  return (
    <>
      {live.length || lost ? (
        <optgroup label="Müzik deposu">
          {lost ? <option value={value}>{musicName(tracks, value, {})}</option> : null}
          {live.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </optgroup>
      ) : null}
      <optgroup label={builtinLabel}>{builtin.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</optgroup>
    </>
  )
}

export function MusicSelect({ id, label, tracks, value, empty, builtin, builtinLabel, onChange }: { id?: string; label: string; tracks: MusicTracks; value: string; empty?: string; builtin: Array<[string, string]>; builtinLabel?: string; onChange: (v: string) => void }) {
  const track = isTrackId(value) ? tracks.list?.find((t) => t.id === value) : undefined
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const stop = () => {
    audio.current?.pause()
    audio.current = null
    setPlaying(false)
  }
  useEffect(() => stop, [value])
  const toggle = () => {
    if (playing || !track) return stop()
    const a = new Audio(track.url)
    audio.current = a
    a.onended = a.onerror = () => audio.current === a && stop()
    setPlaying(true)
    void a.play().catch(() => audio.current === a && stop())
  }
  return (
    <div>
      <div className="flex gap-2">
        <select id={id} aria-label={label} className="st-input min-w-0 flex-1" value={value} onChange={(e) => onChange(e.target.value)}>
          {empty !== undefined ? <option value="">{empty}</option> : null}
          <MusicOptions tracks={tracks} value={value} builtin={builtin} builtinLabel={builtinLabel} />
        </select>
        {track ? <ListenButton state={playing ? 'playing' : 'idle'} label={track.name} onClick={toggle} /> : null}
      </div>
      {tracks.error ? <p className="st-meta mt-1">Müzik deposu okunamadı; sayfayı yenileyin.</p> : null}
    </div>
  )
}
