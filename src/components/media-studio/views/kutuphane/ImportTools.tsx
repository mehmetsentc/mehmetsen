'use client'

/** İçe aktarma sayfalarının başlık araçları: indirilenlerde arama ve kullanılan alan. */
import type { FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { HardDrive } from 'lucide-react'
import type { StudioQuota } from '@/media-studio/types'
import { SearchInput } from '../../ui'

export function ImportTools({ query, setQuery, onSearch, quota, search, actionsEl }: { query: string; setQuery: (v: string) => void; onSearch: (e: FormEvent) => void; quota: StudioQuota; search: boolean; actionsEl: HTMLElement | null }) {
  if (!actionsEl) return null
  return createPortal(
    <>
      {search ? <form onSubmit={onSearch} role="search" className="w-60 max-xl:hidden"><SearchInput value={query} onChange={setQuery} placeholder="İndirilenlerde ara" /></form> : null}
      <span className="st-meta mx-2 flex items-center gap-2 whitespace-nowrap tabular-nums max-lg:hidden" title="Kullanılan depolama"><HardDrive className="h-4 w-4" aria-hidden="true" /><span className="sr-only">Kullanılan depolama: </span>{quota.usedLabel} / {quota.capLabel}</span>
    </>,
    actionsEl,
  )
}
