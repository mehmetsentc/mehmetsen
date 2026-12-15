'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowLeft, RefreshCw, Stethoscope } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { StudioAccountDetail } from '@/lib/social/studio/view'
import { useResource, useStudio, useWorkspace } from './StudioProvider'
import { btn, card, ConnectionPill, fmtDate, Loading, Notice, PageHead, Pill, providerName, TokenPill, TwoStep } from './ui'

const METHOD: Record<string, string> = {
  instagram_login: 'Instagram ile giriş',
  facebook_login: 'Facebook ile giriş',
  threads_oauth: 'Threads ile giriş',
  tiktok_oauth: 'TikTok ile giriş',
  google_oauth: 'Google ile giriş',
  legacy: 'Eski bağlantı',
}
const CAP = { granted: ['ok', 'İzin var'], missing: ['warn', 'İzin eksik'], unsupported: ['off', 'Desteklenmiyor'], unknown: ['unknown', 'Doğrulanmadı'] } as const

export function AccountDetail({ accountId }: { accountId: string }) {
  const { can, call } = useWorkspace()
  const { cache } = useStudio()
  const r = useResource<{ account: StudioAccountDetail }>(`/accounts/${encodeURIComponent(accountId)}`)
  const [busy, setBusy] = useState<'check' | 'reconnect' | 'disconnect' | null>(null)
  const [armed, setArmed] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'bad' | 'info'; text: string } | null>(null)
  const a = r.data?.account
  const back = (
    <Link href="/social-studio/accounts" className="mb-4 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--color-text))]">
      <ArrowLeft className="h-4 w-4" aria-hidden /> Hesap Merkezi
    </Link>
  )
  if (r.error) return <>{back}<Notice tone="bad">{r.error}</Notice></>
  if (!a) return <>{back}<Loading label="Hesap yükleniyor" /></>

  async function check() {
    setBusy('check')
    const res = await call<{ state: string; message: string }>(`/accounts/${encodeURIComponent(accountId)}/check`, { method: 'POST', body: {} })
    setBusy(null)
    setNotice(res.ok ? { tone: res.data.state === 'ok' ? 'ok' : res.data.state === 'unavailable' ? 'info' : 'bad', text: res.data.message } : { tone: 'bad', text: res.error })
    r.reload()
  }
  async function reconnect() {
    setBusy('reconnect')
    const res = await call<{ authorizeUrl: string }>('/accounts/connect', { method: 'POST', body: { reconnectAccountId: accountId } })
    if (res.ok) return window.location.assign(res.data.authorizeUrl)
    setBusy(null)
    setNotice({ tone: 'bad', text: res.error })
  }
  async function disconnect() {
    setBusy('disconnect')
    const res = await call<{ jobsCancelled: number }>(`/accounts/${encodeURIComponent(accountId)}`, { method: 'DELETE' })
    setBusy(null)
    setArmed(false)
    if (!res.ok) return setNotice({ tone: 'bad', text: res.error })
    cache.put('/accounts/summary', undefined, { workspaceId: cache.workspaceId, generation: cache.generation })
    setNotice({ tone: 'ok', text: `Bağlantı kaldırıldı ve erişim anahtarı silindi.${res.data.jobsCancelled ? ` ${res.data.jobsCancelled} bekleyen yayın iptal edildi.` : ''}` })
    r.reload()
  }

  return (
    <>
      {back}
      <PageHead
        title={a.displayName}
        actions={
          <div className="flex flex-wrap gap-2">
            {can('accounts:health') && a.connection !== 'disconnected' ? (
              <button type="button" className={btn} disabled={busy !== null} onClick={() => void check()}>
                <Stethoscope className="h-4 w-4" aria-hidden /> {busy === 'check' ? 'Kontrol ediliyor' : 'Bağlantıyı kontrol et'}
              </button>
            ) : null}
            {can('accounts:connect') ? (
              <button type="button" className={btn} disabled={busy !== null} onClick={() => void reconnect()}>
                <RefreshCw className="h-4 w-4" aria-hidden /> Yeniden bağla
              </button>
            ) : null}
          </div>
        }
      >
        {providerName(a.platform)}
        {a.username ? ` · @${a.username}` : ''}
      </PageHead>
      {notice ? <Notice tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</Notice> : null}
      {a.statusReason ? <Notice tone="info">{a.statusReason}</Notice> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={cn(card, 'p-5')}>
          <h2 className="font-bold">Bağlantı</h2>
          <dl className="mt-3 grid grid-cols-[minmax(120px,auto)_1fr] gap-x-4 gap-y-2.5 text-sm">
            <Row k="Bağlantı durumu"><ConnectionPill state={a.connection} /></Row>
            <Row k="Anahtar sağlığı"><TokenPill state={a.token} /></Row>
            <Row k="Anahtar bitişi">{a.tokenExpiresAt ? fmtDate(a.tokenExpiresAt) : 'Platform tarih bildirmedi'}</Row>
            <Row k="Bağlantı yöntemi">{METHOD[a.method] ?? 'Bilinmiyor'}</Row>
            <Row k="Bağlanma">{fmtDate(a.connectedAt)}</Row>
            <Row k="Son kontrol">{a.checkedAt ? fmtDate(a.checkedAt) : 'Henüz kontrol edilmedi'}</Row>
            <Row k="Platform kimliği"><span className="break-all font-mono text-xs">{a.externalId}</span></Row>
          </dl>
        </section>
        <section className={cn(card, 'p-5')}>
          <h2 className="font-bold">Yetenekler</h2>
          <ul className="mt-3 grid gap-2.5 text-sm">
            {a.capabilities.map((c) => {
              const [tone, label] = CAP[c.state]
              return (
                <li key={c.key} className="flex flex-wrap items-center justify-between gap-2">
                  <span>{c.label}</span>
                  <Pill tone={tone} title={c.missing.length ? `Eksik: ${c.missing.join(', ')}` : undefined}>{label}</Pill>
                </li>
              )
            })}
          </ul>
        </section>
        <section className={cn(card, 'p-5 lg:col-span-2')}>
          <h2 className="font-bold">Verilen izinler</h2>
          <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">
            {a.grantedPermissions ? `Platformdan okundu${a.permissionsVerifiedAt ? `: ${fmtDate(a.permissionsVerifiedAt)}` : ''}.` : 'Platform izin listesini bildirmedi; yayın izni doğrulanmış sayılmaz.'}
          </p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {[...new Set([...a.requiredPermissions, ...(a.grantedPermissions ?? [])])].map((p) => {
              const has = a.grantedPermissions?.includes(p)
              return (
                <li key={p}>
                  <Pill tone={has ? 'ok' : a.grantedPermissions ? 'bad' : 'unknown'}>
                    <span className="font-mono">{p}</span>
                  </Pill>
                </li>
              )
            })}
          </ul>
        </section>
        {can('accounts:disconnect') && a.connection !== 'disconnected' ? (
          <section className={cn(card, 'p-5 lg:col-span-2')}>
            <h2 className="font-bold">Bağlantıyı kaldır</h2>
            <p className="mb-3 mt-1 max-w-[65ch] text-sm text-[rgb(var(--text-secondary))]">NaHaber’deki erişim anahtarı silinir ve bekleyen yayınlar iptal edilir. Platformdaki gönderileriniz kalır.</p>
            <TwoStep label="Bağlantıyı kaldır" confirm="Evet, kaldır" note={`${a.displayName} hesabının erişim anahtarı silinecek. Yeniden kullanmak için hesabı tekrar bağlamanız gerekir.`} busy={busy === 'disconnect'} armed={armed} onArm={() => setArmed(true)} onCancel={() => setArmed(false)} onConfirm={() => void disconnect()} />
          </section>
        ) : null}
      </div>
    </>
  )
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-[rgb(var(--text-secondary))]">{k}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  )
}
