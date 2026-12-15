'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ExternalLink, LayoutGrid, Plus, Rows3, Search, Share2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { RESULT_MESSAGES } from '@/lib/social/accounts/connect/resultMessages'
import { SOCIAL_ACCOUNT_PLATFORMS, type SocialAccountPlatform } from '@/lib/social/accounts/types'
import { PROVIDER_CAPABILITIES, PROVIDER_CAPABILITY_LABEL, type ProviderDefinition, type ProviderId } from '@/lib/social/providers/registry'
import { STATUS_FIELD_LABEL, STATUS_FIELDS, type StatusField, type StatusFieldId } from '@/lib/social/providers/status'
import type { AccountCounts } from '@/lib/social/studio/accountPages'
import type { StudioAccount } from '@/lib/social/studio/view'
import { useResource, useWorkspace } from './StudioProvider'
import { btn, btnPrimary, card, ConnectionPill, Dialog, Empty, input, Loading, Notice, PageHead, Pill, ProviderMark, providerName, TokenPill } from './ui'

export type StudioProviderInfo = ProviderDefinition & { canConnect: boolean; status: Record<StatusFieldId, StatusField> }
type Page = { accounts: StudioAccount[]; nextCursor: string | null }
type Brand = { id: string; name: string; accountIds: string[] }

export function AccountCenter() {
  const { can, call } = useWorkspace()
  const [platform, setPlatform] = useState<SocialAccountPlatform | ''>('')
  const [status, setStatus] = useState('')
  const [brand, setBrand] = useState('')
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  const [view, setView] = useState<'table' | 'cards'>('table')
  const [cursors, setCursors] = useState<string[]>([])
  const [connecting, setConnecting] = useState(false)
  const [pageSession, setPageSession] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  // Arama yazma bitince gönderilir (her harfte sorgu açılmaz).
  // Metin değişmediyse sayfaya dokunulmaz: açılıştaki zamanlayıcı ilk sayfaya geri atmamalı.
  useEffect(() => {
    const next = text.trim()
    if (next === q) return
    const t = setTimeout(() => {
      setQ(next)
      setCursors([])
    }, 350)
    return () => clearTimeout(t)
  }, [text, q])

  // Platform dönüşü: sonuç gösterilir, adres çubuğu temizlenir.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search)
    const result = sp.get('social')
    if (!result) return
    const m = RESULT_MESSAGES[result]
    setNotice({ ok: m?.ok ?? false, text: result === 'owned_elsewhere' ? 'Bu hesap başka bir sahibe bağlı. Taşınmadı ve mevcut bağlantısı değişmedi.' : (m?.text ?? 'Bağlantı tamamlanamadı.') })
    if (result === 'facebook_select') setPageSession(sp.get('fbSelect'))
    window.history.replaceState(null, '', window.location.pathname)
  }, [])

  const path = useMemo(() => {
    const sp = new URLSearchParams({ limit: '24' })
    if (platform) sp.set('platform', platform)
    if (status) sp.set('status', status)
    if (brand) sp.set('brand', brand)
    if (q) sp.set('q', q)
    const c = cursors[cursors.length - 1]
    if (c) sp.set('cursor', c)
    return `/accounts?${sp}`
  }, [platform, status, brand, q, cursors])

  const page = useResource<Page>(path)
  const counts = useResource<{ counts: AccountCounts }>('/accounts/summary')
  const brands = useResource<{ brands: Brand[] }>(can('brands:view') ? '/brands' : null)
  const providers = useResource<{ providers: StudioProviderInfo[] }>('/providers')
  const filter = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setCursors([])
  }
  const filtered = !!(platform || status || brand || q)
  const n = counts.data?.counts

  return (
    <>
      <PageHead
        title="Hesap Merkezi"
        actions={
          can('accounts:connect') ? (
            <button type="button" className={btnPrimary} onClick={() => setConnecting(true)}>
              <Plus className="h-4 w-4" aria-hidden /> Hesap bağla
            </button>
          ) : null
        }
      >
        {n ? `${n.total} hesap. ${n.active} etkin, ${n.needsReauth} yeniden bağlantı bekliyor.` : 'Bu çalışma alanına bağlı sosyal medya hesapları.'}
      </PageHead>

      {notice ? <Notice tone={notice.ok ? 'ok' : 'bad'} onClose={() => setNotice(null)}>{notice.text}</Notice> : null}

      <div className="mb-4 flex flex-wrap gap-2">
        <label className="relative min-w-[220px] flex-1">
          <span className="sr-only">Hesap ara</span>
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[rgb(var(--color-muted))]" aria-hidden />
          <input className={cn(input, 'pl-9')} placeholder="Ad ya da kullanıcı adı" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <select aria-label="Platform" className={cn(input, 'w-auto')} value={platform} onChange={(e) => filter(setPlatform)(e.target.value as SocialAccountPlatform | '')}>
          <option value="">Tüm platformlar</option>
          {SOCIAL_ACCOUNT_PLATFORMS.map((p) => (
            <option key={p} value={p}>
              {providerName(p)}
              {n?.byPlatform[p] !== undefined ? ` (${n.byPlatform[p]})` : ''}
            </option>
          ))}
        </select>
        <select aria-label="Durum" className={cn(input, 'w-auto')} value={status} onChange={(e) => filter(setStatus)(e.target.value)}>
          <option value="">Tüm durumlar</option>
          <option value="active">Bağlı</option>
          <option value="needs_reauth">Yeniden bağlantı gerekli</option>
          <option value="paused">Duraklatıldı</option>
          <option value="disabled">Bağlantı kaldırıldı</option>
        </select>
        {brands.data?.brands.length ? (
          <select aria-label="Marka" className={cn(input, 'w-auto')} value={brand} onChange={(e) => filter(setBrand)(e.target.value)}>
            <option value="">Tüm markalar</option>
            {brands.data.brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        ) : null}
        <div role="group" aria-label="Görünüm" className="flex overflow-hidden rounded-[10px] border border-[rgb(var(--color-border))]">
          {(
            [
              ['table', 'Tablo', Rows3],
              ['cards', 'Kart', LayoutGrid],
            ] as const
          ).map(([id, label, Icon]) => (
            <button key={id} type="button" aria-pressed={view === id} aria-label={`${label} görünümü`} onClick={() => setView(id)} className={cn('inline-flex h-10 w-11 items-center justify-center', view === id ? 'bg-slate-800 text-white' : 'bg-[rgb(var(--color-card))]')}>
              <Icon className="h-4 w-4" aria-hidden />
            </button>
          ))}
        </div>
      </div>

      {page.error ? <Notice tone="bad">{page.error}</Notice> : null}
      {page.loading ? <Loading label="Hesaplar yükleniyor" /> : null}
      {page.data && page.data.accounts.length === 0 && !page.data.nextCursor ? (
        <Empty
          icon={Share2}
          title={filtered ? 'Eşleşen hesap yok' : 'Henüz bağlı hesap yok'}
          action={!filtered && can('accounts:connect') ? <button className={btnPrimary} onClick={() => setConnecting(true)}>İlk hesabı bağla</button> : undefined}
        >
          {filtered ? 'Süzgeçleri değiştirin ya da aramayı temizleyin.' : 'Hesaplar platformun kendi giriş ekranıyla bağlanır. NaHaber şifrenizi görmez.'}
        </Empty>
      ) : null}
      {page.data?.accounts.length ? view === 'table' ? <Table rows={page.data.accounts} /> : <Cards rows={page.data.accounts} /> : null}

      {page.data && (cursors.length > 0 || page.data.nextCursor) ? (
        <nav aria-label="Sayfalama" className="mt-4 flex items-center justify-between gap-2">
          <button type="button" className={btn} disabled={cursors.length === 0} onClick={() => setCursors((c) => c.slice(0, -1))}>
            Önceki
          </button>
          <span className="text-sm text-[rgb(var(--text-secondary))]">Sayfa {cursors.length + 1}</span>
          <button type="button" className={btn} disabled={!page.data.nextCursor} onClick={() => setCursors((c) => [...c, page.data!.nextCursor!])}>
            Sonraki
          </button>
        </nav>
      ) : null}

      {providers.data ? <PlatformTable providers={providers.data.providers} /> : null}

      {connecting ? <ConnectDialog providers={providers.data?.providers ?? null} onClose={() => setConnecting(false)} /> : null}
      {pageSession ? (
        <PagePicker
          session={pageSession}
          call={call}
          onClose={() => setPageSession(null)}
          onDone={(text) => {
            setPageSession(null)
            setNotice({ ok: true, text })
            page.reload()
            counts.reload()
          }}
        />
      ) : null}
    </>
  )
}

function Table({ rows }: { rows: StudioAccount[] }) {
  return (
    <div className={cn(card, 'overflow-x-auto')}>
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-[rgb(var(--color-border))] text-[rgb(var(--text-secondary))]">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">Hesap</th>
            <th scope="col" className="px-4 py-3 font-medium">Bağlantı</th>
            <th scope="col" className="px-4 py-3 font-medium">Anahtar</th>
            <th scope="col" className="px-4 py-3 font-medium">Yayın</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[rgb(var(--color-border))]">
          {rows.map((a) => (
            <tr key={a.id} className="hover:bg-[rgb(var(--color-surface))]">
              <td className="px-4 py-3">
                <Link href={`/social-studio/accounts/${encodeURIComponent(a.id)}`} className="flex items-center gap-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[rgb(var(--color-brand))]">
                  <ProviderMark id={a.platform} />
                  <span className="min-w-0">
                    <span className="block font-semibold">{a.displayName}</span>
                    <span className="block text-[rgb(var(--text-secondary))]">
                      {providerName(a.platform)}
                      {a.username ? ` · @${a.username}` : ''}
                    </span>
                  </span>
                </Link>
              </td>
              <td className="px-4 py-3"><ConnectionPill state={a.connection} /></td>
              <td className="px-4 py-3"><TokenPill state={a.token} /></td>
              <td className="px-4 py-3">{a.publishReady ? <Pill tone="ok">Hazır</Pill> : <Pill tone="warn">Hazır değil</Pill>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Cards({ rows }: { rows: StudioAccount[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((a) => (
        <li key={a.id}>
          <Link href={`/social-studio/accounts/${encodeURIComponent(a.id)}`} className={cn(card, 'block h-full p-4 hover:border-[rgb(var(--border-strong))]')}>
            <span className="flex items-center gap-3">
              <ProviderMark id={a.platform} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{a.displayName}</span>
                <span className="block truncate text-sm text-[rgb(var(--text-secondary))]">{a.username ? `@${a.username}` : providerName(a.platform)}</span>
              </span>
            </span>
            <span className="mt-4 flex flex-wrap gap-1.5">
              <ConnectionPill state={a.connection} />
              <TokenPill state={a.token} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Platform bazlı gerçek durum: her alan ayrı; elle doğrulanan değer kaynağını ve tarihini taşır. */
function PlatformTable({ providers }: { providers: StudioProviderInfo[] }) {
  const [open, setOpen] = useState<ProviderId | null>(null)
  const p = providers.find((x) => x.id === open)
  return (
    <section className="mt-10">
      <h2 className="text-base font-bold">Platform durumu</h2>
      <p className="mt-1 max-w-[65ch] text-sm text-[rgb(var(--text-secondary))]">Her platformun onay, izin ve API durumu ayrıdır. Ayrıntı için platformu açın.</p>
      <ul className={cn(card, 'mt-3 divide-y divide-[rgb(var(--color-border))]')}>
        {providers.map((x) => (
          <li key={x.id}>
            <button type="button" onClick={() => setOpen(x.id)} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-[rgb(var(--color-surface))]">
              <ProviderMark id={x.id} />
              <span className="min-w-[120px] flex-1 font-semibold">{x.name}</span>
              <span className="text-sm text-[rgb(var(--text-secondary))]">{x.status.environment.value}</span>
              <Pill tone={x.canConnect ? 'ok' : 'off'}>{x.canConnect ? 'Bağlanabilir' : x.accountPlatform ? 'Bağlantıya kapalı' : 'Henüz yok'}</Pill>
            </button>
          </li>
        ))}
      </ul>
      {p ? (
        <Dialog title={p.name} onClose={() => setOpen(null)}>
          <dl className="divide-y divide-[rgb(var(--color-border))]">
            {STATUS_FIELDS.map((f) => {
              const s = p.status[f]
              return (
                <div key={f} className="grid gap-1 py-2.5 sm:grid-cols-[180px_1fr]">
                  <dt className="text-sm text-[rgb(var(--text-secondary))]">{STATUS_FIELD_LABEL[f]}</dt>
                  <dd className="text-sm">
                    <span className="font-medium">{s.value}</span>
                    <span className="block text-xs text-[rgb(var(--text-secondary))]">{s.source === 'live' ? 'Şu anki sunucu ayarı' : `${s.source}, ${s.checkedAt} tarihinde kontrol edildi`}</span>
                  </dd>
                </div>
              )
            })}
          </dl>
          <h3 className="mt-6 text-sm font-bold">Yetenekler</h3>
          <ul className="mt-2 divide-y divide-[rgb(var(--color-border))]">
            {PROVIDER_CAPABILITIES.map((c) => {
              const info = p.capabilities[c]
              const label = { available: 'Var', limited: 'Sınırlı', planned: 'Planlandı', unsupported: 'Desteklenmiyor' }[info.state]
              return (
                <li key={c} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  <span className="min-w-[160px] flex-1">
                    {PROVIDER_CAPABILITY_LABEL[c]}
                    {info.note ? <span className="block text-xs text-[rgb(var(--text-secondary))]">{info.note}</span> : null}
                  </span>
                  <Pill tone={info.state === 'available' ? 'ok' : info.state === 'limited' ? 'warn' : 'off'}>{label}</Pill>
                </li>
              )
            })}
          </ul>
        </Dialog>
      ) : null}
    </section>
  )
}

function ConnectDialog({ providers, onClose }: { providers: StudioProviderInfo[] | null; onClose: () => void }) {
  const { call } = useWorkspace()
  const [busy, setBusy] = useState<ProviderId | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function start(id: ProviderId) {
    setBusy(id)
    setError(null)
    const r = await call<{ authorizeUrl: string }>('/accounts/connect', { method: 'POST', body: { provider: id } })
    if (r.ok) {
      window.location.assign(r.data.authorizeUrl)
      return
    }
    setBusy(null)
    setError(r.error)
  }

  return (
    <Dialog title="Hesap bağla" onClose={onClose}>
      <p className="mb-4 text-sm text-[rgb(var(--text-secondary))]">Platformun kendi giriş sayfasına gidersiniz. NaHaber şifrenizi istemez ve görmez; yalnız verdiğiniz izinleri kullanır.</p>
      {error ? <Notice tone="bad">{error}</Notice> : null}
      {!providers ? <Loading /> : null}
      <ul className="grid gap-2">
        {providers?.map((p) => {
          const method = p.methods.find((m) => m.state === 'active') ?? p.methods[0]
          return (
            <li key={p.id} className={cn(card, 'flex flex-wrap items-center gap-3 p-3')}>
              <ProviderMark id={p.id} size="lg" />
              <span className="min-w-[160px] flex-1">
                <span className="block font-semibold">{p.name}</span>
                <span className="block text-sm text-[rgb(var(--text-secondary))]">
                  {p.canConnect ? (method?.note ?? method?.label) : p.accountPlatform ? 'Bu platform şu anda yeni bağlantıya kapalı.' : `Bağlantı ${method?.phase ?? 'sonraki fazda'} ile gelecek.`}
                </span>
                {p.canConnect && p.status.advanced_access.tone === 'warn' ? <span className="mt-1 block text-xs text-amber-900">Platform onayı yok: yalnız uygulamada rolü olan hesaplar bağlanabilir.</span> : null}
                {p.canConnect && p.id === 'tiktok' ? <span className="mt-1 block text-xs text-amber-900">TikTok uygulaması sandbox ortamında.</span> : null}
              </span>
              {p.canConnect ? (
                <button type="button" className={btn} disabled={busy !== null} onClick={() => void start(p.id)}>
                  <ExternalLink className="h-4 w-4" aria-hidden /> {busy === p.id ? 'Açılıyor' : `${p.name} ile bağlan`}
                </button>
              ) : null}
            </li>
          )
        })}
      </ul>
    </Dialog>
  )
}

type FbPage = { id: string; name: string; eligible: boolean; alreadyConnected?: boolean }

function PagePicker({ session, call, onClose, onDone }: { session: string; call: ReturnType<typeof useWorkspace>['call']; onClose: () => void; onDone: (text: string) => void }) {
  const [pages, setPages] = useState<FbPage[] | null>(null)
  const [next, setNext] = useState<number | null>(0)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  async function load(offset: number) {
    const r = await call<{ pages: FbPage[]; nextOffset: number | null }>(`/facebook-pages?session=${encodeURIComponent(session)}&offset=${offset}`)
    if (!r.ok) return setError(r.error)
    setPages((p) => [...(offset ? (p ?? []) : []), ...r.data.pages])
    setNext(r.data.nextOffset)
  }
  useEffect(() => {
    void load(0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session])

  async function pick(p: FbPage) {
    setBusy(p.id)
    const r = await call('/facebook-pages', { method: 'POST', body: { session, pageId: p.id } })
    setBusy(null)
    if (!r.ok) return setError(r.error)
    onDone(`${p.name} bağlandı.`)
  }

  return (
    <Dialog title="Bağlanacak sayfayı seçin" onClose={onClose}>
      {error ? <Notice tone="bad">{error}</Notice> : null}
      {!pages && !error ? <Loading label="Sayfalar yükleniyor" /> : null}
      <ul className="grid gap-2">
        {pages?.map((p) => (
          <li key={p.id} className={cn(card, 'flex items-center gap-3 p-3')}>
            <ProviderMark id="facebook" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{p.name}</span>
              {!p.eligible ? <span className="block text-sm text-[rgb(var(--text-secondary))]">Bu sayfada içerik oluşturma yetkiniz yok.</span> : null}
            </span>
            <button type="button" className={btn} disabled={!p.eligible || busy !== null} onClick={() => void pick(p)}>
              {busy === p.id ? 'Bağlanıyor' : 'Bağla'}
            </button>
          </li>
        ))}
      </ul>
      {next ? (
        <button type="button" className={cn(btn, 'mt-3')} onClick={() => void load(next)}>
          Daha fazla sayfa
        </button>
      ) : null}
    </Dialog>
  )
}
