'use client'

/**
 * SUNUCU KARAKTER SEÇİMİ — Haber videosunda sağda duran, sesle canlanan karakter (Karakter
 * Stüdyosu'nda onaylı olanlar). '' = ayarlardaki varsayılan, 'none' = karakter yok. «Varsayılan yap»
 * otomatik (kural ile üretilen) haber videolarında da bu karakteri kullanır.
 */
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, Loader2 } from 'lucide-react'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { PresenterV2 } from '@/components/media-studio/views/reels/PickersV2'
import { cn } from '@/lib/utils'
import { reelsCall } from './reelsApi'

type Row = { id: string; name: string; role: string; image: { url: string } | null; cutout?: { url: string } | null }

export function PresenterCharacterPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { active: shell } = useStudioShell()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [def, setDef] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    void reelsCall<{ characters: Row[] }>('GET', '/api/admin/characters?status=onayli').then((r) => setRows(r.ok ? r.data.characters : []))
    void reelsCall<{ settings: { presenterCharacterId?: string | null } }>('GET', '/api/admin/social/reels/voices').then((r) => setDef(r.ok ? r.data.settings?.presenterCharacterId ?? null : null))
  }, [])
  const chosen = value === '' ? def ?? 'none' : value
  const saveDefault = async () => {
    setSaving(true)
    const r = await reelsCall('POST', '/api/admin/social/reels/voices', { presenterCharacterId: chosen === 'none' ? null : chosen })
    setSaving(false)
    if (r.ok) setDef(chosen === 'none' ? null : chosen)
  }
  const sorted = (rows ?? []).slice().sort((a, b) => Number(b.role === 'sunucu') - Number(a.role === 'sunucu'))
  if (shell) return <PresenterV2 c={{ rows: rows && sorted.map((r) => ({ id: r.id, name: r.name, img: r.cutout?.url || r.image?.url || null })), chosen, def, pick: onChange, saving, saveDefault: () => void saveDefault() }} />
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-1.5">
        <button type="button" onClick={() => onChange('none')} className={cn('flex h-[92px] flex-col items-center justify-center rounded-xl border text-[11px] font-semibold', chosen === 'none' ? 'border-red-600 ring-2 ring-red-200' : 'border-[rgb(var(--color-border))]')}>
          Karakter yok
        </button>
        {rows === null ? (
          <span className="col-span-2 flex items-center gap-1 text-xs text-[rgb(var(--color-muted))]"><Loader2 className="h-3.5 w-3.5 animate-spin" /> yükleniyor…</span>
        ) : (
          sorted.map((c) => (
            <button key={c.id} type="button" onClick={() => onChange(c.id)} className={cn('relative flex h-[92px] flex-col items-center overflow-hidden rounded-xl border bg-[rgb(var(--color-surface))] text-[10px] font-semibold', chosen === c.id ? 'border-red-600 ring-2 ring-red-200' : 'border-[rgb(var(--color-border))]')}>
              {c.cutout?.url || c.image?.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={(c.cutout?.url || c.image?.url)!} alt="" className="h-[70px] w-full object-contain" />
              ) : null}
              <span className="w-full truncate px-1">{c.name}</span>
              {def === c.id ? <span className="absolute right-1 top-1 rounded bg-emerald-600 px-1 text-[9px] text-white">varsayılan</span> : null}
            </button>
          ))
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <button type="button" disabled={saving || (chosen === 'none' ? def === null : def === chosen)} onClick={() => void saveDefault()} className="inline-flex items-center gap-1 rounded-lg border border-[rgb(var(--color-border))] px-2 py-1 font-semibold disabled:opacity-40">
          {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />} Otomatik videolarda varsayılan yap
        </button>
        <Link href="/admin/karakter-studyosu" className="text-[rgb(var(--color-muted))] underline">Hazır sunucu şablonlarından yeni ekle</Link>
      </div>
      <p className="text-[10px] text-[rgb(var(--color-muted))]">Karakter sağ altta durur, konuşurken sesle canlanır (ücretsiz; ağız hareketi yok). Karakterin sesi varsa o ses kullanılır.</p>
    </div>
  )
}
