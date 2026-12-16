'use client'

/**
 * Meta inceleyici erişimi — yalnız platform süper yöneticisi görür (sunucu ayrıca denetler).
 * Ortam bayrağı kapalıyken yeni erişim açılamaz; açık erişim her zaman kapatılabilir.
 */
import { useCallback, useEffect, useState } from 'react'
import { auth } from '@/lib/firebase/auth'

type Item = { workspaceId: string; name: string; enabled: boolean; publishing: boolean; userIds: string[]; accountIds: string[]; dailyPerAccount: number; until: number; connected: string[]; refused: string[] }
type Data = { flag: boolean; items: Item[] }

async function call<T>(body?: unknown): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  try {
    const r = await fetch('/api/admin/social/reviewer', { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
    const d = (await r.json().catch(() => ({}))) as { error?: string }
    return r.ok ? { ok: true, data: d as T } : { ok: false, error: d.error ?? `Hata (${r.status})` }
  } catch {
    return { ok: false, error: 'Bağlantı hatası' }
  }
}

const card = 'rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4'
const btn = 'rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5 text-sm font-medium hover:bg-[rgb(var(--color-muted))]/10 disabled:opacity-50'
const field = 'rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-3 py-1.5 text-sm'
const muted = 'text-xs text-[rgb(var(--color-muted))]'

export function ReviewerAccessPanel() {
  const [data, setData] = useState<Data | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    const r = await call<Data>()
    if (r.ok) setData(r.data)
    else setMsg(r.error)
  }, [])
  useEffect(() => void load(), [load])
  const send = async (body: unknown, done: string) => {
    setBusy(true)
    const r = await call(body)
    setMsg(r.ok ? done : r.error)
    if (r.ok) await load()
    setBusy(false)
  }
  if (!data) return msg ? <p className="text-sm text-red-600">{msg}</p> : null
  return (
    <section className={`${card} space-y-3`} aria-labelledby="reviewer-title">
      <div>
        <h2 id="reviewer-title" className="text-sm font-semibold">Meta inceleyici erişimi</h2>
        <p className={muted}>{data.flag ? 'Yalnız aşağıdaki kullanıcı ve test hesapları için açılır; müşteri erişimini açmaz.' : 'Sunucuda kapalı. Yeni erişim açılamaz.'}</p>
      </div>
      {data.items.map((i) => (
        <ReviewerItem key={`${i.workspaceId}:${i.accountIds.join()}:${i.dailyPerAccount}`} item={i} flag={data.flag} busy={busy} send={send} />
      ))}
      {data.flag && <CreateForm busy={busy} send={send} />}
      <p role="status" className="text-sm">{msg}</p>
    </section>
  )
}

type Send = (body: unknown, done: string) => Promise<void>

function ReviewerItem({ item, flag, busy, send }: { item: Item; flag: boolean; busy: boolean; send: Send }) {
  const [accounts, setAccounts] = useState(item.accountIds.join('\n'))
  const [daily, setDaily] = useState(item.dailyPerAccount)
  const [days, setDays] = useState(30)
  const expired = item.until <= Date.now()
  const update = (patch: Record<string, unknown>, done: string) => send({ action: 'update', workspaceId: item.workspaceId, ...patch }, done)
  return (
    <div className="space-y-3 rounded-lg border border-[rgb(var(--color-border))] p-3">
      <p className="text-sm font-medium">
        {item.name} · {expired ? 'Süresi doldu' : item.enabled && flag ? 'Açık' : 'Kapalı'} · Yayın {item.enabled && item.publishing && flag && !expired ? 'açık' : 'kapalı'}
      </p>
      <p className={muted}>Bitiş: {new Date(item.until).toLocaleString('tr-TR')} · Bağlı hesap: {item.connected.join(', ') || 'yok'}</p>
      <div className="flex flex-wrap gap-2">
        {item.enabled ? (
          <button className={btn} disabled={busy} onClick={() => update({ enabled: false }, 'Erişim ve yayın kapatıldı.')}>Erişimi kapat</button>
        ) : (
          <button className={btn} disabled={busy || !flag || expired} onClick={() => update({ enabled: true }, 'Erişim açıldı. Yayın izni ayrıca verilir.')}>Erişimi aç</button>
        )}
        {item.enabled && <button className={btn} disabled={busy || !flag || expired} onClick={() => update({ publishing: !item.publishing }, item.publishing ? 'Yayın kapatıldı.' : 'Yayın açıldı.')}>{item.publishing ? 'Yayını kapat' : 'Yayını aç'}</button>}
      </div>
      <label className="block text-sm">
        İzinli test hesapları (her satıra bir tane, örnek: threads_123)
        <textarea className={`${field} mt-1 w-full font-mono`} rows={3} value={accounts} onChange={(e) => setAccounts(e.target.value)} />
      </label>
      {item.refused.length > 0 && <p className="text-sm">Listede olmadığı için reddedilen: {item.refused.join(', ')}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-sm">
          Hesap başına günlük yayın <input type="number" min={1} max={20} className={`${field} ml-1 w-20`} value={daily} onChange={(e) => setDaily(Number(e.target.value))} />
        </label>
        <button className={btn} disabled={busy || !flag} onClick={() => update({ accountIds: accounts.split(/[\s,]+/).filter(Boolean), dailyPerAccount: daily }, 'Liste kaydedildi.')}>Listeyi kaydet</button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-sm">
          Bugünden itibaren gün <input type="number" min={1} max={30} className={`${field} ml-1 w-20`} value={days} onChange={(e) => setDays(Number(e.target.value))} />
        </label>
        <button className={btn} disabled={busy || !flag} onClick={() => update({ days }, 'Süre güncellendi.')}>Süreyi güncelle</button>
      </div>
    </div>
  )
}

function CreateForm({ busy, send }: { busy: boolean; send: Send }) {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('Meta App Review')
  const [days, setDays] = useState(14)
  return (
    <details>
      <summary className="cursor-pointer text-sm font-medium">Yeni inceleme erişimi</summary>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-sm">Kullanıcının e-postası<br /><input type="email" className={field} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="text-sm">Alan adı<br /><input className={field} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="text-sm">Gün<br /><input type="number" min={1} max={30} className={`${field} w-20`} value={days} onChange={(e) => setDays(Number(e.target.value))} /></label>
        <button className={btn} disabled={busy || !email || name.trim().length < 2} onClick={() => send({ action: 'create', email, name, days }, 'Oluşturuldu. Kapalı başlar.')}>Oluştur</button>
      </div>
      <p className={`${muted} mt-2`}>Kullanıcı önce normal üye olmalı; yönetim rolü ya da başka çalışma alanı olmamalı.</p>
    </details>
  )
}
