'use client'

/** Ücretsiz görsel, video, avatar, müzik ve stok servisleri: hangi araç hazır, kayıt adımları, tek formla anahtar girişi, kalan haklar ve Kampanya Radarı. */
import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import type { EngineProvider, EngineStatus } from '@/lib/apiCenter/media'
import type { MediaGuide } from '@/lib/apiCenter/mediaCatalog'
import type { RadarReport } from '@/lib/apiCenter/radar'
import { freeCapacity } from '@/lib/aiStudio/freeCapacity'
import { AI_JOB_LABEL, AI_JOB_TYPES } from '@/lib/aiStudio/model'
import { api, date, errorText, L, num, unitLabel, useApi } from './client'
import { SecretInput } from './Kasa'
import type { ProviderDetail } from './types'
import { Badge, Btn, Card, Check, F, FIELD, Load, Meter, Modal, useAction } from './ui'

type Service = MediaGuide & { name: string; configFields: Array<{ key: string; label: string; required: boolean; placeholder?: string }>; installed: boolean }
type Data = { environment: string; flags: { media: boolean; metering: boolean }; engine: EngineStatus; radar: RadarReport; services: Service[] }
export type Detail = ProviderDetail & { tests: { connection: boolean } }

export const Ext = ({ href, children }: { href: string; children: string }) => <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-[rgb(var(--color-brand))] hover:underline">{children}<ExternalLink className="h-3.5 w-3.5" aria-hidden /></a>
export const accountOf = (d: Detail | null, env: string) => d?.accounts.find((a) => a.environment === env) ?? null
export const activeKey = (d: Detail | null, accountId?: string) => d?.credentials.find((c) => c.accountId === accountId && c.status === 'ACTIVE' && c.versions.some((v) => v.state === 'ACTIVE')) ?? null

/** Mevcut uçları sırayla çağırır. Anahtar önce sınanır; sınama geçmezse etkinleşmez ve hesap açılmaz. */
export async function connect(s: { id: string }, env: string, secret: string, config: Record<string, string>, extra: Record<string, string> = {}) {
  await api('POST', 'catalog/install', { ids: [s.id] })
  let d = await api<Detail>('GET', `providers/${s.id}`)
  let account = accountOf(d, env)
  // Seslendirmede çalışan hesap: yalnız yeni işlerin kotası onaylanır, ses kotasına dokunulmaz.
  const running = Boolean(account && activeKey(d, account.id) && account.config.media !== 'acik')
  const tts = new Set(d.models.filter((m) => m.operation === 'tts.synthesize').map((m) => m.modelId))
  const clean = Object.fromEntries(Object.entries(config).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v))
  if (!account) account = (await api<{ account: Detail['accounts'][number] }>('POST', 'accounts', { providerId: s.id, environment: env, label: 'Ana hesap', config: clean })).account
  const nextConfig = { ...account.config, ...clean }
  if (JSON.stringify(nextConfig) !== JSON.stringify(account.config)) await api('PATCH', `accounts/${account.id}`, { config: nextConfig })
  if (secret) {
    const old = d.credentials.find((c) => c.accountId === account!.id && c.status !== 'REVOKED')
    const saved = old
      ? { credentialId: old.id, versionId: (await api<{ versionId: string }>('POST', `credentials/${old.id}/versions`, { secret })).versionId }
      : await api<{ credentialId: string; versionId: string }>('POST', 'credentials', { accountId: account.id, label: 'Görsel ve video', scopes: [], secret })
    // Uçlar fazladan alanı reddeder; yalnız iki kimlik gönderilir.
    const key = { credentialId: saved.credentialId, versionId: saved.versionId }
    if (d.tests.connection) {
      const { result } = await api<{ result: { status: string } }>('POST', 'tests/check', { kind: 'connection', accountId: account.id, ...key })
      if (result.status !== 'OK') throw new Error(`Bağlantı sınaması geçmedi: ${L(result.status)}. Anahtarı ve alanları kontrol edin.`)
    }
    await api('POST', `credentials/${key.credentialId}/activate`, { versionId: key.versionId, acceptUnverified: !d.tests.connection })
  }
  d = await api<Detail>('GET', `providers/${s.id}`)
  for (const q of d.quotas) if (!q.verifiedAt && !(running && (!q.modelIds.length || q.modelIds.every((m) => tts.has(m)))) && (!q.accountIds.length || q.accountIds.includes(account.id))) await api('PATCH', `quotas/${q.id}`, { confirmLimit: true })
  await api('PATCH', `accounts/${account.id}`, { enabled: true, ...(account.overage === 'BILLED' ? {} : { overage: 'HARD_STOP' }), config: { ...nextConfig, media: 'acik', ...extra } })
  if (!d.provider.enabled) await api('PATCH', `providers/${s.id}`, { enabled: true })
}

export function GorselVideo() {
  const q = useApi<Data>('media')
  const [open, setOpen] = useState<Service | null>(null)
  // Bağlama bitince kartlar kendi ayrıntısını yeniden okur.
  const [round, setRound] = useState(0)
  const { busy, act } = useAction()
  return (
    <Load q={q}>{() => {
      const d = q.data!
      const on = d.flags.media && d.flags.metering
      const live = new Map<string, EngineProvider>()
      for (const p of [d.engine.image, d.engine.video, d.engine.avatar, d.engine.music, d.engine.upscaleImage, d.engine.upscaleVideo, d.engine.stt].flatMap((k) => k.providers)) if (!live.get(p.id)?.ready) live.set(p.id, p)
      return (
        <div className="space-y-4">
          {on ? null : <Card title="Motor kapalı"><p className="text-sm text-[rgb(var(--color-muted))]">Anahtarları şimdiden girebilir ve sınayabilirsiniz. Üretim, yayında görsel ve video motoru açılınca başlar.</p></Card>}
          {on ? (
            <Card title="Stüdyo araçları" hint="Hangi araç üretime hazır, hangisi servis bekliyor">
              <ul className="grid gap-x-6 sm:grid-cols-2 xl:grid-cols-3">
                {AI_JOB_TYPES.map((t) => {
                  const c = freeCapacity(d.engine, t)!
                  return (
                    <li key={t} className="flex items-center justify-between gap-3 border-b border-[rgb(var(--color-border))] py-2 text-sm">
                      <span className="min-w-0">{AI_JOB_LABEL[t]}{c.ready ? null : <span className="block text-xs text-[rgb(var(--color-muted))]">{c.reason === 'NO_FREE_SERVICE' ? 'Ücretsiz servisi yok' : `Eksik: ${c.missing.join(', ')}`}</span>}</span>
                      <Badge tone={c.ready ? 'ok' : 'mute'}>{c.ready ? 'Hazır' : c.reason === 'NO_FREE_SERVICE' ? 'Kapalı' : 'Bekliyor'}</Badge>
                    </li>
                  )
                })}
              </ul>
            </Card>
          ) : null}
          <div className="grid gap-4 xl:grid-cols-2">
            {d.services.map((s, i) => <ServiceCard key={`${s.id}:${round}`} n={i + 1} s={s} env={d.environment} on={on} live={s.id === 'pixabay' ? undefined : live.get(s.id)} stock={s.id === 'pixabay' && d.engine.stock} edit={() => setOpen(s)} reload={q.reload} />)}
          </div>
          <Card title="Kampanya Radarı" hint={d.radar.at ? `Son kontrol: ${date(d.radar.at)}` : 'Henüz kontrol edilmedi'} right={<Btn busy={busy} onClick={() => void act(() => api('POST', 'media/radar', {}), 'Sayfalar kontrol edildi').then(() => q.reload())}>Şimdi kontrol et</Btn>}>
            <ul className="divide-y divide-[rgb(var(--color-border))]">
              {d.radar.items.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
                  <span className="min-w-0"><span className="font-medium">{r.name}</span><span className="block text-xs text-[rgb(var(--color-muted))]">{r.offer}</span></span>
                  <span className="flex items-center gap-3"><Badge tone={r.state === 'ok' ? 'ok' : r.state === 'gone' ? 'bad' : 'mute'}>{r.state === 'ok' ? 'Sürüyor' : r.state === 'gone' ? 'Sayfadan kalkmış' : r.state === 'unread' ? 'Sayfa okunamadı' : 'Kontrol edilmedi'}</Badge><Ext href={r.applyUrl}>Aç</Ext></span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-[rgb(var(--color-muted))]">Motor açıkken günde bir kontrol edilir; değişiklik «Sistem Uyarıları»na düşer. Kayıt ve başvuruyu siz yaparsınız.</p>
          </Card>
          {open ? <ConnectDialog s={open} env={d.environment} onClose={() => setOpen(null)} done={async () => { await q.reload(); setRound((n) => n + 1) }} /> : null}
        </div>
      )
    }}</Load>
  )
}

function ServiceCard({ n, s, env, on, live, stock, edit, reload }: { n: number; s: Service; env: string; on: boolean; live?: EngineProvider; stock: boolean; edit: () => void; reload: () => Promise<void> }) {
  const q = useApi<Detail>(s.installed ? `providers/${s.id}` : null)
  const { busy, act } = useAction()
  const account = accountOf(q.data, env)
  const key = activeKey(q.data, account?.id)
  const running = Boolean(key && account?.enabled && q.data?.provider.enabled && account.config.media === 'acik')
  const state = !key ? <Badge tone="mute">Anahtar bekliyor</Badge> : !running ? <Badge tone="warn">Kapalı</Badge> : !on || live?.ready || stock ? <Badge tone="ok">Bağlı</Badge> : <Badge tone="warn">{L(live?.reason ?? 'UNKNOWN')}</Badge>
  const toggle = (media: string) => act(() => api('PATCH', `accounts/${account!.id}`, { config: { ...account!.config, media } }), media === 'acik' ? 'Başlatıldı' : 'Durduruldu').then(async () => { await q.reload(); await reload() })
  return (
    <Card title={`${n}. ${s.name}`} hint={s.use.join(', ')} right={state}>
      <p className="text-sm">{s.gives}</p>
      {s.note ? <p className="mt-1 text-xs text-[rgb(var(--color-muted))]">{s.note}</p> : null}
      {live?.quotas.length ? (
        <div className="mt-3 space-y-2">{live.quotas.map((x) => (
          <div key={x.name} className="space-y-1">
            <p className="flex justify-between gap-3 text-xs"><span>{x.name}</span><span className="tabular-nums">{num(x.remaining, 1)} / {num(x.limit, 1)} {unitLabel(x.metric)} kaldı</span></p>
            <Meter ratio={x.limit ? 1 - x.remaining / x.limit : null} label={x.name} />
          </div>
        ))}</div>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Btn kind={key ? 'ghost' : 'primary'} onClick={edit}>{key ? 'Anahtarı değiştir' : 'Anahtar gir'}</Btn>
        {key && account ? running ? <Btn busy={busy} onClick={() => void toggle('kapali')}>Durdur</Btn> : null : <Ext href={s.signupUrl}>Kayıt ol</Ext>}
      </div>
    </Card>
  )
}

function ConnectDialog({ s, env, onClose, done }: { s: Service; env: string; onClose: () => void; done: () => Promise<void> }) {
  const q = useApi<Detail>(s.installed ? `providers/${s.id}` : null)
  const account = accountOf(q.data, env)
  const has = Boolean(activeKey(q.data, account?.id))
  const [secret, setSecret] = useState('')
  const [config, setConfig] = useState<Record<string, string>>({})
  const [ok, setOk] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { busy, act } = useAction()
  return (
    <Modal title={`${s.name} anahtarı`} onClose={onClose}>
      <ol className="list-decimal space-y-1.5 pl-5 text-sm">{s.steps.map((x) => <li key={x}>{x}</li>)}</ol>
      <div className="flex flex-wrap gap-4"><Ext href={s.signupUrl}>Kayıt sayfası</Ext><Ext href={s.keyUrl}>Anahtar sayfası</Ext></div>
      <form autoComplete="off" className="space-y-3" onSubmit={(e) => { e.preventDefault(); setError(null); void act(() => connect(s, env, secret.trim(), config).catch((x) => { setError(errorText(x)); throw x }), `${s.name} bağlandı`).then(async (r) => { setSecret(''); await done(); if (r) onClose() }) }}>
        <SecretInput value={secret} onChange={setSecret} optional={has} />
        {has ? <p className="text-xs text-[rgb(var(--color-muted))]">Kayıtlı anahtar var. Boş bırakırsanız o kullanılır.</p> : null}
        {s.configFields.map((f) => <F key={f.key} label={f.label}><input required={f.required && !account?.config[f.key]} className={FIELD} placeholder={account?.config[f.key] || f.placeholder} value={config[f.key] ?? ''} onChange={(e) => setConfig({ ...config, [f.key]: e.target.value })} /></F>)}
        <Check checked={ok} onChange={setOk}>{s.confirm}</Check>
        {error ? <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
        <Btn type="submit" kind="primary" busy={busy} disabled={!ok || (s.installed && !q.data)}>Kaydet ve sına</Btn>
      </form>
    </Modal>
  )
}
