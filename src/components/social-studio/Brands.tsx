'use client'

import { useState } from 'react'
import { Building2, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { StudioAccount } from '@/lib/social/studio/view'
import { useResource, useWorkspace } from './StudioProvider'
import { btn, btnPrimary, card, Dialog, Empty, input, Loading, Notice, PageHead, ProviderMark } from './ui'

type Brand = { id: string; name: string; accountIds: string[] }

export function Brands() {
  const { can } = useWorkspace()
  const r = useResource<{ brands: Brand[] }>('/brands')
  const [edit, setEdit] = useState<Brand | 'new' | null>(null)
  return (
    <>
      <PageHead title="Markalar" actions={can('brands:manage') ? <button className={btnPrimary} onClick={() => setEdit('new')}><Plus className="h-4 w-4" aria-hidden /> Marka ekle</button> : null}>
        Hesapları markaya göre gruplayın ve Hesap Merkezi’nde süzün. Bir marka en çok 100 hesap taşır.
      </PageHead>
      {r.error ? <Notice tone="bad">{r.error}</Notice> : null}
      {r.loading ? <Loading /> : null}
      {r.data?.brands.length === 0 ? <Empty icon={Building2} title="Henüz marka yok">Birden çok marka ya da müşteri yönetiyorsanız hesapları burada ayırın.</Empty> : null}
      {r.data?.brands.length ? (
        <ul className={cn(card, 'divide-y divide-[rgb(var(--color-border))]')}>
          {r.data.brands.map((b) => (
            <li key={b.id} className="flex items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{b.name}</span>
                <span className="block text-sm text-[rgb(var(--text-secondary))]">{b.accountIds.length} hesap</span>
              </span>
              {can('brands:manage') ? <button className={btn} onClick={() => setEdit(b)}>Düzenle</button> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {edit ? <BrandDialog brand={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); r.reload() }} /> : null}
    </>
  )
}

function BrandDialog({ brand, onClose, onSaved }: { brand: Brand | null; onClose(): void; onSaved(): void }) {
  const { call } = useWorkspace()
  const [name, setName] = useState(brand?.name ?? '')
  const [ids, setIds] = useState<string[]>(brand?.accountIds ?? [])
  const [cursor, setCursor] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const page = useResource<{ accounts: StudioAccount[]; nextCursor: string | null }>(`/accounts?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const r = await call('/brands', { method: brand ? 'PATCH' : 'POST', body: { ...(brand ? { id: brand.id } : {}), name, accountIds: ids } })
    setBusy(false)
    if (!r.ok) return setError(r.error)
    onSaved()
  }
  return (
    <Dialog title={brand ? 'Markayı düzenle' : 'Marka ekle'} onClose={onClose}>
      {error ? <Notice tone="bad">{error}</Notice> : null}
      <form onSubmit={(e) => void save(e)}>
        <label className="text-sm font-semibold">
          Marka adı
          <input className={cn(input, 'mt-1.5 font-normal')} value={name} maxLength={80} required onChange={(e) => setName(e.target.value)} />
        </label>
        <fieldset className="mt-4">
          <legend className="text-sm font-semibold">Hesaplar ({ids.length} seçili)</legend>
          {page.loading ? <Loading /> : null}
          <div className="mt-2 grid max-h-[280px] gap-1 overflow-y-auto">
            {page.data?.accounts.map((a) => (
              <label key={a.id} className="flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm hover:bg-[rgb(var(--color-surface))]">
                <input type="checkbox" className="h-4 w-4" checked={ids.includes(a.id)} onChange={() => setIds((v) => (v.includes(a.id) ? v.filter((x) => x !== a.id) : [...v, a.id]))} />
                <ProviderMark id={a.platform} />
                <span className="min-w-0 flex-1 truncate">{a.displayName}</span>
              </label>
            ))}
          </div>
          {page.data?.nextCursor || cursor ? (
            <div className="mt-2 flex gap-2">
              <button type="button" className={btn} disabled={!cursor} onClick={() => setCursor(null)}>Başa dön</button>
              <button type="button" className={btn} disabled={!page.data?.nextCursor} onClick={() => setCursor(page.data!.nextCursor)}>Sonraki hesaplar</button>
            </div>
          ) : null}
        </fieldset>
        <button type="submit" className={cn(btnPrimary, 'mt-5 w-full')} disabled={busy || !name.trim()}>{busy ? 'Kaydediliyor' : 'Markayı kaydet'}</button>
      </form>
    </Dialog>
  )
}
