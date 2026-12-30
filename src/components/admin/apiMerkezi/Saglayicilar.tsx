'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { AdminOsEmptyState } from '@/components/admin/os/AdminOsPageShell'
import { AdminSubTabs } from '@/components/admin/ui/AdminTabs'
import { AUTH_TYPES, COMMERCIAL, ENVIRONMENTS, OVERAGE, PLAN_TYPES } from '@/lib/apiCenter/types'
import { api, date, L, num, oneOf, unitLabel, useApi, useUrlParams } from './client'
import { isBroken, isKeyless } from './providerState'
import type { Account, ProviderDetail, ProviderListItem } from './types'
import { Badge, Btn, Card, Check, F, FIELD, Load, Modal, QuotaLine, Sel, Table, useAction } from './ui'

const opts = (list: readonly string[]) => list.map((x) => [x, L(x)] as const)
const ALL = ['', 'Tümü'] as const
const AUTH_LABEL: Record<string, string> = { API_KEY: 'API anahtarı', BEARER: 'Bearer token', BASIC: 'Basic', CUSTOM_HEADER: 'Özel başlık', OAUTH2: 'OAuth 2.0', SERVICE_ACCOUNT: 'Servis hesabı', HMAC: 'HMAC imza', ACCESS_KEY_SECRET: 'Access Key + Secret' }
const lastHealth = (p: ProviderListItem) => p.accounts.find((a) => a.lastHealthStatus)?.lastHealthStatus ?? null
const keyState = (p: ProviderListItem) => (p.accounts.some((a) => a.credentials.some((c) => c.status === 'ACTIVE')) ? 'ACTIVE' : p.accounts.some((a) => a.credentials.some((c) => c.status === 'INVALID')) ? 'INVALID' : 'NOT_CONFIGURED')
const quotaRatio = (p: ProviderListItem) => Math.max(-1, ...p.quotas.filter((q) => q.state && q.limitAmount > 0 && !['SECOND', 'MINUTE', 'CONCURRENT'].includes(q.period)).map((q) => (q.state!.effectiveUsed + q.state!.reserved) / q.limitAmount))

/** Filtrelerin adres çubuğundaki adları: ?ara= ?kategori= ?plan= ?durum= ?ortam= ?ucret= ?lisans= ?kota= ?anahtar= ?adaptor= ?saglik= (+ ?gorunum= ?saglayici=). */
const URL_KEY = { text: 'ara', category: 'kategori', plan: 'plan', active: 'durum', environment: 'ortam', free: 'ucret', commercial: 'lisans', quota: 'kota', key: 'anahtar', adapter: 'adaptor', health: 'saglik' } as const
type Filters = Record<keyof typeof URL_KEY, string>
const ADAPTER_STATES = ['ADAPTER_REQUIRED', 'READY', 'VERIFIED'] as const
const SLUG_RE = /^[a-z0-9-]{2,48}$/
const PROVIDER_ID_RE = /^[A-Za-z0-9_.:-]{1,128}$/
/** Adresten okunan filtreler doğrulanır: tanınmayan değer filtre sayılmaz. */
const filtersFromUrl = (get: (k: string) => string | null): Filters => ({
  text: (get(URL_KEY.text) ?? '').slice(0, 80), category: SLUG_RE.test(get(URL_KEY.category) ?? '') ? get(URL_KEY.category)! : '', plan: oneOf(PLAN_TYPES, get(URL_KEY.plan)), active: oneOf(['true', 'false'], get(URL_KEY.active)),
  environment: oneOf(ENVIRONMENTS, get(URL_KEY.environment)), free: oneOf(['free', 'paid'], get(URL_KEY.free)), commercial: oneOf(COMMERCIAL, get(URL_KEY.commercial)), quota: oneOf(['ok', 'low', 'none'], get(URL_KEY.quota)),
  key: oneOf(['ACTIVE', 'INVALID', 'NOT_CONFIGURED', 'KEYLESS'], get(URL_KEY.key)), health: oneOf(['sorunlu'], get(URL_KEY.health)), adapter: oneOf(ADAPTER_STATES, get(URL_KEY.adapter)),
})

export function Saglayicilar() {
  const q = useApi<{ providers: ProviderListItem[] }>('providers')
  const cats = useApi<{ categories: Array<{ slug: string; name: string; sensitive: boolean }> }>('categories')
  const url = useUrlParams()
  const [view, setViewState] = useState<'kart' | 'tablo'>(() => oneOf(['kart', 'tablo'] as const, url.get('gorunum')) || 'kart')
  const [f, setF] = useState<Filters>(() => filtersFromUrl(url.get))
  const [startOpen] = useState(() => Object.values(f).some(Boolean))
  const [open, setOpenState] = useState<string | null>(null)
  const [dialog, setDialog] = useState<'katalog' | 'ozel' | 'kategori' | null>(null)
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const setView = (v: 'kart' | 'tablo') => { setViewState(v); url.write({ gorunum: v === 'kart' ? null : v }) }
  const setOpen = (id: string | null) => { setOpenState(id); url.write({ saglayici: id }) }
  // Filtre değişince adres güncellenir (yazarken her tuşta değil, kısa bir beklemeyle).
  const { write } = url
  useEffect(() => {
    const t = setTimeout(() => write(Object.fromEntries((Object.keys(URL_KEY) as Array<keyof Filters>).map((k) => [URL_KEY[k], f[k].trim() || null]))), 300)
    return () => clearTimeout(t)
  }, [f, write])
  // ?saglayici= yalnız okunan listede varsa açılır; yoksa adresten silinir.
  const wanted = useRef(url.get('saglayici'))
  useEffect(() => {
    const id = wanted.current
    if (!q.data || id === null) return
    wanted.current = null
    if (PROVIDER_ID_RE.test(id) && q.data.providers.some((p) => p.id === id)) setOpenState(id)
    else write({ saglayici: null })
  }, [q.data, write])
  // ?kategori= okunan kategorilerde yoksa filtre sayılmaz.
  useEffect(() => {
    if (cats.data && f.category && !cats.data.categories.some((c) => c.slug === f.category)) setF((x) => ({ ...x, category: '' }))
  }, [cats.data, f.category])
  const list = useMemo(() => (q.data?.providers ?? []).filter((p) => {
    const r = quotaRatio(p)
    return (!f.text || `${p.name} ${p.id}`.toLocaleLowerCase('tr').includes(f.text.toLocaleLowerCase('tr'))) && (!f.category || p.category === f.category) && (!f.plan || p.accounts.some((a) => a.planType === f.plan))
      && (!f.active || String(p.enabled) === f.active) && (!f.environment || p.accounts.some((a) => a.environment === f.environment)) && (!f.commercial || p.accounts.some((a) => a.commercialUse === f.commercial))
      && (!f.free || (f.free === 'free' ? p.freeStatuses.some((x) => ['FREE', 'FREE_QUOTA', 'CREDIT'].includes(x)) : p.freeStatuses.includes('PAID')))
      && (!f.quota || (f.quota === 'none' ? r < 0 : f.quota === 'low' ? r >= 0.7 : r >= 0 && r < 0.7)) && (!f.key || (f.key === 'KEYLESS' ? isKeyless(p) : keyState(p) === f.key)) && (!f.health || isBroken(p, Date.now())) && (!f.adapter || p.adapterState === f.adapter)
  }), [q.data, f])
  const catName = (s: string) => cats.data?.categories.find((c) => c.slug === s)?.name ?? s
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AdminSubTabs items={[{ id: 'kart', label: 'Kart' }, { id: 'tablo', label: 'Tablo' }]} value={view} onChange={setView} />
        <div className="flex flex-wrap gap-2"><Btn onClick={() => setDialog('kategori')}>Kategori ekle</Btn><Btn onClick={() => setDialog('ozel')}>Özel sağlayıcı</Btn><Btn kind="primary" onClick={() => setDialog('katalog')}>Katalogdan ekle</Btn></div>
      </div>
      <details open={startOpen || undefined} className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-3">
        <summary className="cursor-pointer text-sm font-medium">Filtreler ({list.length})</summary>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-5">
          <F label="Ara"><input className={FIELD} value={f.text} onChange={(e) => set('text')(e.target.value)} /></F>
          <F label="Kategori"><Sel value={f.category} onChange={set('category')} options={[ALL, ...(cats.data?.categories ?? []).map((c) => [c.slug, c.name] as const)]} /></F>
          <F label="Plan"><Sel value={f.plan} onChange={set('plan')} options={[ALL, ...opts(PLAN_TYPES)]} /></F>
          <F label="Durum"><Sel value={f.active} onChange={set('active')} options={[ALL, ['true', 'Açık'], ['false', 'Kapalı']]} /></F>
          <F label="Ortam"><Sel value={f.environment} onChange={set('environment')} options={[ALL, ...opts(ENVIRONMENTS)]} /></F>
          <F label="Ücret"><Sel value={f.free} onChange={set('free')} options={[ALL, ['free', 'Ücretsiz hakkı var'], ['paid', 'Ücretli modeli var']]} /></F>
          <F label="Ticari lisans"><Sel value={f.commercial} onChange={set('commercial')} options={[ALL, ...opts(COMMERCIAL)]} /></F>
          <F label="Kota"><Sel value={f.quota} onChange={set('quota')} options={[ALL, ['ok', 'Yeterli'], ['low', 'Azalan / bitmiş'], ['none', 'Tanımsız']]} /></F>
          <F label="Anahtar"><Sel value={f.key} onChange={set('key')} options={[ALL, ['ACTIVE', 'Etkin'], ['INVALID', 'Geçersiz'], ['NOT_CONFIGURED', 'Yok'], ['KEYLESS', 'Etkin anahtarı yok']]} /></F>
          <F label="Sağlık"><Sel value={f.health} onChange={set('health')} options={[ALL, ['sorunlu', 'Sorunlu']]} /></F>
          <F label="Adaptör"><Sel value={f.adapter} onChange={set('adapter')} options={[ALL, ...opts(ADAPTER_STATES)]} /></F>
        </div>
      </details>
      <Load q={q}>{() => !q.data!.providers.length ? <AdminOsEmptyState title="Sağlayıcı yok" description="Katalogdan ekleyin. Eklenen sağlayıcı kapalı ve anahtarsız gelir; hiçbir çağrı yapılmaz." />
        : view === 'kart' ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((p) => (
              <button key={p.id} type="button" onClick={() => setOpen(p.id)} className="min-w-0 space-y-3 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4 text-left hover:border-slate-400">
                <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate font-semibold">{p.name}</p><p className="text-xs text-[rgb(var(--color-muted))]">{catName(p.category)}</p></div><Badge tone={p.enabled ? 'ok' : 'mute'}>{p.enabled ? 'Açık' : 'Kapalı'}</Badge></div>
                <div className="flex flex-wrap gap-1.5"><Badge s={p.adapterState} /><Badge s={keyState(p)}>{keyState(p) === 'ACTIVE' ? 'Anahtar etkin' : undefined}</Badge>{lastHealth(p) ? <Badge s={lastHealth(p)} /> : null}<Badge s={p.accounts[0]?.commercialUse ?? 'UNKNOWN'}>{p.accounts[0] ? undefined : 'Hesap yok'}</Badge>{p.turkishSupport !== 'YES' ? <Badge tone="warn">Türkçe: {L(p.turkishSupport)}</Badge> : null}</div>
                <p className="text-xs text-[rgb(var(--color-muted))]">{p.modelCount} model · {p.voiceCount} ses · {p.accounts.length} hesap</p>
                {p.quotas.slice(0, 2).map((x) => <QuotaLine key={x.id} q={x} />)}
              </button>
            ))}
          </div>
        ) : (
          <Card><Table head={['Sağlayıcı', 'Kategori', 'Durum', 'Adaptör', 'Anahtar', 'Plan', 'Lisans', 'Son test', '']} empty="Filtreye uyan sağlayıcı yok.">
            {list.map((p) => <tr key={p.id}><td className="font-medium">{p.name}</td><td>{catName(p.category)}</td><td><Badge tone={p.enabled ? 'ok' : 'mute'}>{p.enabled ? 'Açık' : 'Kapalı'}</Badge></td><td><Badge s={p.adapterState} /></td><td><Badge s={keyState(p)} /></td><td>{L(p.accounts[0]?.planType)}</td><td>{p.accounts[0] ? <Badge s={p.accounts[0].commercialUse} /> : '—'}</td><td>{lastHealth(p) ? <Badge s={lastHealth(p)} /> : 'Yapılmadı'}</td><td><Btn onClick={() => setOpen(p.id)}>Aç</Btn></td></tr>)}
          </Table></Card>
        )}</Load>
      {open ? <Detay id={open} onClose={() => { setOpen(null); void q.reload() }} /> : null}
      {dialog === 'katalog' ? <Katalog onClose={() => setDialog(null)} done={q.reload} /> : null}
      {dialog === 'ozel' ? <OzelSaglayici categories={cats.data?.categories ?? []} onClose={() => setDialog(null)} done={q.reload} /> : null}
      {dialog === 'kategori' ? <YeniKategori onClose={() => setDialog(null)} done={cats.reload} /> : null}
    </div>
  )
}

type Template = { id: string; name: string; description: string; turkish: string; commercialUse: string; overage: string; installed: boolean; adapterState: string; notes: string; links: Record<string, string | undefined>; quotas: Array<{ name: string; metric: string; limit: number }> }
function Katalog({ onClose, done }: { onClose: () => void; done: () => Promise<void> }) {
  const q = useApi<{ checkedAt: string; templates: Template[] }>('catalog')
  const [sel, setSel] = useState<string[]>([])
  const { busy, act } = useAction()
  return (
    <Modal wide title="Katalogdan sağlayıcı ekle" onClose={onClose}>
      <Load q={q}>{() => (
        <>
          <p className="text-sm text-[rgb(var(--color-muted))]">Bilgiler resmî belgelerden {q.data!.checkedAt} tarihinde okundu; canlı değer değildir. Sağlayıcılar kapalı eklenir.</p>
          <ul className="divide-y divide-[rgb(var(--color-border))]">
            {q.data!.templates.map((t) => (
              <li key={t.id} className="py-3">
                <Check checked={t.installed || sel.includes(t.id)} disabled={t.installed} onChange={(v) => setSel((s) => (v ? [...s, t.id] : s.filter((x) => x !== t.id)))}>
                  <span className="font-medium">{t.name}</span> {t.installed ? <Badge tone="mute">Ekli</Badge> : null} <Badge s={t.adapterState} /> <Badge s={t.commercialUse} /> <Badge tone={t.turkish === 'YES' ? 'ok' : 'warn'}>Türkçe: {L(t.turkish)}</Badge>
                  <span className="mt-1 block text-xs text-[rgb(var(--color-muted))]">{t.notes}</span>
                  {t.quotas.length ? <span className="mt-1 block text-xs">{t.quotas.map((x) => `${x.name}: ${num(x.limit)} ${unitLabel(x.metric)}`).join(' · ')}</span> : null}
                </Check>
                <Links links={t.links} />
              </li>
            ))}
          </ul>
          <div className="sticky -bottom-4 -mb-4 flex justify-end gap-2 bg-[rgb(var(--color-card))] py-4"><Btn onClick={() => setSel(q.data!.templates.filter((t) => !t.installed).map((t) => t.id))}>Tümünü seç</Btn><Btn kind="primary" busy={busy} disabled={!sel.length} onClick={() => void act(() => api('POST', 'catalog/install', { ids: sel }), 'Sağlayıcılar eklendi').then(async (ok) => { if (ok) { await done(); onClose() } })}>{sel.length} sağlayıcı ekle</Btn></div>
        </>
      )}</Load>
    </Modal>
  )
}
const LINK_LABEL: Record<string, string> = { docs: 'Belgeler', pricing: 'Fiyatlar', terms: 'Koşullar', console: 'Konsol', website: 'Site', portal: 'Geliştirici', support: 'Destek', status: 'Durum' }
function Links({ links }: { links: Record<string, string | undefined> }) {
  return <p className="mt-1 flex flex-wrap gap-3 text-xs">{Object.entries(links).filter(([, u]) => u?.startsWith('https://')).map(([k, u]) => <a key={k} className="underline" href={u} target="_blank" rel="noopener noreferrer">{LINK_LABEL[k] ?? k}</a>)}</p>
}

function YeniKategori({ onClose, done }: { onClose: () => void; done: () => Promise<void> }) {
  const [v, setV] = useState({ slug: '', name: '', sensitive: false })
  const { busy, act } = useAction()
  return (
    <Modal title="Kategori ekle" onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void act(() => api('POST', 'categories', { ...v, units: ['REQUEST'] }), 'Kategori eklendi').then(async (ok) => { if (ok) { await done(); onClose() } }) }}>
        <F label="Ad"><input required className={FIELD} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></F>
        <F label="Kısa ad" hint="küçük harf, rakam ve tire"><input required pattern="[a-z0-9\-]{2,48}" className={FIELD} value={v.slug} onChange={(e) => setV({ ...v, slug: e.target.value })} /></F>
        <Check checked={v.sensitive} onChange={(sensitive) => setV({ ...v, sensitive })}>Hassas (altyapı, kimlik veya finans)</Check>
        <Btn type="submit" kind="primary" busy={busy}>Ekle</Btn>
      </form>
    </Modal>
  )
}

function OzelSaglayici({ categories, onClose, done }: { categories: Array<{ slug: string; name: string }>; onClose: () => void; done: () => Promise<void> }) {
  const [step, setStep] = useState(0)
  const [v, setV] = useState({ id: '', name: '', category: 'tts', description: '', logoUrl: '', website: '', docs: '', pricing: '', terms: '', console: '', support: '', authType: 'API_KEY', authHeader: '', baseUrl: '', notes: '' })
  const set = (k: keyof typeof v) => (x: string) => setV((s) => ({ ...s, [k]: x }))
  const T = (k: keyof typeof v, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => <F label={label}><input className={FIELD} value={v[k]} onChange={(e) => set(k)(e.target.value)} {...extra} /></F>
  const { busy, act } = useAction()
  const save = () => act(async () => {
    const links = Object.fromEntries((['website', 'docs', 'pricing', 'terms', 'console', 'support'] as const).filter((k) => v[k]).map((k) => [k, v[k]]))
    await api('POST', 'providers', { id: v.id, name: v.name, category: v.category, description: v.description || null, logoUrl: v.logoUrl || null, links, authType: v.authType, authHeader: v.authHeader || null, baseUrl: v.baseUrl || null, allowedHosts: v.baseUrl ? [new URL(v.baseUrl).hostname] : [], notes: v.notes || null })
  }, 'Sağlayıcı kaydedildi').then(async (ok) => { if (ok) { await done(); onClose() } })
  const steps = ['Genel', 'Bağlantılar', 'Kimlik']
  return (
    <Modal title={`Özel sağlayıcı — ${steps[step]} (${step + 1}/${steps.length})`} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (step < 2) setStep(step + 1); else void save() }}>
        {step === 0 ? <>{T('name', 'Ad', { required: true })}{T('id', 'Kısa ad', { required: true, pattern: '[a-z0-9][a-z0-9\\-]{1,62}', placeholder: 'ornek-saglayici' })}<F label="Kategori"><Sel value={v.category} onChange={set('category')} options={categories.map((c) => [c.slug, c.name] as const)} /></F>{T('description', 'Açıklama')}{T('logoUrl', 'Logo adresi', { type: 'url' })}</> : null}
        {step === 1 ? <>{T('website', 'Web sitesi', { type: 'url' })}{T('docs', 'Belgeler', { type: 'url' })}{T('console', 'Konsol', { type: 'url' })}{T('pricing', 'Fiyat sayfası', { type: 'url' })}{T('terms', 'Kullanım koşulları', { type: 'url' })}{T('support', 'Destek', { type: 'url' })}</> : null}
        {step === 2 ? <><F label="Kimlik türü"><Sel value={v.authType} onChange={set('authType')} options={AUTH_TYPES.map((a) => [a, AUTH_LABEL[a] ?? a] as const)} /></F>{T('authHeader', 'Başlık adı (gerekiyorsa)')}{T('baseUrl', 'API adresi', { type: 'url', placeholder: 'https://' })}{T('notes', 'Notlar')}<p className="rounded-lg bg-amber-500/10 p-2 text-xs">Özel sağlayıcı kayıt olarak eklenir. Adaptörü yazılana kadar «Adaptör gerekli» durumunda kalır ve çağrı yapılamaz.</p></> : null}
        <div className="flex justify-between gap-2"><Btn disabled={step === 0} onClick={() => setStep(step - 1)}>Geri</Btn><Btn type="submit" kind="primary" busy={busy}>{step < 2 ? 'İleri' : 'Kaydet'}</Btn></div>
      </form>
    </Modal>
  )
}

// ── Sağlayıcı ayrıntısı ───────────────────────────────────────────────────
function Detay({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useApi<ProviderDetail>(`providers/${id}`)
  const [tab, setTab] = useState<'genel' | 'hesaplar' | 'testler' | 'kotalar' | 'modeller'>('genel')
  const { busy, act } = useAction()
  const save = (run: () => Promise<unknown>, msg: string) => act(run, msg).then(async (ok) => { if (ok) await q.reload(); return ok })
  return (
    <Modal wide title={q.data?.provider.name ?? 'Sağlayıcı'} onClose={onClose}>
      <AdminSubTabs value={tab} onChange={setTab} items={[{ id: 'genel', label: 'Genel' }, { id: 'hesaplar', label: 'Hesaplar' }, { id: 'testler', label: 'Testler' }, { id: 'kotalar', label: 'Kotalar' }, { id: 'modeller', label: 'Modeller' }]} />
      <Load q={q}>{() => {
        const d = q.data!
        const p = d.provider
        if (tab === 'genel') return (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-1.5"><Badge s={p.adapterState} /><Badge tone={p.enabled ? 'ok' : 'mute'}>{p.enabled ? 'Açık' : 'Kapalı'}</Badge><Badge tone={p.turkishSupport === 'YES' ? 'ok' : 'warn'}>Türkçe: {L(p.turkishSupport)}</Badge></div>
            {p.description ? <p>{p.description}</p> : null}
            {p.notes ? <p className="rounded-lg bg-slate-500/10 p-3 text-xs">{p.notes}</p> : null}
            <Links links={p.links} />
            <dl className="grid gap-2 text-xs sm:grid-cols-2"><div>Kimlik türü: {AUTH_LABEL[p.authType] ?? p.authType}</div><div>Belge kontrolü: {p.docsCheckedAt ?? 'Yapılmadı'}</div><div>API adresi: <span className="break-all">{p.baseUrl ?? 'Bölgeye göre'}</span></div><div>Gerçek çağrıyla doğrulama: {p.adapterVerifiedAt ? date(p.adapterVerifiedAt) : 'Yapılmadı'}</div></dl>
            <Btn kind={p.enabled ? 'danger' : 'primary'} busy={busy} onClick={() => void save(() => api('PATCH', `providers/${id}`, { enabled: !p.enabled }), p.enabled ? 'Sağlayıcı kapatıldı' : 'Sağlayıcı açıldı')}>{p.enabled ? 'Sağlayıcıyı kapat' : 'Sağlayıcıyı aç'}</Btn>
          </div>
        )
        if (tab === 'hesaplar') return <Hesaplar d={d} save={save} busy={busy} />
        if (tab === 'testler') return <Testler d={d} reload={q.reload} />
        if (tab === 'kotalar') return <div className="space-y-4">{d.quotas.length ? d.quotas.map((x) => <div key={x.id} className="space-y-2"><QuotaLine q={x} />{!x.verifiedAt ? <Btn busy={busy} onClick={() => void save(() => api('PATCH', `quotas/${x.id}`, { confirmLimit: true }), 'Limit doğrulandı')}>Sağlayıcı panelinde kontrol ettim, doğrula</Btn> : null}</div>) : <p className="text-sm">Kota tanımlı değil. Ücretsiz hak tanımlanmadan üretimde kullanılmaz.</p>}</div>
        return <Table head={['Model', 'Kimlik', 'Birim', 'Ücret', 'Durum']} empty="Model yok.">{d.models.map((m) => <tr key={m.id}><td>{m.name}</td><td className="break-all text-xs">{m.modelId}</td><td>{unitLabel(m.billingUnit)}</td><td><Badge s={m.freeStatus} /></td><td><Badge s={m.status} /></td></tr>)}</Table>
      }}</Load>
    </Modal>
  )
}

type Save = (run: () => Promise<unknown>, msg: string) => Promise<boolean>
function Hesaplar({ d, save, busy }: { d: ProviderDetail; save: Save; busy: boolean }) {
  const [n, setN] = useState({ label: 'Ana hesap', environment: 'production', ownerLabel: '' })
  const [cfg, setCfg] = useState<Record<string, string>>({})
  return (
    <div className="space-y-4">
      {d.accounts.map((a) => <HesapKarti key={a.id} a={a} d={d} save={save} busy={busy} />)}
      <Card title="Yeni hesap" hint="Kapalı, yalnız ücretsiz ve elle kullanımda başlar">
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void save(() => api('POST', 'accounts', { providerId: d.provider.id, label: n.label, environment: n.environment, ownerLabel: n.ownerLabel || null, config: cfg }), 'Hesap eklendi') }}>
          <F label="Etiket"><input required className={FIELD} value={n.label} onChange={(e) => setN({ ...n, label: e.target.value })} /></F>
          <F label="Ortam"><Sel value={n.environment} onChange={(environment) => setN({ ...n, environment })} options={opts(ENVIRONMENTS)} /></F>
          <F label="Hesap sahibi"><input className={FIELD} value={n.ownerLabel} onChange={(e) => setN({ ...n, ownerLabel: e.target.value })} /></F>
          {d.configFields.map((c) => <F key={c.key} label={c.label}><input required={c.required} placeholder={c.placeholder} className={FIELD} value={cfg[c.key] ?? ''} onChange={(e) => setCfg({ ...cfg, [c.key]: e.target.value })} /></F>)}
          <div className="self-end"><Btn type="submit" kind="primary" busy={busy}>Hesap ekle</Btn></div>
        </form>
      </Card>
    </div>
  )
}
function HesapKarti({ a, d, save, busy }: { a: Account; d: ProviderDetail; save: Save; busy: boolean }) {
  const pick = { planType: a.planType, commercialUse: a.commercialUse, commercialSource: a.commercialSource ?? '', overage: a.overage, freeOnly: a.freeOnly, automaticUse: a.automaticUse, fallbackAllowed: a.fallbackAllowed, priority: a.priority, timeoutMs: a.timeoutMs, maxRetries: a.maxRetries, healthIntervalMinutes: a.healthIntervalMinutes, enabled: a.enabled, config: a.config }
  const [v, setV] = useState(pick)
  const up = (x: Partial<typeof v>) => setV((s) => ({ ...s, ...x }))
  const n = (k: 'priority' | 'timeoutMs' | 'maxRetries' | 'healthIntervalMinutes', label: string, min: number, max: number) => <F label={label}><input type="number" min={min} max={max} className={FIELD} value={v[k]} onChange={(e) => up({ [k]: Number(e.target.value) })} /></F>
  const open = a.circuitOpenUntil && Date.parse(a.circuitOpenUntil) > Date.now()
  return (
    <Card title={`${a.label} · ${L(a.environment)}`} hint={<>Son başarı: {date(a.lastSuccessAt)} {open ? <Badge tone="bad">Devre kesici açık: {date(a.circuitOpenUntil)}</Badge> : null}</>}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void save(() => api('PATCH', `accounts/${a.id}`, { ...v, commercialSource: v.commercialSource || null }), 'Hesap kaydedildi') }}>
        <div className="grid gap-3 sm:grid-cols-3">
          <F label="Plan"><Sel value={v.planType} onChange={(planType) => up({ planType: planType as typeof v.planType })} options={opts(PLAN_TYPES)} /></F>
          <F label="Ticari kullanım"><Sel value={v.commercialUse} onChange={(x) => up({ commercialUse: x as typeof v.commercialUse })} options={opts(COMMERCIAL)} /></F>
          <F label="Kota bitince"><Sel value={v.overage} onChange={(x) => up({ overage: x as typeof v.overage })} options={opts(OVERAGE)} /></F>
          {d.configFields.map((c) => <F key={c.key} label={c.label}><input className={FIELD} value={(v.config as Record<string, string>)[c.key] ?? ''} onChange={(e) => up({ config: { ...v.config, [c.key]: e.target.value } })} /></F>)}
          {n('priority', 'Öncelik (küçük önce)', 0, 1000)}{n('timeoutMs', 'Zaman aşımı (ms)', 1000, 120000)}{n('maxRetries', 'Yeniden deneme', 0, 3)}{n('healthIntervalMinutes', 'Sağlık denetimi (dk, 0 kapalı)', 0, 10080)}
          <F label="Lisans dayanağı"><input className={FIELD} value={v.commercialSource} onChange={(e) => up({ commercialSource: e.target.value })} /></F>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Check checked={v.enabled} onChange={(enabled) => up({ enabled })}>Hesap açık</Check>
          <Check checked={v.freeOnly} onChange={(freeOnly) => up({ freeOnly })}>Yalnız ücretsiz kullan (ücretli yasak)</Check>
          <Check checked={v.automaticUse} onChange={(automaticUse) => up({ automaticUse })}>Otomatik yönlendirmede kullan</Check>
          <Check checked={v.fallbackAllowed} onChange={(fallbackAllowed) => up({ fallbackAllowed })}>Yedek olarak kullanılabilir</Check>
        </div>
        {a.environment === 'production' && v.enabled && v.commercialUse !== 'ALLOWED' ? <p className="rounded-lg bg-amber-500/10 p-2 text-xs">Ticari kullanım izni doğrulanmadan bu hesap üretimde çağrı almaz.</p> : null}
        <Btn type="submit" kind="primary" busy={busy}>Kaydet</Btn>
      </form>
    </Card>
  )
}

const CHECKS = [['connection', 'Bağlantı ve anahtar'], ['models', 'Modelleri getir'], ['voices', 'Sesleri getir'], ['balance', 'Kullanım / bakiye']] as const
function Testler({ d, reload }: { d: ProviderDetail; reload: () => Promise<void> }) {
  const keys = d.credentials.filter((c) => c.status !== 'REVOKED').flatMap((c) => c.versions.filter((v) => v.state === 'ACTIVE' || v.state === 'STAGED').map((v) => ({ c, v })))
  const [key, setKey] = useState(keys[0]?.v.id ?? '')
  const [text, setText] = useState('Merhaba, burası NaHaber.')
  const [model, setModel] = useState(d.models[0]?.modelId ?? '')
  const [voice, setVoice] = useState(d.voices[0]?.voiceId ?? '')
  const [ack, setAck] = useState(false)
  const [result, setResult] = useState<{ kind: string; status: string; note?: string } | null>(null)
  const [audio, setAudio] = useState<string | null>(null)
  const { busy, act } = useAction()
  // Site güvenlik politikası data: sesini engeller; blob adresi kullanılır ve iş bitince bırakılır.
  useEffect(() => () => { if (audio) URL.revokeObjectURL(audio) }, [audio])
  const k = keys.find((x) => x.v.id === key) ?? keys[0]
  if (!Object.values(d.tests).some(Boolean)) return <p className="text-sm">Bu sağlayıcının adaptörü yok; test yapılamaz.</p>
  if (!k) return <p className="text-sm">Önce «Güvenli Anahtar Kasası» bölümünden anahtar ekleyin.</p>
  const target = { accountId: k.c.accountId, credentialId: k.c.id, versionId: k.v.id }
  const account = d.accounts.find((a) => a.id === k.c.accountId)
  const m = d.models.find((x) => x.modelId === model)
  const chars = [...text].length
  return (
    <div className="space-y-4">
      <F label="Anahtar"><Sel value={k.v.id} onChange={setKey} options={keys.map((x) => [x.v.id, `${x.c.label} · v${x.v.version} · ${L(x.v.state)} · ${x.v.maskedHint}`] as const)} /></F>
      <Card title="Üretim yapmayan testler">
        <div className="flex flex-wrap gap-2">{CHECKS.map(([kind, label]) => <Btn key={kind} disabled={!d.tests[kind]} title={d.tests[kind] ? undefined : 'Sağlayıcı bu bilgiyi API ile vermiyor'} busy={busy} onClick={() => void act(async () => {
          const r = await api<{ result: { status: string; httpStatus: number | null; latencyMs: number; data?: Record<string, unknown> } }>('POST', 'tests/check', { kind, ...target })
          setResult({ kind: label, status: r.result.status, note: `${r.result.httpStatus ? `HTTP ${r.result.httpStatus} · ` : ''}${r.result.latencyMs} ms${r.result.data ? ` · ${JSON.stringify(r.result.data)}` : ''}` })
          await reload()
        })}>{label}</Btn>)}</div>
      </Card>
      {d.tests.synthesize ? <Card title="Seslendirme testi" hint="Gerçek kota tüketir. Tek istek, en çok 200 karakter.">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void act(async () => {
          setAudio(null)
          const r = await api<{ result: { audioBase64: string | null; contentType: string; units: number; unit: string; unitsState: string; provider: string; model: string; voice: string | null } }>('POST', 'tests/synthesize', { ...target, model, ...(voice ? { voice } : {}), text, consumptionAcknowledged: true, attemptId: crypto.randomUUID() })
          setResult({ kind: 'Seslendirme', status: 'OK', note: `${r.result.model} · ${r.result.voice ?? 'varsayılan ses'} · ${num(r.result.units, 4)} ${unitLabel(r.result.unit)} (${L(r.result.unitsState)})` })
          if (r.result.audioBase64) setAudio(URL.createObjectURL(new Blob([Uint8Array.from(atob(r.result.audioBase64), (c) => c.charCodeAt(0))], { type: r.result.contentType })))
          await reload()
        }).then(() => setAck(false)) }}>
          <div className="grid gap-3 sm:grid-cols-2"><F label="Model"><Sel value={model} onChange={setModel} options={d.models.map((x) => [x.modelId, x.name] as const)} /></F><F label="Ses"><Sel value={voice} onChange={setVoice} options={[['', 'Varsayılan'], ...d.voices.map((x) => [x.voiceId, x.name] as const)]} /></F></div>
          <F label={`Metin (${chars}/200)`}><textarea maxLength={200} rows={2} className={`${FIELD} !h-auto py-2`} value={text} onChange={(e) => setText(e.target.value)} /></F>
          <p className="text-xs">Tahmini tüketim: 1 istek, {m?.unitsPerChar == null ? `${chars} karakter (birim karşılığı bilinmiyor)` : `${num(chars * m.unitsPerChar, 4)} ${unitLabel(m.billingUnit)}`}. {account?.commercialUse !== 'ALLOWED' ? 'Bu plan için ticari izin doğrulanmadı; çıkan ses yayınlanmamalı.' : ''}</p>
          <Check checked={ack} onChange={setAck}>Bu testin sağlayıcı kotamdan düşeceğini anladım</Check>
          <Btn type="submit" kind="primary" busy={busy} disabled={!ack || !text.trim() || !model}>Seslendir</Btn>
        </form>
        {audio ? <audio controls src={audio} className="mt-3 w-full" aria-label="Test sesi" /> : null}
      </Card> : null}
      {result ? <p role="status" className="text-sm">{result.kind}: <Badge s={result.status} /> <span className="break-all text-xs text-[rgb(var(--color-muted))]">{result.note}</span></p> : null}
      <Card title="Son denetimler"><Table head={['Tarih', 'Tür', 'Sonuç', 'Süre']} empty="Test yapılmadı.">{d.health.slice(0, 10).map((h) => <tr key={h.id}><td>{date(h.createdAt)}</td><td>{CHECKS.find((c) => c[0] === h.kind)?.[1] ?? h.kind}</td><td><Badge s={h.status} /></td><td>{h.latencyMs === null ? '—' : `${h.latencyMs} ms`}</td></tr>)}</Table></Card>
    </div>
  )
}
