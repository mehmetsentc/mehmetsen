'use client'

import { useState } from 'react'
import { AdminSubTabs } from '@/components/admin/ui/AdminTabs'
import { METRICS, PERIODS, QUOTA_SCOPES } from '@/lib/apiCenter/types'
import { api, date, L, num, oneOf, unitLabel, useApi, useUrlParams } from './client'
import type { NameRef, Quota, UsageEvent } from './types'
import { Badge, Btn, Card, Check, Confirm, F, FIELD, Load, Modal, QuotaLine, Sel, Table, useAction } from './ui'

type QData = { quotas: Quota[]; providers: NameRef[]; services: NameRef[]; accounts: Array<{ id: string; label: string; providerId: string; environment: string }>; models: Array<{ modelId: string; providerId: string }> }
type Report = { group: string; from: string; to: string; rows: Array<{ key: string; requests: number; succeeded: number; failed: number; denied: number; rate_limited: number; cache_hits: number; avg_latency: number | null; units: Array<{ unit: string; currency: string; units_actual: number; units_estimated: number; units_saved: number; cost_actual: number; cost_estimated: number }> }> }
const GROUPS = [['provider', 'Sağlayıcı'], ['model', 'Model'], ['service', 'Servis'], ['category', 'Kategori'], ['plan', 'Ücretsiz / ücretli'], ['day', 'Gün'], ['week', 'Hafta'], ['month', 'Ay']] as const

export async function download(path: string, name: string, format: 'csv' | 'json') {
  const r = await api<{ csv?: string; rows?: unknown }>('GET', path)
  const url = URL.createObjectURL(new Blob([format === 'csv' ? `\uFEFF${r.csv ?? ''}` : JSON.stringify(r.rows, null, 2)], { type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json' }))
  const a = document.createElement('a')
  a.href = url; a.download = `${name}.${format}`; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const TABS = ['kota', 'rapor', 'defter'] as const
const EVENT_STATUSES = ['SUCCEEDED', 'FAILED', 'UNCERTAIN', 'RESERVED', 'DENIED', 'CACHE_HIT'] as const

export function Kotalar() {
  // Sekme ve defterin durum filtresi adreste tutulur: ?sekme=defter&durum=UNCERTAIN (Genel Bakış buraya bağlanır).
  const url = useUrlParams()
  const [tab, setTabState] = useState<(typeof TABS)[number]>(() => oneOf(TABS, url.get('sekme')) || 'kota')
  const [status, setStatusState] = useState<string>(() => (oneOf(TABS, url.get('sekme')) === 'defter' ? oneOf(EVENT_STATUSES, url.get('durum')) : ''))
  const setTab = (next: (typeof TABS)[number]) => {
    setTabState(next)
    setStatusState('')
    url.write({ sekme: next === 'kota' ? null : next, durum: null })
  }
  const setStatus = (next: string) => {
    setStatusState(next)
    url.write({ durum: next || null })
  }
  return (
    <div className="space-y-4">
      <AdminSubTabs value={tab} onChange={setTab} items={[{ id: 'kota', label: 'Kotalar' }, { id: 'rapor', label: 'Rapor' }, { id: 'defter', label: 'Kullanım defteri' }]} />
      {tab === 'kota' ? <KotaListesi /> : tab === 'rapor' ? <Rapor /> : <Defter status={status} onStatus={setStatus} />}
    </div>
  )
}

function KotaListesi() {
  const q = useApi<QData>('quotas')
  const [dialog, setDialog] = useState<'new' | Quota | null>(null)
  const { busy, act } = useAction()
  return (
    <Load q={q}>{() => {
      const d = q.data!
      const groups = [...d.providers.map((p) => ({ id: p.id, name: p.name, list: d.quotas.filter((x) => x.providerId === p.id) })), ...d.services.map((s) => ({ id: s.id, name: `Servis: ${s.name}`, list: d.quotas.filter((x) => x.serviceId === s.id) }))].filter((g) => g.list.length)
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="max-w-2xl text-xs text-[rgb(var(--color-muted))]">Yerel sayaç yalnız bu merkezden geçen çağrıları sayar. Sağlayıcı panelindeki değer ayrı tutulur; karar yüksek olana göre verilir.</p><Btn kind="primary" disabled={!d.providers.length && !d.services.length} onClick={() => setDialog('new')}>Kota ekle</Btn></div>
          {!groups.length ? <Card><p className="py-6 text-center text-sm text-[rgb(var(--color-muted))]">Kota yok. Katalogdan hesap eklediğinizde bilinen limitler gelir.</p></Card> : groups.map((g) => (
            <Card key={g.id} title={g.name}><div className="space-y-4">{g.list.map((x) => (
              <div key={x.id} className={x.enabled ? undefined : 'opacity-50'}><QuotaLine q={x} />
                <div className="mt-2 flex flex-wrap items-center gap-2">{!x.verifiedAt && x.providerId ? <Btn busy={busy} onClick={() => void act(() => api('PATCH', `quotas/${x.id}`, { confirmLimit: true }), 'Limit doğrulandı').then(() => q.reload())}>Doğrula</Btn> : null}<Btn onClick={() => setDialog(x)}>Düzenle</Btn>{x.hard ? null : <Badge tone="warn">Yumuşak sınır (durdurmaz)</Badge>}{x.sourceUrl?.startsWith('https://') ? <a className="text-xs underline" href={x.sourceUrl} target="_blank" rel="noopener noreferrer">Kaynak</a> : null}<span className="text-xs text-[rgb(var(--color-muted))]">Yenilenme: {date(x.state?.periodEnd)}</span></div>
              </div>
            ))}</div></Card>
          ))}
          {dialog === 'new' ? <YeniKota d={d} onClose={() => setDialog(null)} done={q.reload} /> : dialog ? <KotaDuzenle x={dialog} onClose={() => setDialog(null)} done={q.reload} /> : null}
        </div>
      )
    }}</Load>
  )
}
function KotaDuzenle({ x, onClose, done }: { x: Quota; onClose: () => void; done: () => Promise<void> }) {
  const [limit, setLimit] = useState(String(x.limitAmount))
  const [ext, setExt] = useState(x.state?.externalUsed?.toString() ?? '')
  const [enabled, setEnabled] = useState(x.enabled)
  const { busy, act } = useAction()
  const end = async (ok: boolean) => { if (ok) { await done(); onClose() } }
  return (
    <Modal title={x.name} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void act(() => api('PATCH', `quotas/${x.id}`, { limitAmount: Number(limit), enabled }), 'Kota kaydedildi').then(end) }}>
        <F label={`Limit (${unitLabel(x.metric)} / ${L(x.period)})`} hint="Değiştirilen limit yeniden doğrulama ister."><input required type="number" step="any" min={0} className={FIELD} value={limit} onChange={(e) => setLimit(e.target.value)} /></F>
        <Check checked={enabled} onChange={setEnabled}>Kota etkin</Check>
        <Btn type="submit" kind="primary" busy={busy}>Limiti kaydet</Btn>
      </form>
      {x.providerId && !['SECOND', 'MINUTE', 'CONCURRENT', 'ROLLING'].includes(x.period) ? (
        <form className="space-y-3 border-t border-[rgb(var(--color-border))] pt-4" onSubmit={(e) => { e.preventDefault(); void act(() => api('POST', `quotas/${x.id}/external`, { used: Number(ext) }), 'Sağlayıcı değeri kaydedildi').then(end) }}>
          <F label="Sağlayıcı panelinde görünen kullanım" hint="Yerel sayacı sıfırlamaz ve sağlayıcının kotasını yenilemez; yalnız yanında tutulur."><input required type="number" step="any" min={0} className={FIELD} value={ext} onChange={(e) => setExt(e.target.value)} /></F>
          <Btn type="submit" busy={busy}>Değeri kaydet</Btn>
        </form>
      ) : null}
    </Modal>
  )
}
function YeniKota({ d, onClose, done }: { d: QData; onClose: () => void; done: () => Promise<void> }) {
  const [v, setV] = useState({ target: d.providers[0] ? `p:${d.providers[0].id}` : `s:${d.services[0].id}`, account: '', model: '', name: '', scope: 'ACCOUNT', metric: 'CHARACTER', period: 'DAY', timezone: 'Europe/Istanbul', limit: '', anchor: '', window: '', hard: true })
  const { busy, act } = useAction()
  const pid = v.target.startsWith('p:') ? v.target.slice(2) : null
  const needAnchor = ['SUBSCRIPTION', 'CUSTOM'].includes(v.period)
  const needWindow = ['ROLLING', 'CUSTOM'].includes(v.period)
  return (
    <Modal title="Kota ekle" onClose={onClose}>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void act(() => api('POST', 'quotas', {
        ...(pid ? { providerId: pid } : { serviceId: v.target.slice(2) }), scope: pid ? v.scope : 'SERVICE', accountIds: pid && v.account ? [v.account] : [], modelIds: pid && v.model ? [v.model] : [], name: v.name, metric: v.metric, period: v.period, timezone: v.timezone, limitAmount: Number(v.limit), hard: v.hard,
        ...(needAnchor ? { anchorAt: new Date(v.anchor).toISOString() } : {}), ...(needWindow ? { windowSeconds: Math.round(Number(v.window) * 3600) } : {}),
      }), 'Kota eklendi').then(async (ok) => { if (ok) { await done(); onClose() } }) }}>
        <F label="Kime"><Sel value={v.target} onChange={(target) => setV({ ...v, target, account: '', model: '' })} options={[...d.providers.map((p) => [`p:${p.id}`, p.name] as const), ...d.services.map((s) => [`s:${s.id}`, `Servis: ${s.name}`] as const)]} /></F>
        <F label="Ad"><input required className={FIELD} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></F>
        {pid ? <><F label="Kapsam"><Sel value={v.scope} onChange={(scope) => setV({ ...v, scope })} options={QUOTA_SCOPES.filter((s) => s !== 'SERVICE').map((s) => [s, L(s)] as const)} /></F><F label="Hesap"><Sel value={v.account} onChange={(account) => setV({ ...v, account })} options={[['', 'Tüm hesaplar'], ...d.accounts.filter((a) => a.providerId === pid).map((a) => [a.id, `${a.label} · ${L(a.environment)}`] as const)]} /></F><F label="Model"><Sel value={v.model} onChange={(model) => setV({ ...v, model })} options={[['', 'Tüm modeller'], ...d.models.filter((m) => m.providerId === pid).map((m) => [m.modelId, m.modelId] as const)]} /></F></> : null}
        <F label="Birim"><Sel value={v.metric} onChange={(metric) => setV({ ...v, metric })} options={METRICS.map((m) => [m, unitLabel(m)] as const)} /></F>
        <F label="Dönem"><Sel value={v.period} onChange={(period) => setV({ ...v, period })} options={PERIODS.map((p) => [p, L(p)] as const)} /></F>
        <F label="Saat dilimi"><Sel value={v.timezone} onChange={(timezone) => setV({ ...v, timezone })} options={[['Europe/Istanbul', 'Türkiye'], ['UTC', 'UTC'], ['America/Los_Angeles', 'Pasifik']]} /></F>
        <F label="Limit"><input required type="number" step="any" min={0} className={FIELD} value={v.limit} onChange={(e) => setV({ ...v, limit: e.target.value })} /></F>
        {needAnchor ? <F label="Dönem başlangıcı"><input required type="datetime-local" className={FIELD} value={v.anchor} onChange={(e) => setV({ ...v, anchor: e.target.value })} /></F> : null}
        {needWindow ? <F label="Pencere (saat)"><input required type="number" min={1} max={2160} className={FIELD} value={v.window} onChange={(e) => setV({ ...v, window: e.target.value })} /></F> : null}
        <Check checked={v.hard} onChange={(hard) => setV({ ...v, hard })}>Sınır dolunca durdur</Check>
        <div className="flex justify-end"><Btn type="submit" kind="primary" busy={busy}>Ekle</Btn></div>
      </form>
    </Modal>
  )
}

function Rapor() {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date())
  const [f, setF] = useState({ group: 'provider', from: new Date(Date.parse(today) - 29 * 86_400_000).toISOString().slice(0, 10), to: today, tests: false })
  const qs = `group=${f.group}&from=${f.from}&to=${f.to}${f.tests ? '&tests=1' : ''}`
  const q = useApi<{ report: Report }>(`usage?${qs}`)
  const { busy, act } = useAction()
  return (
    <Card title="Kullanım raporu" hint="Saatler Türkiye'ye göre. Para birimleri toplanmaz." right={<><Btn busy={busy} onClick={() => void act(() => download(`export?kind=usage&${qs}`, 'api-kullanim', 'csv'))}>CSV</Btn><Btn busy={busy} onClick={() => void act(() => download(`export?kind=usage&format=json&${qs}`, 'api-kullanim', 'json'))}>JSON</Btn></>}>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4"><F label="Grupla"><Sel value={f.group} onChange={(group) => setF({ ...f, group })} options={GROUPS} /></F><F label="Başlangıç"><input type="date" className={FIELD} value={f.from} max={f.to} onChange={(e) => e.target.value && setF({ ...f, from: e.target.value })} /></F><F label="Bitiş"><input type="date" className={FIELD} value={f.to} max={today} onChange={(e) => e.target.value && setF({ ...f, to: e.target.value })} /></F><div className="self-end pb-2"><Check checked={f.tests} onChange={(tests) => setF({ ...f, tests })}>Panel testleri dahil</Check></div></div>
      <Load q={q}>{() => <Table head={[GROUPS.find((g) => g[0] === f.group)![1], 'Kayıt', 'Başarılı', 'Hatalı', 'Ret', 'Önbellek', 'Süre', 'Tüketim', 'Maliyet']} empty="Bu aralıkta kullanım yok.">
        {q.data!.report.rows.map((r) => <tr key={r.key}><td className="break-all">{r.key || 'Sağlayıcıya gitmedi'}</td><td>{num(r.requests)}</td><td>{num(r.succeeded)}</td><td>{num(r.failed)}</td><td>{num(r.denied)}</td><td>{num(r.cache_hits)}</td><td>{r.avg_latency === null ? 'Ölçülmedi' : `${num(r.avg_latency, 0)} ms`}</td>
          <td>{r.units.map((u) => <div key={u.unit + u.currency}>{u.units_actual ? `${num(u.units_actual)} ${unitLabel(u.unit)}` : `≈ ${num(u.units_estimated)} ${unitLabel(u.unit)}`}</div>)}</td><td>{r.units.filter((u) => u.currency).map((u) => <div key={u.unit + u.currency}>{u.cost_actual ? num(u.cost_actual, 4) : `≈ ${num(u.cost_estimated, 4)}`} {u.currency}</div>)}</td></tr>)}
      </Table>}</Load>
    </Card>
  )
}

function Defter({ status, onStatus }: { status: string; onStatus: (v: string) => void }) {
  const [environment, setEnvironment] = useState('')
  const q = useApi<{ events: UsageEvent[] }>(`usage/events?limit=100&status=${status}&environment=${environment}`)
  const [fix, setFix] = useState<{ e: UsageEvent; outcome: 'EXECUTED' | 'NOT_EXECUTED' } | null>(null)
  return (
    <Card title="Kullanım defteri" hint="Metin ve kişisel veri saklanmaz; yalnız ölçüler. Son 100 kayıt.">
      <div className="mb-4 grid grid-cols-2 gap-3 md:max-w-md"><F label="Durum"><Sel value={status} onChange={onStatus} options={[['', 'Tümü'], ...EVENT_STATUSES.map((s) => [s, L(s)] as const)]} /></F><F label="Ortam"><Sel value={environment} onChange={setEnvironment} options={[['', 'Tümü'], ...['production', 'preview', 'development', 'test'].map((s) => [s, L(s)] as const)]} /></F></div>
      <Load q={q}>{() => <Table head={['Tarih', 'Servis', 'Sağlayıcı / model', 'Durum', 'Tüketim', 'Süre', '']} empty="Kayıt yok.">
        {q.data!.events.map((e) => <tr key={e.id}><td className="whitespace-nowrap">{date(e.createdAt)}</td><td className="break-all text-xs">{e.serviceId}{e.isTest ? ' (test)' : ''}</td><td className="break-all text-xs">{e.providerId ?? '—'}<br />{e.modelId}{e.fallbackFrom ? ` · yedek: ${e.fallbackFrom} yerine` : ''}{e.attempt > 1 ? ` · ${e.attempt}. deneme` : ''}</td><td><Badge s={e.status} />{e.errorCategory ? <div className="mt-1 text-xs">{L(e.errorCategory)}</div> : null}</td><td>{e.unit ? `${e.unitsActual == null ? '≈ ' : ''}${num(e.unitsActual ?? e.unitsEstimated ?? 0)} ${unitLabel(e.unit)}` : '—'}</td><td>{e.latencyMs == null ? '—' : `${e.latencyMs} ms`}</td><td>{e.status === 'UNCERTAIN' ? <div className="flex flex-wrap gap-2"><Btn onClick={() => setFix({ e, outcome: 'EXECUTED' })}>Çalışmış</Btn><Btn onClick={() => setFix({ e, outcome: 'NOT_EXECUTED' })}>Çalışmamış</Btn></div> : null}</td></tr>)}
      </Table>}</Load>
      {fix ? <Confirm title="Belirsiz isteği uzlaştır" action="Uygula" onClose={() => setFix(null)} text={fix.outcome === 'EXECUTED' ? 'Sağlayıcı panelinde bu isteğin işlendiğini gördüyseniz onaylayın: ayrılan miktar kullanılmış sayılır.' : 'Sağlayıcı panelinde bu isteğin işlenmediğini gördüyseniz onaylayın: ayrılan miktar kotaya geri verilir.'} run={async () => { await api('POST', `usage/events/${fix.e.id}/resolve`, { outcome: fix.outcome }); await q.reload() }} /> : null}
    </Card>
  )
}
