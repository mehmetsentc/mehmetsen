'use client'

/**
 * HABER VİDEOSU KIRPMA (10 Ara 2026): «Haberi Düzenle»de videonun başını / sonunu kısaltma.
 * Seçilen aralık haberle birlikte kaydedilir; video oluşturulurken yalnız bu bölüm kullanılır.
 * Haber sayfasındaki asıl video değişmez.
 * KIRPMA (14 Ara 2026): kenarlardan yüzde pay kesilir (kaynak logosu, siyah bant); önizleme videonun
 * üzerinde anında görünür.
 */
import { useEffect, useState, type RefObject } from 'react'
import { RotateCcw, Scissors } from 'lucide-react'
import { CROP_MAX_PCT, TRIM_MIN_MS, formatClock, parseClock, sanitizeVideoCrop, sanitizeVideoTrim, type VideoCrop, type VideoTrim } from '@/lib/media/videoTrim'

const NO_CROP: VideoCrop = { left: 0, right: 0, top: 0, bottom: 0 }
const CROP_SIDES: Array<[keyof VideoCrop, string]> = [['left', 'Sol'], ['right', 'Sağ'], ['top', 'Üst'], ['bottom', 'Alt']]

export function VideoTrimPanel({
  videoRef,
  value,
  onChange,
}: {
  videoRef: RefObject<HTMLVideoElement | null>
  value: VideoTrim | null
  onChange: (t: VideoTrim | null) => void
}) {
  const [duration, setDuration] = useState<number | null>(null)
  const [startText, setStartText] = useState('')
  const [endText, setEndText] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setStartText(value ? formatClock(value.startMs) : '')
    setEndText(value?.endMs != null ? formatClock(value.endMs) : '')
  }, [value])

  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    const read = () => setDuration(Number.isFinite(v.duration) && v.duration > 0 ? Math.round(v.duration * 1000) : null)
    read()
    v.addEventListener('loadedmetadata', read)
    return () => v.removeEventListener('loadedmetadata', read)
  }, [videoRef])

  const commit = (startMs: number, endMs: number | null) => {
    const end = endMs != null && duration != null && endMs >= duration - 100 ? null : endMs
    if (end != null && end - startMs < TRIM_MIN_MS) {
      setError(`Kalan bölüm en az ${TRIM_MIN_MS / 1000} saniye olmalı`)
      return
    }
    if (duration != null && startMs >= duration - TRIM_MIN_MS) {
      setError('Başlangıç videonun sonuna çok yakın')
      return
    }
    setError(null)
    onChange(sanitizeVideoTrim({ startMs, endMs: end, crop: value?.crop }))
  }

  // kırpma: zaman aralığı korunur; önizleme videonun üzerinde (clip-path)
  const crop = value?.crop ?? NO_CROP
  const setCrop = (side: keyof VideoCrop, raw: string) => {
    const next = sanitizeVideoCrop({ ...crop, [side]: raw })
    onChange(sanitizeVideoTrim({ startMs: value?.startMs ?? 0, endMs: value?.endMs ?? null, crop: next ?? undefined }))
  }
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    const c = value?.crop
    v.style.clipPath = c ? `inset(${c.top}% ${c.right}% ${c.bottom}% ${c.left}%)` : ''
    return () => {
      v.style.clipPath = ''
    }
  }, [videoRef, value?.crop])

  const now = () => Math.round((videoRef.current?.currentTime ?? 0) * 1000)
  const curStart = value?.startMs ?? 0
  const curEnd = value?.endMs ?? null

  const applyText = () => {
    const s = startText.trim() ? parseClock(startText) : 0
    const e = endText.trim() ? parseClock(endText) : null
    if (s == null || (endText.trim() && e == null)) {
      setError('Zamanı dakika:saniye olarak yazın (ör. 0:12.5)')
      return
    }
    commit(s, e)
  }

  const kept = (curEnd ?? duration ?? 0) - curStart
  const box =
    'w-20 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 py-1 text-xs tabular-nums text-[rgb(var(--color-text))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-brand))]'
  const btn =
    'rounded-lg border border-[rgb(var(--color-border))] px-2 py-1 text-[11px] font-semibold text-[rgb(var(--color-text))] hover:border-blue-400 hover:text-blue-500 transition-colors'

  return (
    <div className="mb-3 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3" data-testid="video-trim">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[rgb(var(--color-text))]">
        <Scissors className="h-3.5 w-3.5 text-[rgb(var(--color-muted))]" />
        Videoyu kısalt ve kırp
        <span className="font-normal text-[rgb(var(--color-muted))]">· video oluşturulurken yalnız bu bölüm kullanılır</span>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-[11px] text-[rgb(var(--color-muted))]">
          Başlangıç
          <input className={box} value={startText} placeholder="0:00.0" onChange={(e) => setStartText(e.target.value)} onBlur={applyText} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyText() } }} />
        </label>
        <button type="button" className={btn} onClick={() => commit(now(), curEnd)}>
          Buradan başlat
        </button>
        <label className="ml-1 flex items-center gap-1.5 text-[11px] text-[rgb(var(--color-muted))]">
          Bitiş
          <input className={box} value={endText} placeholder={duration ? formatClock(duration) : 'sonu'} onChange={(e) => setEndText(e.target.value)} onBlur={applyText} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyText() } }} />
        </label>
        <button type="button" className={btn} onClick={() => commit(curStart, now())}>
          Burada bitir
        </button>
        {value && (
          <button type="button" className={`${btn} inline-flex items-center gap-1`} onClick={() => { setError(null); onChange(null) }}>
            <RotateCcw className="h-3 w-3" /> Sıfırla
          </button>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2" data-testid="video-crop">
        <span className="text-[11px] text-[rgb(var(--color-muted))]">Kenardan kırp (%)</span>
        {CROP_SIDES.map(([side, label]) => (
          <label key={side} className="flex items-center gap-1 text-[11px] text-[rgb(var(--color-muted))]">
            {label}
            <input
              type="number"
              min={0}
              max={CROP_MAX_PCT}
              step={1}
              className={`${box} w-14`}
              value={crop[side] || ''}
              placeholder="0"
              onChange={(e) => setCrop(side, e.target.value)}
            />
          </label>
        ))}
      </div>
      <p className="mt-1.5 text-[10px] text-[rgb(var(--color-muted))]">
        {value
          ? `Kullanılacak bölüm: ${formatClock(curStart)} – ${curEnd != null ? formatClock(curEnd) : 'sonu'}${kept > 0 ? ` (${(kept / 1000).toFixed(1)} sn)` : ''}${value.crop ? ' · kenarlar kırpıldı' : ''}. Değişiklik «Kaydet» ile saklanır.`
          : 'Videoyu oynatıp istediğiniz anda «Buradan başlat» / «Burada bitir»e basın ya da zamanı yazın. Kaynak logosunu çıkarmak için kenardan kırpın.'}
      </p>
      {error && <p className="mt-1 text-[11px] font-semibold text-red-500">{error}</p>}
    </div>
  )
}
