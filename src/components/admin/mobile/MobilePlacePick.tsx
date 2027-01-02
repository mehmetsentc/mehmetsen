'use client'

/** Kategori ve il seçimi (telefon): ham haber incelemesi ve AI taslağı aynı satırı kullanır. Seçim editöre taşınır. */
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight } from 'lucide-react'
import { TURKISH_PROVINCES, getCityCategoryName } from '@/constants/cities'
import { getMobileCategoryLabel } from '@/lib/mobileAdminCategory'
import { cn } from '@/lib/utils'
import { MobileCategorySheet } from './MobileCategorySheet'
import { M_CARD, M_PRIMARY, MSheet } from './mobileUi'

export type Place = { categoryId: string; citySlug: string }

export const placeText = (p: Place): string => [p.categoryId ? getMobileCategoryLabel(p.categoryId) : 'Kategori seçilmedi', p.citySlug ? getCityCategoryName(p.citySlug) : 'İl seçilmedi'].join(' · ')

export function MobilePlacePick({ title, value, onChange, hint }: { title: string; value: Place; onChange: (p: Place) => void; hint?: string }) {
  const [open, setOpen] = useState<null | 'yer' | 'kategori'>(null)
  return (
    <>
      <button type="button" onClick={() => setOpen('yer')} className={cn(M_CARD, 'flex min-h-[60px] w-full items-center gap-3 px-3 py-2.5 text-left')}>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium">{title}</span>
          <span className="block text-[13px] text-[rgb(var(--color-muted))]">{placeText(value)}</span>
        </span>
        <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" />
      </button>
      {open ? createPortal(
        <div className="[&>div]:z-[1200]">
          {open === 'yer' ? (
            <MSheet title={title} onClose={() => setOpen(null)} footer={<button type="button" onClick={() => setOpen(null)} className={cn(M_PRIMARY, 'w-full')}>Tamam</button>}>
              <div className="space-y-3">
                <button type="button" onClick={() => setOpen('kategori')} className={cn(M_CARD, 'flex min-h-14 w-full items-center justify-between px-3 text-left')}>
                  <span><span className="block text-[13px] text-[rgb(var(--color-muted))]">Kategori</span><span className="text-[15px] font-medium">{value.categoryId ? getMobileCategoryLabel(value.categoryId) : 'Seç'}</span></span>
                  <ChevronRight aria-hidden className="h-4 w-4 text-[rgb(var(--color-muted))]" />
                </button>
                <label className="block"><span className="text-[13px] text-[rgb(var(--color-muted))]">İl</span>
                  <select value={value.citySlug} onChange={(e) => onChange({ ...value, citySlug: e.target.value })} className="mt-1 h-12 w-full rounded-[10px] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 text-[16px]">
                    <option value="">İl yok (ulusal haber)</option>
                    {TURKISH_PROVINCES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                  </select>
                </label>
                {hint ? <p className="text-[13px] text-[rgb(var(--color-muted))]">{hint}</p> : null}
              </div>
            </MSheet>
          ) : (
            <MobileCategorySheet open onClose={() => setOpen('yer')} categoryId={value.categoryId} onSelect={(id) => { onChange({ ...value, categoryId: id }); setOpen('yer') }} />
          )}
        </div>,
        document.body,
      ) : null}
    </>
  )
}
