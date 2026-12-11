'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import toast from 'react-hot-toast'
import {
  EmailAuthProvider,
  linkWithCredential,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  updatePassword,
} from 'firebase/auth'
import { KeyRound, Mail, ShieldCheck } from 'lucide-react'
import { SettingsHeader } from '@/components/settings/SettingsHeader'
import { SettingsSection } from '@/components/settings/SettingsSection'
import { useAuth } from '@/hooks/useAuth'
import { auth } from '@/lib/firebase/auth'
import { ROUTES } from '@/constants/routes'

const MIN_PASSWORD_LENGTH = 8

const PROVIDER_LABEL: Record<string, string> = {
  password: 'E-posta ve şifre',
  'google.com': 'Google',
  'apple.com': 'Apple',
}

function firebaseErrorText(code: string): string {
  switch (code) {
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Mevcut şifre yanlış.'
    case 'auth/weak-password':
      return `Yeni şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalı.`
    case 'auth/requires-recent-login':
      return 'Güvenlik için yeniden giriş yapmanız gerekiyor. Çıkış yapıp tekrar giriş yapın.'
    case 'auth/too-many-requests':
      return 'Çok fazla deneme yapıldı. Bir süre sonra tekrar deneyin.'
    case 'auth/credential-already-in-use':
    case 'auth/email-already-in-use':
      return 'Bu e-posta başka bir hesapta kullanılıyor.'
    case 'auth/network-request-failed':
      return 'Bağlantı hatası. İnternet bağlantınızı kontrol edin.'
    default:
      return 'İşlem tamamlanamadı. Tekrar deneyin.'
  }
}

function errorCode(err: unknown): string {
  return typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : ''
}

export default function AccountSecurityPage() {
  const { user } = useAuth()
  const firebaseUser = auth.currentUser
  const email = firebaseUser?.email ?? user?.email ?? ''
  const providers = useMemo(
    () => (firebaseUser?.providerData ?? []).map((p) => p.providerId),
    [firebaseUser],
  )
  const hasPassword = providers.includes('password')

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!user || !firebaseUser) {
    return (
      <>
        <SettingsHeader title="Hesap ve güvenlik" backHref={ROUTES.SETTINGS} />
        <div className="settings-page-body">
          <p className="text-sm text-[rgb(var(--color-muted))]">
            Bu sayfayı görmek için <Link href={ROUTES.LOGIN} className="font-semibold text-[rgb(var(--color-brand))] hover:underline">giriş yapın</Link>.
          </p>
        </div>
      </>
    )
  }

  function validate(): string {
    if (hasPassword && !currentPassword) return 'Mevcut şifrenizi girin.'
    if (newPassword.length < MIN_PASSWORD_LENGTH) return `Yeni şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalı.`
    if (newPassword !== confirmPassword) return 'Yeni şifreler eşleşmiyor.'
    if (hasPassword && newPassword === currentPassword) return 'Yeni şifre eskisiyle aynı olamaz.'
    return ''
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!firebaseUser || !firebaseUser.email) return
    const problem = validate()
    if (problem) {
      setError(problem)
      return
    }
    setBusy(true)
    setError('')
    try {
      if (hasPassword) {
        const credential = EmailAuthProvider.credential(firebaseUser.email, currentPassword)
        await reauthenticateWithCredential(firebaseUser, credential)
        await updatePassword(firebaseUser, newPassword)
        toast.success('Şifreniz güncellendi')
      } else {
        const credential = EmailAuthProvider.credential(firebaseUser.email, newPassword)
        await linkWithCredential(firebaseUser, credential)
        toast.success('E-posta ile şifre girişi eklendi')
      }
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      setError(firebaseErrorText(errorCode(err)))
    } finally {
      setBusy(false)
    }
  }

  async function handleResetEmail() {
    if (!email) return
    setBusy(true)
    try {
      await sendPasswordResetEmail(auth, email)
      toast.success(`Şifre sıfırlama bağlantısı ${email} adresine gönderildi`)
    } catch (err) {
      toast.error(firebaseErrorText(errorCode(err)))
    } finally {
      setBusy(false)
    }
  }

  const inputClass =
    'w-full rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-3 py-2 text-sm text-[rgb(var(--color-text))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-brand))]/40'

  return (
    <>
      <SettingsHeader title="Hesap ve güvenlik" backHref={ROUTES.SETTINGS} />
      <div className="settings-page-body space-y-6">
        <SettingsSection title="Giriş bilgileri">
          <div className="space-y-3 px-1 text-sm">
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden />
              <div className="min-w-0">
                <p className="text-xs text-[rgb(var(--color-muted))]">E-posta</p>
                <p className="truncate font-medium text-[rgb(var(--color-text))]">{email || 'Tanımlı değil'}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden />
              <div className="min-w-0">
                <p className="text-xs text-[rgb(var(--color-muted))]">Bağlı giriş yöntemleri</p>
                <ul className="mt-1 flex flex-wrap gap-2">
                  {providers.map((p) => (
                    <li key={p} className="rounded-full border border-[rgb(var(--color-border))] px-2.5 py-0.5 text-xs font-semibold text-[rgb(var(--color-text))]">
                      {PROVIDER_LABEL[p] ?? p}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </SettingsSection>

        <SettingsSection title={hasPassword ? 'Şifre değiştir' : 'E-posta ile şifre ekle'}>
          <form onSubmit={handleSubmit} className="space-y-3 px-1" noValidate>
            {!hasPassword ? (
              <p className="text-xs text-[rgb(var(--color-muted))]">
                Google veya Apple ile giriş yapıyorsunuz. Şifre eklerseniz e-posta ve şifreyle de giriş yapabilirsiniz.
              </p>
            ) : null}
            {hasPassword ? (
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[rgb(var(--color-muted))]">Mevcut şifre</span>
                <input type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className={inputClass} />
              </label>
            ) : null}
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[rgb(var(--color-muted))]">Yeni şifre</span>
              <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={inputClass} />
              <span className="text-2xs text-[rgb(var(--color-muted))]">En az {MIN_PASSWORD_LENGTH} karakter.</span>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[rgb(var(--color-muted))]">Yeni şifre (tekrar)</span>
              <input type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={inputClass} />
            </label>
            {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[rgb(var(--color-brand))] px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              <KeyRound className="h-4 w-4" aria-hidden />
              {hasPassword ? 'Şifreyi güncelle' : 'Şifre ekle'}
            </button>
          </form>
        </SettingsSection>

        {hasPassword ? (
          <SettingsSection title="Şifremi unuttum">
            <div className="space-y-2 px-1 text-sm">
              <p className="text-xs text-[rgb(var(--color-muted))]">
                Mevcut şifrenizi hatırlamıyorsanız e-postanıza sıfırlama bağlantısı gönderelim.
              </p>
              <button
                type="button"
                onClick={handleResetEmail}
                disabled={busy || !email}
                className="inline-flex min-h-10 items-center rounded-lg border border-[rgb(var(--color-border))] px-4 text-sm font-semibold text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))] disabled:opacity-50"
              >
                Sıfırlama bağlantısı gönder
              </button>
            </div>
          </SettingsSection>
        ) : null}
      </div>
    </>
  )
}
