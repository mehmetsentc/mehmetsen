'use client'

/**
 * Haber sunucuları: kartlar + düzenleme çekmecesi. Eski düzenleyici ReelsStudio.tsx içinde kalır; burada aynı uca
 * (/api/admin/social/reels/personas) aynı alanlarla yazılır.
 */
import { useState } from 'react'
import { Settings2, UserRound } from 'lucide-react'
import type { PersonasView } from '@/components/admin/social/ReelsStudio'
import { GENDER_TEXT, reelsCall, voiceLabel, type VoicesResponse } from '@/components/admin/social/reelsApi'
import { Button, Drawer, EmptyState, Field, Panel, Thumb, Toggle } from '../../ui'
import { Fold } from './bits'
import { ErrNote } from './voiceBits'

type Persona = PersonasView['personas'][number]
const STYLES = [['haber', 'Gündem'], ['spor', 'Spor'], ['magazin', 'Magazin'], ['analiz', 'Analiz']] as const

export function PersonasV2({ view, voices, onSaved }: { view: PersonasView; voices: VoicesResponse; onSaved: (v: PersonasView) => void }) {
  const [p, setP] = useState<Persona | null>(null)
  const [gem, setGem] = useState<{ on: boolean; usd: number } | null>(null)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const upd = (x: Partial<Persona>) => setP((c) => (c ? { ...c, ...x } : c))
  const save = async () => {
    setSaving(true)
    setErr(null)
    const r = await reelsCall<PersonasView>('POST', '/api/admin/social/reels/personas', {
      personas: p ? view.personas.map((x) => (x.id === p.id ? p : x)) : view.personas,
      geminiEnabled: gem?.on ?? view.gemini.enabled,
      geminiMonthlyUsd: gem?.usd ?? view.gemini.monthlyUsd,
    })
    setSaving(false)
    if (!r.ok) return setErr(r.error)
    onSaved(r.data)
    setP(null)
    setGem(null)
  }
  const foot = <Button variant="primary" busy={saving} onClick={() => void save()}>Kaydet</Button>
  return (
    <Panel title="Haber sunucuları" action={<Button size="sm" variant="ghost" icon={Settings2} onClick={() => (setErr(null), setGem({ on: view.gemini.enabled, usd: view.gemini.monthlyUsd }))}>Gemini sesi: {view.gemini.enabled ? 'açık' : 'kapalı'}</Button>}>
      {view.personas.length ? (
        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
          {view.personas.map((x) => (
            <button key={x.id} type="button" onClick={() => (setErr(null), setP(x))} className="st-tile flex items-center gap-3 p-3">
              <Thumb src={x.photoUrl} icon={UserRound} className="h-14 w-14 shrink-0 rounded-lg" />
              <span className="min-w-0"><span className="st-h3 block truncate">{x.name}</span><span className="st-meta block truncate">{x.title}</span><span className="st-meta block truncate">{voiceLabel(x.voice)}</span></span>
            </button>
          ))}
        </div>
      ) : <EmptyState compact icon={UserRound} title="Sunucu tanımlı değil" />}
      <Drawer open={!!p} onClose={() => setP(null)} title={p?.name || 'Sunucu'} width={500} footer={foot}>
        {p ? (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="İsim"><input className="st-input" value={p.name} onChange={(e) => upd({ name: e.target.value.slice(0, 32) })} /></Field>
              <Field label="Ekrandaki ünvan"><input className="st-input" value={p.title} onChange={(e) => upd({ title: e.target.value.slice(0, 48) })} /></Field>
            </div>
            <Field label="Ses"><select className="st-input" value={p.voice} onChange={(e) => upd({ voice: e.target.value })}>{voices.voices.some((v) => v.name === p.voice) ? null : <option value={p.voice}>{voiceLabel(p.voice)}</option>}{voices.voices.map((v) => <option key={v.name} value={v.name}>{voiceLabel(v.name)}, {GENDER_TEXT[v.gender].toLocaleLowerCase('tr-TR')}</option>)}</select></Field>
            <Field label={`Hız ${p.rate.toFixed(2).replace('.', ',')}`}><input type="range" className="st-range" min={0.8} max={1.3} step={0.01} value={p.rate} onChange={(e) => upd({ rate: Number(e.target.value) })} /></Field>
            <div><span className="st-label">Haber türleri</span><div className="flex flex-wrap gap-2">{STYLES.map(([s, l]) => <button key={s} type="button" aria-pressed={p.styles.includes(s)} className="st-chip h-9" onClick={() => upd({ styles: p.styles.includes(s) ? p.styles.filter((y) => y !== s) : [...p.styles, s] })}>{l}</button>)}</div></div>
            <Toggle checked={p.showCard} onChange={(v) => upd({ showCard: v })} label="Videoda sunucu kartı göster" />
            <Fold title="Gelişmiş">
              <Field label="Yazım tarzı"><textarea className="st-input" rows={3} value={p.writingStyle} onChange={(e) => upd({ writingStyle: e.target.value.slice(0, 400) })} /></Field>
              <Field label="Fotoğraf adresi" hint="Medya Kütüphanesi'nden kopyalayabilirsiniz."><input className="st-input" placeholder="https://" value={p.photoUrl ?? ''} onChange={(e) => upd({ photoUrl: e.target.value.trim() || null })} /></Field>
              <Toggle checked={p.useGemini} onChange={(v) => upd({ useGemini: v })} label="Gemini sesiyle okusun" />
              {p.useGemini ? <Field label="Konuşma tarzı"><textarea className="st-input" rows={3} value={p.geminiStyle} onChange={(e) => upd({ geminiStyle: e.target.value.slice(0, 400) })} /></Field> : null}
            </Fold>
            <ErrNote text={err} />
          </div>
        ) : null}
      </Drawer>
      <Drawer open={!!gem} onClose={() => setGem(null)} title="Gemini sesi" footer={foot}>
        {gem ? (
          <div className="space-y-5">
            <Toggle checked={gem.on} onChange={(v) => setGem({ ...gem, on: v })} label={<>Gemini sunucu sesi<span className="st-meta block">Ücretlidir; konuşma tarzı yazıyla verilir.</span></>} />
            <Field label="Aylık bütçe (dolar)" hint={`Bu ay ${view.gemini.usedUsd.toFixed(2).replace('.', ',')} dolar kullanıldı. Dolunca standart sese geçilir.`}><input type="number" min={0} max={200} className="st-input" value={gem.usd} onChange={(e) => setGem({ ...gem, usd: Number(e.target.value) })} /></Field>
            <ErrNote text={err} />
          </div>
        ) : null}
      </Drawer>
    </Panel>
  )
}
