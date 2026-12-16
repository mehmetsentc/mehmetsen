'use client'

/** «+ Yeni İçerik»: her öğe bugün çalışan üretim ekranını açar; üretimi ya da GPU'yu başlatmaz. */
import Link from 'next/link'
import { ArrowUpRight, AudioLines, Calendar, Clapperboard, Cpu, FileText, GalleryHorizontal, Image as ImageIcon, ListOrdered, ListVideo, Megaphone, Newspaper, Scissors, Sparkles, SquareUser, Trophy, UserRound, type LucideIcon } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { visibleCreateGroups, type StudioCreateId } from '@/media-studio/studioNav'
import { focusRing } from '../styles'
import { useStudioShell } from './StudioShellContext'

export const STUDIO_CREATE_ICON: Record<StudioCreateId, LucideIcon> = {
  'haber-video': Newspaper, reels: Clapperboard, kurgu: Scissors, bulten: ListVideo, skor: Trophy,
  'metin-video': FileText, 'ai-video': Sparkles, avatar: UserRound, ses: AudioLines, gorsel: ImageIcon,
  etkinlik: Calendar, teknoloji: Cpu, liste: ListOrdered, reklam: Megaphone,
  'haber-karti': GalleryHorizontal, 'post-karti': SquareUser,
}

export function StudioCreateMenu() {
  const { createOpen, closeCreate, navigated } = useStudioShell()
  const { can } = useCmsAuth()
  return (
    <Modal open={createOpen} onClose={closeCreate} title="Yeni içerik" className="max-w-5xl">
      <div className="-mx-5 -my-5 grid max-h-[min(72dvh,640px)] gap-x-4 gap-y-6 overflow-y-auto px-5 py-5 sm:grid-cols-2 lg:grid-cols-4">
        {visibleCreateGroups(can).map((g) => (
          <section key={g.id} aria-labelledby={`studio-create-${g.id}`}>
            <h3 id={`studio-create-${g.id}`} className="st-meta mb-2 px-2 font-semibold">{g.label}</h3>
            <ul className="space-y-0.5">
              {g.items.map((i) => {
                const Icon = STUDIO_CREATE_ICON[i.id]
                return (
                  <li key={i.id}>
                    <Link href={i.href} prefetch={false} onClick={() => navigated(i.href)} className={`group flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-[rgb(var(--color-surface))] ${focusRing}`}>
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[rgb(var(--color-surface))] text-[rgb(var(--text-secondary))] group-hover:bg-[rgb(var(--color-brand))] group-hover:text-white"><Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" /></span>
                      <span className="min-w-0">
                        <span className="block text-[14px] font-semibold leading-5 text-[rgb(var(--color-text))]">
                          {i.label}
                          {i.external ? <ArrowUpRight className="ml-1 inline h-3.5 w-3.5 align-[-2px] text-[rgb(var(--color-muted))]" aria-hidden="true" /> : null}
                        </span>
                        <span className="st-meta block">{i.desc}</span>
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </Modal>
  )
}
