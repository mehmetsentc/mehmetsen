'use client'

import { useState } from 'react'
import { num } from '@/components/admin/apiMerkezi/client'
import { Badge, Btn, Card, Check, F, FIELD, Load, Sel, useAction } from '@/components/admin/apiMerkezi/ui'
import { DEFAULT_SETTINGS, DEPTH_CEILING, DEPTH_LABEL, DEPTHS, INSTITUTIONS, MODEL_IDS, MODELS, PROFILE_IDS, ROLE_LABEL, ROLES, VOICE_PROFILE_IDS, type MercekSettings } from '@/lib/mercek/config'
import { VOICE_CATALOG } from '@/lib/reels/voiceCatalog'
import { api, useMercek, AREA } from './client'

type VoiceView = { id: string; name: string; speaker: string; cost: string; cps: number; measured: boolean }
export function Ayarlar() {
  const q = useMercek<{ settings: MercekSettings; voices: VoiceView[] }>('settings')
  return <Load q={q}>{() => <Form key={JSON.stringify(q.data!.settings)} s={q.data!.settings} voices={q.data!.voices} reload={q.reload} />}</Load>
}
const LIMITS = [['maxSources', 'Kaynak'], ['searchRounds', 'Arama turu'], ['maxSearches', 'Tur başına arama'], ['maxMinutes', 'Süre (dk)'], ['maxOutputTokens', 'Çıktı token'], ['maxCostUsd', 'En çok $']] as const
function Form({ s, voices, reload }: { s: MercekSettings; voices: VoiceView[]; reload: () => void }) {
  const [f, setF] = useState(s)
  const [blocked, setBlocked] = useState(s.blockedDomains.join('\n'))
  const { busy, act } = useAction()
  const save = (body: object) => act(async () => { await api('PATCH', 'settings', body); reload() }, 'Kaydedildi')
  const voiceOptions = (id: string, current: string) => { const l = VOICE_CATALOG.map((v) => [v.voice, v.name] as [string, string]); return l.some(([v]) => v === current) ? l : [[current, voices.find((v) => v.id === id)?.speaker ?? current] as [string, string], ...l] }
  return (
    <div className="space-y-4">
      <Card title="Modeller" hint="Kapasite ve fiyat 24 Aralık 2026 tarihli resmî listeden." right={<Btn busy={busy} kind="primary" onClick={() => void save({ models: f.models, timeoutSec: f.timeoutSec, maxRetries: f.maxRetries })}>Kaydet</Btn>}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{ROLES.map((r) => <F key={r} label={ROLE_LABEL[r]} hint={MODELS[f.models[r]].note}><Sel value={f.models[r]} onChange={(v) => setF({ ...f, models: { ...f.models, [r]: v as keyof typeof MODELS } })} options={MODEL_IDS.map((m) => [m, `${MODELS[m].name} (${MODELS[m].in} $ / ${MODELS[m].out} $)`] as const)} /></F>)}
          <F label="Çağrı zaman aşımı (sn)"><input type="number" min={60} max={600} className={FIELD} value={f.timeoutSec} onChange={(e) => setF({ ...f, timeoutSec: Number(e.target.value) })} /></F><F label="Yeniden deneme" hint="Yalnız ücret yazılmayan hatalarda"><input type="number" min={0} max={4} className={FIELD} value={f.maxRetries} onChange={(e) => setF({ ...f, maxRetries: Number(e.target.value) })} /></F></div>
      </Card>
      <Card title="Derinlik seviyeleri" hint="Yeni araştırmalara uygulanır; açık dosyaların sınırları değişmez." right={<Btn busy={busy} kind="primary" onClick={() => void save({ depths: f.depths })}>Kaydet</Btn>}>
        <div className="grid gap-4 lg:grid-cols-2">{DEPTHS.map((d) => <fieldset key={d} className="rounded-xl border border-[rgb(var(--color-border))] p-3"><legend className="px-1 text-sm font-semibold">{DEPTH_LABEL[d]}</legend><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{LIMITS.map(([k, l]) => <F key={k} label={l} hint={`en çok ${num(DEPTH_CEILING[k], 0)}`}><input type="number" step={k === 'maxCostUsd' ? 0.5 : 1} min={0} max={DEPTH_CEILING[k]} className={FIELD} value={f.depths[d][k]} onChange={(e) => setF({ ...f, depths: { ...f.depths, [d]: { ...f.depths[d], [k]: Number(e.target.value) } } })} /></F>)}</div><div className="mt-2"><Check checked={f.depths[d].verifyPass} onChange={(v) => setF({ ...f, depths: { ...f.depths, [d]: { ...f.depths[d], verifyPass: v } } })}>Karşı doğrulama turu</Check></div></fieldset>)}</div>
      </Card>
      <Card title="Gazetecilik profilleri" right={<><Btn onClick={() => setF({ ...f, profiles: DEFAULT_SETTINGS.profiles })}>Varsayılana dön</Btn><Btn busy={busy} kind="primary" onClick={() => void save({ profiles: f.profiles })}>Kaydet</Btn></>}>
        <div className="space-y-2">{PROFILE_IDS.map((p) => <details key={p} className="rounded-xl border border-[rgb(var(--color-border))] p-3"><summary className="cursor-pointer text-sm font-medium">{f.profiles[p].name}</summary><div className="mt-3 space-y-2">{([['name', 'Ad', 1], ['focus', 'Neye bakar', 3], ['tone', 'Üslup', 2]] as const).map(([k, l, rows]) => <F key={k} label={l}><textarea rows={rows} className={AREA} value={f.profiles[p][k]} onChange={(e) => setF({ ...f, profiles: { ...f.profiles, [p]: { ...f.profiles[p], [k]: e.target.value } } })} /></F>)}</div></details>)}</div>
      </Card>
      <Card title="Ses profilleri" hint="Var olan ses motorunu kullanır; gerçek kişi sesi kopyalanmaz." right={<Btn busy={busy} kind="primary" onClick={() => void save({ voices: f.voices })}>Kaydet</Btn>}>
        <ul className="divide-y divide-[rgb(var(--color-border))]">{VOICE_PROFILE_IDS.map((id) => { const v = voices.find((x) => x.id === id); return <li key={id} className="grid gap-3 py-3 sm:grid-cols-[1fr_1fr_7rem]"><F label="Profil"><input className={FIELD} value={f.voices[id].name} onChange={(e) => setF({ ...f, voices: { ...f.voices, [id]: { ...f.voices[id], name: e.target.value } } })} /></F><F label="Ses" hint={v?.cost}><Sel value={f.voices[id].voice} onChange={(x) => setF({ ...f, voices: { ...f.voices, [id]: { ...f.voices[id], voice: x } } })} options={voiceOptions(id, f.voices[id].voice)} /></F><F label="Hız" hint={v ? `${num(v.cps, 1)} kr/sn ${v.measured ? '(ölçüldü)' : '(tahmini)'}` : undefined}><input type="number" step={0.01} min={0.75} max={1.5} className={FIELD} value={f.voices[id].rate} onChange={(e) => setF({ ...f, voices: { ...f.voices, [id]: { ...f.voices[id], rate: Number(e.target.value) } } })} /></F></li> })}</ul>
      </Card>
      <Card title="Aramada kullanılmayacak siteler" right={<Btn busy={busy} kind="primary" onClick={() => void save({ blockedDomains: blocked.split(/[\s,]+/).map((x) => x.trim().toLowerCase()).filter(Boolean) })}>Kaydet</Btn>}><textarea aria-label="Engellenen alan adları" rows={4} placeholder="ornek.com" className={AREA} value={blocked} onChange={(e) => setBlocked(e.target.value)} /></Card>
      <Card title="Kaynaklara erişim" hint="MERCEK’in bugün gerçekten ulaşabildiği kaynaklar."><ul className="divide-y divide-[rgb(var(--color-border))]">{INSTITUTIONS.map((i) => <li key={i.name} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"><span className="min-w-0 flex-1 basis-60"><span className="font-medium">{i.name}</span><span className="block text-xs text-[rgb(var(--color-muted))]">{i.note}</span></span><Badge tone={i.access === 'SEARCH' ? 'ok' : i.access === 'PARTIAL' ? 'warn' : 'bad'}>{i.access === 'SEARCH' ? 'Aramayla' : i.access === 'PARTIAL' ? 'Kısmî' : 'Erişim yok'}</Badge></li>)}</ul></Card>
    </div>
  )
}
