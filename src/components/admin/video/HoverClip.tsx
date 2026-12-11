'use client'

/**
 * ÜZERİNE GELİNCE OYNAYAN ÖNİZLEME (CapCut şablon galerisi gibi): durgun kare gösterilir, fare
 * üzerine gelince ya da odaklanınca şablonun gerçek render çıktısından 6 sn'lik sessiz klip oynar.
 * Klip yalnız ilk üzerine gelişte indirilir (preload yok); dokunmatik ekranda durgun kare kalır.
 */
import { useRef, useState } from 'react'
import { cn } from '@/lib/utils'

export function HoverClip({ poster, clip, alt, className, imgClassName, autoPlay = false }: { poster: string; clip: string | null; alt: string; className?: string; imgClassName?: string; autoPlay?: boolean }) {
  const vid = useRef<HTMLVideoElement>(null)
  const [on, setOn] = useState(autoPlay)
  const [ready, setReady] = useState(false)
  const [bad, setBad] = useState(false)
  const start = () => {
    if (!clip || bad) return
    setOn(true)
    void vid.current?.play().catch(() => undefined)
  }
  const stop = () => {
    if (autoPlay) return
    setOn(false)
    setReady(false)
    if (vid.current) {
      vid.current.pause()
      vid.current.currentTime = 0
    }
  }
  return (
    <span className={cn('relative block overflow-hidden', className)} onMouseEnter={start} onMouseLeave={stop} onFocus={start} onBlur={stop}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={poster} alt={alt} loading="lazy" className={cn('absolute inset-0 h-full w-full object-cover transition-opacity', ready && 'opacity-0', imgClassName)} />
      {clip && !bad ? (
        <video
          ref={vid}
          src={on ? clip : undefined}
          muted
          loop
          playsInline
          autoPlay={on}
          preload="none"
          aria-hidden="true"
          onPlaying={() => setReady(true)}
          onError={() => setBad(true)}
          className={cn('absolute inset-0 h-full w-full object-cover', !ready && 'opacity-0')}
        />
      ) : null}
    </span>
  )
}
