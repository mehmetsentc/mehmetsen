'use client'

/** Ses örneği dinleme: aynı anda tek ses; aynı örnek ikinci kez dinlenirse sağlayıcıya gidilmez, kota harcanmaz. */
import { useEffect, useRef, useState } from 'react'
import type { VoiceTuning } from '@/lib/reels/voiceTuning'
import { reelsCall } from './reelsApi'

export type SampleRequest = { voice: string; categoryId?: string; tuning?: VoiceTuning | null; rate?: number; text?: string }

export function useVoicePlayer({ onError, onSpent }: { onError: (text: string | null) => void; onSpent: (voice: string) => void }) {
  const [playing, setPlaying] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const audio = useRef<HTMLAudioElement | null>(null)
  // hızlı ikinci tıklamada geç gelen ilk yanıt çalmasın
  const seq = useRef(0)
  const samples = useRef(new Map<string, string>())
  const halt = () => {
    seq.current++
    audio.current?.pause()
    audio.current = null
  }
  const stop = () => {
    halt()
    setPlaying(null)
    setLoaded(false)
  }
  useEffect(() => halt, [])

  const listen = async (id: string, sample: SampleRequest) => {
    if (playing === id) return stop()
    stop()
    setPlaying(id)
    onError(null)
    const my = seq.current
    const { tuning, ...rest } = sample
    const request = { ...rest, ...(tuning ? { tuning } : {}) }
    const key = JSON.stringify(request)
    let data = samples.current.get(key)
    if (!data) {
      const r = await reelsCall<{ audio: string }>('POST', '/api/admin/social/reels/preview', request)
      onSpent(sample.voice)
      if (!r.ok) {
        if (my !== seq.current) return
        stop()
        return onError(r.error)
      }
      data = r.data.audio
      if (samples.current.size >= 20) samples.current.delete(samples.current.keys().next().value!)
      samples.current.set(key, data)
    }
    if (my !== seq.current) return
    // CSP media-src blob: kabul eder (data: değil) → WAV'ı Blob URL'e çevir
    const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0))
    const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }))
    const a = new Audio(url)
    const done = (error?: string) => {
      URL.revokeObjectURL(url)
      if (audio.current !== a) return
      stop()
      if (error) onError(error)
    }
    a.onended = () => done()
    a.onerror = () => done('Ses çalınamadı')
    audio.current = a
    setLoaded(true)
    void a.play().catch(() => done())
  }
  return { playing, loaded, listen }
}
