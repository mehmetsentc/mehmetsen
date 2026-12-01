import { ChevronDown, ExternalLink, Ticket } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { NaEvent, TicketOffer } from '@/types/event'

/** Etkinliğin satış seçenekleri: ilk öğe yayınlanan kaydın kendi bilet sayfası (varsayılan). */
export function ticketOffers(event: Pick<NaEvent, 'offers' | 'ticketUrl' | 'source' | 'provider' | 'id'>): TicketOffer[] {
  if (event.offers?.length) return event.offers
  return event.ticketUrl ? [{ source: event.source || 'firestore', label: event.provider || 'Bilet', url: event.ticketUrl, eventId: event.id }] : []
}

/**
 * «Bilet Al»: tek satıcı → doğrudan satış sayfası. Birden çok platform → açılan listede
 * önce varsayılan satıcı, altında diğer platformlar (her biri kendi satın alma sayfasına gider).
 * JS gerektirmez (<details>), sunucu bileşeninde de çalışır.
 */
export function TicketButton({
  event,
  label = 'Bilet Al',
  className,
  menuClassName,
  icon = 'ticket',
  up = false,
}: {
  event: Pick<NaEvent, 'offers' | 'ticketUrl' | 'source' | 'provider' | 'id'>
  label?: string
  className?: string
  menuClassName?: string
  icon?: 'ticket' | 'external'
  /** liste yukarı açılır (taşması kesilen kartların altında) */
  up?: boolean
}) {
  const offers = ticketOffers(event)
  if (!offers.length) return null
  const Icon = icon === 'external' ? ExternalLink : Ticket
  if (offers.length === 1) {
    return (
      <a href={offers[0]!.url} target="_blank" rel="noopener noreferrer" className={className}>
        <Icon className="h-3.5 w-3.5 shrink-0" />
        {label}
      </a>
    )
  }
  return (
    <details className={cn('group relative', menuClassName)}>
      <summary className={cn('cursor-pointer list-none [&::-webkit-details-marker]:hidden', className)}>
        <Icon className="h-3.5 w-3.5 shrink-0" />
        {label}
        <span className="text-[10px] font-semibold opacity-80">({offers.length} satıcı)</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className={cn('absolute left-0 right-0 z-30 min-w-[200px] overflow-hidden', up ? 'bottom-full mb-1' : 'mt-1', ' rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface-elevated))] text-left shadow-lg')}>
        {offers.map((o, i) => (
          <a
            key={o.url}
            href={o.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-border))]/40"
          >
            <span>{o.label}</span>
            {i === 0 ? <span className="rounded bg-[rgb(var(--color-brand))]/10 px-1.5 py-0.5 text-[10px] text-[rgb(var(--color-brand))]">önerilen</span> : <ExternalLink className="h-3 w-3 opacity-60" />}
          </a>
        ))}
      </div>
    </details>
  )
}
