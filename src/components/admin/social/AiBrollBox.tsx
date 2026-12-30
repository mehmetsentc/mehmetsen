'use client'

/**
 * HABERE AI GÖRÜNTÜ (b-roll) — Reels Stüdyosu'nda seçili haber için.
 * AI haberi okuyup TEMSİLİ çekim tarifleri yazar, 5 sn'lik klipler üretilir ve habere bağlanır.
 * Haber videosunda (sahne şablonları) haberin kendi videosu yoksa fotoğrafların arasına girer;
 * klip oynarken «Temsili görüntü · AI» yazar. Hassas haberde üretilmez.
 */
import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Clapperboard, Loader2, X } from 'lucide-react'
import Link from 'next/link'
import { reelsCall } from './reelsApi'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { BrollV2 } from '@/components/media-studio/views/reels/PickersV2'
import { cn } from '@/lib/utils'

type Clip = { path: string; prompt: string; jobId: string; at: number; url: string }
type PendingJob = { id: string; status: 'sirada' | 'calisiyor' | 'bekliyor' | 'uretiliyor' | 'hata'; progress: number; message: string | null; error: string | null; text: string }
type State = { sensitive: boolean; clips: Clip[]; jobs: PendingJob[] }

export function AiBrollBox({ newsId, hasOwnVideo, onChange }: { newsId: string; hasOwnVideo: boolean; onChange?: () => void }) {
  const { active: shell } = useStudioShell()
  const [st, setSt] = useState<State | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [count, setCount] = useState(2)

  const load = useCallback(async () => {
    const r = await reelsCall<State>('POST', '/api/admin/ai-studio', { action: 'broll-state', newsId })
    setFailed(r.ok ? null : r.error)
    if (r.ok) setSt(r.data)
  }, [newsId])

  useEffect(() => {
    setSt(null)
    void load()
  }, [load])

  const running = !!st?.jobs.some((j) => j.status !== 'hata')
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, 15_000)
    return () => clearInterval(t)
  }, [running, load])

  // iş bitince (süren iş sayısı azalınca) stüdyoya haber ver: yeni klip videoya girer
  const [prevRunning, setPrevRunning] = useState(false)
  useEffect(() => {
    if (prevRunning && !running) onChange?.()
    setPrevRunning(running)
  }, [running, prevRunning, onChange])

  const make = async () => {
    setBusy('make')
    const r = await reelsCall<{ jobs: unknown[]; gpuError: string | null; free?: boolean; estimateSec: number }>('POST', '/api/admin/ai-studio', { action: 'broll', newsId, count })
    setBusy(null)
    if (!r.ok) return toast.error(r.error)
    toast.success(`${r.data.jobs.length} AI görüntü sıraya alındı · tahmini ${Math.ceil(r.data.estimateSec / 60)} dk${r.data.free ? '' : ' (GPU kapalıysa +açılış)'}`)
    if (r.data.gpuError) toast.error(`GPU: ${r.data.gpuError}`)
    void load()
  }

  const remove = async (path: string) => {
    setBusy(path)
    const r = await reelsCall('POST', '/api/admin/ai-studio', { action: 'broll-remove', newsId, path })
    setBusy(null)
    if (!r.ok) return toast.error(r.error)
    void load()
    onChange?.()
  }

  if (shell) return <BrollV2 c={{ st, failed, reload: () => void load(), hasOwnVideo, busy, running, count, setCount, make: () => void make(), remove: (p) => void remove(p) }} />

  const muted = 'text-[rgb(var(--color-muted))]'
  return (
    <section className="mx-4 mt-3 rounded-xl border border-[rgb(var(--color-border))] p-3" aria-label="AI görüntü">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Clapperboard className="h-4 w-4 text-red-600" /> AI görüntü (temsili)
        </div>
        <Link href="/admin/gorev-merkezi" className={cn('text-[11px] underline', muted)}>
          Görev Merkezi →
        </Link>
      </div>
      <p className={cn('mt-1 text-[11px]', muted)}>
        AI haberi okur, konusuna uygun temsili çekimler üretir (klip başına ~3 dk). Haberin kendi videosu yoksa fotoğrafların arasına girer; klip oynarken «Temsili görüntü · AI» yazar. Olayın kendisi, gerçek kişiler, yazı ve şiddet gösterilmez.
      </p>
      {!st ? (
        <div className={cn('mt-2 flex items-center gap-2 text-xs', muted)}>
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Yükleniyor…
        </div>
      ) : st.sensitive ? (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">Hassas haber: AI ile temsili görüntü üretilmez.</p>
      ) : (
        <>
          {hasOwnVideo ? <p className={cn('mt-2 text-[11px]', muted)}>Bu haberin kendi videosu var; videoda önce o kullanılır, AI görüntü eklenmez.</p> : null}
          {st.clips.length ? (
            <div className="mt-2 grid grid-cols-3 gap-2">
              {st.clips.map((c) => (
                <div key={c.path} className="relative overflow-hidden rounded-lg bg-black">
                  {c.url ? <video src={c.url} muted loop playsInline autoPlay className="aspect-[9/16] w-full object-cover" title={c.prompt} /> : <div className="aspect-[9/16]" />}
                  <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-semibold text-white">Temsili · AI</span>
                  <button type="button" aria-label="Klibi kaldır" disabled={!!busy} onClick={() => void remove(c.path)} className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white">
                    {busy === c.path ? <Loader2 className="h-3 w-3 animate-spin" /> : <X className="h-3 w-3" />}
                  </button>
                </div>
              ))}
            </div>
          ) : null}
          {st.jobs.length ? (
            <ul className="mt-2 space-y-1">
              {st.jobs.map((j) => (
                <li key={j.id} className="text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate" title={j.text}>
                      {j.status === 'hata' ? 'Hata' : j.status === 'sirada' || j.status === 'bekliyor' ? 'Sırada' : `Üretiliyor %${Math.round(j.progress * 100)}`} · {j.text}
                    </span>
                  </div>
                  {j.status === 'calisiyor' || j.status === 'uretiliyor' ? (
                    <div className="mt-0.5 h-1 overflow-hidden rounded bg-[rgb(var(--color-border))]">
                      <div className="h-full bg-red-600 transition-all" style={{ width: `${Math.round(j.progress * 100)}%` }} />
                    </div>
                  ) : null}
                  {j.status === 'hata' && j.error ? <div className="text-red-600">{j.error}</div> : null}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="mt-2 flex items-center gap-2">
            <select value={count} onChange={(e) => setCount(Number(e.target.value))} aria-label="Klip sayısı" className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2 py-1.5 text-xs">
              <option value={1}>1 klip</option>
              <option value={2}>2 klip</option>
              <option value={3}>3 klip</option>
            </select>
            <button type="button" disabled={!!busy || running} onClick={() => void make()} className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
              {busy === 'make' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {running ? 'Üretiliyor…' : st.clips.length ? 'Yeni AI görüntü üret' : 'AI görüntü üret'}
            </button>
          </div>
        </>
      )}
    </section>
  )
}
