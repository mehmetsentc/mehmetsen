'use client'

import Link from 'next/link'
import { AlertTriangle, BarChart3, History, Server } from 'lucide-react'
import { AutomationState } from '@/components/admin/mobile/AutomationState'
import { MRow, MSection } from '@/components/admin/mobile/mobileUi'
import { AdminOsMetricGrid } from '@/components/admin/os/AdminOsPageShell'
import { date, L, measured, num, unitLabel, useApi, type Measured } from './client'
import { API_MERKEZI_ROOT } from './nav'
import { Badge, Btn, Card, Load, Meter, Table } from './ui'

type Overview = {
  generatedAt: string; flags: Record<string, boolean>; vault: { state: string }
  providers: Record<'total' | 'active' | 'passive' | 'broken' | 'free' | 'paid' | 'pendingVerification' | 'notConfigured', number>
  calls: Record<'today' | 'month' | 'succeededMonth' | 'failedMonth' | 'deniedMonth' | 'rateLimitedMonth' | 'authErrorsMonth' | 'cacheHitsMonth' | 'successRateMonth' | 'avgLatencyMonth', Measured>
  open: { reserved: number; uncertain: number }; paidCallsMonth?: Measured; units: Array<{ unit: string; today: number; month: number; total: number; saved: number }>
  costs: { month: string; rows: Array<{ currency: string; actual: Measured; estimated: Measured }> }
  credits: Array<{ provider: string; kind: string; unit: string; granted: number | null; recurring: boolean | null; remaining: Measured; renewsAt: string | null; expiresAt: string | null }>
  nearlyExhausted: QuotaRow[]; upcomingResets: QuotaRow[]
  byProvider: Array<{ id: string; name: string; calls: number; successRate: Measured; avgLatency: number | null }>; byService: Array<{ id: string; name: string; calls: number; denied: number; cacheHits: number }>
  lastUsed: { provider: string; at: string } | null; lastSuccess: { provider: string; at: string } | null; openAlerts: number
}
type QuotaRow = { id: string; provider: string; name: string; metric: string; limit: number; verified: boolean; used: number; reserved: number; resetsAt: string | null; ratio: number }
const pct = (n: number) => `%${num(n * 100, 1)}`

/** Telefon: önce dört sayı, sağlayıcılar ve harcama durumu; ayrıntılı tablolar altta kalır. */
function PhoneSummary({ d }: { d: Overview }) {
  const full = d.nearlyExhausted.filter((x) => x.ratio >= 1).length
  // Aynı kota iki listede de olabilir; önce dolu ve dolmak üzere olanlar
  const quotas = [...d.nearlyExhausted, ...d.upcomingResets].filter((q, i, all) => all.findIndex((x) => x.id === q.id) === i).slice(0, 5)
  const tiles: Array<[string, string, string]> = [
    ['Etkin sağlayıcı', num(d.providers.active), `${num(d.providers.total)} kayıtlı`],
    ['Kotası dolu', num(full), `${num(d.nearlyExhausted.length - full)} tanesi dolmak üzere`],
    ['Ücretli istek', d.paidCallsMonth ? measured(d.paidCallsMonth) : '—', 'bu ay'],
    ['Bu ay istek', measured(d.calls.month), `bugün ${measured(d.calls.today)}`],
    ['Bekleyen istek', num(d.open.reserved), 'sonucu bekleniyor'],
    ['Belirsiz istek', num(d.open.uncertain), 'denetlenmeli'],
  ]
  return (
    <div className="space-y-5 lg:hidden">
      <div className="grid grid-cols-2 gap-2.5">{tiles.map(([l, v, h]) => <div key={l} className="min-h-20 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-3"><p className="text-[24px] font-semibold tabular-nums">{v}</p><p className="text-[14px]">{l}</p><p className="text-[12px] text-[rgb(var(--color-muted))]">{h}</p></div>)}</div>
      <MSection title="Sağlayıcılar" action={<Link href={`${API_MERKEZI_ROOT}/saglayicilar`} className="inline-flex min-h-11 items-center px-2 text-[14px] font-semibold">Tümü</Link>}>
        {d.byProvider.length ? <div className="space-y-2">{d.byProvider.slice(0, 5).map((p) => <MRow key={p.id} href={`${API_MERKEZI_ROOT}/saglayicilar?saglayici=${encodeURIComponent(p.id)}`} icon={Server} title={p.name} desc={`30 günde ${num(p.calls)} istek`} />)}</div> : <p className="text-[14px] text-[rgb(var(--color-muted))]">Son 30 günde istek yok.</p>}
      </MSection>
      <MSection title="Ücretsiz hak">
        {quotas.length ? (
          <ul className="divide-y divide-[rgb(var(--color-border))] rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3">
            {quotas.map((q) => (
              <li key={q.id} className="py-2.5">
                <p className="flex justify-between gap-3 text-[15px]"><span className="min-w-0 truncate font-medium">{q.provider}</span><span className={q.ratio >= 1 ? 'font-semibold text-amber-800 dark:text-[#EDB64F]' : 'tabular-nums'}>{q.ratio >= 1 ? 'Kota dolu' : `${num(Math.max(0, q.limit - q.used - q.reserved))} kaldı`}</span></p>
                <p className="text-[13px] text-[rgb(var(--color-muted))]">{q.name} · {num(q.limit)} haktan {num(q.used)} kullanıldı{q.resetsAt ? ` · ${date(q.resetsAt)} yenilenir` : ''}</p>
                {q.ratio >= 1 ? <p className="text-[13px]">Yenilenene kadar bu servise iş verilmez; metni kendiniz yazabilir ya da sesi değiştirebilirsiniz.</p> : null}
              </li>
            ))}
          </ul>
        ) : <p className="text-[15px] text-[rgb(var(--color-muted))]">Tanımlı ücretsiz kota yok; kalan hak bilinmiyor.</p>}
      </MSection>
      <MSection title="Harcama ve otomasyon durumu"><AutomationState paid={!!d.flags.API_PAID_ROUTING_ENABLED} /></MSection>
      <div className="space-y-2">
        <MRow href={`${API_MERKEZI_ROOT}/kotalar`} icon={BarChart3} title="Kullanım ve kotalar" desc="Kalan hak ve yenilenme" />
        <MRow href={`${API_MERKEZI_ROOT}/islem-gecmisi`} icon={History} title="İşlem geçmişi" desc="Kim, neyi, ne zaman değiştirdi" />
        <MRow href={`${API_MERKEZI_ROOT}/uyarilar`} icon={AlertTriangle} title="Uyarılar" desc={d.openAlerts ? `${num(d.openAlerts)} açık uyarı` : 'Açık uyarı yok'} tone={d.openAlerts ? 'warn' : 'info'} />
      </div>
      <h2 className="text-[17px] font-semibold">Ayrıntılı rakamlar</h2>
    </div>
  )
}

export function GenelBakis() {
  const q = useApi<Overview>('overview')
  return (
    <Load q={q}>{() => {
      const d = q.data!
      const off = Object.entries(d.flags).filter(([k, v]) => !v && k !== 'API_PAID_ROUTING_ENABLED' && k !== 'API_CARD_RENTAL_ENABLED').map(([k]) => k)
      return (
        <div className="space-y-4">
          {d.vault.state !== 'READY' ? <p role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">Anahtar kasası kapalı: sunucuda <code>API_CENTER_KEK</code> tanımlı değil. Anahtar eklenemez ve gateway çalışmaz.</p> : null}
          {off.length ? <p className="max-lg:hidden rounded-xl border border-[rgb(var(--color-border))] p-3 text-sm text-[rgb(var(--color-muted))]">Kapalı özellikler: {off.join(', ')}</p> : null}
          <PhoneSummary d={d} />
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
            <Card title="Bitmeye yakın kotalar" right={<Link className="text-xs underline max-lg:inline-flex max-lg:min-h-11 max-lg:items-center max-lg:px-2 max-lg:text-[14px]" href={`${API_MERKEZI_ROOT}/kotalar`}>Kotaları aç</Link>}>{d.nearlyExhausted.length ? <div className="space-y-3">{d.nearlyExhausted.map((x) => <div key={x.id} className="space-y-1 text-xs"><div className="flex justify-between gap-2"><span>{x.provider} · {x.name}</span><span className="tabular-nums">{num(x.used + x.reserved)} / {num(x.limit)} {unitLabel(x.metric)}</span></div><Meter ratio={x.ratio} label={x.name} /></div>)}</div> : <p className="py-4 text-center text-sm text-[rgb(var(--color-muted))]">Eşiği aşan kota yok.</p>}</Card>
            <Card title="Yaklaşan yenilemeler"><Table head={['Sağlayıcı', 'Kota', 'Yenilenme']} empty="Dönemli kota yok.">{d.upcomingResets.map((x) => <tr key={x.id}><td>{x.provider}</td><td>{x.name}</td><td>{date(x.resetsAt)}</td></tr>)}</Table></Card>
            <Card title="Hediye ve krediler"><Table head={['Sağlayıcı', 'Tür', 'Kalan', 'Yenilenir mi', 'Son tarih']} empty="Bakiye kaydı yok.">{d.credits.map((c, i) => <tr key={i}><td>{c.provider}</td><td>{L(c.kind)}</td><td>{measured(c.remaining)} {c.remaining.value === null ? '' : unitLabel(c.unit)} <Badge s={c.remaining.state} /></td><td>{c.recurring === null ? 'Bilinmiyor' : c.recurring ? 'Evet' : 'Tek seferlik'}</td><td>{date(c.expiresAt ?? c.renewsAt)}</td></tr>)}</Table></Card>
            <Card title="Sağlayıcıya göre (30 gün)"><Table head={['Sağlayıcı', 'Çağrı', 'Başarı', 'Süre']} empty="Çağrı yok.">{d.byProvider.map((p) => <tr key={p.id}><td>{p.name}</td><td>{num(p.calls)}</td><td>{measured(p.successRate, pct)}</td><td>{p.avgLatency === null ? 'Ölçülmedi' : `${num(p.avgLatency, 0)} ms`}</td></tr>)}</Table></Card>
            <Card title="Servise göre (30 gün)"><Table head={['Servis', 'Çağrı', 'Ret', 'Önbellek']} empty="Çağrı yok.">{d.byService.map((s) => <tr key={s.id}><td>{s.name}</td><td>{num(s.calls)}</td><td>{num(s.denied)}</td><td>{num(s.cacheHits)}</td></tr>)}</Table></Card>
            <Card title="Son durum">
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-3"><dt>Son kullanılan</dt><dd>{d.lastUsed ? `${d.lastUsed.provider} · ${date(d.lastUsed.at)}` : 'Henüz yok'}</dd></div>
                <div className="flex justify-between gap-3"><dt>Son başarılı bağlantı</dt><dd>{d.lastSuccess ? `${d.lastSuccess.provider} · ${date(d.lastSuccess.at)}` : 'Henüz yok'}</dd></div>
                <div className="flex justify-between gap-3"><dt>Açık uyarı</dt><dd><Link className="underline max-lg:inline-flex max-lg:min-h-11 max-lg:min-w-11 max-lg:items-center max-lg:justify-end" href={`${API_MERKEZI_ROOT}/uyarilar`}>{d.openAlerts}</Link></dd></div>
              </dl>
            </Card>
          </div>
        </div>
      )
    }}</Load>
  )
}
