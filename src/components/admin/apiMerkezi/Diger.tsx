'use client'

import { useState } from 'react'
import { METRICS, SERVICE_TYPES } from '@/lib/apiCenter/types'
import { api, date, L, num, unitLabel, useApi } from './client'
import { download } from './Kotalar'
import type { Account, Alert, AuditEvent, Balance, NameRef, Price, Service } from './types'
import { Badge, Btn, Card, Check, Confirm, F, FIELD, Load, Modal, QuotaLine, Sel, Table, useAction } from './ui'

// ── Bakiye ve maliyet ─────────────────────────────────────────────────────
type BData = { balances: Array<Balance & { stale: boolean }>; accounts: Account[]; providers: NameRef[]; prices: Price[]; costs: Array<{ month: string; provider_id: string; currency: string; is_free: boolean; actual: number; estimated: number }> }
export function Maliyet() {
  const q = useApi<BData>('balances')
  const [dialog, setDialog] = useState<'bakiye' | 'fiyat' | null>(null)
  return (
    <Load q={q}>{() => {
      const d = q.data!
      const pn = (id?: string) => d.providers.find((p) => p.id === id)?.name ?? id ?? '—'
      const acc = (id: string) => d.accounts.find((a) => a.id === id)
      return (
        <div className="space-y-4">
          <Card title="Bakiyeler" hint="Hediye, deneme ve satın alınan bakiyeler ayrı tutulur. Buradan satın alma veya yenileme yapılamaz." right={<Btn disabled={!d.accounts.length} onClick={() => setDialog('bakiye')}>Elle gir</Btn>}>
            <Table head={['Hesap', 'Tür', 'Verilen', 'Kalan', 'Yenilenir mi', 'Son tarih', 'Otomatik yükleme', 'Kaynak', 'Tarih']} empty="Bakiye kaydı yok.">
              {d.balances.map((b) => <tr key={b.id}><td>{pn(acc(b.accountId)?.providerId)} · {acc(b.accountId)?.label}</td><td>{L(b.kind)}</td><td>{b.granted === null ? 'Bilinmiyor' : `${num(b.granted)} ${unitLabel(b.unit)}`}</td><td>{b.remaining === null ? 'Bilinmiyor' : `${num(b.remaining)} ${unitLabel(b.unit)}`}</td><td>{b.recurring === null ? 'Bilinmiyor' : b.recurring ? 'Evet' : 'Tek seferlik'}</td><td>{date(b.expiresAt ?? b.renewsAt)}</td><td>{L(b.autoReload)}</td><td><Badge s={b.stale ? 'STALE' : b.source} /></td><td>{date(b.observedAt)}</td></tr>)}
            </Table>
          </Card>
          <Card title="Aylık maliyet" hint="Ücretsiz çağrıların maliyeti 0 yazılır; sağlayıcı bildirmedikçe gerçek tutar «Bilinmiyor» kalır.">
            <Table head={['Ay', 'Sağlayıcı', 'Tür', 'Gerçek', 'Tahmini']} empty="Maliyet kaydı yok.">{d.costs.map((c, i) => <tr key={i}><td>{c.month}</td><td>{pn(c.provider_id)}</td><td><Badge tone={c.is_free ? 'ok' : 'warn'}>{c.is_free ? 'Ücretsiz' : 'Ücretli'}</Badge></td><td>{c.actual ? `${num(c.actual, 4)} ${c.currency}` : 'Bilinmiyor'}</td><td>{num(c.estimated, 4)} {c.currency}</td></tr>)}</Table>
          </Card>
          <Card title="Fiyat sürümleri" hint="Fiyat değişince eski kayıt silinmez, yeni sürüm eklenir." right={<Btn disabled={!d.providers.length} onClick={() => setDialog('fiyat')}>Fiyat ekle</Btn>}>
            <Table head={['Sağlayıcı', 'Model', 'Birim fiyat', 'Geçerlilik', 'Kaynak']} empty="Fiyat yok; fiyatı bilinmeyen ücretli model kullanılmaz.">{d.prices.map((p) => <tr key={p.id}><td>{pn(p.providerId)}</td><td className="break-all text-xs">{p.modelId ?? 'Tümü'}</td><td>{num(p.unitPrice, 8)} {p.currency} / {unitLabel(p.unit)}</td><td>{date(p.effectiveFrom)}</td><td>{p.sourceUrl?.startsWith('https://') ? <a className="underline" href={p.sourceUrl} target="_blank" rel="noopener noreferrer">{p.source === 'CATALOG' ? 'Katalog' : L(p.source)}</a> : L(p.source)}</td></tr>)}</Table>
          </Card>
          {dialog === 'bakiye' ? <BakiyeForm d={d} onClose={() => setDialog(null)} done={q.reload} /> : null}
          {dialog === 'fiyat' ? <FiyatForm providers={d.providers} onClose={() => setDialog(null)} done={q.reload} /> : null}
        </div>
      )
    }}</Load>
  )
}
const n = (s: string) => (s === '' ? null : Number(s))
const iso = (s: string) => (s ? new Date(s).toISOString() : null)
function BakiyeForm({ d, onClose, done }: { d: BData; onClose: () => void; done: () => Promise<void> }) {
  const [v, setV] = useState({ accountId: d.accounts[0].id, kind: 'FREE', unit: 'CHARACTER', granted: '', remaining: '', recurring: '', expiresAt: '', renewsAt: '', autoReload: 'UNKNOWN', billingStatus: 'UNKNOWN' })
  const { busy, act } = useAction()
  const set = (k: keyof typeof v) => (x: string) => setV({ ...v, [k]: x })
  return (
    <Modal title="Bakiye gir" onClose={onClose}>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void act(() => api('POST', 'balances', { ...v, granted: n(v.granted), remaining: n(v.remaining), recurring: v.recurring === '' ? null : v.recurring === 'true', expiresAt: iso(v.expiresAt), renewsAt: iso(v.renewsAt) }), 'Bakiye kaydedildi').then(async (ok) => { if (ok) { await done(); onClose() } }) }}>
        <F label="Hesap"><Sel value={v.accountId} onChange={set('accountId')} options={d.accounts.map((a) => [a.id, `${d.providers.find((p) => p.id === a.providerId)?.name} · ${a.label}`] as const)} /></F>
        <F label="Tür"><Sel value={v.kind} onChange={set('kind')} options={['FREE', 'TRIAL', 'PROMOTIONAL', 'PURCHASED'].map((x) => [x, L(x)] as const)} /></F>
        <F label="Birim"><Sel value={v.unit} onChange={set('unit')} options={METRICS.map((m) => [m, unitLabel(m)] as const)} /></F>
        <F label="Yenilenir mi"><Sel value={v.recurring} onChange={set('recurring')} options={[['', 'Bilinmiyor'], ['true', 'Evet'], ['false', 'Tek seferlik']]} /></F>
        <F label="Verilen"><input type="number" step="any" min={0} className={FIELD} value={v.granted} onChange={(e) => set('granted')(e.target.value)} /></F>
        <F label="Kalan"><input type="number" step="any" min={0} className={FIELD} value={v.remaining} onChange={(e) => set('remaining')(e.target.value)} /></F>
        <F label="Son kullanma"><input type="date" className={FIELD} value={v.expiresAt} onChange={(e) => set('expiresAt')(e.target.value)} /></F>
        <F label="Yenilenme"><input type="date" className={FIELD} value={v.renewsAt} onChange={(e) => set('renewsAt')(e.target.value)} /></F>
        <F label="Otomatik yükleme"><Sel value={v.autoReload} onChange={set('autoReload')} options={['UNKNOWN', 'OFF', 'ON'].map((x) => [x, L(x)] as const)} /></F>
        <F label="Ödeme durumu"><Sel value={v.billingStatus} onChange={set('billingStatus')} options={['UNKNOWN', 'NONE', 'CARD_ON_FILE'].map((x) => [x, L(x)] as const)} /></F>
        <Btn type="submit" kind="primary" busy={busy}>Kaydet</Btn>
      </form>
    </Modal>
  )
}
function FiyatForm({ providers, onClose, done }: { providers: NameRef[]; onClose: () => void; done: () => Promise<void> }) {
  const [v, setV] = useState({ providerId: providers[0].id, modelId: '', unit: 'CHARACTER', unitPrice: '', currency: 'USD', sourceUrl: '' })
  const { busy, act } = useAction()
  const set = (k: keyof typeof v) => (x: string) => setV({ ...v, [k]: x })
  return (
    <Modal title="Fiyat sürümü ekle" onClose={onClose}>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void act(() => api('POST', 'pricing', { ...v, modelId: v.modelId || null, unitPrice: Number(v.unitPrice), sourceUrl: v.sourceUrl || null }), 'Fiyat eklendi').then(async (ok) => { if (ok) { await done(); onClose() } }) }}>
        <F label="Sağlayıcı"><Sel value={v.providerId} onChange={set('providerId')} options={providers.map((p) => [p.id, p.name] as const)} /></F><F label="Model kimliği" hint="Boşsa tüm modeller"><input className={FIELD} value={v.modelId} onChange={(e) => set('modelId')(e.target.value)} /></F>
        <F label="Birim"><Sel value={v.unit} onChange={set('unit')} options={METRICS.map((m) => [m, unitLabel(m)] as const)} /></F><F label="Birim başına fiyat"><input required type="number" step="any" min={0} className={FIELD} value={v.unitPrice} onChange={(e) => set('unitPrice')(e.target.value)} /></F>
        <F label="Para birimi"><Sel value={v.currency} onChange={set('currency')} options={[['USD', 'USD'], ['EUR', 'EUR'], ['TRY', 'TL']]} /></F><F label="Kaynak adresi"><input type="url" className={FIELD} value={v.sourceUrl} onChange={(e) => set('sourceUrl')(e.target.value)} /></F>
        <Btn type="submit" kind="primary" busy={busy}>Ekle</Btn>
      </form>
    </Modal>
  )
}

// ── Akıllı yönlendirme ────────────────────────────────────────────────────
type Policy = { environment: string; operation: string; mode: string; providerOrder: string[]; allowVoiceChange: boolean; maxAttempts: number; enabled: boolean }
type RData = { policies: Policy[]; providers: Array<NameRef & { category: string }>; modes: string[]; environments: string[]; autoRouting: boolean; paidRouting: boolean }
export function Yonlendirme() {
  const q = useApi<RData>('routing')
  const [env, setEnv] = useState('production')
  return <Load q={q}>{() => {
    const cur = q.data!.policies.find((p) => p.environment === env && p.operation === 'tts.synthesize')
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2"><Badge tone={q.data!.autoRouting ? 'ok' : 'mute'}>Otomatik yönlendirme: {q.data!.autoRouting ? 'açık' : 'kapalı'}</Badge><Badge tone={q.data!.paidRouting ? 'bad' : 'ok'}>Ücretli kullanım: {q.data!.paidRouting ? 'açık' : 'kapalı'}</Badge><div className="w-40"><Sel label="Ortam" value={env} onChange={setEnv} options={q.data!.environments.map((e) => [e, L(e)] as const)} /></div></div>
        <PolitikaForm key={env + JSON.stringify(cur)} env={env} cur={cur} d={q.data!} done={q.reload} />
        <Deneme env={env} providers={q.data!.providers} />
      </div>
    )
  }}</Load>
}
function PolitikaForm({ env, cur, d, done }: { env: string; cur?: Policy; d: RData; done: () => Promise<void> }) {
  const [v, setV] = useState({ mode: cur?.mode ?? 'FREE_ONLY', providerOrder: cur?.providerOrder ?? [], allowVoiceChange: cur?.allowVoiceChange ?? false, maxAttempts: cur?.maxAttempts ?? 1, enabled: cur?.enabled ?? false })
  const { busy, act } = useAction()
  const tts = d.providers.filter((p) => p.category === 'tts')
  const move = (i: number, by: number) => { const o = [...v.providerOrder]; const [x] = o.splice(i, 1); o.splice(i + by, 0, x); setV({ ...v, providerOrder: o }) }
  return (
    <Card title={`Seslendirme politikası · ${L(env)}`} hint="Uygun ücretsiz sağlayıcı yoksa istek reddedilir; ücretli sağlayıcıya geçilmez.">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void act(() => api('PUT', 'routing', { environment: env, operation: 'tts.synthesize', ...v }), 'Politika kaydedildi').then(async (ok) => { if (ok) await done() }) }}>
        <div className="grid gap-3 sm:grid-cols-2"><F label="Seçim yöntemi"><Sel value={v.mode} onChange={(mode) => setV({ ...v, mode })} options={d.modes.filter((m) => d.paidRouting || m !== 'COST_OPTIMIZED_WITHIN_APPROVED_BUDGET').map((m) => [m, L(m)] as const)} /></F><F label="En çok deneme"><input type="number" min={1} max={5} className={FIELD} value={v.maxAttempts} onChange={(e) => setV({ ...v, maxAttempts: Number(e.target.value) })} /></F></div>
        <F label="Öncelik listesine ekle"><Sel value="" onChange={(id) => id && setV({ ...v, providerOrder: [...v.providerOrder, id] })} options={[['', 'Sağlayıcı seçin'], ...tts.filter((p) => !v.providerOrder.includes(p.id)).map((p) => [p.id, p.name] as const)]} /></F>
        <ol className="space-y-1">{v.providerOrder.map((id, i) => <li key={id} className="flex items-center gap-2 rounded-lg bg-slate-500/10 px-3 py-1.5 text-sm"><span className="flex-1">{i + 1}. {d.providers.find((p) => p.id === id)?.name ?? id}</span><Btn disabled={i === 0} title="Yukarı" onClick={() => move(i, -1)}>↑</Btn><Btn disabled={i === v.providerOrder.length - 1} title="Aşağı" onClick={() => move(i, 1)}>↓</Btn><Btn onClick={() => setV({ ...v, providerOrder: v.providerOrder.filter((x) => x !== id) })}>Çıkar</Btn></li>)}</ol>
        <Check checked={v.allowVoiceChange} onChange={(allowVoiceChange) => setV({ ...v, allowVoiceChange })}>Yedeğe geçerken sesin değişmesine izin ver</Check>
        <Check checked={v.enabled} onChange={(enabled) => setV({ ...v, enabled })}>Politika etkin</Check>
        <Btn type="submit" kind="primary" busy={busy}>Kaydet</Btn>
      </form>
    </Card>
  )
}
type Sim = { eligible: Array<{ provider: string; account: string; model: string; voice: string | null; unit: string; units: number; isFree: boolean; remainingRatio: number | null }>; rejected: Array<{ provider: string; model?: string; reason: string }> }
function Deneme({ env, providers }: { env: string; providers: NameRef[] }) {
  const [chars, setChars] = useState(500)
  const [r, setR] = useState<Sim | null>(null)
  const { busy, act } = useAction()
  const pn = (id: string) => providers.find((p) => p.id === id)?.name ?? id
  return (
    <Card title="Kuru çalıştırma" hint="Dış çağrı yapmaz, kota harcamaz: hangi sağlayıcı neden seçilir gösterir.">
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void act(async () => setR(await api<Sim>('POST', 'routing/simulate', { environment: env, operation: 'tts.synthesize', characters: chars }))) }}><div className="w-40"><F label="Karakter"><input type="number" min={1} max={20000} className={FIELD} value={chars} onChange={(e) => setChars(Number(e.target.value))} /></F></div><Btn type="submit" busy={busy}>Göster</Btn></form>
      {r ? <div className="mt-4 space-y-4" role="status"><Table head={['Sıra', 'Sağlayıcı', 'Model', 'Ses', 'Tüketim']} empty="Uygun sağlayıcı yok: istek reddedilir.">{r.eligible.map((x, i) => <tr key={i}><td>{i + 1}</td><td>{pn(x.provider)}</td><td className="break-all text-xs">{x.model}</td><td>{x.voice ?? 'Varsayılan'}</td><td>{num(x.units, 4)} {unitLabel(x.unit)} <Badge tone={x.isFree ? 'ok' : 'bad'}>{x.isFree ? 'Ücretsiz' : 'Ücretli'}</Badge></td></tr>)}</Table><Table head={['Elenen', 'Model', 'Neden']} empty="Elenen yok.">{r.rejected.map((x, i) => <tr key={i}><td>{pn(x.provider)}</td><td className="break-all text-xs">{x.model ?? '—'}</td><td>{L(x.reason)}</td></tr>)}</Table></div> : null}
    </Card>
  )
}

// ── Bağlı servisler ───────────────────────────────────────────────────────
type SData = { services: Service[]; providers: NameRef[] }
export function Servisler() {
  const q = useApi<SData>('services')
  const [dialog, setDialog] = useState<{ kind: 'new' } | { kind: 'edit' | 'rotate' | 'revoke'; s: Service } | null>(null)
  const [secret, setSecret] = useState<{ id: string; value: string } | null>(null)
  const { busy, act } = useAction()
  return (
    <Load q={q}>{() => (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="max-w-2xl text-xs text-[rgb(var(--color-muted))]">Her servisin kendi imza anahtarı ve sınırı vardır; hepsini açan tek anahtar yoktur. Servisler sağlayıcı anahtarlarını göremez.</p><Btn kind="primary" onClick={() => setDialog({ kind: 'new' })}>Servis ekle</Btn></div>
        {!q.data!.services.length ? <Card><p className="py-6 text-center text-sm text-[rgb(var(--color-muted))]">Bağlı servis yok.</p></Card> : null}
        {q.data!.services.map((s) => (
          <Card key={s.id} title={s.name} hint={`${L(s.type)} · ${L(s.environment)} · ${s.id}`} right={<><Badge s={s.status} />{s.status !== 'REVOKED' ? <><Btn onClick={() => setDialog({ kind: 'edit', s })}>Yetkiler</Btn><Btn busy={busy} onClick={() => void act(() => api('PATCH', `services/${s.id}`, { status: s.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' }), 'Durum değişti').then(() => q.reload())}>{s.status === 'ACTIVE' ? 'Durdur' : 'Başlat'}</Btn><Btn onClick={() => setDialog({ kind: 'rotate', s })}>Anahtarı yenile</Btn><Btn kind="danger" onClick={() => setDialog({ kind: 'revoke', s })}>İptal et</Btn></> : null}</>}>
            <dl className="mb-3 grid gap-1 text-xs sm:grid-cols-3"><div>Son görülme: {date(s.lastSeenAt)}</div><div>Son başarı: {date(s.lastSuccessAt)}</div><div>Toplam istek: {num(s.totalRequests)}</div><div>İşlem: {s.allowedOperations.length ? 'Seslendirme' : 'Yok'}</div><div className="break-all">Sağlayıcı: {s.allowedProviders.includes('*') ? 'Tümü' : s.allowedProviders.join(', ') || 'Yok'}</div><div className="break-all">Model: {s.allowedModels.includes('*') ? 'Tümü' : s.allowedModels.join(', ') || 'Yok'}</div></dl>
            <div className="grid gap-3 sm:grid-cols-2">{s.quotas.map((x) => <QuotaLine key={x.id} q={x} />)}</div>
          </Card>
        ))}
        {dialog?.kind === 'new' ? <ServisForm providers={q.data!.providers} onClose={() => setDialog(null)} done={async (r) => { setDialog(null); setSecret(r); await q.reload() }} /> : null}
        {dialog?.kind === 'edit' ? <ServisForm s={dialog.s} providers={q.data!.providers} onClose={() => setDialog(null)} done={async () => { setDialog(null); await q.reload() }} /> : null}
        {dialog?.kind === 'rotate' ? <Confirm title="Servis anahtarını yenile" action="Yenile" onClose={() => setDialog(null)} text="Yeni anahtar bir kez gösterilir. Eski anahtar 60 dakika daha çalışır; bu sürede serviste değiştirin." run={async () => { const r = await api<{ serviceId: string; signingSecretOnce: string }>('POST', `services/${dialog.s.id}/rotate`, { overlapMinutes: 60 }); setSecret({ id: r.serviceId, value: r.signingSecretOnce }); await q.reload() }} /> : null}
        {dialog?.kind === 'revoke' ? <Confirm title="Servisi iptal et" action="İptal et" onClose={() => setDialog(null)} text={`«${dialog.s.name}» hemen erişimini kaybeder ve yeniden açılamaz.`} run={async () => { await api('POST', `services/${dialog.s.id}/revoke`, {}); await q.reload() }} /> : null}
        {secret ? <Modal title="Servis imza anahtarı" onClose={() => setSecret(null)}><p className="text-sm">Yalnız şimdi görünür. Servisin gizli ortam değişkenlerine <code>API_GATEWAY_SERVICE_ID</code> ve <code>API_GATEWAY_SERVICE_SECRET</code> adlarıyla ekleyin. Sağlayıcı anahtarı değildir; bu servisi iptal ederek geçersiz kılabilirsiniz.</p><F label="Servis kimliği"><input readOnly className={FIELD} value={secret.id} onFocus={(e) => e.target.select()} /></F><F label="İmza anahtarı"><input readOnly autoComplete="off" className={`${FIELD} font-mono`} value={secret.value} onFocus={(e) => e.target.select()} /></F><Btn kind="primary" onClick={() => setSecret(null)}>Kaydettim, kapat</Btn></Modal> : null}
      </div>
    )}</Load>
  )
}
function ServisForm({ s, providers, onClose, done }: { s?: Service; providers: NameRef[]; onClose: () => void; done: (r: { id: string; value: string } | null) => Promise<void> }) {
  const [v, setV] = useState({ name: '', type: 'RAILWAY_MEDIA', environment: 'production', daily: 500, minute: 10, tts: s ? s.allowedOperations.length > 0 : true, providers: s?.allowedProviders ?? [], models: s?.allowedModels.join(', ') ?? '*' })
  const { busy, act } = useAction()
  const scopes = { allowedCategories: v.tts ? ['tts'] : [], allowedOperations: v.tts ? ['tts.synthesize'] : [], allowedProviders: v.providers, allowedModels: v.models.split(',').map((x) => x.trim()).filter(Boolean) }
  return (
    <Modal title={s ? `${s.name} — yetkiler` : 'Servis ekle'} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void act(async () => {
        if (s) { await api('PATCH', `services/${s.id}`, scopes); return done(null) }
        const r = await api<{ serviceId: string; signingSecretOnce: string }>('POST', 'services', { name: v.name, type: v.type, environment: v.environment, ...scopes, dailyRequestLimit: v.daily, minuteRequestLimit: v.minute })
        await done({ id: r.serviceId, value: r.signingSecretOnce })
      }, s ? 'Yetkiler kaydedildi' : 'Servis eklendi') }}>
        {s ? null : <div className="grid gap-3 sm:grid-cols-2"><F label="Ad"><input required className={FIELD} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></F><F label="Tür"><Sel value={v.type} onChange={(type) => setV({ ...v, type })} options={SERVICE_TYPES.map((t) => [t, L(t)] as const)} /></F><F label="Ortam"><Sel value={v.environment} onChange={(environment) => setV({ ...v, environment })} options={['production', 'preview', 'development', 'test'].map((x) => [x, L(x)] as const)} /></F><F label="Günlük istek sınırı"><input required type="number" min={1} className={FIELD} value={v.daily} onChange={(e) => setV({ ...v, daily: Number(e.target.value) })} /></F><F label="Dakikada istek sınırı"><input required type="number" min={1} className={FIELD} value={v.minute} onChange={(e) => setV({ ...v, minute: Number(e.target.value) })} /></F></div>}
        <Check checked={v.tts} onChange={(tts) => setV({ ...v, tts })}>Seslendirme yapabilir</Check>
        <fieldset className="space-y-2"><legend className="mb-1 text-xs font-medium">İzinli sağlayıcılar</legend><Check checked={v.providers.includes('*')} onChange={(x) => setV({ ...v, providers: x ? ['*'] : [] })}>Tümü</Check>{v.providers.includes('*') ? null : <div className="grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2">{providers.map((p) => <Check key={p.id} checked={v.providers.includes(p.id)} onChange={(x) => setV({ ...v, providers: x ? [...v.providers, p.id] : v.providers.filter((y) => y !== p.id) })}>{p.name}</Check>)}</div>}</fieldset>
        <F label="İzinli modeller" hint="* tümü; ya da virgülle model kimlikleri"><input className={FIELD} value={v.models} onChange={(e) => setV({ ...v, models: e.target.value })} /></F>
        <Btn type="submit" kind="primary" busy={busy}>Kaydet</Btn>
      </form>
    </Modal>
  )
}

// ── İşlem geçmişi, uyarılar, güvenlik, ayarlar ────────────────────────────
export function IslemGecmisi() {
  const [type, setType] = useState('')
  const [before, setBefore] = useState<string | null>(null)
  const q = useApi<{ events: AuditEvent[] }>(`audit?type=${type}${before ? `&before=${encodeURIComponent(before)}` : ''}`)
  const { busy, act } = useAction()
  return (
    <Card title="İşlem geçmişi" hint="Kim, neyi, ne zaman değiştirdi. Anahtar değeri kaydedilmez." right={<><div className="w-40"><Sel label="Tür" value={type} onChange={(t) => { setType(t); setBefore(null) }} options={[['', 'Tümü'], ['provider', 'Sağlayıcı'], ['account', 'Hesap'], ['credential', 'Anahtar'], ['service', 'Servis'], ['quota', 'Kota'], ['routing', 'Yönlendirme'], ['settings', 'Ayar'], ['endpoint', 'Reddedilen işlem']]} /></div><Btn busy={busy} onClick={() => void act(() => download('export?kind=audit', 'api-islem-gecmisi', 'csv'))}>CSV</Btn></>}>
      <Load q={q}>{() => <><Table head={['Tarih', 'Kullanıcı', 'İşlem', 'Kayıt', 'Değişiklik', 'Sonuç']} empty="Kayıt yok.">{q.data!.events.map((e) => <tr key={e.id}><td className="whitespace-nowrap">{date(e.createdAt)}</td><td className="break-all text-xs">{e.actor}</td><td>{e.action}</td><td className="break-all text-xs">{e.resourceId}</td><td className="max-w-xs break-all text-xs">{e.after ? JSON.stringify(e.after).slice(0, 240) : '—'}</td><td><Badge s={e.outcome} /></td></tr>)}</Table><div className="mt-3 flex gap-2">{before ? <Btn onClick={() => setBefore(null)}>En yeniye dön</Btn> : null}{q.data!.events.length === 100 ? <Btn onClick={() => setBefore(q.data!.events.at(-1)!.createdAt)}>Daha eski</Btn> : null}</div></>}</Load>
    </Card>
  )
}

export function Uyarilar() {
  const q = useApi<{ alerts: Alert[] }>('alerts')
  const [all, setAll] = useState(false)
  const { busy, act } = useAction()
  const set = (id: string, status: string) => act(() => api('PATCH', `alerts/${id}`, { status })).then(() => q.reload())
  return (
    <Card title="Sistem uyarıları" hint="Denetim zamanlayıcıya bağlanana kadar yalnız «Şimdi denetle» ile çalışır." right={<><Check checked={all} onChange={setAll}>Çözülenleri göster</Check><Btn busy={busy} onClick={() => void act(() => api('POST', 'alerts/evaluate', {}), 'Denetim tamamlandı').then(() => q.reload())}>Şimdi denetle</Btn></>}>
      <Load q={q}>{() => <Table head={['Önem', 'Uyarı', 'Tekrar', 'Son', 'Durum', '']} empty="Uyarı yok.">{q.data!.alerts.filter((a) => all || a.status !== 'RESOLVED').map((a) => <tr key={a.id}><td><Badge s={a.severity}>{a.severity === 'CRITICAL' ? 'Kritik' : a.severity === 'WARNING' ? 'Uyarı' : 'Bilgi'}</Badge></td><td>{a.message}</td><td>{a.count}</td><td>{date(a.updatedAt)}</td><td><Badge s={a.status} /></td><td><div className="flex gap-2">{a.status === 'OPEN' ? <Btn busy={busy} onClick={() => void set(a.id, 'ACKNOWLEDGED')}>Gördüm</Btn> : null}{a.status !== 'RESOLVED' ? <Btn busy={busy} onClick={() => void set(a.id, 'RESOLVED')}>Çözüldü</Btn> : null}</div></td></tr>)}</Table>}</Load>
    </Card>
  )
}

type Sec = { flags: Record<string, boolean>; vault: { state: string; activeKekId?: string | null }; environment: string; legacy: Array<{ name: string; area: string; plan: string; configured: boolean }>; mediaStorage: boolean; access: { reauthMinutes: number } }
export function Guvenlik() {
  const q = useApi<Sec>('security')
  return (
    <Load q={q}>{() => {
      const d = q.data!
      return (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Erişim"><ul className="space-y-2 text-sm"><li>Yalnız süper yönetici girebilir; her istek sunucuda yeniden denetlenir.</li><li>Kritik işlemler son {d.access.reauthMinutes} dakikada yapılmış giriş ister.</li><li>İki adımlı doğrulama: bu projede altyapısı yok. Google hesabınızda açmanız önerilir.</li></ul></Card>
            <Card title="Kasa"><dl className="space-y-2 text-sm"><div className="flex justify-between"><dt>Ana şifreleme anahtarı</dt><dd><Badge tone={d.vault.state === 'READY' ? 'ok' : 'bad'}>{d.vault.state === 'READY' ? 'Tanımlı' : d.vault.state === 'NOT_CONFIGURED' ? 'Tanımlı değil' : 'Hatalı'}</Badge></dd></div><div className="flex justify-between"><dt>Sunucu ortamı</dt><dd>{L(d.environment)}</dd></div><div className="flex justify-between"><dt>Ses deposu (R2)</dt><dd><Badge tone={d.mediaStorage ? 'ok' : 'warn'}>{d.mediaStorage ? 'Hazır' : 'Tanımlı değil'}</Badge></dd></div></dl></Card>
          </div>
          <Card title="Özellik anahtarları" hint="Sunucu ortam değişkenleridir; panelden değiştirilemez."><Table head={['Ad', 'Durum']} empty="">{Object.entries(d.flags).map(([k, v]) => <tr key={k}><td className="font-mono text-xs">{k}</td><td><Badge tone={v ? (k === 'API_PAID_ROUTING_ENABLED' || k === 'API_CARD_RENTAL_ENABLED' ? 'bad' : 'ok') : 'mute'}>{v ? 'Açık' : 'Kapalı'}</Badge></td></tr>)}</Table></Card>
          <Card title="Eski ortam değişkenleri" hint="Yalnız adı ve tanımlı olup olmadığı. Hiçbiri taşınmadı veya silinmedi."><Table head={['Ad', 'Alan', 'Plan', 'Durum']} empty="">{d.legacy.map((x) => <tr key={x.name}><td className="font-mono text-xs">{x.name}</td><td>{x.area}</td><td>{x.plan === 'AŞAMALI' ? 'Aşamalı taşınabilir' : 'Yerinde kalır'}</td><td><Badge tone={x.configured ? 'ok' : 'mute'}>{x.configured ? 'Tanımlı' : 'Yok'}</Badge></td></tr>)}</Table></Card>
        </div>
      )
    }}</Load>
  )
}

type Set_ = { quotaWarnPercents: number[]; expiryWarnDays: number; circuitFailureThreshold: number; eventRetentionDays: number; cacheEnabled: boolean; staleAfterHours: number; unusualTrafficPerHour: number }
export function Ayarlar() {
  const q = useApi<{ settings: Set_; cache: { files: number; bytes: number; hits: number } }>('settings')
  return <Load q={q}>{() => <div className="space-y-4"><AyarForm key={JSON.stringify(q.data!.settings)} s={q.data!.settings} done={q.reload} /><Card title="Ses önbelleği"><p className="text-sm">{num(q.data!.cache.files)} dosya · {num(q.data!.cache.bytes / 1_048_576)} MB · {num(q.data!.cache.hits)} kez yeniden kullanıldı</p></Card></div>}</Load>
}
function AyarForm({ s, done }: { s: Set_; done: () => Promise<void> }) {
  const [v, setV] = useState({ ...s, warn: s.quotaWarnPercents.join(', ') })
  const { busy, act } = useAction()
  const N = (k: 'expiryWarnDays' | 'circuitFailureThreshold' | 'eventRetentionDays' | 'staleAfterHours' | 'unusualTrafficPerHour', label: string, min: number, max: number) => <F label={label}><input required type="number" min={min} max={max} className={FIELD} value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} /></F>
  return (
    <Card title="Eşikler ve saklama">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const { warn, ...rest } = v; void act(() => api('PUT', 'settings', { ...rest, quotaWarnPercents: warn.split(',').map(Number).filter((x) => x > 0) }), 'Ayarlar kaydedildi').then((ok) => { if (ok) void done() }) }}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><F label="Kota uyarı yüzdeleri"><input required className={FIELD} value={v.warn} onChange={(e) => setV({ ...v, warn: e.target.value })} /></F>{N('expiryWarnDays', 'Süre dolmadan uyar (gün)', 1, 90)}{N('circuitFailureThreshold', 'Devre kesici: art arda hata', 1, 20)}{N('eventRetentionDays', 'Defter saklama (gün)', 35, 730)}{N('staleAfterHours', 'Bakiye eski sayılır (saat)', 1, 720)}{N('unusualTrafficPerHour', 'Olağan dışı trafik (istek/saat)', 10, 100000)}</div>
        <Check checked={v.cacheEnabled} onChange={(cacheEnabled) => setV({ ...v, cacheEnabled })}>Aynı sesi yeniden üretme, önbellekten kullan</Check>
        <Btn type="submit" kind="primary" busy={busy}>Kaydet</Btn>
      </form>
    </Card>
  )
}
