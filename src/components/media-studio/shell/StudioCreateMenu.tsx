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
    <Modal open={createOpen} onClose={closeCreate} title="Yeni içerik" className="max-w-4xl">
      <div className="-mx-5 -my-5 grid max-h-[min(72dvh,640px)] gap-x-6 gap-y-5 overflow-y-auto px-5 py-5 sm:grid-cols-2 lg:grid-cols-4">
        {visibleCreateGroups(can).map((g) => (
          <section key={g.id} aria-labelledby={`studio-create-${g.id}`}>
            <h3 id={`studio-create-${g.id}`} className="mb-1.5 px-2 text-xs font-semibold text-[rgb(var(--color-muted))]">{g.label}</h3>
            <ul className="space-y-0.5">
              {g.items.map((i) => {
                const Icon = STUDIO_CREATE_ICON[i.id]
                return (
                  <li key={i.id}>
                    <Link href={i.href} prefetch={false} onClick={() => navigated(i.href)} className={`group flex items-start gap-2.5 rounded-lg px-2 py-2 hover:bg-[rgb(var(--color-surface))] ${focusRing}`}>
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[rgb(var(--color-muted))] group-hover:text-[rgb(var(--color-brand))]" aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[rgb(var(--color-text))]">
                          {i.label}
                          {i.external ? <ArrowUpRight className="ml-1 inline h-3.5 w-3.5 align-[-2px] text-[rgb(var(--color-muted))]" aria-hidden="true" /> : null}
                        </span>
                        <span className="block text-xs text-[rgb(var(--color-muted))]">{i.desc}</span>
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
