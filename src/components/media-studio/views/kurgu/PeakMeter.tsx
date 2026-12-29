'use client'

/** TEPE KONTROLÜ — ses dosyasını tarayıcıda çözüp seçilen düzeydeki tepe değerini ölçer. Sunucuya istek ya da ücret yoktur. */
import { useEffect, useState } from 'react'
import { Button } from '../../ui'
import { Fact } from '../../ui/Columns'
import { peakDb } from './trackSound'

/** Çözülen ses bellekte açılır; daha uzunu tarayıcıyı zorlar. */
const MAX_MS = 10 * 60_000

export function PeakMeter({ url, volume, durationMs }: { url: string | null; volume: number; durationMs: number | null }) {
  const [state, setState] = useState<{ busy?: boolean; raw?: number; error?: string }>({})
  useEffect(() => setState({}), [url])
  const measure = async () => {
    if (!url) return
    setState({ busy: true })
    const ctx = new AudioContext()
    try {
      const r = await fetch(url)
      if (!r.ok) throw new Error()
      const buf = await ctx.decodeAudioData(await r.arrayBuffer())
      setState({ raw: peakDb(Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i)), 1) })
    } catch {
      setState({ error: 'ses dosyası okunamadı, ölçülmedi' })
    } finally {
      void ctx.close()
    }
  }
  const long = (durationMs ?? 0) > MAX_MS
  const db = state.raw === undefined ? null : state.raw + 20 * Math.log10(volume)
  const text = state.error ?? (db === null ? (long ? '10 dakikadan uzun ses burada ölçülmez' : 'ölçülmedi') : db === -Infinity ? 'sessiz' : `${db.toFixed(1).replace('.', ',')} dB${db > -1 ? '; çok yüksek, düzeyi kısın' : ''}`)
  return (
    <div className="space-y-2">
      <Fact label="Tepe kontrolü" tone={state.error || (db !== null && db > -1) ? 'warn' : undefined}>{text}</Fact>
      <Button size="sm" busy={state.busy} disabled={!url || long} onClick={() => void measure()}>Ölç</Button>
    </div>
  )
}
