'use client'

/** Seslendirme tarzları: kart ızgarası + çekmecede düzenleme. Kaydetme VoiceTonesPanel'den gelir. */
import { useState } from 'react'
import { ChevronRight, RotateCcw } from 'lucide-react'
import { VOICE_TONES, VOICE_TONE_IDS, type VoiceToneId, type VoiceToneOverrides } from '@/lib/reels/voiceTones'
import { Button, Drawer, Field, Pill } from '../../ui'
import { SaveBar, SectionHead, type Msg } from './voiceBits'

export interface TonesCtl {
  draft: VoiceToneOverrides
  set: (id: VoiceToneId, p: Partial<{ prompt: string; script: string; voice: string; music: string }>) => void
  reset: (id: VoiceToneId) => void
  discard: () => void
  dirty: boolean
  saving: boolean
  msg: Msg
  save: () => Promise<void>
  voices: readonly string[]
  voiceName: (v: string) => string
  music: Record<string, string>
}

export function TonesV2(c: TonesCtl) {
  const [id, setId] = useState<VoiceToneId | null>(null)
  const base = id ? VOICE_TONES[id] : null
  const o = (id && c.draft[id]) || {}
  return (
    <div className="space-y-4">
      <SectionHead title="Seslendirme tarzları" text="Haberin konusuna ve hassasiyetine göre kendiliğinden seçilir; metnin yazımını, sesi ve müziği belirler." />
      <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
        {VOICE_TONE_IDS.map((x) => {
          const b = VOICE_TONES[x]
          const d = c.draft[x] ?? {}
          return (
            <button key={x} type="button" onClick={() => setId(x)} className="st-tile flex items-center gap-3 rounded-xl px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2"><span className="st-h3 truncate">{b.label}</span>{Object.keys(d).length ? <Pill tone="ok">Özel</Pill> : null}</span>
                <span className="st-meta mt-0.5 block truncate">{c.voiceName(d.voice ?? b.voice)}, {(c.music[d.music ?? b.music] ?? '').toLocaleLowerCase('tr-TR')}{(d.music ?? b.music) === 'none' ? '' : ' müzik'}</span>
              </span>
              <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
            </button>
          )
        })}
      </div>
      <SaveBar dirty={c.dirty} saving={c.saving} msg={c.msg} onSave={() => void c.save()} onReset={c.discard} />
      <Drawer open={!!id} onClose={() => setId(null)} title={base?.label ?? ''} width={500} footer={id ? <>{Object.keys(o).length ? <Button icon={RotateCcw} onClick={() => c.reset(id)}>Varsayılana dön</Button> : null}<Button variant="primary" onClick={() => setId(null)}>Tamam</Button></> : null}>
        {id && base ? (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Ses"><select className="st-input" value={o.voice ?? base.voice} onChange={(e) => c.set(id, { voice: e.target.value })}>{c.voices.map((v) => <option key={v} value={v}>{c.voiceName(v)}</option>)}</select></Field>
              <Field label="Müzik"><select className="st-input" value={o.music ?? base.music} onChange={(e) => c.set(id, { music: e.target.value })}>{Object.entries(c.music).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            </div>
            <Field label="Yazım talimatı" hint="Seslendirme metni bu kurala göre yazılır."><textarea className="st-input" rows={6} maxLength={400} value={o.script ?? base.script} onChange={(e) => c.set(id, { script: e.target.value })} /></Field>
            <Field label="Okuma talimatı" hint="Yalnız Gemini sesi açıkken kullanılır."><textarea className="st-input" rows={6} maxLength={400} value={o.prompt ?? base.prompt} onChange={(e) => c.set(id, { prompt: e.target.value })} /></Field>
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}
