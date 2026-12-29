'use client'

/**
 * Faz 02 — Çalışma Alanı Merkezi. Seçili alan SEKME bazında (sessionStorage)
 * tutulur; her yanıt alan + nesil anahtarıyla önbelleğe yazılır, alan
 * değişince önbellek boşalır ve geç gelen eski yanıt atılır. Sunucu bu
 * seçime güvenmez: her istekte üyelik ve izin yeniden doğrulanır.
 * Tarayıcı onay penceresi (confirm) kullanılmaz; yıkıcı işlemler iki adımlıdır.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { auth } from '@/lib/firebase/auth'
import { cn } from '@/lib/utils'
import { readTabWorkspace, WorkspaceScopedCache, writeTabWorkspace } from '@/lib/social/workspace/clientScope'
import { ROLE_LABELS_TR, WORKSPACE_ROLE_PERMISSIONS, PERMISSION_LABELS_TR, canGrantRole, type WorkspacePermission } from '@/lib/social/workspace/permissions'
import { WORKSPACE_ROLES, type WorkspaceRole } from '@/lib/social/workspace/types'

import { ReviewerAccessPanel } from './ReviewerAccessPanel'

type WsItem = { id: string; name: string; kind: string; role: WorkspaceRole; source: 'legacy' | 'explicit'; isTest: boolean }
type ListResp = { workspaces: WsItem[]; enabled: boolean; onboarding: boolean; platformAdmin: boolean }
type Member = { uid: string; role: WorkspaceRole; status: string; email: string | null; displayName: string | null; isMe: boolean }
type Invite = { id: string; ref: string; email: string; role: WorkspaceRole; status: string; expiresAt: number }
type Brand = { id: string; name: string; managedBy: string; accountIds: string[] }
type AuditEntry = { id?: string; action: string; actorUid: string; createdAt: number; targetType?: string }
type Settings = { aiMessageProcessing: boolean; aiAllowedProviders: string[]; aiDpaAccepted: boolean; allowSupportAccess: boolean; inviteDomain: string | null; requirePublishApproval: boolean }

const KIND_LABEL: Record<string, string> = {
  corporate: 'Kurumsal',
  publisher: 'Yayıncı',
  personal: 'Kişisel',
  business: 'İşletme',
  agency: 'Ajans',
  creator: 'İçerik üreticisi',
  enterprise: 'Kurum',
  reviewer: 'İnceleme (test)',
}

async function call<T>(path: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  try {
    const res = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(init?.headers ?? {}) } })
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>
    if (!res.ok) return { ok: false, error: typeof body.error === 'string' ? body.error : `Hata (${res.status})` }
    return { ok: true, data: body as T }
  } catch {
    return { ok: false, error: 'Bağlantı hatası' }
  }
}

const card = 'rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4'
const btn = 'rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5 text-sm font-medium hover:bg-[rgb(var(--color-muted))]/10 disabled:opacity-50'
const input = 'rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-3 py-1.5 text-sm'

type Tab = 'overview' | 'members' | 'invites' | 'brands' | 'security' | 'audit'
const TABS: Array<{ id: Tab; label: string; perm: WorkspacePermission }> = [
  { id: 'overview', label: 'Genel', perm: 'workspace:view' },
  { id: 'members', label: 'Üyeler', perm: 'members:view' },
  { id: 'invites', label: 'Davetler', perm: 'members:invite' },
  { id: 'brands', label: 'Markalar', perm: 'brands:view' },
  { id: 'security', label: 'Güvenlik ve AI', perm: 'workspace:settings' },
  { id: 'audit', label: 'Denetim kaydı', perm: 'audit:view' },
]

export function WorkspaceCenter() {
  const [list, setList] = useState<ListResp | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const cache = useRef(new WorkspaceScopedCache<unknown>())

  useEffect(() => {
    void call<ListResp>('/api/admin/social/workspaces').then((r) => {
      if (!r.ok) return setErr(r.error)
      setList(r.data)
      const saved = readTabWorkspace(typeof window === 'undefined' ? null : window.sessionStorage)
      const pick = r.data.workspaces.find((w) => w.id === saved) ?? r.data.workspaces[0]
      if (pick) choose(pick.id)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function choose(id: string) {
    cache.current.switchTo(id)
    writeTabWorkspace(typeof window === 'undefined' ? null : window.sessionStorage, id)
    setSelected(id)
  }

  const current = useMemo(() => list?.workspaces.find((w) => w.id === selected) ?? null, [list, selected])

  if (err) return <p className="text-sm text-red-600">{err}</p>
  if (!list) return <Loader2 className="h-5 w-5 animate-spin" />

  return (
    <div className="space-y-4">
      {!list.enabled && (
        <div className={cn(card, 'text-sm')}>
          Çok kiracılı çalışma alanları <b>kapalı</b> (özellik bayrağı). Aşağıda bugünkü erişiminiz, mevcut NaHaber rollerinden türetilmiş alanlar olarak salt okunur gösterilir. Müşteri çalışma alanı, üye daveti ve marka yönetimi bayrak açılınca kullanılabilir.
        </div>
      )}
      <div className={cn(card, 'flex flex-wrap items-center gap-3')}>
        <label className="text-sm font-medium" htmlFor="ws-select">Çalışma alanı</label>
        <select id="ws-select" className={input} value={selected ?? ''} onChange={(e) => choose(e.target.value)}>
          {list.workspaces.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} · {KIND_LABEL[w.kind] ?? w.kind}
              {w.isTest ? ' · TEST' : ''}
            </option>
          ))}
        </select>
        {current && <span className="text-xs text-[rgb(var(--color-muted))]">Rolünüz: {ROLE_LABELS_TR[current.role]}</span>}
        <span className="text-xs text-[rgb(var(--color-muted))]">Seçim yalnız bu sekmede geçerlidir.</span>
      </div>
      {list.platformAdmin && <ReviewerAccessPanel />}
      {list.platformAdmin && list.enabled && <CreateTestWorkspace onCreated={(id) => { setList(null); void call<ListResp>('/api/admin/social/workspaces').then((r) => { if (r.ok) { setList(r.data); choose(id) } }) }} onboarding={list.onboarding} />}
      {current && (current.source === 'explicit' ? <ExplicitWorkspace key={current.id} ws={current} cache={cache.current} /> : <LegacyWorkspace ws={current} />)}
    </div>
  )
}

function LegacyWorkspace({ ws }: { ws: WsItem }) {
  return (
    <div className={cn(card, 'space-y-2 text-sm')}>
      <p>
        <b>{ws.name}</b> mevcut NaHaber yetkilendirmesinden türetilir ({KIND_LABEL[ws.kind] ?? ws.kind}). Üyeler CMS rolleri, il ekipleri ve yayıncı üyelikleriyle yönetilir; burada değişiklik yapılmaz.
      </p>
      <p className="text-[rgb(var(--color-muted))]">Bu alandaki hesaplar <a className="underline" href="/admin/social/accounts">Sosyal Hesaplar</a> sayfasında listelenir.</p>
    </div>
  )
}

function CreateTestWorkspace({ onCreated, onboarding }: { onCreated: (id: string) => void; onboarding: boolean }) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState('agency')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  return (
    <details className={card}>
      <summary className="cursor-pointer text-sm font-medium">Platform: test çalışma alanı oluştur</summary>
      <div className="mt-3 flex flex-wrap gap-2">
        <input className={input} placeholder="Ad" value={name} onChange={(e) => setName(e.target.value)} />
        <select className={input} value={kind} onChange={(e) => setKind(e.target.value)}>
          {['agency', 'business', 'creator', 'enterprise'].map((k) => (
            <option key={k} value={k}>{KIND_LABEL[k]}</option>
          ))}
        </select>
        <button
          className={btn}
          disabled={busy || name.trim().length < 2}
          onClick={async () => {
            setBusy(true)
            const r = await call<{ workspace: { id: string } }>('/api/admin/social/workspaces', { method: 'POST', body: JSON.stringify({ name, kind, isTest: true }) })
            setBusy(false)
            if (!r.ok) return setMsg(r.error)
            onCreated(r.data.workspace.id)
          }}
        >
          Oluştur (test)
        </button>
      </div>
      <p className="mt-2 text-xs text-[rgb(var(--color-muted))]">{onboarding ? 'Müşteri açılışı açık.' : 'Gerçek müşteri açılışı kapalı; yalnız test alanı oluşturulur.'} {msg}</p>
    </details>
  )
}

function useWsResource<T>(cache: WorkspaceScopedCache<unknown>, wsId: string, resource: string) {
  const [data, setData] = useState<T | null>((cache.get(resource) as T | undefined) ?? null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(async () => {
    const req = { workspaceId: cache.workspaceId, generation: cache.generation }
    const base = `/api/admin/social/workspaces/${encodeURIComponent(wsId)}`
    const r = await call<T>(resource ? `${base}/${resource}` : base)
    if (!r.ok) return setError(r.error)
    if (cache.put(resource, r.data, req)) setData(r.data)
  }, [cache, wsId, resource])
  useEffect(() => {
    void reload()
  }, [reload])
  return { data, error, reload }
}

function ExplicitWorkspace({ ws, cache }: { ws: WsItem; cache: WorkspaceScopedCache<unknown> }) {
  const perms = useMemo(() => new Set(WORKSPACE_ROLE_PERMISSIONS[ws.role]), [ws.role])
  const tabs = TABS.filter((t) => perms.has(t.perm))
  const [tab, setTab] = useState<Tab>('overview')
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={cn(btn, tab === t.id && 'bg-[rgb(var(--color-muted))]/15')} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'overview' && <Overview ws={ws} perms={perms} />}
      {tab === 'members' && <Members ws={ws} cache={cache} />}
      {tab === 'invites' && <Invites ws={ws} cache={cache} />}
      {tab === 'brands' && <Brands ws={ws} cache={cache} canManage={perms.has('brands:manage')} />}
      {tab === 'security' && <Security ws={ws} cache={cache} canAi={perms.has('ai:policy')} />}
      {tab === 'audit' && <Audit ws={ws} cache={cache} />}
    </div>
  )
}

function Overview({ ws, perms }: { ws: WsItem; perms: Set<WorkspacePermission> }) {
  return (
    <div className={cn(card, 'space-y-2 text-sm')}>
      <p>
        <b>{ws.name}</b> · {KIND_LABEL[ws.kind] ?? ws.kind} {ws.isTest && <span className="rounded bg-amber-100 px-1.5 text-xs text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">TEST</span>}
      </p>
      <p>Rolünüz: {ROLE_LABELS_TR[ws.role]}</p>
      <p className="text-xs text-[rgb(var(--color-muted))]">Yetkileriniz: {[...perms].map((p) => PERMISSION_LABELS_TR[p]).join(', ')}</p>
    </div>
  )
}

function Members({ ws, cache }: { ws: WsItem; cache: WorkspaceScopedCache<unknown> }) {
  const { data, error, reload } = useWsResource<{ members: Member[]; myRole: WorkspaceRole }>(cache, ws.id, 'members')
  const [pending, setPending] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  async function patch(uid: string, change: Record<string, unknown>) {
    const r = await call(`/api/admin/social/workspaces/${encodeURIComponent(ws.id)}/members`, { method: 'PATCH', body: JSON.stringify({ uid, ...change }) })
    setPending(null)
    setMsg(r.ok ? 'Kaydedildi' : r.error)
    void reload()
  }
  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (!data) return <Loader2 className="h-5 w-5 animate-spin" />
  const canRole = WORKSPACE_ROLE_PERMISSIONS[data.myRole].includes('members:role')
  const canRemove = WORKSPACE_ROLE_PERMISSIONS[data.myRole].includes('members:remove')
  return (
    <div className={card}>
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase text-[rgb(var(--color-muted))]">
          <tr><th className="py-1">Üye</th><th>Rol</th><th>Durum</th><th /></tr>
        </thead>
        <tbody>
          {data.members.map((m) => (
            <tr key={m.uid} className="border-t border-[rgb(var(--color-border))]">
              <td className="py-1.5">{m.displayName ?? m.email ?? 'Kullanıcı'}{m.isMe && ' (siz)'}</td>
              <td>
                {canRole && !m.isMe && m.status === 'active' ? (
                  <select className={input} value={m.role} onChange={(e) => void patch(m.uid, { role: e.target.value })}>
                    {WORKSPACE_ROLES.filter((r) => r === m.role || canGrantRole(data.myRole, r)).map((r) => (
                      <option key={r} value={r}>{ROLE_LABELS_TR[r]}</option>
                    ))}
                  </select>
                ) : (
                  ROLE_LABELS_TR[m.role]
                )}
              </td>
              <td>{m.status === 'active' ? 'Aktif' : m.status === 'suspended' ? 'Askıda' : 'Kaldırıldı'}</td>
              <td className="text-right">
                {canRemove && !m.isMe && m.status !== 'removed' && (
                  pending === m.uid ? (
                    <span className="space-x-1">
                      <button className={cn(btn, 'text-red-700')} onClick={() => void patch(m.uid, { status: 'removed' })}>Evet, kaldır</button>
                      <button className={btn} onClick={() => setPending(null)}>Vazgeç</button>
                    </span>
                  ) : (
                    <span className="space-x-1">
                      <button className={btn} onClick={() => void patch(m.uid, { status: m.status === 'active' ? 'suspended' : 'active' })}>{m.status === 'active' ? 'Askıya al' : 'Etkinleştir'}</button>
                      <button className={btn} onClick={() => setPending(m.uid)}>Kaldır</button>
                    </span>
                  )
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {msg && <p className="mt-2 text-xs">{msg}</p>}
    </div>
  )
}

function Invites({ ws, cache }: { ws: WsItem; cache: WorkspaceScopedCache<unknown> }) {
  const { data, error, reload } = useWsResource<{ invitations: Invite[] }>(cache, ws.id, 'invitations')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<WorkspaceRole>('VIEWER')
  const [link, setLink] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  return (
    <div className={cn(card, 'space-y-3')}>
      <div className="flex flex-wrap gap-2">
        <input className={input} type="email" placeholder="e-posta" value={email} onChange={(e) => setEmail(e.target.value)} />
        <select className={input} value={role} onChange={(e) => setRole(e.target.value as WorkspaceRole)}>
          {WORKSPACE_ROLES.filter((r) => canGrantRole(ws.role, r)).map((r) => (
            <option key={r} value={r}>{ROLE_LABELS_TR[r]}</option>
          ))}
        </select>
        <button
          className={btn}
          onClick={async () => {
            const r = await call<{ acceptPath: string }>(`/api/admin/social/workspaces/${encodeURIComponent(ws.id)}/invitations`, { method: 'POST', body: JSON.stringify({ email, role }) })
            if (!r.ok) return setMsg(r.error)
            setLink(`${window.location.origin}${r.data.acceptPath}`)
            setEmail('')
            setMsg(null)
            void reload()
          }}
        >
          Davet oluştur
        </button>
      </div>
      <p className="text-xs text-[rgb(var(--color-muted))]">E-posta gönderilmez. Bağlantı yalnız bir kez gösterilir, 7 gün geçerlidir ve yalnız davet edilen e-postanın doğrulanmış hesabıyla kabul edilir.</p>
      {link && <p className="break-all rounded bg-[rgb(var(--color-muted))]/10 p-2 text-xs">{link}</p>}
      {msg && <p className="text-xs text-red-600">{msg}</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}
      {data && (
        <ul className="space-y-1 text-sm">
          {data.invitations.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-2">
              <span>{i.email}</span>
              <span className="text-xs">{ROLE_LABELS_TR[i.role]}</span>
              <span className="text-xs text-[rgb(var(--color-muted))]">{i.status === 'pending' && i.expiresAt < Date.now() ? 'süresi doldu' : i.status}</span>
              {i.status === 'pending' && (
                <button className={btn} onClick={async () => { await call(`/api/admin/social/workspaces/${encodeURIComponent(ws.id)}/invitations?id=${i.id}`, { method: 'DELETE' }); void reload() }}>
                  Geri al
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Brands({ ws, cache, canManage }: { ws: WsItem; cache: WorkspaceScopedCache<unknown>; canManage: boolean }) {
  const { data, error, reload } = useWsResource<{ brands: Brand[] }>(cache, ws.id, 'brands')
  const [name, setName] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  return (
    <div className={cn(card, 'space-y-3')}>
      {canManage && (
        <div className="flex gap-2">
          <input className={input} placeholder="Marka adı" value={name} onChange={(e) => setName(e.target.value)} />
          <button className={btn} onClick={async () => { const r = await call(`/api/admin/social/workspaces/${encodeURIComponent(ws.id)}/brands`, { method: 'POST', body: JSON.stringify({ name }) }); setMsg(r.ok ? null : r.error); setName(''); void reload() }}>
            Ekle
          </button>
        </div>
      )}
      {(error || msg) && <p className="text-xs text-red-600">{error ?? msg}</p>}
      <ul className="text-sm">
        {data?.brands.map((b) => (
          <li key={b.id}>{b.name} <span className="text-xs text-[rgb(var(--color-muted))]">· {b.accountIds.length} hesap{b.managedBy === 'nahaber_network' ? ' · NaHaber ağı (salt okunur)' : ''}</span></li>
        ))}
        {data && data.brands.length === 0 && <li className="text-[rgb(var(--color-muted))]">Henüz marka yok.</li>}
      </ul>
    </div>
  )
}

function Security({ ws, cache, canAi }: { ws: WsItem; cache: WorkspaceScopedCache<unknown>; canAi: boolean }) {
  const { data, error, reload } = useWsResource<{ workspace: { settings: Settings } }>(cache, ws.id, '')
  const [msg, setMsg] = useState<string | null>(null)
  const s = data?.workspace.settings
  async function save(patch: Partial<Settings>) {
    const r = await call(`/api/admin/social/workspaces/${encodeURIComponent(ws.id)}/settings`, { method: 'PATCH', body: JSON.stringify(patch) })
    setMsg(r.ok ? 'Kaydedildi' : r.error)
    void reload()
  }
  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (!s) return <Loader2 className="h-5 w-5 animate-spin" />
  return (
    <div className={cn(card, 'space-y-3 text-sm')}>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={s.requirePublishApproval} onChange={(e) => void save({ requirePublishApproval: e.target.checked })} /> Yayın öncesi onay zorunlu
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={s.allowSupportAccess} onChange={(e) => void save({ allowSupportAccess: e.target.checked })} /> NaHaber destek ekibi süreli erişim talep edebilir (her talep ayrıca onaylanır)
      </label>
      <div className="rounded-lg border border-[rgb(var(--color-border))] p-3">
        <p className="font-medium">Mesajların yapay zekâ ile işlenmesi</p>
        <p className="text-xs text-[rgb(var(--color-muted))]">Yeni çalışma alanlarında kapalıdır. Açmak için veri işleme sözleşmesinin kabulü ve en az bir sağlayıcı gerekir. Yalnız sahip değiştirebilir.</p>
        <p className="mt-1">Durum: <b>{s.aiMessageProcessing ? 'Açık' : 'Kapalı'}</b> · Sağlayıcılar: {s.aiAllowedProviders.join(', ') || '—'} · Sözleşme: {s.aiDpaAccepted ? 'kabul edildi' : 'yok'}</p>
        {canAi && s.aiMessageProcessing && <button className={cn(btn, 'mt-2')} onClick={() => void save({ aiMessageProcessing: false })}>Kapat</button>}
      </div>
      {msg && <p className="text-xs">{msg}</p>}
    </div>
  )
}

function Audit({ ws, cache }: { ws: WsItem; cache: WorkspaceScopedCache<unknown> }) {
  const { data, error } = useWsResource<{ entries: AuditEntry[] }>(cache, ws.id, 'audit')
  if (error) return <p className="text-sm text-red-600">{error}</p>
  return (
    <div className={card}>
      <ul className="space-y-1 text-xs">
        {data?.entries.map((e, i) => (
          <li key={e.id ?? i}>
            {new Date(e.createdAt).toLocaleString('tr-TR')} · {e.action}{e.targetType ? ` · ${e.targetType}` : ''}
          </li>
        ))}
        {data && data.entries.length === 0 && <li>Kayıt yok.</li>}
      </ul>
    </div>
  )
}
