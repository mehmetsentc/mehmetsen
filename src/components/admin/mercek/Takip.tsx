'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { date } from '@/components/admin/apiMerkezi/client'
import { Badge, Btn, Card, Check, Confirm, F, FIELD, Load, Modal, Sel, useAction } from '@/components/admin/apiMerkezi/ui'
import { cn } from '@/lib/utils'
import { api, researchHref, useMercek } from './client'
import type { ResearchItem } from './Merkez'

type Page = { id: string; name: string; url: string; hours: number[]; takeMedia: boolean; active: boolean; fresh: number; checkedAt: string | null; error: string | null }
type Item = { id: string; url: string; title: string; summary: string; image_url: string | null; published_at: string | null; first_seen_at: string; name: string }
const hh = (h: number) => `${String(h).padStart(2, '0')}:00`

export function Takip() {
  const q = useMercek<{ auto: boolean; pages: Page[]; items: Item[] }>('watch')
  const r = useMercek<{ items: ResearchItem[] }>('research')
  const router = useRouter()
  const { busy, act } = useAction()
  const [form, setForm] = useState<Page | 'new' | null>(null)
  const [del, setDel] = useState<Page | null>(null)
  const [take, setTake] = useState<Item | null>(null)
  const [into, setInto] = useState('')
  const run = async (f: () => Promise<unknown>, done?: string) => { const ok = await act(f, done); void q.reload(); return ok }
  return (
    <Load q={q}>{() => (
      <div className="space-y-4">
        <Card title="Takip edilen sayfalar" hint="Seçtiğiniz saatlerde açılır; son bakıştan sonra eklenen haberler aşağıya düşer. İlk bakışta var olanlar eski sayılır. Yapay zekâ kullanmaz, ücretsizdir." right={<Btn kind="primary" onClick={() => setForm('new')}>Sayfa ekle</Btn>}>
          {!q.data!.auto ? <p className="mb-3 text-sm text-amber-700 dark:text-amber-300">Zamanlanmış denetim bu sunucuda kapalı. Sayfaları “Şimdi denetle” ile açabilirsiniz.</p> : null}
          {q.data!.pages.length ? <ul className="divide-y divide-[rgb(var(--color-border))]">{q.data!.pages.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0 flex-1 basis-64"><p className="font-medium">{p.name} {p.active ? null : <Badge tone="mute">Duraklatıldı</Badge>} {p.fresh ? <Badge tone="ok">{p.fresh} yeni</Badge> : null}</p><a href={p.url} target="_blank" rel="noopener noreferrer nofollow" className="block truncate text-xs text-[rgb(var(--color-muted))] underline">{p.url}</a><p className="text-xs text-[rgb(var(--color-muted))]">{p.hours.map(hh).join(', ')} · {p.checkedAt ? `son bakış ${date(p.checkedAt)}` : 'henüz bakılmadı'}</p>{p.error ? <p className="text-xs text-red-600">{p.error}</p> : null}</div>
              <div className="flex flex-wrap gap-2"><Btn busy={busy} onClick={() => void run(() => api('POST', `watch/${p.id}/check`), 'Sayfa denetlendi')}>Şimdi denetle</Btn><Btn onClick={() => setForm(p)}>Düzenle</Btn><Btn kind="danger" onClick={() => setDel(p)}>Kaldır</Btn></div></li>
          ))}</ul> : <p className="py-4 text-sm text-[rgb(var(--color-muted))]">Henüz sayfa yok. Bir haber sitesinin kategori ya da son dakika sayfasını ekleyin.</p>}
        </Card>
        <Card title={`Yeni bulunanlar (${q.data!.items.length})`} hint="Siz araştırmaya almadıkça hiçbir yere gitmez.">
          {q.data!.items.length ? <ul className="divide-y divide-[rgb(var(--color-border))]">{q.data!.items.map((i) => (
            <li key={i.id} className="flex gap-3 py-3">{i.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element -- kaynak sitenin görseli yalnız önizlemedir; görsel hattımıza alınmaz
              <img src={i.image_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-16 w-24 shrink-0 rounded-lg object-cover" />
            ) : null}<div className="min-w-0 flex-1"><a href={i.url} target="_blank" rel="noopener noreferrer nofollow" className="font-medium hover:underline">{i.title || i.url}</a>{i.summary ? <p className="line-clamp-2 text-sm text-[rgb(var(--color-muted))]">{i.summary}</p> : null}<p className="text-xs text-[rgb(var(--color-muted))]">{i.name} · {date(i.published_at ?? i.first_seen_at)}</p><div className="mt-2 flex flex-wrap gap-2"><Btn onClick={() => { setTake(i); setInto('') }}>Araştırmaya al</Btn><Btn busy={busy} onClick={() => void run(() => api('POST', `watch-items/${i.id}/dismiss`))}>Geç</Btn></div></div></li>
          ))}</ul> : <p className="py-4 text-sm text-[rgb(var(--color-muted))]">Yeni haber yok.</p>}
        </Card>
        {form ? <PageForm p={form === 'new' ? null : form} run={run} busy={busy} onClose={() => setForm(null)} /> : null}
        {del ? <Confirm title="Takibi kaldır" action="Kaldır" text={`“${del.name}” ve bu sayfadan gelen bekleyen haberler listeden silinir. Araştırmaya aldıklarınız kalır.`} run={() => run(() => api('POST', `watch/${del.id}/remove`))} onClose={() => setDel(null)} /> : null}
        {take ? <Modal title="Araştırmaya al" onClose={() => setTake(null)}><p className="text-sm">{take.title}</p><F label="Nereye?"><Sel value={into} onChange={setInto} options={[['', 'Yeni araştırma aç'], ...(r.data?.items ?? []).map((x) => [x.id, x.title] as const)]} /></F><div className="flex justify-end"><Btn kind="primary" busy={busy} onClick={() => void run(async () => { const x = await api<{ researchId: string }>('POST', `watch-items/${take.id}/take`, into ? { researchId: into } : {}); router.push(researchHref(x.researchId)) })}>Al</Btn></div></Modal> : null}
      </div>
    )}</Load>
  )
}
function PageForm({ p, run, busy, onClose }: { p: Page | null; run: (f: () => Promise<unknown>, d?: string) => Promise<boolean>; busy: boolean; onClose: () => void }) {
  const [f, setF] = useState({ name: p?.name ?? '', url: p?.url ?? '', hours: p?.hours ?? [9, 13, 18], takeMedia: p?.takeMedia ?? false, active: p?.active ?? true })
  return (
    <Modal title={p ? 'Sayfayı düzenle' : 'Sayfa ekle'} onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const { url, active, ...rest } = f; if (await run(() => (p ? api('PATCH', `watch/${p.id}`, { ...rest, active }) : api('POST', 'watch', { ...rest, url })), 'Kaydedildi')) onClose() }}>
        <F label="Ad"><input required maxLength={160} className={FIELD} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></F>
        <F label="Adres" hint="Liste sayfası ya da RSS adresi"><input required type="url" disabled={!!p} className={FIELD} placeholder="https://" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></F>
        <fieldset><legend className="mb-1 text-xs font-medium">Denetim saatleri (Türkiye)</legend><div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">{Array.from({ length: 24 }, (_, h) => { const on = f.hours.includes(h); return <button key={h} type="button" aria-pressed={on} onClick={() => setF({ ...f, hours: on ? f.hours.filter((x) => x !== h) : [...f.hours, h].sort((a, b) => a - b) })} className={cn('h-9 rounded-lg border text-xs tabular-nums', on ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand))] text-white' : 'border-[rgb(var(--color-border))]')}>{hh(h)}</button> })}</div></fieldset>
        <Check checked={f.takeMedia} onChange={(takeMedia) => setF({ ...f, takeMedia })}>Görsel adresini de al. Yayın hakkı size aittir; içerikte kendiliğinden kullanılmaz.</Check>
        {p ? <Check checked={f.active} onChange={(active) => setF({ ...f, active })}>Takip açık</Check> : null}
        <div className="flex justify-end gap-2"><Btn onClick={onClose}>Vazgeç</Btn><Btn type="submit" kind="primary" busy={busy} disabled={!f.hours.length}>Kaydet</Btn></div>
      </form>
    </Modal>
  )
}
