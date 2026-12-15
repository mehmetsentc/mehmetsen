'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { canGrantRole, PERMISSION_LABELS_TR, ROLE_LABELS_TR, WORKSPACE_ROLE_PERMISSIONS } from '@/lib/social/workspace/permissions'
import { WORKSPACE_ROLES, type WorkspaceRole } from '@/lib/social/workspace/types'
import { useResource, useWorkspace } from './StudioProvider'
import { btn, btnPrimary, card, fmtDate, input, Loading, Notice, PageHead, Pill } from './ui'

type Member = { uid: string; role: WorkspaceRole; status: string; email: string | null; displayName: string | null; isMe: boolean }
type Invite = { id: string; email: string; role: WorkspaceRole; status: 'pending' | 'accepted' | 'revoked' | 'expired'; expiresAt: number }
const INVITE: Record<Invite['status'], string> = { pending: 'Bekliyor', accepted: 'Kabul edildi', revoked: 'Geri alındı', expired: 'Süresi doldu' }

export function Team() {
  const { ws, can, call } = useWorkspace()
  const members = useResource<{ members: Member[] }>('/members')
  const invites = useResource<{ invitations: Invite[] }>(can('members:invite') ? '/invitations' : null)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const [link, setLink] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<WorkspaceRole>('VIEWER')
  const [armed, setArmed] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const grantable = WORKSPACE_ROLES.filter((r) => canGrantRole(ws.role, r))

  async function change(uid: string, body: Record<string, unknown>, done: string) {
    setBusy(true)
    const r = await call('/members', { method: 'PATCH', body: { uid, ...body } })
    setBusy(false)
    setArmed(null)
    setNotice(r.ok ? { ok: true, text: done } : { ok: false, text: r.error })
    members.reload()
  }
  async function invite(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const r = await call<{ acceptPath: string }>('/invitations', { method: 'POST', body: { email, role } })
    setBusy(false)
    if (!r.ok) return setNotice({ ok: false, text: r.error })
    setEmail('')
    setLink(`${window.location.origin}${r.data.acceptPath}`)
    setNotice(null)
    invites.reload()
  }
  async function revoke(id: string) {
    const r = await call(`/invitations?id=${id}`, { method: 'DELETE' })
    setNotice(r.ok ? { ok: true, text: 'Davet geri alındı.' } : { ok: false, text: r.error })
    invites.reload()
  }

  return (
    <>
      <PageHead title="Ekip ve Yetkiler">Roller yalnız bu çalışma alanında geçerlidir.</PageHead>
      {notice ? <Notice tone={notice.ok ? 'ok' : 'bad'} onClose={() => setNotice(null)}>{notice.text}</Notice> : null}
      {members.error ? <Notice tone="bad">{members.error}</Notice> : null}
      {members.loading ? <Loading /> : null}
      {members.data ? (
        <ul className={cn(card, 'divide-y divide-[rgb(var(--color-border))]')}>
          {members.data.members.map((m) => {
            const name = m.displayName || m.email || 'Adı bildirilmedi'
            const editable = !m.isMe && canGrantRole(ws.role, m.role)
            return (
              <li key={m.uid} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <span className="min-w-[180px] flex-1">
                  <span className="block font-semibold">{name}{m.isMe ? ' (siz)' : ''}</span>
                  {m.displayName && m.email ? <span className="block text-[rgb(var(--text-secondary))]">{m.email}</span> : null}
                </span>
                {m.status === 'suspended' ? <Pill tone="off">Askıda</Pill> : null}
                {editable && can('members:role') ? (
                  <select aria-label={`${name} rolü`} className={cn(input, 'w-auto')} value={m.role} disabled={busy} onChange={(e) => void change(m.uid, { role: e.target.value }, 'Rol değiştirildi.')}>
                    {[...new Set([m.role, ...grantable])].map((r) => <option key={r} value={r}>{ROLE_LABELS_TR[r]}</option>)}
                  </select>
                ) : (
                  <span>{ROLE_LABELS_TR[m.role]}</span>
                )}
                {editable && can('members:remove') ? (
                  armed === m.uid ? (
                    <span className="flex gap-2">
                      <button className={cn(btn, 'border-red-300 text-red-700')} disabled={busy} onClick={() => void change(m.uid, { status: 'removed' }, 'Üye kaldırıldı. Erişimi hemen sona erdi.')}>Evet, kaldır</button>
                      <button className={btn} onClick={() => setArmed(null)}>Vazgeç</button>
                    </span>
                  ) : (
                    <button className={btn} aria-label={`${name} üyeliğini kaldır`} onClick={() => setArmed(m.uid)}>Kaldır</button>
                  )
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}

      {can('members:invite') ? (
        <section className="mt-8">
          <h2 className="font-bold">Davet</h2>
          <form onSubmit={(e) => void invite(e)} className="mt-3 flex flex-wrap gap-2">
            <input type="email" required aria-label="Davet edilecek e-posta" placeholder="E-posta adresi" className={cn(input, 'min-w-[220px] flex-1')} value={email} onChange={(e) => setEmail(e.target.value)} />
            <select aria-label="Davet rolü" className={cn(input, 'w-auto')} value={role} onChange={(e) => setRole(e.target.value as WorkspaceRole)}>
              {grantable.map((r) => <option key={r} value={r}>{ROLE_LABELS_TR[r]}</option>)}
            </select>
            <button className={btnPrimary} disabled={busy}>Davet bağlantısı oluştur</button>
          </form>
          {link ? (
            <div className="mt-3">
              <Notice tone="ok" onClose={() => setLink(null)}>
                <p>Bağlantı yalnız bir kez gösterilir ve e-posta gönderilmez. Davet ettiğiniz kişiye kendiniz iletin.</p>
                <input readOnly aria-label="Davet bağlantısı" className={cn(input, 'mt-2 font-mono text-xs')} value={link} onFocus={(e) => e.target.select()} />
              </Notice>
            </div>
          ) : null}
          {invites.data?.invitations.length ? (
            <ul className={cn(card, 'mt-3 divide-y divide-[rgb(var(--color-border))]')}>
              {invites.data.invitations.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                  <span className="min-w-[180px] flex-1">
                    <span className="block font-semibold">{i.email}</span>
                    <span className="block text-[rgb(var(--text-secondary))]">{ROLE_LABELS_TR[i.role]}, {INVITE[i.status]}{i.status === 'pending' ? `, son gün ${fmtDate(i.expiresAt)}` : ''}</span>
                  </span>
                  {i.status === 'pending' ? <button className={btn} onClick={() => void revoke(i.id)}>Daveti geri al</button> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      <section className="mt-8">
        <h2 className="font-bold">Rol yetkileri</h2>
        <div className={cn(card, 'mt-3 divide-y divide-[rgb(var(--color-border))]')}>
          {WORKSPACE_ROLES.map((r) => (
            <details key={r} className="px-4 py-3 text-sm">
              <summary className="cursor-pointer font-semibold">{ROLE_LABELS_TR[r]}</summary>
              <p className="mt-2 max-w-[75ch] leading-relaxed text-[rgb(var(--text-secondary))]">{WORKSPACE_ROLE_PERMISSIONS[r].map((p) => PERMISSION_LABELS_TR[p]).join(', ')}.</p>
            </details>
          ))}
        </div>
      </section>
    </>
  )
}
