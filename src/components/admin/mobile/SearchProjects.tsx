'use client'

/** Aramada «Projeler»: yalnız bu alan seçilince okunur (okuma maliyeti); kurgu, AI video ve kayıtlı çıktılar birlikte aranır. */
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, Loader2 } from 'lucide-react'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { KIND_META, filterIndex, type IndexRow } from '@/components/media-studio/projects/projectIndex'
import { useOtherProjects } from '@/components/media-studio/projects/useOtherProjects'

type Raw = { id: string; title: string; updatedAt: number; render: { status: string; coverUrl?: string | null } }
const toRow = (kind: 'edit' | 'story') => (p: Raw): IndexRow => ({ key: `${kind}:${p.id}`, kind, id: p.id, title: p.title, cover: p.render.coverUrl ?? null, ms: null, status: p.render.status === 'failed' ? 'error' : 'draft', updatedAt: p.updatedAt, href: `/admin/video?p=${encodeURIComponent(p.id)}`, project: null })

export function SearchProjects({ q, onOpen }: { q: string; onOpen: () => void }) {
  const others = useOtherProjects(true)
  const [own, setOwn] = useState<IndexRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    void Promise.all([reelsCall<{ projects: Raw[] }>('GET', '/api/admin/video/projects'), reelsCall<{ projects: Raw[] }>('GET', '/api/admin/social/story-projects')]).then(([a, b]) => {
      if (!alive) return
      setFailed(!a.ok || !b.ok)
      setOwn([...(a.ok ? a.data.projects.map(toRow('edit')) : []), ...(b.ok ? b.data.projects.map(toRow('story')) : [])])
    })
    return () => {
      alive = false
    }
  }, [])
  const rows = useMemo(() => filterIndex([...(own ?? []), ...(others.rows ?? [])], { q, kind: 'all', status: 'all', range: 'all', sort: 'recent' }, Date.now()).filter((r) => r.href).slice(0, 20), [own, others.rows, q])
  const waiting = !own || !others.rows
  return (
    <section className="mb-5" aria-busy={waiting}>
      <p className="mb-1 text-[15px] font-semibold text-[rgb(var(--color-text))]">{q.trim() ? 'Projeler' : 'Son projeler'}</p>
      {rows.map((r) => (
        <Link key={r.key} href={r.href!} onClick={onOpen} className="flex min-h-14 items-center gap-2 border-b border-[rgb(var(--color-border))] py-2 text-[15px] text-[rgb(var(--color-text))]">
          <span className="min-w-0 flex-1"><span className="line-clamp-2">{r.title}</span><span className="text-[13px] text-[rgb(var(--color-muted))]">{KIND_META[r.kind].label} · {new Date(r.updatedAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}</span></span>
          <ChevronRight className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden />
        </Link>
      ))}
      {waiting ? <Loader2 aria-label="Projeler yükleniyor" className="mx-auto my-6 h-6 w-6 animate-spin text-[rgb(var(--color-brand))]" /> : !rows.length ? <p role="status" className="py-8 text-center text-[15px] text-[rgb(var(--color-muted))]">Eşleşen proje yok.</p> : null}
      {failed || others.failed.length ? <p role="alert" className="mt-2 text-[14px] text-amber-700 dark:text-amber-300">Bazı projeler okunamadı{others.failed.length ? `: ${others.failed.join(', ')}` : ''}.</p> : null}
    </section>
  )
}
