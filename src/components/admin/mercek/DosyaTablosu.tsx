'use client'

/** Araştırma dosyaları tablosu: kaynak/bulgu, editoryal durum ve sıradaki tek iş ayrı sütunlarda (Master Talimat s.54). */
import Link from 'next/link'
import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { date } from '@/components/admin/apiMerkezi/client'
import { btn } from '@/components/media-studio/ui'
import { contentType, STATE_LABEL } from '@/lib/mercek/config'
import { nextStep, STUDIO } from '@/lib/mercek/steps'
import { cn } from '@/lib/utils'
import { researchHref, type ContentItem } from './client'
import type { ResearchItem } from './Merkez'
import { StatePill } from './ortak'

const chain = (list: ContentItem[] | null) => {
  if (!list) return 'Dosya → senaryo → medya projesi'
  const live = list.filter((c) => !['REJECTED', 'ARCHIVED'].includes(c.state))
  const project = live.filter((c) => c.projectId).length
  return `Dosya → ${live.length ? `${live.length} metin` : 'metin yok'} → ${project ? `${project} medya projesi` : 'medya projesi yok'}`
}
export function FileTable({ items, contents }: { items: ResearchItem[]; contents: ContentItem[] | null }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <div className="st-panel overflow-x-auto">
      <table className="st-table">
        <thead><tr><th scope="col">Dosya</th><th scope="col" className="max-md:hidden">Kaynak / bulgu</th><th scope="col" className="max-sm:hidden">Editoryal durum</th><th scope="col">Sonraki adım</th></tr></thead>
        <tbody>{items.map((r) => {
          const mine = contents?.filter((c) => c.researchId === r.id) ?? null
          const next = mine && r.state !== 'ARCHIVED' ? nextStep(r, mine) : null
          const on = open === r.id
          return [
            <tr key={r.id} data-selected={on || undefined}>
              <td className="min-w-0">
                <Link href={researchHref(r.id)} className={cn('text-[15px] text-[rgb(var(--color-text))] hover:underline', on ? 'font-bold' : 'font-semibold')}>{r.title}</Link>
                <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : r.id)} className="st-meta mt-0.5 flex items-center gap-1 text-left hover:text-[rgb(var(--color-text))]">{chain(mine)}<ChevronDown className={cn('h-4 w-4 transition-transform', on && 'rotate-180')} aria-hidden /></button>
                <span className="st-meta block">Güncellendi: {date(r.updatedAt)}</span>
                <span className="mt-1 flex flex-wrap items-center gap-2 sm:hidden"><StatePill state={r.state} /></span>
              </td>
              <td className="whitespace-nowrap tabular-nums max-md:hidden">{r.sources} kaynak / {r.claims} bulgu<span className="st-meta block">{r.own && !r.claims ? 'Kendi araştırmam' : `${r.verified} doğrulanmış`}</span></td>
              <td className="max-sm:hidden"><StatePill state={r.state} /></td>
              <td><Link href={next?.href ?? researchHref(r.id)} className={cn(btn('secondary', 'sm'), 'whitespace-nowrap')}>{next?.label ?? 'Dosyayı aç'}</Link></td>
            </tr>,
            on ? <tr key={`${r.id}-ek`} data-selected="true"><td colSpan={4} className="!pt-0">{mine?.length ? <ul className="space-y-1.5">{mine.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px]"><Link href={researchHref(r.id, c.id)} className="st-link min-w-0">{c.title}</Link><span className="st-meta">{c.typeName} • v{c.revision} • {STATE_LABEL[c.state]}</span>{c.projectId && contentType(c.type)?.group === 'VIDEO' ? <Link href={STUDIO(c.projectId)} className="st-link">Medya projesini aç</Link> : null}</li>
            ))}</ul> : <p className="st-meta">{contents ? 'Bu dosyadan henüz metin yazılmadı.' : 'Metinler okunuyor.'}</p>}</td></tr> : null,
          ]
        })}</tbody>
      </table>
    </div>
  )
}
