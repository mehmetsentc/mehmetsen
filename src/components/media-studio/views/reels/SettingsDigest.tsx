'use client'

/** Sağ panel (Günün bülteni): başlık, geçiş, ses; kalanı kapalı gruplarda. */
import { useState } from 'react'
import { SPORT_DIGEST_TITLES } from '@/lib/reels/digestTitles'
import { isTrackId } from '@/lib/reels/musicModel'
import { DIGEST_COVERS } from '@/lib/reels/reelCoverModel'
import { Field, Segmented } from '../../ui'
import { MusicSelect, useMusicTracks } from '../ai/MusicSelect'
import { Group, LabelSelect, PlaySound } from './parts'
import type { ReelsCtl, Signature } from './types'

export function SettingsDigest({ c }: { c: ReelsCtl }) {
  const known = c.text.digestTitles.includes(c.dTitle)
  const [own, setOwn] = useState(!known)
  const sig = c.dSig
  const tracks = useMusicTracks()
  const music = (c.pv?.options.music ?? Object.keys(c.text.music)).filter((m) => m !== 'auto')
  return (
    <div>
      <Group title="Anlatım türü">
        <Segmented label="Anlatım türü" options={[{ id: 'ayri', label: 'Ayrı haberler' }, { id: 'gelisme', label: 'Gelişme sırasıyla' }]} value={c.dev.on ? 'gelisme' : 'ayri'} onChange={(v) => c.dev.set(v === 'gelisme')} className="w-full [&>button]:flex-1 [&>button]:justify-center" />
        {c.dev.on ? <p className="st-meta mt-2">Aynı olayın haberleri tek anlatımda, her gelişme kendi saatiyle okunur. En çok {c.dev.max} haber.</p> : null}
      </Group>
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
        {c.dev.on ? null : <Segmented label="Seslendirme" options={[{ id: 'single', label: 'Tek sunucu' }, { id: 'perStyle', label: 'Türüne göre' }]} value={c.dPersonaMode} onChange={c.setDPersonaMode} className="w-full [&>button]:flex-1 [&>button]:justify-center" />}
        {c.dev.on || c.dPersonaMode === 'single' ? (
          <Field label="Sunucu" className="mt-3">
            <select value={c.personaId} onChange={(e) => c.pickPersona(e.target.value)} className="st-input">
              <option value="">Gündem sunucusu</option>
              {c.pv?.personas.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.title}</option>)}
            </select>
          </Field>
        ) : null}
        <p className="st-meta mt-2">{c.dev.on ? 'Bütün gelişmeler tek sesle okunur; gelişme başına yaklaşık 15-25 saniye.' : 'AI editör her haberi sırayla, ayrıntılarıyla özetler. Süre sınırı yoktur; haber başına yaklaşık 30-40 saniye.'} 90 saniyeyi aşan video Facebook Reels'e gönderilemez.</p>
      </Group>
      <Group title="Müzik" action={<PlaySound src={c.dMusic === 'none' || isTrackId(c.dMusic) ? null : `/api/reels/music/${c.dMusic}`} />}>
        <MusicSelect label="Müzik" tracks={tracks} builtin={music.map((m) => [m, c.text.music[m]?.[0] ?? m])} value={c.dMusic} onChange={c.setDMusic} />
      </Group>
      <Group acc title="Açılış ve kapanış" value={c.text.outro[c.dOutro]?.[0] ?? c.dOutro}>
        <p className="st-meta">Bülten haberlerin sıralandığı liste kartıyla açılır.</p>
        <Field label="Kapanış"><LabelSelect label="Kapanış" items={c.pv?.options.outros ?? ['mini', 'logo', 'follow', 'short']} labels={c.text.outro} value={c.dOutro} onChange={c.setDOutro} /></Field>
      </Group>
      <Group acc title="Instagram kapağı" value={sig.mode === 'nahaber' ? DIGEST_COVERS.find(([k]) => k === c.dCover)?.[1] : 'Kapak yok'}>
        <select aria-label="Instagram kapağı" value={c.dCover} disabled={sig.mode !== 'nahaber'} onChange={(e) => c.setDCover(e.target.value)} className="st-input">
          {DIGEST_COVERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <p className="st-meta">{sig.mode === 'nahaber' ? 'Bülten başlığı ve fotoğraflı ilk haberin görseliyle çizilir.' : 'Özel imzalı videoda kapak üretilmez.'}</p>
      </Group>
      <Group acc title="İmza" value={sig.mode === 'custom' ? sig.name || 'Özel imza' : 'Filigransız'}>
        <Segmented<Signature['mode']> label="İmza" options={[{ id: 'nahaber', label: 'Filigransız' }, { id: 'custom', label: 'Özel imza' }]} value={sig.mode} onChange={(mode) => c.setDSig({ ...sig, mode })} className="w-full [&>button]:flex-1 [&>button]:justify-center" />
        {sig.mode === 'custom' ? (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Ad"><input value={sig.name} maxLength={40} onChange={(e) => c.setDSig({ ...sig, name: e.target.value })} className="st-input" /></Field>
            <Field label="Hesap adı"><input value={sig.handle} maxLength={31} onChange={(e) => c.setDSig({ ...sig, handle: e.target.value })} placeholder="@kullanici" className="st-input" /></Field>
          </div>
        ) : null}
      </Group>
      {c.digest ? (
        <Group acc open title="Okunan metin" value={`${c.digest.lines.length} haber`}>
          <ol className="list-decimal space-y-1.5 pl-5 text-[14px]">{c.digest.lines.map((l, i) => <li key={i}>{l}</li>)}</ol>
        </Group>
      ) : null}
    </div>
  )
}
