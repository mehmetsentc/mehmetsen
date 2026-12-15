'use client'

/**
 * Davet kabulü. Token URL parçasında (#) gelir: sunucu loglarına ve Referer
 * başlığına düşmez. Sayfa açılınca token adres çubuğundan silinir.
 */
import { useEffect, useState } from 'react'
import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { auth } from '@/lib/firebase/auth'

export default function AcceptWorkspaceInvitePage() {
  const [token, setToken] = useState<string | null>(null)
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')
  const [msg, setMsg] = useState('')

  useEffect(() => {
    const t = window.location.hash.slice(1)
    if (/^[A-Za-z0-9_-]{20,200}$/.test(t)) setToken(t)
    window.history.replaceState(null, '', window.location.pathname)
  }, [])

  async function accept() {
    if (!token) return
    setState('busy')
    const idToken = (await auth.currentUser?.getIdToken()) ?? ''
    const res = await fetch('/api/admin/social/workspaces/invitations/accept', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ token }),
    })
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    setToken(null)
    if (!res.ok) {
      setState('error')
      setMsg(body.error ?? 'Davet kabul edilemedi')
      return
    }
    setState('done')
  }

  return (
    <AdminOsPageShell title="Çalışma alanı daveti" subtitle="Daveti kabul ederek alana katılırsınız">
      <div className="max-w-lg space-y-3 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4 text-sm">
        {state === 'done' ? (
          <p>
            Davet kabul edildi. <a className="underline" href="/admin/social/workspace">Çalışma alanına git</a>
          </p>
        ) : token ? (
          <>
            <p>Bu davet yalnız davet edilen e-posta adresinin doğrulanmış hesabıyla kabul edilebilir.</p>
            <button className="rounded-lg border px-3 py-1.5 font-medium" disabled={state === 'busy'} onClick={() => void accept()}>
              Daveti kabul et
            </button>
          </>
        ) : (
          <p>{state === 'error' ? msg : 'Geçerli bir davet bağlantısı bulunamadı.'}</p>
        )}
      </div>
    </AdminOsPageShell>
  )
}
