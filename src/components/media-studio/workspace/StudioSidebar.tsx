'use client'

/** Stüdyoya özel yan menü. Genel CMS menüsü stüdyo sayfalarında çizilmez; «CMS'ye dön» ile geri gidilir. */
import Link from 'next/link'
import { ArrowLeft, Bookmark, Calendar, FolderOpen, Home, Image as ImageIcon, LayoutTemplate, ListChecks, PanelLeftClose, PanelLeftOpen, Plus, Settings, Sparkles, type LucideIcon } from 'lucide-react'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { cn } from '@/lib/utils'
import { visibleCreateGroups, visibleStudioSections, type StudioSectionId } from '@/media-studio/studioNav'
import { WorkspaceSwitcher } from '@/components/admin/os/WorkspaceSwitcher'
import { RailTooltips } from '../shell/RailTooltips'
import { useStudioShell } from '../shell/StudioShellContext'

const ICON: Record<StudioSectionId, LucideIcon> = { genel: Home, projeler: FolderOpen, kaydedilenler: Bookmark, kutuphane: ImageIcon, sablonlar: LayoutTemplate, ai: Sparkles, uretimler: ListChecks, takvim: Calendar, ayarlar: Settings }

export function StudioBrand({ rail }: { rail?: boolean }) {
  return (
    <Link href="/admin/video" className="flex items-center gap-3 rounded-lg" aria-label="NaHaber Medya Stüdyosu">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/nahaber-tile-96.png" alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-[10px] ring-1 ring-white/15" />
      {rail ? null : (
        <span className="min-w-0 leading-none">
          <span className="block text-[21px] font-extrabold tracking-[-0.02em] text-white">NaHaber</span>
          <span className="mt-1.5 block text-[11px] font-semibold tracking-[0.13em] text-white/75">MEDYA STÜDYOSU</span>
        </span>
      )}
    </Link>
  )
}

export function StudioSidebar({ drawer }: { drawer?: boolean }) {
  const shell = useStudioShell()
  const { can } = useCmsAuth()
  const rail = shell.rail && !drawer
  const sections = visibleStudioSections(can)
  const row = (on: boolean) =>
    cn(
      'relative flex h-11 items-center gap-3 rounded-lg text-[15px] font-medium transition-colors',
      rail ? 'justify-center' : 'px-3.5',
      on ? 'bg-[rgb(var(--st-navy-active))] text-white before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r before:bg-[rgb(var(--color-brand))]' : 'text-[rgb(var(--st-navy-text))] hover:bg-[rgb(var(--st-navy-hover))] hover:text-white',
    )
  const link = (s: (typeof sections)[number]) => {
    const Icon = ICON[s.id]
    const on = s.id === shell.location?.section
    return (
      <li key={s.id}>
        <Link href={s.href} data-tip={s.label} aria-label={rail ? s.label : undefined} aria-current={on ? 'page' : undefined} onClick={() => shell.navigated(s.href)} className={row(on)}>
          <Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {rail ? null : <span className="truncate">{s.label}</span>}
        </Link>
      </li>
    )
  }
  return (
    <aside data-st-nav="" aria-label="Medya Stüdyosu menüsü" className={cn('flex h-full shrink-0 flex-col bg-[rgb(var(--st-navy))] text-[rgb(var(--st-navy-text))]', rail ? 'w-[76px]' : 'w-[264px] max-w-full')}>
      {/* UI-OS-1: ortak marka + çalışma alanı seçici (CMS ve Sosyal kabuklarında da aynısı) */}
      <div className={cn('flex h-[88px] shrink-0 items-center', rail ? 'justify-center px-2' : 'px-3')}>
        <WorkspaceSwitcher rail={rail} onNavigate={() => shell.setMenuOpen(false)} />
      </div>
      {visibleCreateGroups(can).length ? (
        <div className={cn('pb-5', rail ? 'px-4' : 'px-4')}>
          <button type="button" onClick={() => (shell.setMenuOpen(false), shell.openCreate())} aria-haspopup="dialog" aria-expanded={shell.createOpen} data-tip="Yeni içerik" aria-label={rail ? 'Yeni içerik' : undefined} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[rgb(var(--color-brand))] text-[15px] font-semibold text-white transition hover:brightness-110">
            <Plus className="h-5 w-5" aria-hidden="true" />
            {rail ? null : 'Yeni içerik'}
          </button>
        </div>
      ) : null}
      <nav aria-label="Stüdyo bölümleri" className="min-h-0 flex-1 overflow-y-auto px-4 scrollbar-hide">
        <ul className="space-y-1">{sections.filter((s) => !s.footer).map(link)}</ul>
      </nav>
      <div className="mx-4 border-t border-[rgb(var(--st-navy-line))] py-3">
        <ul className="space-y-1">
          <li>
            <Link href="/admin" data-tip="CMS’ye dön" aria-label={rail ? 'CMS’ye dön' : undefined} className={row(false)}>
              <ArrowLeft className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              {rail ? null : 'CMS’ye dön'}
            </Link>
          </li>
          {sections.filter((s) => s.footer).map(link)}
          {drawer ? null : (
            <li>
              <button type="button" onClick={shell.toggleRail} aria-expanded={!rail} data-tip="Menüyü genişlet" aria-label={rail ? 'Menüyü genişlet' : 'Menüyü daralt'} className={cn(row(false), 'w-full')}>
                {rail ? <PanelLeftOpen className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" /> : <PanelLeftClose className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />}
                {rail ? null : 'Menüyü daralt'}
              </button>
            </li>
          )}
        </ul>
      </div>
      <RailTooltips />
    </aside>
  )
}
