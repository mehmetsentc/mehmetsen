'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { FileSearch, Folder } from 'lucide-react'
import { AdminOsEmptyState } from '@/components/admin/os/AdminOsPageShell'
import { date, num } from '@/components/admin/apiMerkezi/client'
import { Badge, Card, Load, Sel } from '@/components/admin/apiMerkezi/ui'
import { btn, EmptyState } from '@/components/media-studio/ui'
import { CONTENT_STATES, LABEL_TEXT, RESEARCH_STATES, STATE_LABEL } from '@/lib/mercek/config'
import { MERCEK_ROOT } from '@/lib/mercek/nav'
import { STUDIO } from '@/lib/mercek/steps'
import { cn } from '@/lib/utils'
import { researchHref, useMercek, type ContentItem, type Detail, type Doc } from './client'
import { FileTable } from './DosyaTablosu'
import { Harita } from './Harita'
import type { ResearchItem } from './Merkez'
import { DocView } from './Belge'
import { useRenders } from './useRenders'
import { Filters, has, Mark, mmss, Pick, StatePill, useDebounced } from './ortak'

const LIMIT = 100
const SORT = { updated: 'Son güncellenen', title: 'Ada göre', sources: 'Kaynağı çok olan', open: 'Doğrulaması eksik olan' } as const
export function Arsiv() {
  const [q, setQ] = useState('')
  const [state, setState] = useState('')
  const [sort, setSort] = useState<keyof typeof SORT>('updated')
  const d = useDebounced(q)
  const contents = useMercek<{ items: ContentItem[] }>('contents')
  const list = useMercek<{ items: ResearchItem[] }>(`research?q=${encodeURIComponent(d)}&state=${state}`)
  const items = useMemo(() => {
    const l = [...(list.data?.items ?? [])]
    const by = { updated: (a: ResearchItem, b: ResearchItem) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt), title: (a: ResearchItem, b: ResearchItem) => a.title.localeCompare(b.title, 'tr-TR'), sources: (a: ResearchItem, b: ResearchItem) => b.sources - a.sources, open: (a: ResearchItem, b: ResearchItem) => b.claims - b.verified - (a.claims - a.verified) }
    return l.sort(by[sort])
  }, [list.data, sort])
  return (
    <div className="space-y-5">
      <Filters q={q} setQ={setQ} placeholder="Başlık ya da konu">
        <Pick label="Durum" value={state} onChange={setState} options={[['', 'Arşiv dışındakiler'], ...RESEARCH_STATES.map((s) => [s, STATE_LABEL[s]] as const)]} />
        <Pick label="Sırala" value={sort} onChange={(v) => setSort(v as keyof typeof SORT)} options={Object.entries(SORT)} />
      </Filters>
      <h2 className="st-h2">Dosya arşivi</h2>
      <Load q={list}>{() => (items.length ? <>
        <FileTable items={items} contents={contents.data?.items ?? null} />
        <p className="st-meta">{items.length >= LIMIT ? `En son güncellenen ${LIMIT} dosya gösteriliyor; diğerleri için arayın.` : `${items.length} dosya.`} Benzer başlıklar silinmez ve birleştirilmez.</p>
      </> : d || state ? <EmptyState icon={FileSearch} title="Eşleşen dosya yok" text="Aramayı ya da durumu değiştirin." /> : <EmptyState icon={Folder} title="Henüz araştırma yok" text="Bir konu, haber bağlantısı ya da belgeyle ilk dosyayı açın." action={<Link href={MERCEK_ROOT} className={btn('primary')}>Yeni araştırma</Link>} />)}</Load>
    </div>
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
            <div className="min-w-0 flex-1 basis-60"><button type="button" className="text-left font-medium hover:text-[rgb(var(--text-link))]" onClick={() => setOpen(x)}>{x.name}</button><p className="text-xs text-[rgb(var(--color-muted))]"><Link href={researchHref(x.research_id)} className="underline">{x.title}</Link> · {num(x.size / 1024, 0)} KB · {date(x.created_at)}</p></div>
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
    <Card title="İlişki haritası" hint="Her bağlantı bir kaynağa dayanır. Aynı fotoğrafta bulunmak ya da aynı sektörde çalışmak tek başına ilişki kanıtı değildir." right={id ? <Link href={`${researchHref(id)}?bolum=iliskiler`} className="text-sm font-medium text-[rgb(var(--text-link))]">Dosyada düzenle</Link> : null}>
      <Load q={list}>{() => (!list.data!.items.length ? <AdminOsEmptyState title="Henüz araştırma yok" description="Harita, araştırma ilerledikçe kendiliğinden oluşur." href={MERCEK_ROOT} hrefLabel="Yeni araştırma" /> : (
        <div className="space-y-3"><Sel label="Araştırma" value={id ?? ''} onChange={setPick} options={list.data!.items.map((r) => [r.id, r.title] as const)} /><Load q={d}>{() => <Harita entities={d.data!.entities} links={d.data!.links} sources={d.data!.sources} />}</Load></div>
      ))}</Load>
    </Card>
  )
}

const LONG = (c: ContentItem) => c.type !== 'REELS'
const PAGE = {
  VIDEO: { h: 'Video projeleri ve çıktılar', kinds: [['', 'Uzun video ve Reels'], ['uzun', 'Uzun video'], ['reels', 'Reels']], none: 'Henüz video yok' },
  YAZILI: { h: 'Yazılar ve yayın taslakları', kinds: [['', 'Araştırma, analiz ve yorum'], ['ARASTIRMA', 'Araştırma'], ['ANALIZ', 'Analiz'], ['YORUM', 'Yorum']], none: 'Henüz yazı yok' },
} as const

function Contents({ group }: { group: 'YAZILI' | 'VIDEO' }) {
  const video = group === 'VIDEO'
  const [q, setQ] = useState('')
  const [kind, setKind] = useState('')
  const [state, setState] = useState('')
  const [pick, setPick] = useState<string | null>(null)
  const d = useDebounced(q)
  const list = useMercek<{ items: ContentItem[] }>(`contents?group=${group}&state=${state}`)
  const renders = useRenders(video && !!list.data?.items.some((c) => c.projectId))
  const items = (list.data?.items ?? []).filter((c) => (!kind || (video ? (kind === 'uzun') === LONG(c) : c.label === kind)) && (!d.trim() || has(`${c.title} ${c.research ?? ''} v${c.revision}`, d)))
  return (
    <div className="space-y-5">
      <Filters q={q} setQ={setQ} placeholder="Başlık, dosya ya da sürüm">
        <Pick label="Tür" value={kind} onChange={setKind} options={PAGE[group].kinds} />
        <Pick label="Durum" value={state} onChange={setState} options={[['', 'Bütün durumlar'], ...CONTENT_STATES.map((s) => [s, STATE_LABEL[s]] as const)]} />
      </Filters>
      <h2 className="st-h2">{PAGE[group].h}</h2>
      <Load q={list}>{() => (items.length ? <>
        <div className="st-panel overflow-x-auto">
          <table className="st-table">
            <thead><tr><th scope="col">Başlık / bağlı dosya</th><th scope="col" className="max-md:hidden">Biçim / sürüm</th><th scope="col" className="max-sm:hidden">Durum</th><th scope="col">Eylem</th></tr></thead>
            <tbody>{items.map((c) => {
              const href = researchHref(c.researchId, c.id)
              const o = renders(c.projectId)
              const spec = video ? [c.aspect, c.ms ? mmss(c.ms) : null, `v${c.revision}`] : [LABEL_TEXT[c.label], `v${c.revision}`]
              return (
                <tr key={c.id} data-selected={pick === c.id || undefined} onClick={() => setPick(c.id)}>
                  <td className="min-w-0"><Link href={href} className={cn('text-[15px] text-[rgb(var(--color-text))] hover:underline', pick === c.id ? 'font-bold' : 'font-semibold')}>{c.title}</Link>
                    <span className="st-meta mt-0.5 block"><Link href={researchHref(c.researchId)} className="hover:underline">{c.research}</Link> • {c.typeName}{c.sources === undefined ? '' : c.sources ? ` • ${c.sources} kaynak bağlı` : ' • kaynak bağlı değil'}</span>
                    <span className="st-meta block">Güncellendi: {date(c.updatedAt)}</span>
                    <span className="mt-1 block sm:hidden"><StatePill state={c.state} /></span></td>
                  <td className="whitespace-nowrap tabular-nums max-md:hidden">{spec.filter(Boolean).join(' • ')}</td>
                  <td className="max-sm:hidden"><span className="flex flex-wrap gap-1.5"><StatePill state={c.state} />{video ? <Mark tone={o[1]}>{o[0]}</Mark> : null}</span>{c.stateReason ? <span className="st-meta mt-1 block">{c.stateReason}</span> : null}</td>
                  <td><span className="flex flex-wrap gap-2">{video && c.projectId ? <Link href={STUDIO(c.projectId)} className={cn(btn('secondary', 'sm'), 'whitespace-nowrap')}>Stüdyoda aç</Link> : c.newsId ? <Link href={`/admin/news/${c.newsId}`} className={cn(btn('secondary', 'sm'), 'whitespace-nowrap')}>Haber Masası’nda aç</Link> : <Link href={href} className={cn(btn('secondary', 'sm'), 'whitespace-nowrap')}>{video ? 'Dosyayı aç' : ['APPROVED', 'PUBLISHED', 'ARCHIVED'].includes(c.state) ? 'Önizle' : 'Düzenle'}</Link>}</span></td>
                </tr>
              )
            })}</tbody>
          </table>
        </div>
        <p className="st-meta">{video ? 'Senaryo onayı, çıktı ve yayın ayrı kararlardır.' : 'Onaylanan yazı Haber Masası’na onay bekleyen haber olarak gider; kendiliğinden yayımlanmaz.'}{(list.data?.items.length ?? 0) >= LIMIT ? ` En son güncellenen ${LIMIT} kayıt gösteriliyor.` : ''}</p>
      </> : d || kind || state ? <EmptyState icon={FileSearch} title="Eşleşen kayıt yok" text="Aramayı ya da süzgeçleri değiştirin." /> : <EmptyState icon={Folder} title={PAGE[group].none} text="Bir dosyayı açın ve Senaryo aşamasında ne hazırlanacağını seçin." action={<Link href={`${MERCEK_ROOT}/arsiv`} className={btn('primary')}>Dosyaları aç</Link>} />)}</Load>
    </div>
  )
}
export const Yorum = () => <Contents group="YAZILI" />
export const Reels = () => <Contents group="VIDEO" />
