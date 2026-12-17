'use client'

/** Sağ panel (Günün bülteni): başlık, geçiş, ses; kalanı kapalı gruplarda. */
import { useState } from 'react'
import { SPORT_DIGEST_TITLES } from '@/lib/reels/digestTitles'
import { Field, Segmented } from '../../ui'
import { Group, LabelSelect, PlaySound } from './parts'
import type { ReelsCtl, Signature } from './types'

export function SettingsDigest({ c }: { c: ReelsCtl }) {
  const known = c.text.digestTitles.includes(c.dTitle)
  const [own, setOwn] = useState(!known)
  const sig = c.dSig
  const music = (c.pv?.options.music ?? Object.keys(c.text.music)).filter((m) => m !== 'auto')
  return (
    <div>
      <Group title="Başlık">
        <select
          aria-label="Bülten başlığı"
          value={own || !known ? '__custom' : c.dTitle}
          onChange={(e) => {
            const v = e.target.value
            setOwn(v === '__custom')
            c.setDTitle(v === '__custom' ? '' : v)
          }}
          className="st-input"
        >
          <optgroup label="Genel">{c.text.digestTitles.filter((t) => !SPORT_DIGEST_TITLES.includes(t as never)).map((t) => <option key={t} value={t}>{t}</option>)}</optgroup>
          <optgroup label="Futbol ve spor">{SPORT_DIGEST_TITLES.map((t) => <option key={t} value={t}>{t}</option>)}</optgroup>
          <option value="__custom">Kendi başlığım</option>
        </select>
        {own || !known ? <input aria-label="Kendi başlığınız" value={c.dTitle} maxLength={40} onChange={(e) => c.setDTitle(e.target.value)} placeholder="Başlığı yazın" className="st-input mt-2" /> : null}
      </Group>
      <Group title="Haberler arası geçiş">
        <select aria-label="Haberler arası geçiş" value={c.dTransition} onChange={(e) => c.setDTransition(e.target.value)} className="st-input">
          {(c.pv?.options.transitions ?? ['fade', 'slide', 'number']).map((k) => <option key={k} value={k}>{c.text.transition[k] ?? k}</option>)}
        </select>
      </Group>
      <Group title="Seslendirme">
        <Segmented label="Seslendirme" options={[{ id: 'single', label: 'Tek sunucu' }, { id: 'perStyle', label: 'Türüne göre' }]} value={c.dPersonaMode} onChange={c.setDPersonaMode} className="w-full [&>button]:flex-1 [&>button]:justify-center" />
        {c.dPersonaMode === 'single' ? (
          <Field label="Sunucu" className="mt-3">
            <select value={c.personaId} onChange={(e) => c.pickPersona(e.target.value)} className="st-input">
              <option value="">Gündem sunucusu</option>
              {c.pv?.personas.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.title}</option>)}
            </select>
          </Field>
        ) : null}
        <p className="st-meta mt-2">AI editör her haber için tek cümle yazar.</p>
      </Group>
      <Group title="Müzik" action={<PlaySound src={c.dMusic === 'none' ? null : `/api/reels/music/${c.dMusic}`} />}>
        <LabelSelect label="Müzik" items={music} labels={c.text.music} value={c.dMusic} onChange={c.setDMusic} />
      </Group>
      <Group acc title="Açılış ve kapanış" value={c.text.outro[c.dOutro]?.[0] ?? c.dOutro}>
        <p className="st-meta">Bülten haberlerin sıralandığı liste kartıyla açılır.</p>
        <Field label="Kapanış"><LabelSelect label="Kapanış" items={c.pv?.options.outros ?? ['mini', 'logo', 'follow', 'short']} labels={c.text.outro} value={c.dOutro} onChange={c.setDOutro} /></Field>
      </Group>
      <Group acc title="İmza" value={sig.mode === 'nahaber' ? 'NaHaber' : sig.mode === 'none' ? 'İmzasız' : sig.name || 'Özel'}>
        <Segmented<Signature['mode']> label="İmza" options={[{ id: 'nahaber', label: 'NaHaber' }, { id: 'none', label: 'İmzasız' }, { id: 'custom', label: 'Özel' }]} value={sig.mode} onChange={(mode) => c.setDSig({ ...sig, mode })} className="w-full [&>button]:flex-1 [&>button]:justify-center" />
        {sig.mode === 'custom' ? (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Ad"><input value={sig.name} maxLength={40} onChange={(e) => c.setDSig({ ...sig, name: e.target.value })} className="st-input" /></Field>
            <Field label="Hesap adı"><input value={sig.handle} maxLength={31} onChange={(e) => c.setDSig({ ...sig, handle: e.target.value })} placeholder="@kullanici" className="st-input" /></Field>
          </div>
        ) : null}
      </Group>
      {c.digest ? (
        <Group acc open title="Okunan cümleler" value={`${c.digest.lines.length} cümle`}>
          <ol className="list-decimal space-y-1.5 pl-5 text-[14px]">{c.digest.lines.map((l, i) => <li key={i}>{l}</li>)}</ol>
        </Group>
      ) : null}
    </div>
  )
}
