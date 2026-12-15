'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { studioFetch } from './api'
import { useStudio } from './StudioProvider'
import { btnPrimary, card, Notice } from './ui'

/** Belirteç yalnız adresin # parçasında gelir; okunur okunmaz adresten silinir. */
export function InviteAccept() {
  const router = useRouter()
  const { email, refresh } = useStudio()
  const [token, setToken] = useState<string | null>(null)
  const [read, setRead] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const t = window.location.hash.slice(1)
    if (/^[A-Za-z0-9_-]{20,200}$/.test(t)) setToken(t)
    if (t) window.history.replaceState(null, '', window.location.pathname)
    setRead(true)
  }, [])

  async function accept() {
    setBusy(true)
    const r = await studioFetch<{ workspaceId?: string }>('/accept', { method: 'POST', body: { token } })
    setBusy(false)
    if (!r.ok) return setError(r.error)
    await refresh(r.data.workspaceId ?? null)
    router.replace('/social-studio')
  }

  return (
    <div className={cn(card, 'p-6')}>
      <h1 className="text-xl font-bold">Çalışma alanı daveti</h1>
      {error ? <div className="mt-4"><Notice tone="bad">{error}</Notice></div> : null}
      {token ? (
        <>
          <p className="mt-2 text-sm text-[rgb(var(--text-secondary))]">{email} adresiyle katılacaksınız. Davet yalnız gönderildiği e-posta adresinin doğrulanmış hesabıyla kabul edilir.</p>
          <button type="button" className={cn(btnPrimary, 'mt-5 w-full')} disabled={busy} onClick={() => void accept()}>{busy ? 'Katılınıyor' : 'Daveti kabul et'}</button>
        </>
      ) : read ? (
        <p className="mt-2 text-sm text-[rgb(var(--text-secondary))]">Geçerli bir davet bağlantısı bulunamadı. Bağlantıyı gönderen kişiden yenisini isteyin.</p>
      ) : null}
    </div>
  )
}
