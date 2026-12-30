'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { EmailAuthProvider, GoogleAuthProvider, OAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup } from 'firebase/auth'
import { Loader2, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { ADMIN_FIELD } from '@/components/admin/ui/AdminTabs'
import { AdminOsErrorState } from '@/components/admin/os/AdminOsPageShell'
import { auth } from '@/lib/firebase/auth'
import { cn } from '@/lib/utils'
import { BAD, errorText, GOOD, L, num, setReauthHandler, unitLabel } from './client'

export const FIELD = cn(ADMIN_FIELD, 'w-full min-w-0')
const MUTED = 'text-[rgb(var(--color-muted))]'

export function Card({ title, hint, right, children, className }: { title?: string; hint?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('min-w-0 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4', className)}>
      {title || right ? (
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            {title ? <h2 className="text-sm font-semibold text-[rgb(var(--color-text))]">{title}</h2> : null}
            {hint ? <p className={cn('mt-0.5 text-xs', MUTED)}>{hint}</p> : null}
          </div>
          {right ? <div className="flex flex-wrap gap-2">{right}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  )
}

export function Badge({ s, children, tone }: { s?: string | null; children?: ReactNode; tone?: 'ok' | 'bad' | 'warn' | 'mute' }) {
  const t = tone ?? (s && GOOD.has(s) ? 'ok' : s && BAD.has(s) ? 'bad' : s && ['UNKNOWN', 'NOT_MEASURED', 'INACTIVE', 'RETIRED', 'NOT_CONFIGURED', 'INHERIT', 'INFO'].includes(s) ? 'mute' : 'warn')
  return (
    <span className={cn('inline-flex items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium', t === 'ok' && 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', t === 'bad' && 'bg-red-500/10 text-red-700 dark:text-red-300', t === 'warn' && 'bg-amber-500/10 text-amber-700 dark:text-amber-300', t === 'mute' && 'bg-slate-500/10 text-[rgb(var(--color-muted))]')}>
      {children ?? L(s)}
    </span>
  )
}

export function Btn({ onClick, children, kind = 'ghost', busy, disabled, type = 'button', title }: { onClick?: () => void; children: ReactNode; kind?: 'primary' | 'ghost' | 'danger'; busy?: boolean; disabled?: boolean; type?: 'button' | 'submit'; title?: string }) {
  return (
    <button
      type={type} title={title} onClick={onClick} disabled={busy || disabled}
      className={cn('inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50', kind === 'primary' && 'bg-[rgb(var(--color-brand))] text-white hover:opacity-90', kind === 'ghost' && 'border border-[rgb(var(--color-border))] text-[rgb(var(--color-text))] hover:bg-slate-500/10', kind === 'danger' && 'border border-red-500/40 text-red-600 hover:bg-red-500/10')}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  )
}

export function F({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs font-medium text-[rgb(var(--color-text))]">{label}</span>
      {children}
      {hint ? <span className={cn('mt-1 block text-[11px]', MUTED)}>{hint}</span> : null}
    </label>
  )
}
export function Sel({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: ReadonlyArray<readonly [string, string]>; label?: string }) {
  return <select aria-label={label} className={FIELD} value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
}
export function Check({ checked, onChange, children, disabled }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return <label className="flex items-start gap-2 text-sm text-[rgb(var(--color-text))]"><input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /><span>{children}</span></label>
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    box.current?.focus()
    // Odaklı düğme ekrandan kalkınca odak sayfaya düşer; Esc o durumda da en üstteki pencereyi kapatır.
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const inside = box.current?.contains(e.target as Node)
      const top = [...document.querySelectorAll('[role="dialog"]')].at(-1) === box.current
      if (inside || (e.target === document.body && top)) { e.stopPropagation(); close.current() }
    }
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('keydown', key, true); before?.focus?.() }
  }, [])
  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id} className={cn('flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-[rgb(var(--color-card))] shadow-xl outline-none sm:rounded-2xl', wide ? 'sm:max-w-4xl' : 'sm:max-w-lg')}>
        <div className="flex items-center justify-between gap-3 border-b border-[rgb(var(--color-border))] px-4 py-3">
          <h2 id={id} className="min-w-0 truncate text-base font-semibold text-[rgb(var(--color-text))]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Kapat" className="rounded-lg p-1.5 text-[rgb(var(--color-muted))] hover:bg-slate-500/10"><X className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

/** Geri dönüşü zor işlemler için sayfa içi onay (tarayıcı penceresi kullanılmaz). */
export function Confirm({ title, text, action, onClose, run }: { title: string; text: ReactNode; action: string; onClose: () => void; run: () => Promise<unknown> }) {
  const { busy, act } = useAction()
  return (
    <Modal title={title} onClose={onClose}>
      <div className="text-sm text-[rgb(var(--color-text))]">{text}</div>
      <div className="flex justify-end gap-2"><Btn onClick={onClose}>Vazgeç</Btn><Btn kind="danger" busy={busy} onClick={() => void act(run, 'Tamamlandı').then((ok) => ok && onClose())}>{action}</Btn></div>
    </Modal>
  )
}

export function useAction() {
  const [busy, setBusy] = useState(false)
  const act = async (run: () => Promise<unknown>, done?: string) => {
    setBusy(true)
    try { await run(); if (done) toast.success(done); return true } catch (e) { toast.error(errorText(e), { duration: 7000 }); return false } finally { setBusy(false) }
  }
  return { busy, act }
}

export function Meter({ ratio, label }: { ratio: number | null; label: string }) {
  const p = ratio === null ? null : Math.min(Math.max(ratio, 0), 1)
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p === null ? undefined : Math.round(p * 100)} aria-valuetext={p === null ? 'Bilinmiyor' : `%${Math.round(p * 100)}`} className="h-1.5 w-full overflow-hidden rounded-full bg-slate-500/20">
      {p === null ? null : <div className={cn('h-full rounded-full', p >= 0.9 ? 'bg-red-500' : p >= 0.7 ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${p * 100}%` }} />}
    </div>
  )
}

export type QuotaView = { id: string; serviceId?: string | null; name: string; metric: string; period: string; timezone: string; limitAmount: number; hard: boolean; verifiedAt: string | null; source: string; sourceUrl: string | null; manualOverride?: boolean; state: { used: number; reserved: number; effectiveUsed: number; externalUsed: number | null; externalAt: string | null; periodEnd: string | null } | null }
export function QuotaLine({ q }: { q: QuotaView }) {
  const s = q.state
  const taken = s ? s.effectiveUsed + s.reserved : null
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
        <span className="font-medium text-[rgb(var(--color-text))]">{q.name}</span>
        <span className={cn('tabular-nums', MUTED)}>{taken === null ? 'Ölçülmedi' : num(taken, 4)} / {num(q.limitAmount, 4)} {unitLabel(q.metric)}</span>
      </div>
      <Meter ratio={taken === null || q.limitAmount <= 0 ? null : taken / q.limitAmount} label={q.name} />
      <div className={cn('flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]', MUTED)}>
        <span>{L(q.period)} · {q.timezone}</span>
        {q.serviceId ? null : <>
          <span>{q.verifiedAt ? 'Limit doğrulandı' : 'Limit doğrulanmadı'}</span>
          <span>Yerel sayaç: {s ? num(s.used, 4) : '—'}</span>
          <span>Sağlayıcı: {s?.externalUsed == null ? 'Bilinmiyor' : num(s.externalUsed, 4)}</span>
        </>}
      </div>
    </div>
  )
}

export function Table({ head, children, empty }: { head: string[]; children: ReactNode[]; empty: string }) {
  if (!children.length) return <p className={cn('py-6 text-center text-sm', MUTED)}>{empty}</p>
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className={cn(head.length > 5 && 'min-w-[640px]', 'w-full text-left text-sm text-[rgb(var(--color-text))] [&_td]:py-2 [&_td]:pr-3 [&_td]:align-top [&_tr]:border-t [&_tr]:border-[rgb(var(--color-border))]')}>
        <thead><tr className="!border-0">{head.map((h) => <th key={h} scope="col" className={cn('pb-2 pr-3 text-[11px] font-medium', MUTED)}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

export function Load({ q, children }: { q: { loading: boolean; error: string | null; data: unknown; reload: () => void }; children: () => ReactNode }) {
  if (q.error && !q.data) return <AdminOsErrorState title="Veri alınamadı" description={q.error} onRetry={q.reload} />
  if (!q.data) return <div className="space-y-3" aria-busy="true" aria-label="Yükleniyor">{[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-500/10" />)}</div>
  return <>{q.error ? <p role="alert" className="text-sm text-red-600">Yenilenemedi: {q.error}</p> : null}{children()}</>
}

/** Sunucu "yeniden giriş" istediğinde açılır. Şifre yalnız Firebase'e gider, saklanmaz. */
export function ReauthDialog() {
  const [pending, setPending] = useState<((ok: boolean) => void) | null>(null)
  const [password, setPassword] = useState('')
  const { busy, act } = useAction()
  useEffect(() => {
    setReauthHandler(() => new Promise<boolean>((resolve) => setPending(() => resolve)))
    return () => setReauthHandler(null)
  }, [])
  if (!pending) return null
  const finish = (ok: boolean) => { setPassword(''); setPending(null); pending(ok) }
  const user = auth.currentUser
  const ids = user?.providerData.map((p) => p.providerId) ?? []
  const run = async (how: 'password' | 'google.com' | 'apple.com') => {
    const ok = await act(async () => {
      if (!user) throw new Error('Oturum bulunamadı')
      if (how === 'password') await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? '', password)).catch(() => { throw new Error('Şifre doğrulanamadı') })
      else await reauthenticateWithPopup(user, how === 'google.com' ? new GoogleAuthProvider() : new OAuthProvider('apple.com')).catch(() => { throw new Error('Giriş doğrulanamadı') })
      await user.getIdToken(true)
    })
    if (ok) finish(true)
  }
  return (
    <Modal title="Kimliğinizi doğrulayın" onClose={() => finish(false)}>
      <p className="text-sm text-[rgb(var(--color-text))]">Bu işlem kritik. Son 15 dakikada giriş yapılmadığı için yeniden doğrulama gerekiyor.</p>
      {ids.includes('password') ? (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void run('password') }}>
          <F label="Şifre"><input className={FIELD} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></F>
          <Btn type="submit" kind="primary" busy={busy}>Doğrula</Btn>
        </form>
      ) : null}
      {ids.includes('google.com') ? <Btn kind="primary" busy={busy} onClick={() => void run('google.com')}>Google ile doğrula</Btn> : null}
      {ids.includes('apple.com') ? <Btn kind="primary" busy={busy} onClick={() => void run('apple.com')}>Apple ile doğrula</Btn> : null}
    </Modal>
  )
}
