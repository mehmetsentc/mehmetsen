'use client'

/** Bütün AI sağlayıcıları tek listede: durum, kalan hak, maliyet, bütçe onayı, anahtar girişi, video modelleri ve kayıt rehberi. */
import { useState } from 'react'
import type { AiService, AiServicesData } from '@/lib/apiCenter/admin/aiServices'
import { STATE_LABEL, type ServiceState, stateIn } from '@/lib/apiCenter/serviceState'
import { longVideoCost } from '@/lib/aiStudio/paid'
import { api, date, errorText, L, num, unitLabel, useApi, useUrlParams } from './client'
import { activeKey, connect, Ext } from './GorselVideo'
import { SecretInput } from './Kasa'
import { Badge, Btn, Card, Check, F, FIELD, Load, Meter, Modal, Sel, Table, useAction } from './ui'

const TONE: Record<ServiceState, 'ok' | 'warn' | 'bad' | 'mute'> = {
  READY_FREE: 'ok', READY_CREDIT: 'ok', VERIFICATION_REQUIRED: 'warn', LIMIT_REACHED: 'warn', PAID_APPROVAL_REQUIRED: 'warn', FAILED: 'bad', EXPIRED: 'bad', KEY_REQUIRED: 'mute', NOT_REGISTERED: 'mute', DISABLED: 'mute',
}
const LOCAL_KEY = 'anahtar-gerekmez'
const TRAINING = { YES: 'Gönderilen veri eğitimde kullanılabilir', NO: 'Eğitimde kullanılmaz', OPT_OUT: 'Hesap ayarından kapatılmazsa eğitimde kullanılabilir', UNKNOWN: 'Bilinmiyor' } as const
const CARD = { YES: 'Kart ister', NO: 'Kart istemez', UNKNOWN: 'Bilinmiyor' } as const
export const usd = (n: number) => `${n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: n > 0 && n < 0.1 ? 6 : 2 })} $`
const priceText = (m: AiService['models'][number]) => {
  if (m.price === null) return m.free === 'PAID' ? 'Bilinmiyor; kapalı' : 'Ücretsiz hak'
  if (m.price === 0) return 'Ücretsiz'
  if (m.unit === 'INPUT_TOKEN') return `${usd(m.price * 1e6)} / ${m.outPrice === null ? '?' : usd(m.outPrice * 1e6)} (1 milyon girdi / çıktı)`
  if (m.unit === 'CHARACTER') return `${usd(m.price * 1e6)} / 1 milyon karakter`
  if (m.unit === 'OUTPUT_TOKEN') return `${usd(m.price * 1e6)} / 1 milyon çıktı`
  return `${usd(m.price)} / ${unitLabel(m.unit)}`
}

export function AiServisleri() {
  const q = useApi<AiServicesData>('ai-services')
  const url = useUrlParams()
  const [tab, setTabState] = useState(url.get('gorunum') ?? 'servisler')
  const setTab = (t: string) => { setTabState(t); url.write({ gorunum: t === 'servisler' ? null : t }) }
  const [section, setSection] = useState('')
  const [state, setState] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  return (
    <Load q={q}>{() => {
      const d = q.data!
      // Birden çok iş yapan servis her kategorisinde, yalnız o işin modelleriyle görünür. Hazır olanlar önce.
      const groups = d.sections.filter((g) => !section || g.id === section)
        .map((g) => ({ ...g, list: d.services.filter((s) => s.sections.includes(g.id)).map((s) => ({ ...s, state: stateIn(s, g.operations) })).filter((s) => !state || s.state === state).sort((x, y) => Number(y.state.startsWith('READY')) - Number(x.state.startsWith('READY'))) }))
        .filter((g) => g.list.length)
      const current = d.services.find((s) => s.id === open)
      const ready = d.services.filter((s) => s.state === 'READY_FREE' || s.state === 'READY_CREDIT').length
      const month = d.services.reduce((n, s) => n + s.cost.month, 0)
      const approved = d.services.filter((s) => s.account?.paid)
      return (
        <div className="space-y-4">
          <div role="tablist" aria-label="Görünüm" className="flex flex-wrap gap-2">
            {[['servisler', 'Servisler'], ['video', 'Video modelleri'], ['kayit', 'Alınacak anahtarlar']].map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id!)} className={`rounded-lg border px-3 py-2 text-sm font-medium ${tab === id ? 'border-[rgb(var(--color-brand))] text-[rgb(var(--color-brand))]' : 'border-[rgb(var(--color-border))]'}`}>{label}</button>)}
          </div>
          {tab === 'servisler' ? (
            <>
              <Card>
                <dl className="grid gap-4 text-sm sm:grid-cols-4">
                  {[['Hazır servis', `${ready} / ${d.services.length}`], ['Bu ay ücretli harcama', usd(month)], ['Ücretli onay', approved.length ? approved.map((s) => s.name).join(', ') : 'Yok, bütçe 0 $'], ['Üretim motoru', d.flags.media && d.flags.metering ? 'Açık' : 'Kapalı']].map(([k, v]) => <div key={k}><dt className="text-xs text-[rgb(var(--color-muted))]">{k}</dt><dd className="mt-0.5 font-semibold">{v}</dd></div>)}
                </dl>
                {d.flags.media && d.flags.metering ? null : <p className="mt-3 text-sm text-[rgb(var(--color-muted))]">Anahtarları şimdiden girip sınayabilirsiniz. Üretim, yayında motor açılınca başlar.</p>}
                {approved.length && !d.flags.paid ? <p className="mt-3 text-sm text-[rgb(var(--color-muted))]">Bütçe onayı kayıtlı, ama ücretli yönlendirme yayında kapalı. Hiçbir ücretli çağrı yapılmaz.</p> : null}
              </Card>
              <div className="grid gap-3 sm:grid-cols-2 lg:max-w-xl">
                <Sel label="Kategori" value={section} onChange={setSection} options={[['', 'Bütün kategoriler'], ...d.sections.map((s) => [s.id, s.name] as const)]} />
                <Sel label="Durum" value={state} onChange={setState} options={[['', 'Bütün durumlar'], ...(Object.keys(STATE_LABEL) as ServiceState[]).map((s) => [s, STATE_LABEL[s]] as const)]} />
              </div>
              {groups.map((g) => (
                <section key={g.id} data-section={g.id} aria-label={g.name} className="space-y-2">
                  <h2 className="flex items-baseline justify-between gap-3 px-1"><span className="text-base font-semibold">{g.name}</span><span className="text-xs text-[rgb(var(--color-muted))]">{g.list.filter((s) => s.state.startsWith('READY')).length} / {g.list.length} hazır</span></h2>
                  <ul className="divide-y divide-[rgb(var(--color-border))] rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]">
                    {g.list.map((s) => {
                      const main = s.quotas.find((x) => !x.budget)
                      const models = s.models.filter((m) => g.operations.includes(m.operation as never)).map((m) => m.name)
                      return (
                        <li key={s.id}>
                          <button type="button" data-service={s.id} data-state={s.state} onClick={() => setOpen(s.id)} className="grid w-full gap-x-4 gap-y-2 px-4 py-3 text-left text-sm hover:bg-[rgb(var(--color-bg))] sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_10rem] sm:items-center">
                            <span className="min-w-0"><span className="block font-semibold">{s.name}</span><span className="block text-xs text-[rgb(var(--color-muted))]">{models.length ? `${models.slice(0, 4).join(', ')}${models.length > 4 ? ` ve ${models.length - 4} model daha` : ''}` : s.uses}</span></span>
                            <span className="min-w-0 text-xs">{main ? s.state === 'PAID_APPROVAL_REQUIRED' ? 'Bu işte ücretsiz hakkı yok' : <>{num(main.remaining, 1)} / {num(main.limit, 1)} {unitLabel(main.metric)} kaldı{main.measured === 'LOCAL_MEASURED' ? ' (bizim sayacımız)' : ''}</> : s.compute && s.balance && s.balance.remaining !== null ? <>{num(s.balance.remaining, 1)}{s.balance.granted ? ` / ${num(s.balance.granted, 1)}` : ''} {unitLabel(s.balance.metric)} kaldı</> : <>{s.freeKindLabel}{s.state.startsWith('READY') ? ', kalan bilinmiyor' : ''}</>}{s.cost.month > 0 ? <span className="block">Bu ay {usd(s.cost.month)}</span> : null}</span>
                            <span className="sm:text-right"><Badge tone={TONE[s.state]}>{STATE_LABEL[s.state]}</Badge></span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              ))}
              {groups.length ? null : <p className="px-1 py-6 text-sm text-[rgb(var(--color-muted))]">Bu filtreye uyan servis yok.</p>}
            </>
          ) : tab === 'video' ? <VideoTable rows={d.matrix} /> : <Guide services={d.services} open={setOpen} />}
          {current ? <Detail key={current.id} s={current} d={d} onClose={() => setOpen(null)} reload={q.reload} /> : null}
        </div>
      )
    }}</Load>
  )
}

const Row = ({ k, children }: { k: string; children: React.ReactNode }) => <div className="grid gap-1 py-2 text-sm sm:grid-cols-[11rem_minmax(0,1fr)]"><dt className="text-[rgb(var(--color-muted))]">{k}</dt><dd className="min-w-0 break-words">{children}</dd></div>

function Detail({ s, d, onClose, reload }: { s: AiService; d: AiServicesData; onClose: () => void; reload: () => Promise<void> }) {
  const { busy, act } = useAction()
  const [tried, setTried] = useState<string | null>(null)
  const [mode, setMode] = useState<'' | 'key' | 'budget'>('')
  const paidModels = s.models.filter((m) => m.free === 'PAID')
  const canTry = (['llm.generate', 'search.web', 'search.factcheck'] as const).find((o) => s.models.some((m) => m.operation === o && m.free !== 'PAID' && m.status === 'ACTIVE'))
  const save = (body: Record<string, unknown>, ok: string) => act(() => api('PATCH', `accounts/${s.account!.id}`, body), ok).then(() => reload())
  const saveConfig = (key: string, value: string, ok: string) => act(async () => {
    // Yapılandırma bütün olarak yazılır; başka ekranda değişen alan ezilmesin diye önce okunur.
    const p = await api<{ accounts: Array<{ id: string; config: Record<string, string> }> }>('GET', `providers/${s.id}`)
    await api('PATCH', `accounts/${s.account!.id}`, { config: { ...p.accounts.find((a) => a.id === s.account!.id)!.config, [key]: value } })
  }, ok).then(() => reload())
  const readBalance = () => act(async () => {
    const p = await api<Parameters<typeof activeKey>[0]>('GET', `providers/${s.id}`)
    const key = activeKey(p, s.account!.id)
    if (!key) throw new Error('Etkin anahtar yok.')
    const { result } = await api<{ result: { status: string } }>('POST', 'tests/check', { kind: 'balance', accountId: s.account!.id, credentialId: key.id })
    if (result.status !== 'OK') throw new Error(L(result.status))
  }, 'Okundu').then(() => reload())
  return (
    <Modal title={s.name} wide onClose={onClose}>
      <p className="flex flex-wrap items-center gap-2"><Badge tone={TONE[s.state]}>{STATE_LABEL[s.state]}</Badge><span className="text-sm text-[rgb(var(--color-muted))]">{s.uses}</span></p>
      {s.waiting ? <p className="text-sm">{s.waiting}</p> : null}
      {s.compute ? <p className="text-sm">{s.id === 'vast-ai' ? 'Bağlamak ve bütçe onaylamak kart kiralamaz. Kart yalnız AI Stüdyo’da siz ilanı ve en yüksek tutarı onaylayınca açılır.' : 'Şu an yalnız anahtar ve kalan hak okunur. Stüdyodan üretim henüz bağlı değil; bağlamak iş başlatmaz.'}</p> : null}
      {s.managedBy ? <p className="text-sm">Anahtarı ve bütçesi <a className="font-medium text-[rgb(var(--color-brand))] hover:underline" href={s.managedBy.href}>{s.managedBy.name}</a> ekranında yönetilir.</p> : null}
      {s.external ? <p className="text-sm">Haber seslendirmesi bu servisi yayındaki ayarlardan kullanıyor. Kalan hak «Seslendirme» ekranında izlenir.</p> : s.envKey && !s.keyHint ? <p className="text-sm">Haber hattı bu servisi zaten kullanıyor. Yeni hesap açmadan, elinizdeki anahtarı buraya da girebilirsiniz.</p> : null}
      {mode === 'key' ? <KeyForm s={s} env={d.environment} done={async () => { setMode(''); await reload() }} cancel={() => setMode('')} /> : mode === 'budget' ? <BudgetForm s={s} done={async () => { setMode(''); await reload() }} cancel={() => setMode('')} /> : (
        <div className="flex flex-wrap gap-2">
          {s.linkable ? <Btn kind={s.keyHint || s.account ? 'ghost' : 'primary'} onClick={() => setMode('key')}>{s.keyless ? (s.account ? 'Bağlantı ayarları' : 'Bağla') : s.keyHint ? 'Anahtarı değiştir' : 'Anahtar gir'}</Btn> : null}
          {canTry && s.account && s.state.startsWith('READY') ? <Btn busy={busy} onClick={() => void act(async () => { const r = await api<{ ok: boolean; text?: string; message?: string; model?: string }>('POST', `ai-services/${s.id}/try`, { operation: canTry }); setTried(r.ok ? `${r.model}: ${r.text}` : r.message ?? 'Yanıt gelmedi'); await reload() })}>Ücretsiz dene</Btn> : null}
          {s.compute && s.account && s.keyHint ? <Btn busy={busy} onClick={() => void readBalance()}>{s.id === 'kaggle' ? 'Kalan süreyi oku' : 'Bakiyeyi oku'}</Btn> : null}
          {s.account && (paidModels.length || s.id === 'vast-ai') ? <Btn onClick={() => setMode('budget')}>{s.account.paid ? 'Bütçeyi değiştir' : 'Ücretli kullanımı onayla'}</Btn> : null}
          {s.account && !s.voiceOnly ? <Btn busy={busy} onClick={() => void saveConfig('media', s.account!.media ? 'kapali' : 'acik', s.account!.media ? 'Kapatıldı' : 'Açıldı')}>{s.account.media ? 'Servisi kapat' : 'Servisi aç'}</Btn> : null}
        </div>
      )}
      {tried ? <p role="status" className="rounded-lg border border-[rgb(var(--color-border))] p-3 text-sm">{tried}</p> : null}
      {s.quotas.length ? <div className="space-y-3">{s.quotas.map((x) => (
        <div key={x.id} className="space-y-1">
          <p className="flex flex-wrap justify-between gap-x-3 text-sm"><span>{x.name}{x.verified ? '' : ' (onay bekliyor)'}</span><span className="tabular-nums">{num(x.used, 4)} kullanıldı, {num(x.remaining, 4)} / {num(x.limit, 2)} {unitLabel(x.metric)} kaldı</span></p>
          <Meter ratio={x.limit ? x.used / x.limit : null} label={x.name} />
          <p className="text-xs text-[rgb(var(--color-muted))]">{x.measured === 'PROVIDER_CONFIRMED' ? 'Servisin bildirdiği sayaç' : 'Bizim ölçümümüz; servisin kendi sayacı farklı olabilir'}{x.resetsAt ? `. Yenilenme: ${date(x.resetsAt)}` : x.period === 'ONE_TIME' ? '. Yenilenmez' : ''}{x.expiresAt ? `. Son kullanma: ${date(x.expiresAt)}` : ''}</p>
        </div>
      ))}</div> : null}
      <dl className="divide-y divide-[rgb(var(--color-border))]">
        <Row k="Ücretsiz hak">{s.free.startsWith('Ücretsiz hakkı yok') ? s.free : `${s.freeKindLabel}. ${s.free}`}</Row>
        <Row k="Hak bitince">{s.after}</Row>
        <Row k="Anahtar">{s.managedBy || s.keyHint ? s.keyHint ?? 'Yok' : s.keyless ? 'Gerekmez' : 'Yok'}</Row>
        <Row k="Bakiye">{s.balance?.remaining !== null && s.balance?.remaining !== undefined ? `${num(s.balance.remaining, s.compute ? 1 : 4)}${s.balance.granted ? ` / ${num(s.balance.granted, 1)}` : ''} ${unitLabel(s.balance.metric)}, ${date(s.balance.at)}${s.balance.renewsAt ? `. Yenilenme: ${date(s.balance.renewsAt)}` : ''}` : 'Bilinmiyor; servis bildirmedi'}</Row>
        <Row k="Harcama">Bugün {usd(s.cost.today)}, bu ay {usd(s.cost.month)} (tahmin {usd(s.cost.estimated)})</Row>
        <Row k="Azami bütçe">{s.account?.paid ? `Günlük ${s.budget.day === null ? '—' : usd(s.budget.day)}, aylık ${s.budget.month === null ? '—' : usd(s.budget.month)}` : '0 $, ücretli kullanım onaylı değil'}</Row>
        <Row k="Kullanan bölümler">{s.usage.length ? s.usage.map((u) => `${u.service}: ${num(u.requests)} istek, ${usd(u.usd)}`).join(' · ') : 'Bu ay kullanım yok'}</Row>
        <Row k="Ticari kullanım">{s.account && s.account.commercialUse !== 'UNKNOWN' ? `${L(s.account.commercialUse)}. ` : s.notAllowed ? 'Ücretsiz planda ticari kullanım yok. ' : ''}{s.license}</Row>
        <Row k="Veri gizliliği">{TRAINING[s.training]}</Row>
        <Row k="Son doğrulama">{s.lastCheck ? `${L(s.lastCheck.status)}, ${date(s.lastCheck.at)}` : 'Yapılmadı'}</Row>
        <Row k="Son hata">{s.lastError ? `${L(s.lastError.code)}, ${date(s.lastError.at)}` : 'Yok'}</Row>
        {s.account && !s.compute ? <Row k="Öncelik sırası"><Priority value={s.account.priority} busy={busy} save={(priority) => save({ priority }, 'Sıra kaydedildi')} /></Row> : null}
        {s.account && !s.compute && !s.voiceOnly ? <Row k="Yedek olarak"><Check checked={s.account.fallback} disabled={busy} onChange={(v) => void saveConfig('fallback', v ? 'acik' : 'kapali', 'Kaydedildi')}>Başka servis hata verirse bu servisin ücretsiz hakkı kullanılabilir</Check></Row> : null}
      </dl>
      {s.models.length ? <Table head={['Model', 'İş', 'Hak', 'Fiyat', 'Durum']} empty="Model yok">{s.models.map((m) => <tr key={m.id}><td>{m.name}</td><td>{OPERATION[m.operation] ?? m.operation}</td><td>{L(m.free)}</td><td>{priceText(m)}</td><td>{m.status === 'CATALOG' ? 'Bağlı değil' : L(m.status)}</td></tr>)}</Table> : null}
      <div className="flex flex-wrap gap-4"><Ext href={s.signupUrl}>Kayıt</Ext><Ext href={s.keyUrl}>Anahtar</Ext><Ext href={s.docsUrl}>Belge</Ext><Ext href={s.pricingUrl}>Fiyat</Ext><span className="text-xs text-[rgb(var(--color-muted))]">Fiyat ve koşullar {s.checkedAt.split('-').reverse().join('.')} tarihinde okundu.</span></div>
    </Modal>
  )
}
const OPERATION: Record<string, string> = {
  'tts.synthesize': 'Seslendirme', 'stt.transcribe': 'Yazıya dökme', 'image-gen.generate': 'Görsel', 'image-gen.upscale': 'Görsel büyütme', 'video-gen.generate': 'Video', 'video-gen.avatar': 'Avatar', 'video-processing.upscale': 'Video büyütme',
  'music-gen.generate': 'Müzik', 'music-gen.sfx': 'Ses efekti', 'llm.generate': 'Metin', 'ocr.document': 'Belge okuma', 'search.web': 'Web araması', 'search.extract': 'Sayfa metni', 'search.factcheck': 'İddia sorgusu', 'search.stock': 'Stok arama',
}
function Priority({ value, busy, save }: { value: number; busy: boolean; save: (n: number) => Promise<void> }) {
  const [v, setV] = useState(String(value))
  const n = Number(v)
  return <span className="flex items-center gap-2"><input aria-label="Öncelik sırası" type="number" min={0} max={1000} className={`${FIELD} !w-24`} value={v} onChange={(e) => setV(e.target.value)} />{Number.isInteger(n) && n >= 0 && n <= 1000 && n !== value ? <Btn busy={busy} onClick={() => void save(n)}>Kaydet</Btn> : <span className="text-xs text-[rgb(var(--color-muted))]">Küçük sayı önce denenir</span>}</span>
}

function KeyForm({ s, env, done, cancel }: { s: AiService; env: string; done: () => Promise<void>; cancel: () => void }) {
  const [secret, setSecret] = useState('')
  const [config, setConfig] = useState<Record<string, string>>({})
  const [ok, setOk] = useState(false)
  const [backup, setBackup] = useState(s.account?.fallback ?? false)
  const [license, setLicense] = useState(s.account?.licenseAccepted ?? false)
  const [error, setError] = useState<string | null>(null)
  const { busy, act } = useAction()
  const has = Boolean(s.keyHint)
  const extra = { fallback: backup ? 'acik' : 'kapali', ...(s.notAllowed ? { license: license ? 'kabul' : 'kapali' } : {}) }
  return (
    <form autoComplete="off" className="space-y-3 rounded-lg border border-[rgb(var(--color-border))] p-4" onSubmit={(e) => { e.preventDefault(); setError(null); void act(() => connect(s, env, s.keyless ? (s.account ? '' : LOCAL_KEY) : secret.trim(), config, extra).catch((x) => { setError(errorText(x)); throw x }), `${s.name} bağlandı`).then(async (r) => { setSecret(''); if (r) await done() }) }}>
      {s.steps ? <ol className="list-decimal space-y-1.5 pl-5 text-sm">{s.steps.map((x) => <li key={x}>{x}</li>)}</ol> : s.keyless ? null : <p className="text-sm">Alınacak anahtar: {s.key}. <Ext href={s.keyUrl}>Anahtar sayfası</Ext></p>}
      {s.keyless ? null : s.authType === 'SERVICE_ACCOUNT' ? <F label="Hizmet hesabı dosyasının içeriği" hint="Kaydedilince bir daha gösterilmez."><textarea rows={4} required={!has} autoComplete="off" spellCheck={false} className={`${FIELD} font-mono text-xs [-webkit-text-security:disc]`} value={secret} onChange={(e) => setSecret(e.target.value)} /></F> : <SecretInput value={secret} onChange={setSecret} optional={has} />}
      {has ? <p className="text-xs text-[rgb(var(--color-muted))]">Kayıtlı anahtar var. Boş bırakırsanız o kullanılır.</p> : null}
      {s.configFields.map((f) => <F key={f.key} label={f.label}><input required={f.required && !has} className={FIELD} placeholder={f.placeholder} value={config[f.key] ?? ''} onChange={(e) => setConfig({ ...config, [f.key]: e.target.value })} /></F>)}
      <Check checked={ok} onChange={setOk}>{s.confirm}</Check>
      {s.compute || s.voiceOnly ? null : <Check checked={backup} onChange={setBackup}>Başka servis hata verirse bu servisin ücretsiz hakkı yedek olarak kullanılsın</Check>}
      {s.notAllowed ? <Check checked={license} onChange={setLicense}>Servisin ücretsiz planı ticari kullanıma izin vermiyor; çıktının kullanım sorumluluğunu alıyorum</Check> : null}
      {error ? <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      <div className="flex gap-2"><Btn type="submit" kind="primary" busy={busy} disabled={!ok}>Kaydet ve sına</Btn><Btn onClick={cancel}>Vazgeç</Btn></div>
    </form>
  )
}

function BudgetForm({ s, done, cancel }: { s: AiService; done: () => Promise<void>; cancel: () => void }) {
  const [day, setDay] = useState(s.budget.day === null ? '' : String(s.budget.day))
  const [month, setMonth] = useState(s.budget.month === null ? '' : String(s.budget.month))
  const [ok, setOk] = useState(false)
  const { busy, act } = useAction()
  const n = (v: string) => Number(v.replace(',', '.'))
  const valid = n(day) >= 0.01 && n(month) >= n(day) && n(month) <= 1000
  const send = (body: Record<string, unknown>, text: string) => act(() => api('POST', `ai-services/${s.id}/budget`, { accountId: s.account!.id, ...body }), text).then(async (r) => { if (r) await done() })
  return (
    <form className="space-y-3 rounded-lg border border-[rgb(var(--color-border))] p-4" onSubmit={(e) => { e.preventDefault(); void send({ approve: true, dailyUsd: n(day), monthlyUsd: n(month) }, 'Bütçe onaylandı') }}>
      <p className="text-sm">Bu onay ödeme yapmaz, kart eklemez ve bakiye yüklemez. Yalnız servisteki mevcut bakiyenizden, yazdığınız sınırlar içinde harcanmasına izin verir. Her ücretli üretimde tutar ayrıca gösterilir.</p>
      {s.id === 'google-gemini-tts' ? <p className="text-sm font-medium">Gemini’de faturalandırma açılınca aynı projedeki ücretsiz kullanım da ücretli olur. Bu yüzden onaydan sonra Gemini ücretsiz servis sayılmaz.</p> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <F label="Günlük en çok ($)"><input required inputMode="decimal" className={FIELD} value={day} onChange={(e) => setDay(e.target.value)} /></F>
        <F label="Aylık en çok ($)"><input required inputMode="decimal" className={FIELD} value={month} onChange={(e) => setMonth(e.target.value)} /></F>
      </div>
      <Check checked={ok} onChange={setOk}>Bu tutarlar içinde ücretli kullanımı onaylıyorum</Check>
      <div className="flex flex-wrap gap-2"><Btn type="submit" kind="primary" busy={busy} disabled={!ok || !valid}>Bütçeyi onayla</Btn>{s.account?.paid ? <Btn kind="danger" busy={busy} onClick={() => void send({ approve: false }, 'Ücretli kullanım kapatıldı')}>Onayı geri al</Btn> : null}<Btn onClick={cancel}>Vazgeç</Btn></div>
    </form>
  )
}

const yes = (v: boolean | null) => (v === null ? '?' : v ? 'Var' : 'Yok')
function VideoTable({ rows }: { rows: AiServicesData['matrix'] }) {
  return (
    <div className="space-y-4">
    <LongVideo rows={rows} />
    <Card title="Video modelleri" hint="«?» resmî belgede okunamayan bilgidir. Fiyatlar saniye başına, en düşük çözünürlük içindir.">
      <Table head={['Model', 'Servis', 'Metinden', 'Görselden', 'Düzenleme', 'Uzatma', 'Referans', 'Ses', 'Süre (sn)', 'Çözünürlük', 'Oran', '$ / sn', 'Ücretsiz kredi', 'Ticari', 'Filigran', 'Bekleme', 'Stüdyoda']} empty="Model yok">
        {rows.map((m) => <tr key={`${m.provider}:${m.model}`}><td className="whitespace-nowrap font-medium">{m.family}<span className="block text-xs font-normal text-[rgb(var(--color-muted))]">{m.model}</span></td><td className="whitespace-nowrap">{m.providerName}</td><td>{yes(m.text)}</td><td>{yes(m.image)}</td><td>{yes(m.edit)}</td><td>{yes(m.extend)}</td><td>{yes(m.reference)}</td><td>{m.audio ?? '?'}</td><td className="whitespace-nowrap">{m.seconds ?? '?'}</td><td className="whitespace-nowrap">{m.resolution ?? '?'}</td><td className="whitespace-nowrap">{m.ratios?.join(', ') ?? '?'}</td><td className="whitespace-nowrap tabular-nums">{m.usdPerSecond === null ? '?' : usd(m.usdPerSecond)}</td><td>{m.free ?? 'Yok'}</td><td>{m.commercial ?? '?'}</td><td>{m.watermark ?? '?'}</td><td>{m.wait ?? '?'}</td><td>{m.linked ? 'Bağlı' : 'Yalnız bilgi'}</td></tr>)}
      </Table>
    </Card>
    </div>
  )
}

/** Uzun videoda AI video yalnız seçilen sahnelerde kullanılır; bu hesap üretim başlatmaz. */
function LongVideo({ rows }: { rows: AiServicesData['matrix'] }) {
  const priced = rows.filter((m) => m.usdPerSecond !== null && m.text)
  const [minutes, setMinutes] = useState('10')
  const [scenes, setScenes] = useState('6')
  const [model, setModel] = useState('0')
  const m = priced[Number(model)]
  const n = Math.min(Math.max(Math.floor(Number(scenes)) || 0, 0), 360)
  const c = longVideoCost({ minutes: Number(minutes), images: 0, imageUsd: null, scenes: n, videoUsdPerSecond: m?.usdPerSecond ?? null })
  return (
    <Card title="Uzun video maliyeti" hint="Arşiv, haber fotoğrafı, harita, grafik, stok ve ücretsiz AI görsel 0 $. Yalnız seçtiğiniz 5 saniyelik AI video sahneleri ücretlidir.">
      <div className="grid gap-3 sm:grid-cols-3">
        <F label="Süre"><Sel value={minutes} onChange={setMinutes} options={['10', '20', '30'].map((x) => [x, `${x} dakika`] as const)} /></F>
        <F label="AI video sahnesi"><input type="number" min={0} max={360} className={FIELD} value={scenes} onChange={(e) => setScenes(e.target.value)} /></F>
        <F label="Model"><Sel value={model} onChange={setModel} options={priced.map((x, i) => [String(i), `${x.family}, ${x.providerName}, ${x.model}`] as const)} /></F>
      </div>
      <p className="mt-3 text-sm" role="status"><strong>{n} sahne: {usd(c.videoUsd)}</strong>{c.fullVideoUsd === null ? '' : `. Videonun tamamı AI video olsaydı ${usd(c.fullVideoUsd)}.`}</p>
    </Card>
  )
}

function Guide({ services, open }: { services: AiService[]; open: (id: string) => void }) {
  const left = services.filter((s) => !s.keyHint && !s.external && !s.managedBy && !(s.keyless && s.account))
  const groups = [['Ücretsiz hakkı olanlar', left.filter((s) => s.freeKind !== 'PAID' && !s.waiting)], ['Ücretli; bütçe onayı ister', left.filter((s) => s.freeKind === 'PAID' && !s.waiting)], ['Şu an beklemede', left.filter((s) => s.waiting)]] as const
  return (
    <div className="space-y-4">
      {groups.filter(([, l]) => l.length).map(([title, l]) => (
        <Card key={title} title={title}>
          <Table head={['Servis', 'Ne için', 'Alınacak anahtar', 'Ücretsiz hak', 'Kart', 'Hak bitince', '']} empty="Kalan servis yok">
            {l.map((s) => <tr key={s.id}><td className="font-medium">{s.name}<span className="mt-1 block whitespace-nowrap"><Ext href={s.signupUrl}>Kayıt sayfası</Ext></span></td><td>{s.uses}</td><td>{s.waiting ?? (s.envKey ? `${s.key}. Sistemde kayıtlı bir anahtarınız var; aynısını girebilirsiniz.` : s.key)}</td><td>{s.free}</td><td className="whitespace-nowrap">{CARD[s.card]}</td><td>{s.after}</td><td>{s.linkable ? <Btn onClick={() => open(s.id)}>Aç</Btn> : null}</td></tr>)}
          </Table>
        </Card>
      ))}
    </div>
  )
}
