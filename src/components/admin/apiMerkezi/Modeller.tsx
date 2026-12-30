'use client'

import { useMemo, useState } from 'react'
import { AdminSubTabs } from '@/components/admin/ui/AdminTabs'
import { SECTIONS } from '@/lib/apiCenter/providerCatalog'
import { FREE_STATUS, METRICS, MODEL_COMMERCIAL, type Operation } from '@/lib/apiCenter/types'
import { api, L, num, unitLabel, useApi } from './client'
import type { Model, NameRef, Voice } from './types'
import { Badge, Btn, Card, Check, F, FIELD, Load, Modal, Sel, Table, useAction } from './ui'

type Data = { models: Model[]; voices: Voice[]; providers: NameRef[] }
const opts = (l: readonly string[]) => l.map((x) => [x, l === METRICS ? unitLabel(x) : L(x)] as const)

export function Modeller() {
  const q = useApi<Data>('models')
  const [tab, setTab] = useState<'model' | 'ses'>('model')
  const [f, setF] = useState({ provider: '', section: '', text: '' })
  const [edit, setEdit] = useState<{ kind: 'model'; m: Model | null } | { kind: 'voice'; v: Voice | null } | null>(null)
  const { busy, act } = useAction()
  const name = (id: string) => q.data?.providers.find((p) => p.id === id)?.name ?? id
  const match = (pid: string, s: string) => (!f.provider || pid === f.provider) && (!f.text || s.toLocaleLowerCase('tr').includes(f.text.toLocaleLowerCase('tr')))
  const models = useMemo(() => (q.data?.models ?? []).filter((m) => (!f.section || SECTIONS.find((g) => g.id === f.section)!.operations.includes(m.operation as Operation)) && match(m.providerId, `${m.name} ${m.modelId}`)), [q.data, f]) // eslint-disable-line react-hooks/exhaustive-deps
  const voices = useMemo(() => (q.data?.voices ?? []).filter((v) => match(v.providerId, `${v.name} ${v.voiceId}`)), [q.data, f]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Load q={q}>{() => (
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <AdminSubTabs value={tab} onChange={setTab} items={[{ id: 'model', label: 'Modeller', count: models.length }, { id: 'ses', label: 'Ses kütüphanesi', count: voices.length }]} />
          <div className="flex flex-wrap items-end gap-2">{tab === 'model' ? <div className="w-44"><Sel label="Kategori" value={f.section} onChange={(section) => setF({ ...f, section })} options={[['', 'Bütün kategoriler'], ...SECTIONS.filter((g) => g.operations.length).map((g) => [g.id, g.name] as const)]} /></div> : null}<div className="w-44"><Sel label="Sağlayıcı" value={f.provider} onChange={(provider) => setF({ ...f, provider })} options={[['', 'Tüm sağlayıcılar'], ...q.data!.providers.map((p) => [p.id, p.name] as const)]} /></div><input aria-label="Ara" placeholder="Ara" className={`${FIELD} !w-36`} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} /><Btn kind="primary" disabled={!q.data!.providers.length} onClick={() => setEdit(tab === 'model' ? { kind: 'model', m: null } : { kind: 'voice', v: null })}>Elle ekle</Btn></div>
        </div>
        <p className="text-xs text-[rgb(var(--color-muted))]">Sağlayıcının resmî listesini almak için sağlayıcı ayrıntısında «Testler» sekmesini kullanın. Seçtiğiniz ses izniniz olmadan değişmez.</p>
        {tab === 'model' ? (
          <Card><Table head={['Model', 'Sağlayıcı', 'Dil', 'Birim', 'Ücret', 'Ticari', 'Kaynak', 'Durum', '']} empty="Model yok.">
            {SECTIONS.map((g) => [g, models.filter((m) => g.operations.includes(m.operation as Operation))] as const).filter(([, l]) => l.length).flatMap(([g, l]) => [
              <tr key={g.id} data-section={g.id}><th colSpan={9} scope="rowgroup" className="bg-[rgb(var(--color-bg))] px-2 py-2 text-left text-sm font-semibold">{g.name} ({l.length})</th></tr>,
              ...l.map((m) => <tr key={m.id}><td><span className="font-medium">{m.name}</span><br /><span className="break-all text-xs text-[rgb(var(--color-muted))]">{m.modelId}</span></td><td>{name(m.providerId)}</td><td>{m.languages.join(', ') || 'Bilinmiyor'}</td><td>{unitLabel(m.billingUnit)}{m.unitsPerChar == null ? '' : ` (${num(m.unitsPerChar, 4)}/kar.)`}</td><td><Badge s={m.freeStatus} /></td><td><Badge s={m.commercialUse} /></td><td className="text-xs">{m.source === 'CATALOG' ? 'Katalog' : L(m.source)}</td><td><Badge s={m.status} /></td><td><Btn onClick={() => setEdit({ kind: 'model', m })}>Düzenle</Btn></td></tr>),
            ])}
          </Table></Card>
        ) : (
          <Card><Table head={['Ses', 'Sağlayıcı', 'Dil', 'Cinsiyet', 'Haber için', 'Durum', '']} empty="Ses yok. Sağlayıcı ayrıntısından «Sesleri getir» ile alabilirsiniz.">
            {voices.slice(0, 300).map((v) => <tr key={v.id}><td><span className="font-medium">{v.name}</span><br /><span className="break-all text-xs text-[rgb(var(--color-muted))]">{v.voiceId}</span></td><td>{name(v.providerId)}</td><td>{v.languages.join(', ') || 'Bilinmiyor'}</td><td>{L(v.gender)}</td><td>{v.newsSuitable === null ? 'Değerlendirilmedi' : v.newsSuitable ? 'Uygun' : 'Uygun değil'}</td><td><Badge s={v.enabled ? 'ACTIVE' : 'INACTIVE'} /></td><td><div className="flex gap-2"><Btn onClick={() => setEdit({ kind: 'voice', v })}>Düzenle</Btn><Btn busy={busy} onClick={() => void act(() => api('PATCH', `voices/${v.id}`, { enabled: !v.enabled })).then(() => q.reload())}>{v.enabled ? 'Kapat' : 'Aç'}</Btn></div></td></tr>)}
          </Table>{voices.length > 300 ? <p className="mt-2 text-xs">İlk 300 ses gösteriliyor; arama ile daraltın.</p> : null}</Card>
        )}
        {edit?.kind === 'model' ? <ModelForm m={edit.m} providers={q.data!.providers} onClose={() => setEdit(null)} done={q.reload} /> : null}
        {edit?.kind === 'voice' ? <SesForm v={edit.v} providers={q.data!.providers} onClose={() => setEdit(null)} done={q.reload} /> : null}
      </div>
    )}</Load>
  )
}

const langs = (s: string) => s.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)
const orNull = (s: string) => (s === '' ? null : Number(s))
function ModelForm({ m, providers, onClose, done }: { m: Model | null; providers: NameRef[]; onClose: () => void; done: () => Promise<void> }) {
  const [v, setV] = useState({ providerId: m?.providerId ?? providers[0].id, modelId: m?.modelId ?? '', name: m?.name ?? '', languages: m?.languages.join(', ') ?? 'tr', billingUnit: m?.billingUnit ?? 'CHARACTER', unitsPerChar: m?.unitsPerChar?.toString() ?? '', inputLimit: m?.inputLimit?.toString() ?? '', freeStatus: m?.freeStatus ?? 'UNKNOWN', commercialUse: m?.commercialUse ?? 'INHERIT', qualityScore: m?.qualityScore?.toString() ?? '', status: m?.status ?? 'ACTIVE' })
  const { busy, act } = useAction()
  const up = (x: Partial<Record<keyof typeof v, string>>) => setV((s) => ({ ...s, ...x }) as typeof s)
  const body = { name: v.name, languages: langs(v.languages), billingUnit: v.billingUnit, unitsPerChar: orNull(v.unitsPerChar), inputLimit: orNull(v.inputLimit), freeStatus: v.freeStatus, commercialUse: v.commercialUse, qualityScore: orNull(v.qualityScore), status: v.status }
  return (
    <Modal title={m ? m.name : 'Model ekle'} onClose={onClose}>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void act(() => (m ? api('PATCH', `models/${m.id}`, body) : api('POST', 'models', { ...body, providerId: v.providerId, modelId: v.modelId })), 'Model kaydedildi').then(async (ok) => { if (ok) { await done(); onClose() } }) }}>
        {m ? null : <><F label="Sağlayıcı"><Sel value={v.providerId} onChange={(providerId) => up({ providerId })} options={providers.map((p) => [p.id, p.name] as const)} /></F><F label="Model kimliği"><input required className={FIELD} value={v.modelId} onChange={(e) => up({ modelId: e.target.value })} /></F></>}
        <F label="Ad"><input required className={FIELD} value={v.name} onChange={(e) => up({ name: e.target.value })} /></F>
        <F label="Diller" hint="tr, en"><input className={FIELD} value={v.languages} onChange={(e) => up({ languages: e.target.value })} /></F>
        <F label="Ücret birimi"><Sel value={v.billingUnit} onChange={(billingUnit) => up({ billingUnit })} options={opts(METRICS)} /></F>
        <F label="Karakter başına birim" hint="Bilinmiyorsa boş; boşsa üretimde kullanılmaz"><input type="number" step="any" min={0} className={FIELD} value={v.unitsPerChar} onChange={(e) => up({ unitsPerChar: e.target.value })} /></F>
        <F label="Ücret durumu"><Sel value={v.freeStatus} onChange={(freeStatus) => up({ freeStatus })} options={opts(FREE_STATUS)} /></F>
        <F label="Ticari kullanım"><Sel value={v.commercialUse} onChange={(commercialUse) => up({ commercialUse })} options={opts(MODEL_COMMERCIAL)} /></F>
        <F label="Giriş sınırı (karakter)"><input type="number" min={1} className={FIELD} value={v.inputLimit} onChange={(e) => up({ inputLimit: e.target.value })} /></F>
        <F label="Kalite puanı (0–100)"><input type="number" min={0} max={100} className={FIELD} value={v.qualityScore} onChange={(e) => up({ qualityScore: e.target.value })} /></F>
        <F label="Durum"><Sel value={v.status} onChange={(status) => up({ status })} options={opts(['ACTIVE', 'INACTIVE', 'DEPRECATED'])} /></F>
        <div className="self-end"><Btn type="submit" kind="primary" busy={busy}>Kaydet</Btn></div>
      </form>
    </Modal>
  )
}
function SesForm({ v: voice, providers, onClose, done }: { v: Voice | null; providers: NameRef[]; onClose: () => void; done: () => Promise<void> }) {
  const [v, setV] = useState({ providerId: voice?.providerId ?? providers[0].id, voiceId: voice?.voiceId ?? '', name: voice?.name ?? '', languages: voice?.languages.join(', ') ?? 'tr', gender: voice?.gender ?? 'UNKNOWN', accent: voice?.accent ?? '', styles: voice?.styles.join(', ') ?? '', news: voice?.newsSuitable == null ? '' : String(voice.newsSuitable), enabled: voice?.enabled ?? true })
  const { busy, act } = useAction()
  const body = { name: v.name, languages: langs(v.languages), gender: v.gender, accent: v.accent || null, styles: v.styles.split(',').map((x) => x.trim()).filter(Boolean), newsSuitable: v.news === '' ? null : v.news === 'true', enabled: v.enabled }
  return (
    <Modal title={voice ? voice.name : 'Ses ekle'} onClose={onClose}>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void act(() => (voice ? api('PATCH', `voices/${voice.id}`, body) : api('POST', 'voices', { ...body, providerId: v.providerId, voiceId: v.voiceId })), 'Ses kaydedildi').then(async (ok) => { if (ok) { await done(); onClose() } }) }}>
        {voice ? null : <><F label="Sağlayıcı"><Sel value={v.providerId} onChange={(providerId) => setV({ ...v, providerId })} options={providers.map((p) => [p.id, p.name] as const)} /></F><F label="Ses kimliği"><input required className={FIELD} value={v.voiceId} onChange={(e) => setV({ ...v, voiceId: e.target.value })} /></F></>}
        <F label="Ad"><input required className={FIELD} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></F>
        <F label="Diller"><input className={FIELD} value={v.languages} onChange={(e) => setV({ ...v, languages: e.target.value })} /></F>
        <F label="Cinsiyet"><Sel value={v.gender} onChange={(gender) => setV({ ...v, gender: gender as typeof v.gender })} options={opts(['FEMALE', 'MALE', 'UNKNOWN'])} /></F>
        <F label="Aksan"><input className={FIELD} value={v.accent} onChange={(e) => setV({ ...v, accent: e.target.value })} /></F>
        <F label="Üsluplar" hint="Virgülle ayırın"><input className={FIELD} value={v.styles} onChange={(e) => setV({ ...v, styles: e.target.value })} /></F>
        <F label="Habere uygunluk"><Sel value={v.news} onChange={(news) => setV({ ...v, news })} options={[['', 'Değerlendirilmedi'], ['true', 'Uygun'], ['false', 'Uygun değil']]} /></F>
        <Check checked={v.enabled} onChange={(enabled) => setV({ ...v, enabled })}>Kullanıma açık</Check>
        <div className="flex justify-end"><Btn type="submit" kind="primary" busy={busy}>Kaydet</Btn></div>
      </form>
    </Modal>
  )
}
