'use client'

/** Şablon seçimi: hazır şablonlar, kategori tasarımları ve kendi şablonları; arama + süzgeç + önizleme, sonra «Kullan». */
import { useEffect, useMemo, useState } from 'react'
import { Check, LayoutTemplate, Plus, SearchX, VolumeX } from 'lucide-react'
import { cn } from '@/lib/utils'
import { GALLERY_FILTERS, GALLERY_GROUPS, GALLERY_ITEMS, filterGallery, filterTemplateGroups, galleryGroupOf, templateClipUrl, templatePreviewUrl, type GalleryFilter } from '@/lib/reels/templateGallery'
import { reelTemplate, type ReelTemplateId } from '@/lib/reels/reelTemplates'
import { Button, Drawer, EmptyState, Pill, SearchInput, Tabs, Thumb } from '../../ui'
import type { ReelsCtl } from './types'

const ITEMS = GALLERY_ITEMS.filter((x) => x.id !== 'auto' && x.id !== 'kart')
const GROUPS = GALLERY_GROUPS.map((g) => ({ g, items: ITEMS.filter((t) => galleryGroupOf(t.id) === g.id) })).filter((x) => x.items.length)
const PAGE = 40
const GROUP_KEY = 'reels.templateGroup'

export function TemplateDrawer({ c, open, onClose }: { c: ReelsCtl; open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<'hazir' | 'tasarim' | 'kendi'>('hazir')
  const [q, setQ] = useState('')
  const [group, setGroup] = useState('tum')
  const [kind, setKind] = useState<GalleryFilter>('tumu')
  const [max, setMax] = useState(PAGE)
  const [sel, setSel] = useState<ReelTemplateId | null>(null)
  const suggested = c.suggested === 'kart' ? null : c.suggested
  useEffect(() => {
    if (!open) return
    setSel(c.effectiveTpl ?? suggested)
    setMax(PAGE)
    try {
      const v = localStorage.getItem(GROUP_KEY)
      if (v && GROUPS.some((x) => x.g.id === v)) setGroup(v)
    } catch {
      /* saklama kapalı */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const pickGroup = (v: string) => {
    setGroup(v)
    setMax(PAGE)
    try {
      localStorage.setItem(GROUP_KEY, v)
    } catch {
      /* saklama kapalı */
    }
  }
  const list = useMemo(() => {
    const all = filterGallery(filterTemplateGroups(GROUPS, { group, q }).flatMap((x) => x.items), '', kind, suggested)
    // önerilen ve seçili şablon başta
    const rank = (id: string) => (id === suggested ? 0 : id === c.template ? 1 : 2)
    return [...all].sort((a, b) => rank(a.id) - rank(b.id))
  }, [group, q, kind, suggested, c.template])
  const cur = sel ? reelTemplate(sel) : null
  const curItem = sel ? ITEMS.find((x) => x.id === sel) : null
  const use = (v: 'auto' | 'none' | ReelTemplateId) => {
    c.setCustomTpl(null)
    c.chooseTemplate(v)
    onClose()
  }
  const meta = curItem ? (
    <div className="flex flex-wrap gap-1.5">
      <Pill>{curItem.voice ? 'Seslendirmeli' : 'Seslendirmesiz'}</Pill>
      {curItem.original ? <Pill>Orijinal ses</Pill> : null}
      {curItem.needsVideo ? <Pill tone="warn">Sesli haber videosu ister</Pill> : null}
    </div>
  ) : null
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Şablon seç"
      width={1040}
      footer={
        tab === 'hazir' ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" onClick={() => use('none')}>Şablonsuz düzen</Button>
            <span className="flex flex-wrap gap-2">
              <Button onClick={() => use('auto')}>AI önerisini kullan</Button>
              <Button variant="primary" icon={Check} disabled={!sel} onClick={() => sel && use(sel)}>{cur ? `Kullan: ${cur.label}` : 'Kullan'}</Button>
            </span>
          </div>
        ) : undefined
      }
    >
      <Tabs label="Şablon kaynağı" value={tab} onChange={setTab} className="mb-4" options={[{ id: 'hazir', label: 'Hazır şablonlar', count: ITEMS.length }, { id: 'tasarim', label: 'Kategori tasarımları' }, { id: 'kendi', label: 'Kendi şablonlarım', count: c.customList.length }]} />
      {tab === 'tasarim' ? c.presetPanel('designs', onClose) : null}
      {tab === 'kendi' ? (
        c.customList.length ? (
          <>
            <div className="mb-3 flex justify-end"><Button icon={Plus} onClick={() => (onClose(), c.openBuilder())}>Yeni şablon oluştur</Button></div>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {c.customList.map((t) => (
                <li key={t.id}>
                  <button type="button" aria-pressed={c.customTpl?.id === t.id} onClick={() => (c.setCustomTpl(t), onClose())} className="st-tile flex w-full items-center gap-3 p-3">
                    <span aria-hidden="true" className="h-14 w-8 shrink-0 rounded" style={{ background: `linear-gradient(180deg, ${t.bg.color1}, ${t.bg.color2})` }} />
                    <span className="min-w-0 flex-1"><span className="st-h3 block truncate">{t.name}</span><span className="st-meta">{t.elements.length} öge · {t.audio === 'voice' ? 'seslendirmeli' : 'müzikli'}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <EmptyState icon={LayoutTemplate} title="Henüz kendi şablonunuz yok" text="Başlık, fotoğraf ve logoyu sürükleyerek kendi düzeninizi kurun." action={<Button icon={Plus} onClick={() => (onClose(), c.openBuilder())}>Yeni şablon oluştur</Button>} />
        )
      ) : null}
      {tab === 'hazir' ? (
        <div className="flex gap-5">
          <div className="min-w-0 flex-1">
            <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-[minmax(0,1fr)_200px_190px]">
              <SearchInput value={q} onChange={(v) => (setQ(v), setMax(PAGE))} placeholder="Şablon ara: polaroid, asayiş, konum" className="max-md:col-span-2" />
              <select aria-label="Kategori" value={group} onChange={(e) => pickGroup(e.target.value)} className="st-input">
                <option value="tum">Bütün kategoriler</option>
                {GROUPS.map((x) => <option key={x.g.id} value={x.g.id}>{x.g.label.replace(/ şablonları$/, '')} · {x.items.length}</option>)}
              </select>
              <select aria-label="Ses türü" value={kind} onChange={(e) => (setKind(e.target.value as GalleryFilter), setMax(PAGE))} className="st-input">
                {GALLERY_FILTERS.map((f) => <option key={f.id} value={f.id}>{f.id === 'tumu' ? 'Bütün türler' : f.label}</option>)}
              </select>
            </div>
            <p className="st-meta mb-2" aria-live="polite">{list.length} şablon</p>
            {list.length ? (
              <>
                <div role="radiogroup" aria-label="Hazır şablonlar" className="grid grid-cols-[repeat(auto-fill,minmax(116px,1fr))] gap-3">
                  {list.slice(0, max).map((t) => (
                    <button key={t.id} type="button" role="radio" aria-checked={sel === t.id} onClick={() => setSel(t.id as ReelTemplateId)} onDoubleClick={() => use(t.id as ReelTemplateId)} className="st-tile flex flex-col justify-start">
                      <Thumb src={templatePreviewUrl(t.id as ReelTemplateId)} icon={LayoutTemplate} className="aspect-[9/16] w-full">
                        {t.id === suggested ? <span className="absolute left-1.5 top-1.5 rounded bg-[rgb(var(--color-brand))] px-1.5 py-0.5 text-[12px] font-semibold text-white">Öneri</span> : null}
                        {!t.voice ? <span title="Seslendirme yok" className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white"><VolumeX className="h-3.5 w-3.5" aria-label="Seslendirme yok" /></span> : null}
                      </Thumb>
                      <span className="m-2 line-clamp-2 min-h-8 text-[13px] font-semibold leading-tight">{t.label}</span>
                    </button>
                  ))}
                </div>
                {list.length > max ? <div className="mt-4 text-center"><Button onClick={() => setMax(max + PAGE)}>Daha fazla göster</Button></div> : null}
              </>
            ) : (
              <EmptyState icon={SearchX} title="Eşleşen şablon yok" action={<Button onClick={() => (setQ(''), pickGroup('tum'), setKind('tumu'))}>Süzgeçleri temizle</Button>} />
            )}
          </div>
          <aside aria-label="Seçili şablon" className={cn('sticky top-0 hidden w-[248px] shrink-0 self-start md:block')}>
            {cur && sel ? (
              <div className="space-y-3">
                <div className="st-media aspect-[9/16] w-full rounded-xl">
                  <video key={sel} src={templateClipUrl(sel)} poster={templatePreviewUrl(sel)} muted loop autoPlay playsInline aria-label={`${cur.label} örneği`} className="absolute inset-0 h-full w-full object-cover" />
                </div>
                <h3 className="st-h2">{cur.label}</h3>
                {meta}
                <p className="st-meta line-clamp-5">{cur.description}</p>
              </div>
            ) : (
              <p className="st-meta">Önizlemek için bir şablon seçin.</p>
            )}
          </aside>
        </div>
      ) : null}
    </Drawer>
  )
}
