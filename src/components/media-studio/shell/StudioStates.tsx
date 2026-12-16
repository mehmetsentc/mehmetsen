'use client'

/** Stüdyo ekranlarının ortak yükleniyor / hata görünümleri. Boş durum ekranların kendi metnidir; hata ondan ayrıdır. */
import { Component, type ReactNode } from 'react'
import { AdminOsErrorState } from '@/components/admin/os/AdminOsPageShell'
import { StudioSkeleton } from '@/components/media-studio/StudioSkeleton'
import RootRouteLoading from '@/components/layout/RootRouteLoading'
import { useStudioShell } from './StudioShellContext'
import { STUDIO_CONTENT } from './layout'

export function StudioLoading() {
  return (
    <div className={STUDIO_CONTENT} role="status" aria-label="Yükleniyor">
      <StudioSkeleton rows={6} />
    </div>
  )
}

/** app/admin/loading.tsx: stüdyoda kabuk yerinde kalır, yalnız içerik alanı iskelet gösterir. */
export function AdminRouteLoading() {
  return useStudioShell().active ? <StudioLoading /> : <RootRouteLoading />
}

/** Suspense yedeği: kabuk kapalıyken eskisi gibi boş. */
export function StudioSuspenseFallback() {
  return useStudioShell().active ? <StudioLoading /> : null
}

/** Liste alınamadı: yeni kabukta hata ve «Yeniden dene»; değilse (ya da kabuk kapalıysa) `children` aynen çizilir. */
export function StudioLoadError({ error, onRetry, children = null }: { error: string | null; onRetry: () => void; children?: ReactNode }) {
  if (!useStudioShell().active || !error) return <>{children}</>
  return <AdminOsErrorState title="Yüklenemedi" description={error} onRetry={onRetry} />
}

/** Next'in kendi yönlendirme / bulunamadı işaretleri hata değildir; üst sınıra bırakılır. */
const isNextSignal = (e: unknown) => {
  const d = (e as { digest?: unknown } | null)?.digest
  return typeof d === 'string' && (d.startsWith('NEXT_') || d === 'BAILOUT_TO_CLIENT_SIDE_RENDERING')
}

export class StudioErrorBoundary extends Component<{ children: ReactNode; resetKey?: string | null }, { error: unknown }> {
  state: { error: unknown } = { error: null }
  static getDerivedStateFromError(error: unknown) {
    return { error }
  }
  /** Başka sayfaya geçince hata kalkar; içerik yeniden kurulmaz. */
  componentDidUpdate(prev: { resetKey?: string | null }) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null })
  }
  render() {
    const { error } = this.state
    if (!error) return this.props.children
    if (isNextSignal(error)) throw error
    return (
      <div className={STUDIO_CONTENT}>
        <AdminOsErrorState title="Bu ekran açılamadı" description="Menü çalışmaya devam ediyor. Yeniden deneyin ya da başka bir bölüme geçin." onRetry={() => this.setState({ error: null })} />
      </div>
    )
  }
}
