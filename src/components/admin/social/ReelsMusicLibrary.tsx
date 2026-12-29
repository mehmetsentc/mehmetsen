'use client'

/**
 * MÜZİK DEPOSU — stüdyoda kendi müziğini yükle, kes, sesini ayarla, kategorilere ata.
 * Şablonsuz (kategori kartı) ve otomatik paylaşılan haber videoları, stüdyoda müzik
 * seçilmediyse haberin kategorisine atanmış müziği konuşmanın altında çalar.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { askConfirm } from '@/components/admin/ui/confirm'
import { getDownloadURL, ref as storageRef, uploadBytesResumable } from 'firebase/storage'
import { Loader2, Music2, Pause, Play, Star, Trash2, Upload } from 'lucide-react'
import { auth } from '@/lib/firebase/auth'
import { storage } from '@/lib/firebase/storage'
import { cn } from '@/lib/utils'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { MusicLibraryV2 } from '@/components/media-studio/views/ai/MusicLibraryV2'
import { reelsCall } from './reelsApi'
import type { LibraryTrack, MusicCategoryId } from '@/lib/reels/musicModel'

type Cat = { id: MusicCategoryId; label: string }
type View = { tracks: LibraryTrack[]; categories: Cat[] }

const fmt = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000)).padStart(2, '0')}`

async function uploadAudio(file: File, onPct: (n: number) => void): Promise<string> {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('Oturum yok')
  const name = `${Date.now()}_${file.name.replace(/[^A-Za-z0-9._-]/g, '_').slice(-60)}`
  // depolama kuralı yalnız video/görsel türünü kabul eder: ses dosyası «video/*» etiketiyle yüklenir, sunucu AAC'ye çevirir
  const type = /mpeg|mp3/i.test(file.type) || /\.mp3$/i.test(file.name) ? 'video/mpeg' : /wav/i.test(file.type) ? 'video/x-wav' : 'video/mp4'
  const task = uploadBytesResumable(storageRef(storage, `news-videos/${uid}/music-library/${name}`), file, { contentType: type })
  await new Promise<void>((resolve, reject) => task.on('state_changed', (s) => onPct(Math.round((s.bytesTransferred / s.totalBytes) * 100)), reject, () => resolve()))
  return getDownloadURL(task.snapshot.ref)
}

async function del(path: string): Promise<boolean> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  const r = await fetch(path, { method: 'DELETE', credentials: 'same-origin', headers: { Authorization: `Bearer ${token}` } }).catch(() => null)
  return !!r?.ok
}

function CatChips({ cats, value, onChange }: { cats: Cat[]; value: MusicCategoryId[]; onChange: (v: MusicCategoryId[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label="Kategoriler">
      {cats.map((c) => {
        const on = value.includes(c.id)
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== c.id) : [...value, c.id])}
            className={cn('rounded-full border px-2 py-0.5 text-[10px] font-bold', on ? 'border-red-600 bg-red-600 text-white' : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))]')}
          >
            {c.label}
          </button>
        )
      })}
    </div>
  )
}

export function ReelsMusicLibrary() {
  const { active: shell } = useStudioShell()
  const [view, setView] = useState<View | null>(null)
  const [err, setErr] = useState<string | null>(null)
  // yeni yükleme
  const [file, setFile] = useState<File | null>(null)
  const [localUrl, setLocalUrl] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [startS, setStartS] = useState(0)
  const [volume, setVolume] = useState(1)
  const [cats, setCats] = useState<MusicCategoryId[]>([])
  const [pct, setPct] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const localAudio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const player = useRef<HTMLAudioElement | null>(null)

  const load = useCallback(async () => {
    const r = await reelsCall<View>('GET', '/api/admin/social/reels/music')
    if (r.ok) setView(r.data)
    else setErr(r.error)
  }, [])
  useEffect(() => {
    void load()
  }, [load])
  useEffect(() => () => {
    if (localUrl) URL.revokeObjectURL(localUrl)
    player.current?.pause()
  }, [localUrl])

  const pick = (f: File | null) => {
    if (localUrl) URL.revokeObjectURL(localUrl)
    setFile(f)
    setLocalUrl(f ? URL.createObjectURL(f) : null)
    setName(f ? f.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 80) : '')
    setStartS(0)
  }

  const add = async (): Promise<boolean> => {
    if (!file) return false
    let done = false
    setBusy(true)
    setErr(null)
    try {
      setPct(0)
      const url = await uploadAudio(file, setPct)
      setPct(null)
      const r = await reelsCall<{ track: LibraryTrack }>('POST', '/api/admin/social/reels/music', { url, name, startMs: Math.round(startS * 1000), volume, categories: cats.length ? cats : ['tum'] })
      if (!r.ok) setErr(r.error)
      else {
        done = true
        pick(null)
        setCats([])
        setVolume(1)
        await load()
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Yükleme başarısız')
    } finally {
      setBusy(false)
      setPct(null)
    }
    return done
  }

  const save = async (t: LibraryTrack, patch: Partial<Pick<LibraryTrack, 'name' | 'volume' | 'categories' | 'active' | 'isDefault'>>) => {
    setView((v) => (v ? { ...v, tracks: v.tracks.map((x) => (x.id === t.id ? { ...x, ...patch, ...(patch.isDefault ? { active: true } : {}), ...(patch.active === false ? { isDefault: false } : {}) } : patch.isDefault ? { ...x, isDefault: false } : x)) } : v))
    const r = await reelsCall<{ track: LibraryTrack }>('POST', `/api/admin/social/reels/music/${t.id}`, patch)
    if (!r.ok) {
      setErr(r.error)
      void load()
    }
  }

  const play = (t: LibraryTrack) => {
    if (playing === t.id) {
      player.current?.pause()
      setPlaying(null)
      return
    }
    player.current?.pause()
    const a = new Audio(t.url)
    a.volume = Math.min(1, 0.7 * t.volume)
    a.onended = () => setPlaying(null)
    player.current = a
    void a.play().then(() => setPlaying(t.id)).catch(() => setPlaying(null))
  }

  const catList = view?.categories ?? []
  const countFor = (id: MusicCategoryId) => view?.tracks.filter((t) => t.active && t.categories.includes(id)).length ?? 0

  if (shell)
    return (
      <MusicLibraryV2
        {...{ tracks: view?.tracks ?? null, cats: catList, err, countFor, fmt, playing, play, save }}
        load={() => (setErr(null), load())}
        remove={async (t) => {
          const ok = await del(`/api/admin/social/reels/music/${t.id}`)
          if (ok) await load()
          else setErr('Silinemedi')
          return ok
        }}
        up={{ file, localUrl, audio: localAudio, pick, name, setName, startS, setStartS, volume, setVolume, cats, setCats, pct, busy, add }}
      />
    )

  return (
    <div className="space-y-3 p-3 text-xs">
      <div className="rounded-xl border border-[rgb(var(--color-border))] p-3">
        <p className="font-extrabold">Kategori müzikleri</p>
        <p className="mt-0.5 text-[10px] text-[rgb(var(--color-muted))]">
          Stüdyoda müzik seçilmediğinde ve otomatik paylaşımlarda sıra şöyle: 1) haberin kategorisine atanmış müzik, 2) ★ Varsayılan müzik, 3) «Tüm kategoriler»e atananlar, 4) NaHaber stok altyapısı. Tek bir video için stüdyoda «2 · Ayarlar → Müzik» bölümünden depodaki herhangi bir müziği seçebilirsiniz. Aynı haber hep aynı müziği alır.
        </p>
        {(() => {
          const d = view?.tracks.find((t) => t.isDefault && t.active)
          return (
            <p className="mt-1.5 flex items-center gap-1 text-[11px] font-bold">
              <Star className={cn('h-3.5 w-3.5', d ? 'fill-amber-400 text-amber-500' : 'text-[rgb(var(--color-muted))]')} />
              {d ? `Varsayılan: ${d.name}` : 'Varsayılan müzik yok — aşağıdaki listeden ★ ile seçin'}
            </p>
          )
        })()}
        <div className="mt-2 flex flex-wrap gap-1">
          {catList.map((c) => (
            <span key={c.id} className={cn('rounded-md px-1.5 py-0.5 text-[10px] font-bold', countFor(c.id) ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]')}>
              {c.label}: {countFor(c.id) || 'stok'}
            </span>
          ))}
        </div>
      </div>

      <div className="space-y-2 rounded-xl border border-dashed border-[rgb(var(--color-border))] p-3">
        <p className="flex items-center gap-1.5 font-extrabold"><Upload className="h-3.5 w-3.5" /> Müzik yükle</p>
        <input type="file" accept="audio/*,.mp3,.m4a,.wav" aria-label="Müzik dosyası" onChange={(e) => pick(e.target.files?.[0] ?? null)} className="block w-full text-[11px]" />
        {file && localUrl ? (
          <>
            <label className="block">
              <span className="text-[10px] font-bold text-[rgb(var(--color-muted))]">Ad</span>
              <input value={name} onChange={(e) => setName(e.target.value)} className="mt-0.5 w-full rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-1" />
            </label>
            <div>
              <span className="text-[10px] font-bold text-[rgb(var(--color-muted))]">Dinle ve başlangıcı seç</span>
              {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
              <audio ref={localAudio} src={localUrl} controls className="mt-1 w-full" />
              <div className="mt-1 flex items-center gap-2">
                <button type="button" onClick={() => setStartS(Math.round((localAudio.current?.currentTime ?? 0) * 10) / 10)} className="rounded-lg border border-[rgb(var(--color-border))] px-2 py-1 font-bold">Buradan başlasın</button>
                <label className="flex items-center gap-1">
                  <span className="text-[10px] text-[rgb(var(--color-muted))]">başlangıç (sn)</span>
                  <input type="number" min={0} step={0.5} value={startS} onChange={(e) => setStartS(Math.max(0, Number(e.target.value) || 0))} className="w-16 rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-1.5 py-0.5" />
                </label>
              </div>
            </div>
            <label className="block">
              <span className="text-[10px] font-bold text-[rgb(var(--color-muted))]">Konuşmanın altındaki ses: {Math.round(volume * 100)}%</span>
              <input type="range" min={0.3} max={1.6} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="w-full" />
            </label>
            <div>
              <span className="text-[10px] font-bold text-[rgb(var(--color-muted))]">Kategoriler (seçilmezse tüm kategoriler)</span>
              <div className="mt-1"><CatChips cats={catList} value={cats} onChange={setCats} /></div>
            </div>
            <button type="button" disabled={busy} onClick={() => void add()} className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-2 font-extrabold text-white disabled:opacity-50">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Music2 className="h-4 w-4" />}
              {pct != null ? `Yükleniyor %${pct}` : busy ? 'İşleniyor (kesme, ses düzeyi)…' : 'Depoya ekle'}
            </button>
            <p className="text-[10px] text-[rgb(var(--color-muted))]">En çok 5 dakika kaydedilir; ses düzeyi stok altyapılarla eşitlenir. Yalnız kullanım hakkına sahip olduğunuz müzikleri yükleyin.</p>
          </>
        ) : null}
      </div>

      {err ? <p className="rounded-lg bg-red-50 p-2 text-red-700 dark:bg-red-950/30 dark:text-red-300">{err}</p> : null}

      {!view ? <p className="text-[rgb(var(--color-muted))]">Yükleniyor…</p> : view.tracks.length === 0 ? <p className="text-[rgb(var(--color-muted))]">Depoda müzik yok — videolar stok altyapıyla hazırlanıyor.</p> : null}
      <ul className="space-y-2">
        {view?.tracks.map((t) => (
          <li key={t.id} className={cn('space-y-2 rounded-xl border border-[rgb(var(--color-border))] p-2', !t.active && 'opacity-60')}>
            <div className="flex items-center gap-2">
              <button type="button" aria-label={playing === t.id ? 'Durdur' : 'Dinle'} onClick={() => play(t)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--color-brand))] text-white">
                {playing === t.id ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <input aria-label="Müzik adı" defaultValue={t.name} onBlur={(e) => e.target.value.trim() && e.target.value !== t.name && void save(t, { name: e.target.value })} className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1 py-0.5 font-bold hover:border-[rgb(var(--color-border))]" />
              <span className="shrink-0 text-[10px] text-[rgb(var(--color-muted))]">{fmt(t.durationMs)}</span>
              <button
                type="button"
                aria-pressed={!!t.isDefault}
                title={t.isDefault ? 'Varsayılan müzik (kaldırmak için tıklayın)' : 'Varsayılan yap'}
                onClick={() => void save(t, { isDefault: !t.isDefault })}
                className={cn('inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold', t.isDefault ? 'border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-500/10' : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))]')}
              >
                <Star className={cn('h-3 w-3', t.isDefault && 'fill-amber-400 text-amber-500')} />
                {t.isDefault ? 'Varsayılan' : 'Varsayılan yap'}
              </button>
              <button type="button" aria-label="Sil" onClick={async () => { if (await askConfirm(`«${t.name}» depodan silinsin mi? Bu geri alınamaz.`, { ok: 'Sil', danger: true })) { if (await del(`/api/admin/social/reels/music/${t.id}`)) void load(); else setErr('Silinemedi') } }} className="p-1 text-[rgb(var(--color-muted))] hover:text-red-600">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <CatChips cats={catList} value={t.categories} onChange={(v) => void save(t, { categories: v.length ? v : ['tum'] })} />
            <div className="flex items-center gap-2">
              <label className="flex flex-1 items-center gap-1.5">
                <span className="shrink-0 text-[10px] text-[rgb(var(--color-muted))]">Ses {Math.round(t.volume * 100)}%</span>
                <input type="range" min={0.3} max={1.6} step={0.05} defaultValue={t.volume} onMouseUp={(e) => void save(t, { volume: Number((e.target as HTMLInputElement).value) })} onTouchEnd={(e) => void save(t, { volume: Number((e.target as HTMLInputElement).value) })} onKeyUp={(e) => void save(t, { volume: Number((e.target as HTMLInputElement).value) })} className="w-full" aria-label="Ses düzeyi" />
              </label>
              <label className="flex items-center gap-1 text-[10px] font-bold">
                <input type="checkbox" checked={t.active} onChange={(e) => void save(t, { active: e.target.checked })} /> Kullanımda
              </label>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
