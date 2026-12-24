'use client'

import Link from 'next/link'
import { useDeferredValue, useState } from 'react'
import { FileSearch, Folder } from 'lucide-react'
import { AdminOsEmptyState } from '@/components/admin/os/AdminOsPageShell'
import { date, num } from '@/components/admin/apiMerkezi/client'
import { Badge, Btn, Card, FIELD, Load, Sel, useAction } from '@/components/admin/apiMerkezi/ui'
import { CONTENT_STATES, LABEL_TEXT, RESEARCH_STATES, STATE_LABEL } from '@/lib/mercek/config'
import { MERCEK_ROOT } from '@/lib/mercek/nav'
import { api, CLAIM_KIND, CLAIM_STATUS, researchHref, stateTone, useMercek, VERIFICATION, type ContentItem, type Detail, type Doc, type Status } from './client'
import { Harita } from './Harita'
import { ResearchLine, type ResearchItem } from './Merkez'
import { DocView } from './Belge'

export function Arsiv() {
  const [q, setQ] = useState('')
  const [state, setState] = useState('')
  const d = useDeferredValue(q)
  const list = useMercek<{ items: ResearchItem[] }>(`research?q=${encodeURIComponent(d)}&state=${state}`)
  return (
    <Card title="Araştırma dosyaları" hint="Hiçbir araştırma otomatik silinmez; kaldığı yerden sürdürülebilir.">
      <div className="mb-2 grid gap-2 sm:grid-cols-[1fr_14rem]"><input aria-label="Araştırma ara" placeholder="Başlık ya da konuda ara" className={FIELD} value={q} onChange={(e) => setQ(e.target.value)} /><Sel label="Durum" value={state} onChange={setState} options={[['', 'Arşiv dışındakiler'], ...RESEARCH_STATES.map((s) => [s, STATE_LABEL[s]] as const)]} /></div>
      <Load q={list}>{() => (list.data!.items.length ? <ul className="divide-y divide-[rgb(var(--color-border))]">{list.data!.items.map((r) => <li key={r.id}><ResearchLine r={r} /></li>)}</ul> : d || state ? <p className="py-8 text-center text-sm text-[rgb(var(--color-muted))]">Eşleşen araştırma yok.</p> : <AdminOsEmptyState icon={Folder} title="Henüz araştırma yok" description="Bir konu, haber bağlantısı ya da belgeyle ilk dosyayı açın." href={MERCEK_ROOT} hrefLabel="Yeni araştırma" />)}</Load>
    </Card>
  )
}

type DocItem = Doc & { research_id: string; title: string; verification: string | null; source_id: string | null; created_at: string }
export function Belgeler() {
  const list = useMercek<{ items: DocItem[] }>('documents')
  const [open, setOpen] = useState<DocItem | null>(null)
  return (
    <Card title="Belge inceleme" hint="PDF, görsel ve metin dosyaları. Belge, bağlı olduğu araştırmanın içinde incelenir; dosyalar herkese açık değildir.">
      <Load q={list}>{() => (list.data!.items.length ? (
        <ul className="divide-y divide-[rgb(var(--color-border))]">{list.data!.items.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div className="min-w-0 flex-1 basis-60"><button type="button" className="text-left font-medium hover:text-blue-700 dark:hover:text-blue-300" onClick={() => setOpen(x)}>{x.name}</button><p className="text-xs text-[rgb(var(--color-muted))]"><Link href={researchHref(x.research_id)} className="underline">{x.title}</Link> · {num(x.size / 1024, 0)} KB · {date(x.created_at)}</p></div>
            <Badge tone={x.status === 'ANALYZED' ? 'ok' : x.status === 'FAILED' ? 'bad' : 'mute'}>{x.status === 'ANALYZED' ? 'İncelendi' : x.status === 'FAILED' ? 'İncelenemedi' : 'İnceleme bekliyor'}</Badge>
          </li>
        ))}</ul>
      ) : <AdminOsEmptyState icon={FileSearch} title="Henüz belge yok" description="Yeni araştırma açarken “Belge ekle” ile dosya yükleyin." href={MERCEK_ROOT} hrefLabel="Belgeyle araştırma aç" />)}</Load>
      {open ? <DocView doc={open} onClose={() => setOpen(null)} /> : null}
    </Card>
  )
}

export function Iliskiler() {
  const list = useMercek<{ items: ResearchItem[] }>('research')
  const [pick, setPick] = useState('')
  const id = pick || list.data?.items.find((r) => r.sources > 0)?.id || list.data?.items[0]?.id || null
  const d = useMercek<Detail>(id ? `research/${id}` : null)
  return (
    <Card title="İlişki haritası" hint="Her bağlantı bir kaynağa dayanır. Aynı fotoğrafta bulunmak ya da aynı sektörde çalışmak tek başına ilişki kanıtı değildir." right={id ? <Link href={`${researchHref(id)}?bolum=iliskiler`} className="text-sm font-medium text-blue-700 dark:text-blue-300">Dosyada düzenle</Link> : null}>
      <Load q={list}>{() => (!list.data!.items.length ? <AdminOsEmptyState title="Henüz araştırma yok" description="Harita, araştırma ilerledikçe kendiliğinden oluşur." href={MERCEK_ROOT} hrefLabel="Yeni araştırma" /> : (
        <div className="space-y-3"><Sel label="Araştırma" value={id ?? ''} onChange={setPick} options={list.data!.items.map((r) => [r.id, r.title] as const)} /><Load q={d}>{() => <Harita entities={d.data!.entities} links={d.data!.links} sources={d.data!.sources} />}</Load></div>
      ))}</Load>
    </Card>
  )
}

const Contents = ({ group, title, hint }: { group: 'YAZILI' | 'VIDEO'; title: string; hint: string }) => {
  const [state, setState] = useState('')
  const list = useMercek<{ items: ContentItem[] }>(`contents?group=${group}&state=${state}`)
  return (
    <Card title={title} hint={hint}>
      <div className="mb-2 max-w-xs"><Sel label="Durum" value={state} onChange={setState} options={[['', 'Bütün durumlar'], ...CONTENT_STATES.map((s) => [s, STATE_LABEL[s]] as const)]} /></div>
      <Load q={list}>{() => (list.data!.items.length ? <ul className="divide-y divide-[rgb(var(--color-border))]">{list.data!.items.map((c) => <li key={c.id}><ContentLine c={c} /></li>)}</ul> : <AdminOsEmptyState title="Henüz içerik yok" description="Bir araştırma dosyasını açın; Üretim panelinden tür seçip üretin." href={`${MERCEK_ROOT}/arsiv`} hrefLabel="Araştırmaları aç" />)}</Load>
    </Card>
  )
}
const ContentLine = ({ c }: { c: ContentItem }) => (
  <Link href={researchHref(c.researchId, c.id)} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 hover:text-blue-700 dark:hover:text-blue-300">
    <span className="min-w-0 flex-1 basis-60"><span className="block font-medium">{c.title}</span><span className="block text-xs text-[rgb(var(--color-muted))]">{c.typeName} · {LABEL_TEXT[c.label]} · {c.research}</span></span>
    <Badge tone={stateTone(c.state)}>{STATE_LABEL[c.state]}</Badge>
  </Link>
)
export const Yorum = () => <Contents group="YAZILI" title="Yorum stüdyosu" hint="Araştırma, analiz ve yorum yazıları. Her yazı bir araştırma dosyasına ve oradaki kaynaklara bağlıdır." />
export const Reels = () => <Contents group="VIDEO" title="Reels stüdyosu" hint="Reels, YouTube, mini belgesel ve podcast metinleri; seslendirme ve Media Studio aktarımı metnin içindedir." />

type Review = { contents: ContentItem[]; claims: Array<{ id: string; text: string; status: string; kind: string; note: string; sources: number; research_id: string; title: string }> }
export function Dogrulama() {
  const q = useMercek<Review>('review')
  const s = useMercek<Status>('status')
  const { busy, act } = useAction()
  const set = (id: string, status: string) => act(async () => { await api('PATCH', `claims/${id}`, { status }); await q.reload() }, 'Karar kaydedildi')
  return (
    <Load q={q}>{() => (
      <div className="space-y-4">
        <Card title="Kontrol bekleyen içerikler">{q.data!.contents.length ? <ul className="divide-y divide-[rgb(var(--color-border))]">{q.data!.contents.map((c) => <li key={c.id}><ContentLine c={c} /></li>)}</ul> : <p className="py-4 text-sm text-[rgb(var(--color-muted))]">Bekleyen içerik yok.</p>}</Card>
        <Card title="Doğrulanmamış ana iddialar" hint="Doğrulama kararını yapay zekâ vermez: ya kaynak kuralı ya da siz verirsiniz.">
          {q.data!.claims.length ? <ul className="divide-y divide-[rgb(var(--color-border))]">{q.data!.claims.map((c) => (
            <li key={c.id} className="space-y-2 py-3">
              <p className="text-sm font-medium">{c.text}</p>
              <p className="flex flex-wrap items-center gap-2 text-xs text-[rgb(var(--color-muted))]"><Badge tone={CLAIM_STATUS[c.status]![1]}>{CLAIM_STATUS[c.status]![0]}</Badge><span>{CLAIM_KIND[c.kind]}</span><span>{c.sources} kaynak</span><Link className="underline" href={researchHref(c.research_id)}>{c.title}</Link></p>
              {c.note ? <p className="text-xs text-[rgb(var(--color-muted))]">{c.note}</p> : null}
              {s.data?.can.approve ? <div className="flex flex-wrap gap-2"><Btn busy={busy} disabled={!c.sources} title={c.sources ? undefined : 'Önce kaynak bağlayın'} onClick={() => void set(c.id, 'VERIFIED')}>Doğrulandı</Btn><Btn busy={busy} onClick={() => void set(c.id, 'DISPUTED')}>Tartışmalı</Btn><Btn busy={busy} kind="danger" onClick={() => void set(c.id, 'REFUTED')}>Çürütüldü</Btn></div> : null}
            </li>
          ))}</ul> : <p className="py-4 text-sm text-[rgb(var(--color-muted))]">Karar bekleyen ana iddia yok.</p>}
        </Card>
        <Card title="Kaynak durumları ne anlama geliyor?"><dl className="grid gap-2 text-sm sm:grid-cols-2">{([['READ', 'Sayfa ya da belge okundu; alıntı yeri denetlenmedi.'], ['QUOTE_OK', 'Alıntı, okunan metinde birebir bulundu.'], ['UNREACHABLE', 'Sayfa açılamadı; kanıt sayılmaz.'], ['CONFIRMED', 'Editör kaynağı kendisi inceledi.']] as const).map(([k, t]) => <div key={k}><dt><Badge tone={VERIFICATION[k]![1]}>{VERIFICATION[k]![0]}</Badge></dt><dd className="mt-1 text-[rgb(var(--color-muted))]">{t}</dd></div>)}</dl></Card>
      </div>
    )}</Load>
  )
}
