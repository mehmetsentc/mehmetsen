'use client'

import Link from 'next/link'
import { AdminOsMetricGrid } from '@/components/admin/os/AdminOsPageShell'
import { date, L, measured, num, unitLabel, useApi, type Measured } from './client'
import { API_MERKEZI_ROOT } from './nav'
import { Badge, Btn, Card, Load, Meter, Table } from './ui'

type Overview = {
  generatedAt: string; flags: Record<string, boolean>; vault: { state: string }
  providers: Record<'total' | 'active' | 'passive' | 'broken' | 'free' | 'paid' | 'pendingVerification' | 'notConfigured', number>
  calls: Record<'today' | 'month' | 'succeededMonth' | 'failedMonth' | 'deniedMonth' | 'rateLimitedMonth' | 'authErrorsMonth' | 'cacheHitsMonth' | 'successRateMonth' | 'avgLatencyMonth', Measured>
  open: { reserved: number; uncertain: number }; units: Array<{ unit: string; today: number; month: number; total: number; saved: number }>
  costs: { month: string; rows: Array<{ currency: string; actual: Measured; estimated: Measured }> }
  credits: Array<{ provider: string; kind: string; unit: string; granted: number | null; recurring: boolean | null; remaining: Measured; renewsAt: string | null; expiresAt: string | null }>
  nearlyExhausted: QuotaRow[]; upcomingResets: QuotaRow[]
  byProvider: Array<{ id: string; name: string; calls: number; successRate: Measured; avgLatency: number | null }>; byService: Array<{ id: string; name: string; calls: number; denied: number; cacheHits: number }>
  lastUsed: { provider: string; at: string } | null; lastSuccess: { provider: string; at: string } | null; openAlerts: number
}
type QuotaRow = { id: string; provider: string; name: string; metric: string; limit: number; verified: boolean; used: number; reserved: number; resetsAt: string | null; ratio: number }
const pct = (n: number) => `%${num(n * 100, 1)}`

export function GenelBakis() {
  const q = useApi<Overview>('overview')
  return (
    <Load q={q}>{() => {
      const d = q.data!
      const off = Object.entries(d.flags).filter(([k, v]) => !v && k !== 'API_PAID_ROUTING_ENABLED' && k !== 'API_CARD_RENTAL_ENABLED').map(([k]) => k)
      return (
        <div className="space-y-4">
          {d.vault.state !== 'READY' ? <p role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">Anahtar kasası kapalı: sunucuda <code>API_CENTER_KEK</code> tanımlı değil. Anahtar eklenemez ve gateway çalışmaz.</p> : null}
          {off.length ? <p className="rounded-xl border border-[rgb(var(--color-border))] p-3 text-sm text-[rgb(var(--color-muted))]">Kapalı özellikler: {off.join(', ')}</p> : null}
          <div className="flex items-center justify-between gap-3 text-xs text-[rgb(var(--color-muted))]"><span>Güncelleme: {date(d.generatedAt)} (Türkiye saati)</span><Btn busy={q.loading} onClick={() => void q.reload()}>Yenile</Btn></div>
          <AdminOsMetricGrid items={[
            { label: 'Sağlayıcı', value: num(d.providers.total), hint: `${d.providers.active} etkin · ${d.providers.passive} pasif` },
            // Bu iki sayının tanımı providerState.ts ile ortaktır: bağlantı aynı kayıtları listeler.
            { label: 'Anahtarsız', value: num(d.providers.notConfigured), hint: `${d.providers.pendingVerification} doğrulama bekliyor`, href: `${API_MERKEZI_ROOT}/saglayicilar?anahtar=KEYLESS` },
            { label: 'Sorunlu', value: num(d.providers.broken), tone: d.providers.broken ? 'warn' : 'default', href: `${API_MERKEZI_ROOT}/saglayicilar?saglik=sorunlu` },
            { label: 'Ücretsiz / Ücretli', value: `${d.providers.free} / ${d.providers.paid}`, hint: 'Model bazında; biri ikisinde de olabilir' },
            { label: 'Bugün çağrı', value: measured(d.calls.today) }, { label: 'Bu ay çağrı', value: measured(d.calls.month) },
            { label: 'Başarı oranı (ay)', value: measured(d.calls.successRateMonth, pct), hint: `${measured(d.calls.succeededMonth)} başarılı · ${measured(d.calls.failedMonth)} hatalı` },
            { label: 'Ortalama süre', value: measured(d.calls.avgLatencyMonth, (n) => `${num(n, 0)} ms`) },
            { label: 'Hız sınırı hatası', value: measured(d.calls.rateLimitedMonth) }, { label: 'Kimlik hatası', value: measured(d.calls.authErrorsMonth) },
            { label: 'Önbellekten', value: measured(d.calls.cacheHitsMonth), hint: 'Dış çağrı yapılmadı' },
            { label: 'Belirsiz istek', value: num(d.open.uncertain), hint: 'Uzlaştırma bekliyor', tone: d.open.uncertain ? 'warn' : 'default', href: `${API_MERKEZI_ROOT}/kotalar?sekme=defter&durum=UNCERTAIN` },
          ]} />
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Tüketim" hint="Sınama istekleri dahil">
              <Table head={['Birim', 'Bugün', 'Bu ay', 'Toplam', 'Önbellekle tasarruf']} empty="Henüz ölçülmüş kullanım yok.">
                {d.units.map((u) => <tr key={u.unit}><td>{unitLabel(u.unit)}</td><td>{num(u.today)}</td><td>{num(u.month)}</td><td>{num(u.total)}</td><td>{num(u.saved)}</td></tr>)}
              </Table>
            </Card>
            <Card title={`Maliyet (${d.costs.month})`} hint="Gerçek ve tahmini tutarlar toplanmaz; para birimleri ayrıdır">
              <Table head={['Para birimi', 'Gerçek', 'Tahmini']} empty="Maliyet kaydı yok.">
                {d.costs.rows.map((c) => <tr key={c.currency}><td>{c.currency}</td><td>{measured(c.actual, (n) => num(n, 4))}</td><td>{measured(c.estimated, (n) => num(n, 4))}</td></tr>)}
              </Table>
            </Card>
            <Card title="Bitmeye yakın kotalar" right={<Link className="text-xs underline" href={`${API_MERKEZI_ROOT}/kotalar`}>Kotaları aç</Link>}>{d.nearlyExhausted.length ? <div className="space-y-3">{d.nearlyExhausted.map((x) => <div key={x.id} className="space-y-1 text-xs"><div className="flex justify-between gap-2"><span>{x.provider} · {x.name}</span><span className="tabular-nums">{num(x.used + x.reserved)} / {num(x.limit)} {unitLabel(x.metric)}</span></div><Meter ratio={x.ratio} label={x.name} /></div>)}</div> : <p className="py-4 text-center text-sm text-[rgb(var(--color-muted))]">Eşiği aşan kota yok.</p>}</Card>
            <Card title="Yaklaşan yenilemeler"><Table head={['Sağlayıcı', 'Kota', 'Yenilenme']} empty="Dönemli kota yok.">{d.upcomingResets.map((x) => <tr key={x.id}><td>{x.provider}</td><td>{x.name}</td><td>{date(x.resetsAt)}</td></tr>)}</Table></Card>
            <Card title="Hediye ve krediler"><Table head={['Sağlayıcı', 'Tür', 'Kalan', 'Yenilenir mi', 'Son tarih']} empty="Bakiye kaydı yok.">{d.credits.map((c, i) => <tr key={i}><td>{c.provider}</td><td>{L(c.kind)}</td><td>{measured(c.remaining)} {c.remaining.value === null ? '' : unitLabel(c.unit)} <Badge s={c.remaining.state} /></td><td>{c.recurring === null ? 'Bilinmiyor' : c.recurring ? 'Evet' : 'Tek seferlik'}</td><td>{date(c.expiresAt ?? c.renewsAt)}</td></tr>)}</Table></Card>
            <Card title="Sağlayıcıya göre (30 gün)"><Table head={['Sağlayıcı', 'Çağrı', 'Başarı', 'Süre']} empty="Çağrı yok.">{d.byProvider.map((p) => <tr key={p.id}><td>{p.name}</td><td>{num(p.calls)}</td><td>{measured(p.successRate, pct)}</td><td>{p.avgLatency === null ? 'Ölçülmedi' : `${num(p.avgLatency, 0)} ms`}</td></tr>)}</Table></Card>
            <Card title="Servise göre (30 gün)"><Table head={['Servis', 'Çağrı', 'Ret', 'Önbellek']} empty="Çağrı yok.">{d.byService.map((s) => <tr key={s.id}><td>{s.name}</td><td>{num(s.calls)}</td><td>{num(s.denied)}</td><td>{num(s.cacheHits)}</td></tr>)}</Table></Card>
            <Card title="Son durum">
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-3"><dt>Son kullanılan</dt><dd>{d.lastUsed ? `${d.lastUsed.provider} · ${date(d.lastUsed.at)}` : 'Henüz yok'}</dd></div>
                <div className="flex justify-between gap-3"><dt>Son başarılı bağlantı</dt><dd>{d.lastSuccess ? `${d.lastSuccess.provider} · ${date(d.lastSuccess.at)}` : 'Henüz yok'}</dd></div>
                <div className="flex justify-between gap-3"><dt>Açık uyarı</dt><dd><Link className="underline" href={`${API_MERKEZI_ROOT}/uyarilar`}>{d.openAlerts}</Link></dd></div>
              </dl>
            </Card>
          </div>
        </div>
      )
    }}</Load>
  )
}
