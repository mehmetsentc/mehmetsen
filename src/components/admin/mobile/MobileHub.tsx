'use client'

/** Gelişmiş yönetim bölümü: bir alanın bütün ekranları, açıklamalı satırlarla. Satırlar menü tanımından ve yetkiden gelir. */
import { useState } from 'react'
import { LogOut } from 'lucide-react'
import { AdminThemeToggle } from '@/components/admin/AdminThemeToggle'
import { WORKSPACE_ICONS } from '@/components/admin/shell/workspaceIcons'
import { useAuth } from '@/hooks/useAuth'
import type { AdminNavTab } from '@/lib/admin/adminNav'
import type { WorkspaceId } from '@/lib/admin/workspaces'
import { cn } from '@/lib/utils'
import { AutomationState } from './AutomationState'
import { HUB_DESC, HUB_EXTRA } from './hubText'
import { M_CARD, MInfo, MRow, MSection } from './mobileUi'

const HUBS = ['kaynak', 'organizasyon', 'sistem'] as const
type HubId = (typeof HUBS)[number]
export const isHub = (v: string | null): v is HubId => HUBS.some((h) => h === v)
const NOTE: Record<HubId, [string, string]> = {
  kaynak: ['Otomasyon bu ekrandan açılmaz', 'Otomatik AI ve ücretli kullanım ayarları yalnız kendi ekranlarında, yetkili onayıyla değişir.'],
  organizasyon: ['Yetkiler korunur', 'Rol ve sahiplik değişiklikleri kendi ekranlarında, mevcut kurallarla yapılır.'],
  sistem: ['Ayarlar masaüstüyle ortak', 'Burada değişen ayar bütün cihazlarda geçerlidir.'],
}

export function MobileHub({ id, entry, hrefs }: { id: HubId; /** Kullanıcının menüsündeki bütün adresler */ hrefs: readonly string[]; entry: { workspace: { id: WorkspaceId; label: string }; tabs: readonly AdminNavTab[] } | null }) {
  const { logout } = useAuth()
  const [q, setQ] = useState('')
  if (!entry) return <p className="px-4 py-12 text-center text-[15px] text-[rgb(var(--color-muted))]">Bu bölümü görme yetkin yok.</p>
  const Icon = WORKSPACE_ICONS[entry.workspace.id]
  const needle = q.trim().toLocaleLowerCase('tr')
  const hit = (t: AdminNavTab) => !needle || `${t.label} ${HUB_DESC[t.href] ?? ''}`.toLocaleLowerCase('tr').includes(needle)
  const main = entry.tabs.filter((t) => !t.more && hit(t))
  const more = entry.tabs.filter((t) => t.more && hit(t))
  const extra = (HUB_EXTRA[id] ?? []).filter((x) => hrefs.some((h) => h.split('?')[0] === x.via) && (!needle || `${x.label} ${x.desc}`.toLocaleLowerCase('tr').includes(needle)))
  const rows = (list: readonly AdminNavTab[]) => <div className="space-y-2">{list.map((t) => <MRow key={t.id} href={t.href} icon={Icon} title={t.label} desc={HUB_DESC[t.href]} />)}</div>
  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 p-4">
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Bu bölümde ara" placeholder="Bu bölümde ara" className="h-12 w-full rounded-[10px] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 text-[16px]" />
      {main.length ? rows(main.slice(0, 2)) : null}
      {extra.length ? <div className="!mt-2 space-y-2">{extra.map((x) => <MRow key={x.href} href={x.href} icon={Icon} title={x.label} desc={x.desc} />)}</div> : null}
      {main.length > 2 ? <div className="!mt-2">{rows(main.slice(2))}</div> : null}
      {id === 'kaynak' ? <MSection title="Otomasyon durumu"><AutomationState /></MSection> : null}
      <MInfo title={NOTE[id][0]}>{NOTE[id][1]}</MInfo>
      {more.length ? <MSection title="Diğer ekranlar">{rows(more)}</MSection> : null}
      {!main.length && !more.length && !extra.length ? <p className="text-[15px] text-[rgb(var(--color-muted))]">Eşleşen ekran yok.</p> : null}
      {id === 'sistem' ? (
        <>
          <div className={cn(M_CARD, 'flex min-h-14 items-center justify-between px-3 text-[15px] font-medium')}>Görünüm <span className="mobile-touch"><AdminThemeToggle /></span></div>
          <button type="button" onClick={() => void logout()} className={cn(M_CARD, 'flex min-h-14 w-full items-center gap-3 px-3 text-left text-[15px] font-medium text-red-700 dark:text-red-300')}><LogOut aria-hidden className="h-5 w-5" /> Güvenli çıkış</button>
        </>
      ) : null}
    </div>
  )
}
