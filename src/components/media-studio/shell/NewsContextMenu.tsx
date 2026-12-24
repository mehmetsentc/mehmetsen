'use client'

/**
 * «Bu haberle» menüsü — bütün stüdyo editörlerinde aynı: kaynak haber, Reels, anlatımlı video, haber kartı,
 * paylaşım ve üretim işleri seçili haberle açılır. Yeni sekmede açılır (editördeki çalışma kaybolmaz).
 * Yalnız bağlantı üretir: ek veri okumaz, iş başlatmaz.
 */
import { ChevronDown, ExternalLink } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Popover } from '../ui'
import { isNewsDocId, newsToolLinks, type NewsTool } from './NewsContextLink'

export function NewsContextMenu({ newsId, current, className }: { newsId: string | null | undefined; current?: NewsTool; className?: string }) {
  if (!isNewsDocId(newsId)) return null
  return (
    <Popover
      label="Bu haberle"
      trigger={({ open, toggle, ref }) => (
        <button ref={ref} type="button" data-news-context aria-haspopup="menu" aria-expanded={open} onClick={toggle} className={cn('st-link inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[13px]', className)}>
          Bu haberle <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    >
      {(close) => (
        <div role="menu">
          {newsToolLinks(newsId, current).map((l) => (
            <a key={l.id} role="menuitem" href={l.href} target="_blank" rel="noreferrer" onClick={close} className="st-menu-item">
              {l.label} <ExternalLink className="ml-auto" aria-hidden="true" />
            </a>
          ))}
        </div>
      )}
    </Popover>
  )
}
