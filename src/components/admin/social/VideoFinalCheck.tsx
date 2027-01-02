'use client'

/** Telefonda video hazırlığı: seçilen şablonun haberle önizlemesi ve üretilen dosyanın son kontrolü. */
import { useEffect, useRef, useState } from 'react'
import { Smartphone } from 'lucide-react'
import { cn } from '@/lib/utils'
import { readMp4Facts, type Mp4Facts } from '@/lib/media/mp4Facts'
import { videoLengthProblem } from '@/lib/reels/originalOverlayRules'
import { safeZoneOf } from '@/lib/reels/safeZone'
import { newsFrame } from './newsReelFrame'

/** Uygulama düğmelerinin örttüğü bölgeler; ölçüler çizim motorunun kullandığı değerlerdir (reels/safeZone). */
export function SafeZones({ format }: { format: 'reel' | 'video_story' }) {
  const z = safeZoneOf(format)
  const pct = (v: number, of: number) => `${(v / of) * 100}%`
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <div className="absolute inset-x-0 top-0 border-b border-dashed border-white/80 bg-black/35" style={{ height: pct(z.top, 1920) }} />
      <div className="absolute inset-x-0 bottom-0 border-t border-dashed border-white/80 bg-black/35" style={{ height: pct(1920 - z.bottom, 1920) }} />
      <div className="absolute right-0 border-l border-dashed border-white/80" style={{ width: pct(z.right, 1080), top: pct(z.top, 1920), bottom: pct(1920 - z.bottom, 1920) }} />
    </div>
  )
}
export function SafeToggle({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={() => set(!on)} className={cn('flex min-h-11 items-center gap-2 rounded-xl border px-3 text-[14px] font-medium', on ? 'border-[rgb(var(--color-brand))]' : 'border-[rgb(var(--color-border))]')}>
      <Smartphone className="h-5 w-5" aria-hidden="true" /> Güvenli alan
    </button>
  )
}

/** Üretimden önce: şablon bu haberin görseli ve başlığıyla. Tasarımı olmayan şablonda önizleme yoktur, öyle yazar. */
export function TemplateFrame({ newsId, style }: { newsId: string; style: string }) {
  const design = style.startsWith('d_')
  const [img, setImg] = useState<string | null | undefined>(design ? undefined : null)
  const [safe, setSafe] = useState(true)
  useEffect(() => {
    if (!design) return setImg(null)
    let alive = true
    setImg(undefined)
    void newsFrame(newsId, style).then((v) => alive && setImg(v))
    return () => void (alive = false)
  }, [design, newsId, style])
  if (img === null) return <p className="rounded-xl bg-[rgb(var(--color-surface))] p-3 text-[14px]">Bu şablonun hazır karesi yok; görünüm haberin kategorisinden gelir. Videoyu üretince burada izlersin.</p>
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative aspect-[9/16] h-[44dvh] overflow-hidden rounded-xl bg-[rgb(var(--color-surface))]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {img ? <img src={img} alt="Seçilen şablon, bu haberin başlığı ve görseliyle" className="h-full w-full object-cover" /> : <span role="status" className="flex h-full items-center justify-center text-[14px]">Önizleme çiziliyor</span>}
        {img && safe ? <SafeZones format="video_story" /> : null}
      </div>
      <SafeToggle on={safe} set={setSafe} />
    </div>
  )
}

const PLATFORMS: Record<'reel' | 'video_story', Array<[string, string]>> = {
  reel: [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube']],
  video_story: [['instagram', 'Instagram'], ['facebook', 'Facebook']],
}
const OK = 'text-emerald-700 dark:text-[#39B98A]'
const WARN = 'text-amber-800 dark:text-[#EDB64F]'

/** Bütün değerler üretilen dosyanın kendisinden okunur; okunamayan değer «okunamadı» diye yazar. */
export function VideoFinalCheck({ url, poster, format, notes, ok, setOk }: { url: string; poster: string | null; format: 'reel' | 'video_story'; notes: string[]; ok: boolean; setOk: (v: boolean) => void }) {
  const box = useRef<HTMLElement>(null)
  const [meta, setMeta] = useState<{ w: number; h: number; sec: number } | null>(null)
  const [facts, setFacts] = useState<Mp4Facts | null | undefined>()
  const [failed, setFailed] = useState(false)
  const [safe, setSafe] = useState(false)
  useEffect(() => {
    const stop = new AbortController()
    setMeta(null)
    setFacts(undefined)
    setFailed(false)
    void readMp4Facts(url, stop.signal).then((f) => !stop.signal.aborted && setFacts(f))
    return () => stop.abort()
  }, [url])
  const tall = meta ? Math.abs(meta.w / meta.h - 9 / 16) <= 0.02 : true
  return (
    <section ref={box} aria-label="Son kontrol" className="scroll-mt-4 space-y-3">
      <p className="!text-[17px] font-semibold text-[rgb(var(--color-text))]">Son kontrol</p>
      <div className="relative mx-auto w-fit overflow-hidden rounded-xl bg-black">
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        <video key={url} src={url} poster={poster ?? undefined} controls playsInline preload="metadata" onError={() => setFailed(true)} onLoadedMetadata={(e) => {
            setMeta({ w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight, sec: Math.round(e.currentTarget.duration) })
            box.current?.scrollIntoView({ block: 'start' })
          }} className="max-h-[56dvh] bg-black" />
        {safe ? <SafeZones format={format} /> : null}
      </div>
      <SafeToggle on={safe} set={setSafe} />
      {failed ? <p role="alert" className="text-[14px] text-red-700 dark:text-red-300">Üretilen video açılamadı. Düzenlemeye dönüp yeniden üret.</p> : null}
      <ul className="space-y-1.5 rounded-xl border border-[rgb(var(--color-border))] p-3 text-[14px]">
        <li className={meta ? OK : undefined}>{meta ? `Çıktı: ${meta.w} × ${meta.h}, ${meta.sec} saniye` : 'Dosya bilgisi okunuyor'}</li>
        <li>{facts === undefined ? 'Görüntü ve ses biçimi okunuyor' : facts ? `Görüntü ${facts.video ?? 'biçimi tanınmadı'}, ${facts.audio ? `ses ${facts.audio}` : 'ses kanalı yok'}${facts.bytes ? `, ${(facts.bytes / 1_048_576).toFixed(1).replace('.', ',')} MB` : ''}` : 'Görüntü ve ses biçimi okunamadı; videoyu oynatarak kontrol et.'}</li>
        {tall ? null : <li className={WARN}>Oran 9:16 değil; uygulamada kenar boşluğu kalabilir.</li>}
        {meta ? PLATFORMS[format].map(([id, name]) => { const bad = videoLengthProblem(id, format, meta.sec); return <li key={id} className={bad ? WARN : OK}>{bad ?? `${name}: süre uygun`}</li> }) : null}
        {notes.map((n) => <li key={n}>{n}</li>)}
      </ul>
      <label className="flex min-h-12 items-start gap-3 rounded-xl border border-[rgb(var(--color-border))] p-3 text-[14px]">
        <input type="checkbox" checked={ok} disabled={!meta || failed} onChange={(e) => setOk(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[rgb(var(--color-brand))]" />
        <span>Videoyu izledim; yazı, yüz, ses ve görüntü hakkı uygun.</span>
      </label>
    </section>
  )
}
