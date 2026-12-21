import Link from 'next/link'

/**
 * UI-OS-1: bayrağı bu ortamda kapalı olan bir yönetim özelliğine menüden gelindiğinde 404 yerine
 * gösterilir. Yalnız bilgi verir; özelliği açmaz, bayrak değerini okumaz/değiştirmez (çağıran karar verir).
 */
export function FeatureOffNotice({ title, flag, backHref = '/admin' }: { title: string; flag: string; backHref?: string }) {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-lg flex-col items-center justify-center gap-3 px-6 py-16 text-center" role="status">
      <h1 className="text-lg font-bold text-[rgb(var(--color-text))]">{title} bu ortamda kapalı</h1>
      <p className="text-sm text-[rgb(var(--color-muted))]">
        Sunucu ayarı (<code className="rounded bg-[rgb(var(--color-surface))] px-1">{flag}</code>) kapalı olduğu için bu sayfa ve API&apos;si çalışmıyor.
        Açılması bir yönetici kararıdır; bu ekran ayarı değiştirmez.
      </p>
      <Link href={backHref} className="text-sm font-semibold text-[rgb(var(--color-brand))] underline">
        Yönetim paneline dön
      </Link>
    </div>
  )
}
