/**
 * ADMIN-SHELL — oturum denetlenirken ve ilk yüklemede görünen iskelet.
 * Tam ekran kırmızı yükleme göstergesi yerine kabuğun yerleşimi (sol menü + üst çubuk) korunur;
 * bekleme yalnız içerik alanında gösterilir.
 */
export function AdminShellSkeleton({ label }: { label?: string }) {
  return (
    <div className="admin-shell flex h-screen min-w-0 overflow-hidden bg-[rgb(var(--color-bg))] supports-[height:100dvh]:h-[100dvh]" aria-busy="true">
      <div className="hidden w-[68px] shrink-0 bg-[rgb(var(--admin-sidebar))] lg:block xl:w-[232px]" aria-hidden="true" />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="h-14 shrink-0 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]" aria-hidden="true" />
        <div className="hidden h-11 shrink-0 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] lg:block" aria-hidden="true" />
        <div className="flex flex-1 flex-col items-center justify-center gap-3" role="status">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[rgb(var(--color-border))] border-t-[rgb(var(--color-muted))]" aria-hidden="true" />
          <p className="text-sm text-[rgb(var(--color-muted))]">{label ?? 'Yükleniyor…'}</p>
        </div>
      </div>
    </div>
  )
}
