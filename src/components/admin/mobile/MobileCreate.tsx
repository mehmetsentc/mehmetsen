'use client'

import { useCmsAuth } from '@/hooks/useCmsAuth'
import { isAdminRouteAvailable } from '@/lib/admin/routeAvailability'
import { CREATE_GROUPS } from './createOptions'
import { MRow, MSection } from './mobileUi'

/** «Oluştur» sekmesi: haber ve medya başlangıçları tek ekranda, pencere açmadan. */
export function MobileCreate() {
  const { can } = useCmsAuth()
  const groups = CREATE_GROUPS.map((g) => ({ ...g, options: g.options.filter((o) => can(o.perm) && isAdminRouteAvailable(o.href)) })).filter((g) => g.options.length)
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 p-4">
      {groups.length === 0 ? <p className="py-10 text-center text-[15px] text-[rgb(var(--color-muted))]">Bu hesabın içerik oluşturma yetkisi yok.</p> : null}
      {groups.map((g) => (
        <MSection key={g.title} title={g.title}>
          <div className="space-y-2">
            {g.options.map((o) => (
              <MRow key={o.href} href={o.href} icon={o.icon} title={o.label} desc={o.desc} />
            ))}
          </div>
        </MSection>
      ))}
    </div>
  )
}
