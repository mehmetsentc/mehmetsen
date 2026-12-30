'use client'

/** LİSTE · TEKNOLOJİ · ETKİNLİK stüdyosu — V2 görünümü. Durum, kayıt ve sunucu çağrıları components/admin/listStudio/ListStudio içindedir. */
import { useState, type ReactNode, type Ref, type RefObject } from 'react'
import { ArrowDown, ArrowUp, CalendarDays, Clapperboard, ClipboardPaste, Copy, Cpu, Download, Film, ImageIcon, Link2, ListOrdered, Loader2, Mic, Newspaper, Play, Plus, RefreshCw, Search, Send, Sparkles, Trash2, Upload, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import { isPublicSiteClosed } from '@/lib/siteMode'
import { FILTERS, FILTER_LABEL, MUSIC_LABEL, MUSIC_PRESETS } from '@/lib/edit/editProject'
import { CARD_TEMPLATES, TEMPLATE_INFO, VIDEO_TEMPLATES, cardCount, isCardTemplate, suggestTemplates, type CardTemplate, type EventTemplate } from '@/lib/listStudio/eventTemplates'
import { AD_TEXT_STYLES, AD_TEXT_STYLE_INFO, AD_VOICES, AD_VOICE_IDS, isLowResMedia } from '@/lib/adStudio/adModel'
import {
  CHANGES, CHANGE_LABEL, CLIP_SOUNDS, CLIP_SOUND_LABEL, DUCK_LABEL, DUCK_MODES, EXTRAS_MAX, LIST_ASPECTS, LIST_LIMITS, LIST_PACK_INFO, LIST_TRANSITIONS, LIST_TRANSITION_LABEL, LIST_TYPE_INFO, LOGO_PLACEMENTS, LOGO_PLACEMENT_LABEL, MUSIC_MODES, MUSIC_MODE_LABEL, SHARE_PLATFORM_NAME, TEXT_POSITIONS, WM_POSITIONS, WM_POS_LABEL,
  captionFor, clipLenMs, defaultAnnounce, defaultIntroAnnounce, eventAnnounce, eventSectionMs, introVoiceCurrent, itemVoiceCurrent, listTotalMs, listWarnings, modeOf, newListItem, packsOf, parsePastedList, platformFit, playOrder, segmentKey, typesOf, voicesMissing,
  type ListItem, type ListPack, type ListProject, type ListType, type SegmentId, type ShareFormat, type SharePlatform, type Studio,
} from '@/lib/listStudio/listModel'
import { Button, Drawer, EmptyState, Field, IconButton, Note, OverflowMenu, Pill, PreviewStage, Progress, Segmented, Skeleton, Thumb, Toggle, btn } from './kit'
import { Choices, ColorPicker, Range, Section, Select, Stage, StudioHome, useAsk } from './parts'

type Patch = (p: Partial<ListProject>) => void
const sec = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} sn`
const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`
const opt = <T extends string>(ids: readonly T[], label: (x: T) => string) => ids.map((id) => ({ id, label: label(id) }))
const PALETTE = ['#e11d48', '#f5c518', '#a3e635', '#22d3ee', '#2563eb', '#8b5cf6', '#ff2d95', '#ff5a1f', '#d4af37', '#ffffff']
const SWATCHES = ['#e11d48', '#f59e0b', '#facc15', '#22c55e', '#38bdf8', '#2563eb', '#a855f7', '#ff48b0', '#ffffff', '#0a0a0a']
const RATIO = { '9:16': 9 / 16, '4:5': 4 / 5, '1:1': 1, '16:9': 16 / 9 } as const
const move = <T,>(a: readonly T[], i: number, d: number): T[] | null => {
  const j = i + d
  if (j < 0 || j >= a.length) return null
  const m = [...a]
  ;[m[i], m[j]] = [m[j]!, m[i]!]
  return m
}
const itemCover = (x: ListItem) => x.coverUrl ?? (x.media?.kind === 'image' ? x.media.url : null)
export const listIcon = (studio: Studio) => (studio === 'etkinlik' ? CalendarDays : studio === 'teknoloji' ? Cpu : ListOrdered)

type Cat = (typeof LIST_TYPE_INFO)[ListType]['category']
const CATEGORY: Record<Cat, string> = { muzik: 'Müzik', kisi: 'Sanatçılar', sinema: 'Film ve dizi', mekan: 'Mekânlar', haber: 'Haber', teknoloji: 'Teknoloji', etkinlik: 'Etkinlik' }

/* ── başlangıç ─────────────────────────────────────────────────────────── */
export function ListHomeV2(p: { studio: Studio; lists: ListProject[] | null; error: string | null; onRetry: () => void; types: readonly ListType[]; type: ListType; setType: (t: ListType) => void; count: number; setCount: (n: number) => void; busy: boolean; onNew: () => void; onOpen: (id: string) => void; onCopy: (id: string) => void; news: ReactNode }) {
  const { studio, type } = p
  const etk = studio === 'etkinlik'
  const tech = studio === 'teknoloji'
  const [from, setFrom] = useState<'tur' | 'haber'>('tur')
  const urun = !etk && modeOf(type) === 'urun'
  const T = etk ? null : LIST_TYPE_INFO[type]
  const groups = (Object.keys(CATEGORY) as Cat[]).map((c) => [c, p.types.filter((t) => LIST_TYPE_INFO[t].category === c)] as const).filter(([, x]) => x.length)
  return (
    <StudioHome
      id={`liste-${studio}`}
      listTitle={etk ? 'Etkinlik videoları' : tech ? 'Projeler' : 'Listeler'}
      icon={listIcon(studio)}
      emptyTitle={etk ? 'Henüz etkinlik videosu yok' : tech ? 'Henüz proje yok' : 'Henüz liste yok'}
      emptyText={etk ? 'Etkinlik Masası’ndan etkinlik seçerek başlayın.' : 'Soldan türü ve sayıyı seçip ilkini oluşturun.'}
      error={p.error}
      onRetry={p.onRetry}
      onOpen={p.onOpen}
      items={p.lists?.map((l) => ({
        id: l.id,
        title: l.title,
        meta: etk ? `${l.items.length} etkinlik · ${l.publisher.name || 'hesap yok'}` : `${LIST_TYPE_INFO[l.listType].label} · ${l.items.length} ${modeOf(l.listType) === 'urun' ? 'bölüm' : 'sıra'}`,
        cover: l.render.coverUrl ?? null,
        ready: l.render.status === 'ready',
        at: l.updatedAt,
        ...(etk ? {} : { menu: [{ label: 'Bu haftaya kopyala', icon: Copy, disabled: p.busy, onSelect: () => p.onCopy(l.id) }] }),
      })) ?? null}
      start={
        etk
          ? {
              title: 'Yeni etkinlik videosu',
              content: (
                <div className="space-y-5 p-4">
                  <ol className="space-y-4">
                    {[['İl ve tarih', 'Bugün, bu hafta ya da yaklaşan etkinlikler'], ['Etkinlikler', 'Videoda yer alacakları işaretleyin'], ['Hesap', 'Hesap adı videoya filigran olarak eklenir']].map(([t, d], i) => (
                      <li key={t} className="flex gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--color-surface))] text-[13px] font-bold">{i + 1}</span>
                        <span><span className="st-h3 block">{t}</span><span className="st-meta block">{d}</span></span>
                      </li>
                    ))}
                  </ol>
                  <a href="/admin/events?video=1" className={cn(btn('primary'), 'w-full')}><CalendarDays aria-hidden="true" /> Etkinlik seç</a>
                  <p className="st-meta">Videoda NaHaber logosu bulunmaz.</p>
                </div>
              ),
            }
          : {
              title: tech ? 'Yeni video' : 'Yeni liste',
              content: (
                <div className="flex min-h-full flex-col">
                  {tech ? (
                    <div className="p-4 pb-0">
                      <Segmented label="Başlangıç" value={from} onChange={setFrom} options={[{ id: 'tur', label: 'Türden başla', icon: Sparkles }, { id: 'haber', label: 'Haberden başla', icon: Newspaper }]} />
                    </div>
                  ) : null}
                  {from === 'haber' ? (
                    <div className="p-4">{p.news}</div>
                  ) : (
                    <>
                      <div className="flex-1 space-y-5 p-4">
                        {groups.map(([cat, list]) => (
                          <div key={cat}>
                            {groups.length > 1 ? <p className="st-label">{CATEGORY[cat]}</p> : null}
                            <Choices label={CATEGORY[cat]} value={type} onChange={p.setType} cols={2} options={list.map((t) => ({ id: t, label: LIST_TYPE_INFO[t].label }))} />
                          </div>
                        ))}
                      </div>
                      <div className="sticky bottom-0 space-y-3 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="st-h3">{urun ? 'Bölüm sayısı' : 'Sıra sayısı'}</span>
                          <span className="flex items-center gap-2">
                            <Segmented label="Hazır sayılar" value={String(p.count)} onChange={(v) => p.setCount(Number(v))} options={['5', '10', '20'].map((n) => ({ id: n, label: n }))} />
                            <input aria-label="Sayı" type="number" min={1} max={LIST_LIMITS.items} value={p.count} onChange={(e) => p.setCount(Math.max(1, Math.min(LIST_LIMITS.items, Math.round(Number(e.target.value) || 1))))} className="st-input w-[72px]" />
                          </span>
                        </div>
                        <Button variant="primary" icon={Plus} busy={p.busy} onClick={p.onNew} className="w-full">{T!.label} oluştur</Button>
                      </div>
                    </>
                  )}
                </div>
              ),
            }
      }
    />
  )
}

export function NewsImportV2(p: { q: string; setQ: (v: string) => void; onlyTech: boolean; setOnlyTech: (v: boolean) => void; shown: Array<{ newsId: string; title: string; category: string; imageUrl: string | null; hasVideo: boolean }>; searched: boolean; loading: boolean; search: () => void; busy: boolean; onPick: (id: string) => void }) {
  return (
    <div className="space-y-3">
      <form onSubmit={(e) => (e.preventDefault(), p.search())} className="flex gap-2">
        <input aria-label="Haber ara" value={p.q} onChange={(e) => p.setQ(e.target.value)} placeholder="Haber başlığı (boş: son haberler)" className="st-input" />
        <Button type="submit" icon={Search} busy={p.loading}>Ara</Button>
      </form>
      <Toggle checked={p.onlyTech} onChange={p.setOnlyTech} label="Yalnız teknoloji ve bilim" />
      {!p.searched ? (
        <p className="st-meta">Haberin başlığı, cümleleri ve görselleri videoya aktarılır; yeni bilgi eklenmez.</p>
      ) : !p.shown.length ? (
        <EmptyState compact icon={Newspaper} title="Eşleşen haber yok" text="Aramayı ya da süzgeci değiştirin." />
      ) : (
        <ul className="space-y-2">
          {p.shown.slice(0, 12).map((h) => (
            <li key={h.newsId}>
              <button type="button" disabled={p.busy} onClick={() => p.onPick(h.newsId)} className="st-tile flex w-full items-center gap-3 p-2 disabled:opacity-50">
                <Thumb src={h.imageUrl} icon={Newspaper} className="h-14 w-20 shrink-0 rounded-md" />
                <span className="min-w-0"><span className="st-h3 line-clamp-2">{h.title}</span><span className="st-meta">{h.category}{h.hasVideo ? ' · video' : ''}</span></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/* ── sol: sıralar ──────────────────────────────────────────────────────── */
export function ItemsPane({ l, sel, onSelect, patch }: { l: ListProject; sel: number; onSelect: (i: number) => void; patch: Patch }) {
  const etk = l.studio === 'etkinlik'
  const urun = modeOf(l.listType) === 'urun'
  const items = (next: ListItem[] | null) => next && patch({ items: next })
  return (
    <ol className="divide-y divide-[rgb(var(--border-subtle))]">
      {l.items.map((x, i) => {
        const on = i === sel
        return (
          <li key={x.id} className={cn('relative flex items-center', on && 'bg-[rgb(var(--st-info-soft))]')}>
            {on ? <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-[rgb(var(--color-brand))]" /> : null}
            <button type="button" aria-pressed={on} onClick={() => onSelect(i)} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left">
              <span className="w-5 shrink-0 text-center text-[15px] font-bold tabular-nums">{i + 1}</span>
              <Thumb src={itemCover(x)} icon={x.media?.kind === 'video' ? Film : ImageIcon} className="h-11 w-16 shrink-0 rounded-md" />
              <span className="min-w-0 flex-1">
                <span className="st-h3 block truncate">{x.title || (etk ? 'Adsız etkinlik' : urun ? 'Adsız bölüm' : 'Adsız sıra')}</span>
                <span className="st-meta block truncate">{x.media ? `${x.media.kind === 'video' ? 'Klip' : 'Görsel'} ${sec(clipLenMs(x.media))}` : 'Medya yok'}{x.subtitle ? ` · ${x.subtitle}` : ''}</span>
              </span>
            </button>
            <OverflowMenu className="mr-2" label={`${i + 1}. sıra: işlemler`} items={[
              { label: 'Yukarı taşı', icon: ArrowUp, disabled: i === 0, onSelect: () => (items(move(l.items, i, -1)), onSelect(i - 1)) },
              { label: 'Aşağı taşı', icon: ArrowDown, disabled: i === l.items.length - 1, onSelect: () => (items(move(l.items, i, 1)), onSelect(i + 1)) },
              { label: etk ? 'Videodan çıkar' : 'Kaldır', icon: Trash2, danger: true, disabled: l.items.length <= 1, onSelect: () => items(l.items.filter((_, j) => j !== i)) },
            ]} />
          </li>
        )
      })}
    </ol>
  )
}
export function ItemsActions({ l, patch, onSelect }: { l: ListProject; patch: Patch; onSelect: (i: number) => void }) {
  const [paste, setPaste] = useState<string | null>(null)
  if (l.studio === 'etkinlik') return <a href="/admin/events?video=1" className={btn('secondary', 'sm')}><Plus aria-hidden="true" /> Yeni seçim</a>
  const T = LIST_TYPE_INFO[l.listType]
  const apply = () => {
    const rows = parsePastedList(paste ?? '', T.category)
    if (!rows.length) return void toast.error('Yapıştırılan metinde satır bulunamadı')
    patch({ items: rows.map((r, i) => ({ ...(l.items[i] ?? newListItem()), title: r.title, subtitle: r.subtitle })) })
    setPaste(null)
    toast.success(`${rows.length} sıra aktarıldı`)
  }
  return (
    <>
      <IconButton icon={ClipboardPaste} label="Listeyi yapıştır" onClick={() => setPaste('')} />
      <IconButton icon={Plus} label={modeOf(l.listType) === 'urun' ? 'Bölüm ekle' : 'Sıra ekle'} disabled={l.items.length >= LIST_LIMITS.items} onClick={() => (patch({ items: [...l.items, newListItem()] }), onSelect(l.items.length))} />
      <Drawer open={paste !== null} onClose={() => setPaste(null)} title="Listeyi yapıştır" footer={<Button variant="primary" disabled={!paste?.trim()} onClick={apply}>Sıralara aktar</Button>}>
        <Field label="Her satıra bir sıra" hint={T.category === 'sinema' ? '«Başlık - alt bilgi» de yazabilirsiniz. Baştaki numaralar silinir.' : 'Spotify, Shazam ya da radyo listesi: «1. Sanatçı - Şarkı».'}>
          <textarea rows={14} value={paste ?? ''} onChange={(e) => setPaste(e.target.value)} placeholder={T.category === 'sinema' ? '1. Film adı\n2. Film adı - Tür' : '1. Sanatçı - Şarkı\n2. Sanatçı - Şarkı'} className="st-input" />
        </Field>
      </Drawer>
    </>
  )
}

/* ── 1 · içerik ────────────────────────────────────────────────────────── */
export function ContentStepV2({ l, patch, sel, logo }: { l: ListProject; patch: Patch; sel: number; logo: ReactNode }) {
  const [tab, setTab] = useState<'sira' | 'video'>(l.introTitle || l.studio === 'etkinlik' ? 'sira' : 'video')
  const [ask, askNode] = useAsk()
  const T = LIST_TYPE_INFO[l.listType]
  const etk = l.studio === 'etkinlik'
  const urun = modeOf(l.listType) === 'urun'
  const tech = l.studio === 'teknoloji'
  const x = l.items[sel]!
  const upd = (p: Partial<ListItem>) => patch({ items: l.items.map((y, j) => (j === sel ? { ...y, ...p } : y)) })
  const ev = (p: Partial<NonNullable<ListItem['event']>>) => x.event && upd({ event: { ...x.event, ...p } })
  const resize = (n: number) => {
    const k = Math.max(1, Math.min(LIST_LIMITS.items, n))
    const go = () => patch({ items: k <= l.items.length ? l.items.slice(0, k) : [...l.items, ...Array.from({ length: k - l.items.length }, () => newListItem())] })
    const lost = l.items.slice(k).filter((y) => y.media || y.title).length
    if (lost) ask({ title: 'Sıralar kaldırılsın mı?', text: `Son ${l.items.length - k} sıra klipleriyle birlikte listeden çıkar.`, action: 'Kaldır', danger: true, onYes: go })
    else go()
  }
  const wm = l.watermark
  const pub = (p: Partial<ListProject['publisher']>) => patch({ publisher: { ...l.publisher, ...p } })
  const num = (v: string) => (v ? Math.round(Number(v)) : null)
  return (
    <div>
      {askNode}
      <div className="p-4">
        <Segmented label="Düzenlenen bölüm" value={tab} onChange={setTab} options={[{ id: 'sira', label: etk ? 'Seçili etkinlik' : urun ? 'Seçili bölüm' : 'Seçili sıra' }, { id: 'video', label: 'Video bilgisi' }]} />
      </div>
      {tab === 'sira' ? (
        <>
          <Section title={`${sel + 1}. ${etk ? 'etkinlik' : urun ? 'bölüm' : 'sıra'}`} action={<Pill tone={x.media ? 'ok' : 'warn'}>{x.media ? 'Medya hazır' : 'Medya yok'}</Pill>}>
            <Field label={etk ? 'Etkinlik adı' : (T.titleLabel ?? (T.category === 'sinema' ? 'Film / dizi adı' : T.category === 'kisi' ? 'DJ adı' : 'Şarkı adı'))}>
              <input value={x.title} onChange={(e) => upd({ title: e.target.value })} className="st-input" />
            </Field>
            {etk ? (
              x.event ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Tarih"><input value={x.event.date} onChange={(e) => ev({ date: e.target.value })} className="st-input" /></Field>
                    <Field label="Saat"><input value={x.event.time} onChange={(e) => ev({ time: e.target.value })} placeholder="21.00" className="st-input" /></Field>
                    <Field label="Mekân"><input value={x.event.venue} onChange={(e) => ev({ venue: e.target.value })} className="st-input" /></Field>
                    <Field label="Bilet"><input value={x.event.price} onChange={(e) => ev({ price: e.target.value })} placeholder="750 TL" className="st-input" /></Field>
                  </div>
                  <p className="st-meta">{[x.event.city, x.event.category, x.event.source].filter(Boolean).join(' · ')}</p>
                  <Button size="sm" icon={Sparkles} onClick={() => upd({ announce: eventAnnounce(x) })}>Anonsu bilgilere göre yaz</Button>
                </>
              ) : null
            ) : (
              <Field label={T.subtitleLabel}><input value={x.subtitle} onChange={(e) => upd({ subtitle: e.target.value })} className="st-input" /></Field>
            )}
          </Section>
          {!etk && !urun ? (
            <Section title="Sıralama bilgisi">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Değişim"><Select label="Değişim" value={x.change} onChange={(v) => upd({ change: v })} options={opt(CHANGES, (c) => CHANGE_LABEL[c])} /></Field>
                {x.change === 'up' || x.change === 'down' ? <Field label="Geçen hafta"><input type="number" min={1} value={x.prevRank ?? ''} onChange={(e) => upd({ prevRank: num(e.target.value) })} className="st-input" /></Field> : null}
                <Field label="Listede kaç hafta"><input type="number" min={1} value={x.weeks ?? ''} onChange={(e) => upd({ weeks: num(e.target.value) })} className="st-input" /></Field>
                <Field label="En iyi sıra"><input type="number" min={1} value={x.peak ?? ''} onChange={(e) => upd({ peak: num(e.target.value) })} className="st-input" /></Field>
              </div>
            </Section>
          ) : null}
          {!etk && (tech || T.specLabels) ? <SpecsV2 item={x} urun={urun} presets={T.specLabels} onChange={upd} /> : null}
        </>
      ) : (
        <>
          <Section title="Giriş kartı">
            {etk ? null : <Field label="Tür"><Select label="Tür" value={l.listType} onChange={(v) => patch({ listType: v })} options={opt(typesOf(l.studio), (t) => LIST_TYPE_INFO[t].label)} /></Field>}
            <Field label={urun ? (l.listType === 'tek-haber' ? 'Haber başlığı' : l.listType === 'ai-tanitim' ? 'Yapay zekâ adı' : 'Ürün adı') : 'Başlık'}>
              <input value={l.introTitle} onChange={(e) => patch({ introTitle: e.target.value })} placeholder={etk ? 'Antalya’da Bu Hafta' : T.title} className="st-input" />
            </Field>
            <Field label="Alt başlık"><input value={l.introSubtitle} onChange={(e) => patch({ introSubtitle: e.target.value })} placeholder={urun ? 'Marka · fiyat · çıkış tarihi' : 'Tarih ya da hafta'} className="st-input" /></Field>
          </Section>
          {etk ? (
            <Section title="Filigran" hint={`Hesap: ${l.publisher.name || '—'}${l.publisher.handle ? ` (@${l.publisher.handle})` : ''}`}>
              <Toggle label="Filigran göster" checked={!!wm} onChange={(on) => patch({ watermark: on ? { text: l.publisher.handle ? `@${l.publisher.handle}` : l.publisher.name, pos: 'sag-ust', opacity: 0.8 } : null })} />
              {wm ? (
                <>
                  <Field label="Metin"><input value={wm.text} onChange={(e) => patch({ watermark: { ...wm, text: e.target.value } })} className="st-input" /></Field>
                  <Field label="Konum"><Select label="Filigran konumu" value={wm.pos} onChange={(pos) => patch({ watermark: { ...wm, pos } })} options={opt(WM_POSITIONS, (q) => WM_POS_LABEL[q])} /></Field>
                  <Range label="Görünürlük" text={`%${Math.round(wm.opacity * 100)}`} min={0.3} max={1} step={0.05} value={wm.opacity} onChange={(opacity) => patch({ watermark: { ...wm, opacity } })} />
                </>
              ) : null}
            </Section>
          ) : (
            <>
              <Section title={urun ? 'Bölüm sayısı' : 'Sıra sayısı'}>
                <div className="flex flex-wrap items-center gap-2">
                  <Segmented label="Hazır sayılar" value={String(l.items.length)} onChange={(v) => resize(Number(v))} options={(urun ? ['3', '5', '7'] : ['5', '10', '20']).map((n) => ({ id: n, label: n }))} />
                  <input aria-label="Sayı" type="number" min={1} max={LIST_LIMITS.items} value={l.items.length} onChange={(e) => resize(Math.round(Number(e.target.value) || 1))} className="st-input w-20" />
                </div>
                {urun ? null : <Toggle label={`Geri sayım (${l.items.length} → 1)`} checked={l.countdown} onChange={(countdown) => patch({ countdown })} />}
              </Section>
              <Section title="Kapanış kartı" hint="Videonun sonunda sayfanın adı görünür. NaHaber logosu kullanılmaz.">
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => pub({ name: 'NaHaber', handle: 'nahaber_com', slogan: isPublicSiteClosed() ? 'Takipte kalın' : 'Haberin tamamı nahaber.com’da' })}>NaHaber imzası</Button>
                  <Button size="sm" onClick={() => patch({ publisher: { ...l.publisher, name: '', handle: '', slogan: '' }, watermark: null })}>İmzasız</Button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Sayfa adı"><input value={l.publisher.name} onChange={(e) => pub({ name: e.target.value })} className="st-input" /></Field>
                  <Field label="Kullanıcı adı"><input value={l.publisher.handle} onChange={(e) => pub({ handle: e.target.value })} className="st-input" /></Field>
                </div>
                <Field label="Kapanış sözü"><input value={l.publisher.slogan} onChange={(e) => pub({ slogan: e.target.value })} placeholder="Takip et, her hafta yeni liste" className="st-input" /></Field>
              </Section>
              {logo}
            </>
          )}
        </>
      )}
    </div>
  )
}
const SPECS = ['Ekran', 'İşlemci', 'Kamera', 'Batarya', 'Bellek', 'Depolama', 'Şarj', 'Ağırlık', 'Yazılım', 'Bağlantı']
function SpecsV2({ item, urun, presets, onChange }: { item: ListItem; urun: boolean; presets?: string[]; onChange: (p: Partial<ListItem>) => void }) {
  const specs = item.specs
  const set = (i: number, p: Partial<{ label: string; value: string }>) => onChange({ specs: specs.map((r, j) => (j === i ? { ...r, ...p } : r)) })
  return (
    <Section title={presets ? 'Bilgi sütunu' : 'Özellikler'} hint={specs.length ? 'Yalnız doğrulanmış kaynaktaki bilgiyi yazın.' : undefined}>
      {!urun && !presets ? <Field label="Fiyat"><input value={item.price} onChange={(e) => onChange({ price: e.target.value })} placeholder="64.999 TL" className="st-input" /></Field> : null}
      {specs.map((r, i) => (
        <div key={i} className="flex items-center gap-2">
          <input aria-label="Etiket" value={r.label} onChange={(e) => set(i, { label: e.target.value })} placeholder="Etiket" className="st-input w-28 shrink-0" />
          <input aria-label="Değer" value={r.value} onChange={(e) => set(i, { value: e.target.value })} placeholder="Değer" className="st-input" />
          <IconButton icon={X} label="Satırı kaldır" onClick={() => onChange({ specs: specs.filter((_, j) => j !== i) })} />
        </div>
      ))}
      {presets && !specs.length ? <Button size="sm" icon={Plus} onClick={() => onChange({ specs: presets.slice(0, 3).map((label) => ({ label, value: '' })) })}>{presets.slice(0, 3).join(' · ')}</Button> : null}
      {specs.length < 6 ? (
        <select aria-label="Satır ekle" value="" onChange={(e) => e.target.value && onChange({ specs: [...specs, { label: e.target.value === '+' ? '' : e.target.value, value: '' }] })} className="st-input">
          <option value="">Satır ekle</option>
          {(presets ?? SPECS).filter((q) => !specs.some((r) => r.label === q)).map((q) => <option key={q} value={q}>{q}</option>)}
          <option value="+">Başka</option>
        </select>
      ) : null}
    </Section>
  )
}
export function PlatformLogoV2({ l, patch, input, pct, add }: { l: ListProject; patch: Patch; input: RefObject<HTMLInputElement | null>; pct: number | null; add: (f: File | undefined) => Promise<unknown> }) {
  return (
    <Section fold title="Platform logosu" hint="Netflix, Spotify, Shazam gibi listeler için; tercihen saydam PNG.">
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => void add(e.target.files?.[0]).finally(() => (e.target.value = ''))} />
      <div className="flex flex-wrap items-center gap-2">
        {l.platformLogoUrl ? <Thumb src={l.platformLogoUrl} icon={ImageIcon} fit="contain" className="h-10 w-24 rounded-lg" /> : null}
        <Button icon={Upload} busy={pct !== null} onClick={() => input.current?.click()}>{pct !== null ? `%${pct}` : l.platformLogoUrl ? 'Değiştir' : 'Logo yükle'}</Button>
        {l.platformLogoUrl ? <IconButton icon={Trash2} label="Logoyu kaldır" onClick={() => patch({ platformLogoUrl: null, logoPlacement: 'yok' })} /> : null}
      </div>
      {l.platformLogoUrl ? <Field label="Yeri"><Select label="Logo yeri" value={l.logoPlacement} onChange={(logoPlacement) => patch({ logoPlacement })} options={opt(LOGO_PLACEMENTS, (q) => LOGO_PLACEMENT_LABEL[q])} /></Field> : null}
    </Section>
  )
}

/* ── 2 · medya ─────────────────────────────────────────────────────────── */
export function MediaFormatV2({ l, patch, children }: { l: ListProject; patch: Patch; children: ReactNode }) {
  const total = listTotalMs(l)
  const warnings = listWarnings(l)
  return (
    <div>
      {children}
      <Section fold open title="Video biçimi">
        <Segmented label="En boy oranı" value={l.aspect} onChange={(aspect) => patch({ aspect })} options={LIST_ASPECTS.map((a) => ({ id: a, label: a }))} />
        <Field label="Medya yerleşimi"><Select label="Medya yerleşimi" value={l.fit} onChange={(fit) => patch({ fit })} options={[{ id: 'blur', label: 'Tamamı görünsün, bulanık zemin' }, { id: 'cover', label: 'Kadrajı doldur, kenarları kırp' }]} /></Field>
      </Section>
      <Section fold title={`Süre: ${total ? mmss(total) : '—'}`}>
        <ul className="space-y-2">
          {platformFit(total, l.aspect).map((f) => (
            <li key={f.platform} className="flex items-center justify-between gap-3 text-[13px]"><span className="font-semibold">{f.platform}</span><Pill tone={f.ok ? 'ok' : 'warn'}>{f.note}</Pill></li>
          ))}
        </ul>
        {warnings.length ? <Note tone="warn"><ul className="space-y-1">{warnings.map((w) => <li key={w}>{w}</li>)}</ul></Note> : null}
      </Section>
    </div>
  )
}
export interface ItemClipV2Props {
  l: ListProject
  x: ListItem
  i: number
  upd: (p: Partial<ListItem>) => void
  clipIn: RefObject<HTMLInputElement | null>
  coverIn: RefObject<HTMLInputElement | null>
  vid: RefObject<HTMLVideoElement | null>
  pct: number | null
  now: number
  upload: (f: File | undefined, role: 'clip' | 'cover') => Promise<unknown>
  setRange: (a: number, b: number) => void
  playRange: () => void
  link: string
  setLink: (v: string) => void
  addLink: () => void
  extras: ReactNode
}
export function ItemClipV2({ l, x, i, upd, clipIn, coverIn, vid, pct, now, upload, setRange, playRange, link, setLink, addLink, extras }: ItemClipV2Props) {
  const etk = l.studio === 'etkinlik'
  const m = x.media
  const len = clipLenMs(m)
  const lenOk = etk || (len >= LIST_LIMITS.softMinMs && len <= LIST_LIMITS.softMaxMs)
  const dur = m?.durationMs ?? 0
  const at = (ms: number) => `${dur ? Math.max(0, Math.min(100, (ms / dur) * 100)) : 0}%`
  return (
    <>
      <input ref={clipIn} type="file" accept="video/*,image/*" hidden onChange={(e) => void upload(e.target.files?.[0], 'clip').finally(() => (e.target.value = ''))} />
      <input ref={coverIn} type="file" accept="image/*" hidden onChange={(e) => void upload(e.target.files?.[0], 'cover').finally(() => (e.target.value = ''))} />
      {m ? (
        <Stage to="stage">
          <div className="flex h-full min-h-0 flex-col gap-3">
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl bg-[rgb(var(--st-navy))]">
              {m.kind === 'video' ? <video ref={vid} src={m.url} controls playsInline className="h-full max-h-full w-full object-contain" /> : <img src={m.url} alt="" className="max-h-full max-w-full object-contain" />}
            </div>
            {m.kind === 'video' ? (
              <div className="st-panel shrink-0 space-y-3 p-3">
                <div className="relative h-8 overflow-hidden rounded-md bg-[rgb(var(--color-surface))]" aria-hidden="true">
                  <span className="absolute inset-y-0 border-x-4 border-[rgb(var(--st-focus))] bg-[rgb(var(--st-info-soft))]" style={{ left: at(m.inMs), width: at(len) }} />
                  <span className="absolute inset-y-0 w-0.5 bg-[rgb(var(--color-text))]" style={{ left: at(now) }} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" icon={Play} onClick={playRange}>Aralığı oynat</Button>
                  <Button size="sm" onClick={() => setRange(now, now + len)}>Başlangıç burası</Button>
                  <Button size="sm" onClick={() => setRange(m.inMs, now)}>Bitiş burası</Button>
                  <span className="st-meta ml-auto tabular-nums">{mmss(now)} / {mmss(dur)}</span>
                </div>
              </div>
            ) : null}
          </div>
        </Stage>
      ) : null}
      <Section title={`${i + 1}. ${x.title || 'Adsız sıra'}`} action={m ? <Pill tone={lenOk ? 'ok' : 'warn'}>{sec(len)}</Pill> : null}>
        {pct !== null ? <Progress value={pct} label="Yükleniyor" /> : null}
        <div className="flex flex-wrap gap-2">
          <Button icon={Upload} disabled={pct !== null} onClick={() => clipIn.current?.click()}>{m ? 'Klibi değiştir' : 'Klip ya da görsel yükle'}</Button>
          <Button icon={ImageIcon} disabled={pct !== null} onClick={() => coverIn.current?.click()}>{x.coverUrl ? 'Kapağı değiştir' : 'Kapak ekle'}</Button>
          {m ? <IconButton icon={Trash2} label="Klibi kaldır" className="h-10" onClick={() => upd({ media: null })} /> : null}
        </div>
        {x.coverUrl ? <Thumb src={x.coverUrl} icon={ImageIcon} className="h-20 w-32 rounded-lg" /> : null}
        {etk ? (
          <Field label="Dosya bağlantısı" hint="YouTube ve Instagram sayfaları indirilemez. Hakkı «Bilinmiyor» olan medya otomatik kullanılmaz.">
            <span className="flex gap-2">
              <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://… .mp4 ya da .jpg" className="st-input" />
              <Button icon={Link2} disabled={pct !== null || !link.trim()} onClick={addLink}>Ekle</Button>
            </span>
          </Field>
        ) : (
          <p className="st-meta">Video en çok 200 MB. Kapak sıra kartının zemininde kullanılır; yoksa klibin ilk karesi görünür.</p>
        )}
        {m && isLowResMedia(m) ? <Note tone="warn">Düşük çözünürlük ({m.width}×{m.height}); video en fazla bu kalitede olur.</Note> : null}
      </Section>
      {m ? (
        <>
          <Section title="Süre" hint={lenOk ? undefined : 'Önerilen 15–30 saniye.'}>
            {m.kind === 'video' ? (
              <>
                <Segmented label="Hazır süre" value={String(Math.round(len / 1000))} onChange={(v) => setRange(m.inMs, m.inMs + Number(v) * 1000)} options={['15', '20', '25', '30'].map((s) => ({ id: s, label: `${s} sn` }))} />
                <Range label="Başlangıç" text={sec(m.inMs)} min={0} max={dur} step={100} value={m.inMs} onChange={(v) => setRange(v, v + len)} />
                <Range label="Uzunluk" text={sec(len)} min={LIST_LIMITS.clipMinMs} max={Math.min(LIST_LIMITS.clipMaxMs, dur - m.inMs)} step={500} value={len} onChange={(v) => setRange(m.inMs, m.inMs + v)} />
              </>
            ) : (
              <Range label="Görsel süresi" text={sec(len)} min={LIST_LIMITS.clipMinMs} max={LIST_LIMITS.clipMaxMs} step={500} value={len} onChange={(v) => setRange(0, v)} />
            )}
          </Section>
          <Section title="Kadraj ve ses">
            <div className="grid grid-cols-2 gap-x-5 gap-y-4">
              <Range label="Yatay" text={String(Math.round(x.posX * 100))} min={-1} max={1} step={0.05} value={x.posX} onChange={(posX) => upd({ posX })} />
              <Range label="Dikey" text={String(Math.round(x.posY * 100))} min={-1} max={1} step={0.05} value={x.posY} onChange={(posY) => upd({ posY })} />
              <Range label="Yakınlaştırma" text={`×${x.scale.toFixed(2)}`} min={1} max={2} step={0.05} value={x.scale} onChange={(scale) => upd({ scale })} />
              <Range label="Klip sesi" text={`%${Math.round(x.volume * 100)}`} min={0} max={1} step={0.05} value={x.volume} onChange={(volume) => upd({ volume })} />
            </div>
          </Section>
          {etk ? <EventAudioV2 l={l} x={x} upd={upd} now={now} /> : null}
          {extras}
        </>
      ) : null}
    </>
  )
}
function EventAudioV2({ l, x, upd, now }: { l: ListProject; x: ListItem; upd: (p: Partial<ListItem>) => void; now: number }) {
  if (!x.media) return null
  const inMs = x.media.inMs
  const total = eventSectionMs(l, x)
  const video = x.media.kind === 'video'
  const voiceMs = x.voice?.durationMs ?? 0
  const narr = Math.min(x.narrStartMs, Math.max(0, total - 1_500))
  const pct = (ms: number) => `${Math.max(0, Math.min(100, (ms / Math.max(1, total)) * 100))}%`
  return (
    <Section title="Anlatım" hint={video ? undefined : 'Görselin süresi anlatıma göre kendiliğinden uzar.'}>
      {video ? <Segmented label="Ses sırası" value={x.ownFirst ? 'once' : 'hemen'} onChange={(v) => upd(v === 'once' ? { ownFirst: true, narrStartMs: Math.max(x.narrStartMs, 4_000) } : { ownFirst: false, narrStartMs: 600 })} options={[{ id: 'once', label: 'Önce videonun sesi' }, { id: 'hemen', label: 'Anlatım hemen' }]} /> : null}
      <Range label="Anlatım başlangıcı" text={sec(narr)} min={0} max={Math.max(0, total - 1_500)} step={100} value={narr} onChange={(v) => upd({ narrStartMs: v, ownFirst: v >= 2_000 })} />
      <div className="space-y-1">
        <div className="relative h-8 overflow-hidden rounded-md bg-[rgb(var(--color-surface))]">
          <span className="absolute inset-y-0 left-0 bg-[rgb(var(--border-strong))]" style={{ width: pct(narr) }} />
          <span className="absolute inset-y-0 rounded bg-[rgb(var(--color-brand))]" style={{ left: pct(narr), width: voiceMs ? pct(voiceMs) : '30%', opacity: voiceMs ? 1 : 0.4 }} />
        </div>
        <p className="st-meta flex justify-between"><span>{voiceMs ? `Anlatım ${sec(voiceMs)}` : 'Ses henüz üretilmedi'}</span><span>{sec(total)}</span></p>
      </div>
      {video ? (
        <>
          <Button size="sm" onClick={() => upd({ narrStartMs: Math.max(0, Math.round(now - inMs)), ownFirst: now - inMs >= 2_000 })}>Anlatımı oynatılan anda başlat</Button>
          <Field label="Anlatım sırasında videonun sesi"><Select label="Videonun sesi" value={x.duck} onChange={(duck) => upd({ duck })} options={opt(DUCK_MODES, (d) => DUCK_LABEL[d])} /></Field>
        </>
      ) : null}
    </Section>
  )
}
export function ExtrasV2({ extras, fileIn, pct, link, setLink, upload, addLink, setLen, onMove, onRemove }: { extras: NonNullable<ListItem['extras']>; fileIn: RefObject<HTMLInputElement | null>; pct: number | null; link: string; setLink: (v: string) => void; upload: (f: File | undefined) => Promise<unknown>; addLink: () => void; setLen: (i: number, s: number) => void; onMove: (i: number, d: number) => void; onRemove: (i: number) => void }) {
  return (
    <Section fold title={`Ek medya (${extras.length}/${EXTRAS_MAX})`} hint="Ana medyadan sonra, aralarında geçişle gösterilir.">
      {extras.map((m, i) => (
        <div key={m.url} className="flex items-center gap-2">
          <Thumb src={m.kind === 'image' ? m.url : null} icon={Film} className="h-10 w-14 shrink-0 rounded-md" />
          <span className="st-text min-w-0 flex-1 truncate">{m.name}</span>
          <input aria-label="Süre (sn)" type="number" min={2} max={30} step={0.5} value={(m.outMs - m.inMs) / 1000} onChange={(e) => setLen(i, Math.max(2, Number(e.target.value) || 2))} className="st-input w-16 shrink-0 px-2" />
          <OverflowMenu label="Ek medya işlemleri" items={[{ label: 'Yukarı taşı', icon: ArrowUp, disabled: !i, onSelect: () => onMove(i, -1) }, { label: 'Aşağı taşı', icon: ArrowDown, disabled: i === extras.length - 1, onSelect: () => onMove(i, 1) }, { label: 'Kaldır', icon: Trash2, danger: true, onSelect: () => onRemove(i) }]} />
        </div>
      ))}
      {extras.length < EXTRAS_MAX ? (
        <>
          <input ref={fileIn} type="file" accept="video/*,image/*" hidden onChange={(e) => void upload(e.target.files?.[0]).finally(() => (e.target.value = ''))} />
          <Button icon={Plus} busy={pct !== null} onClick={() => fileIn.current?.click()}>{pct !== null ? `%${pct}` : 'Görsel ya da video ekle'}</Button>
          <span className="flex gap-2">
            <input aria-label="Dosya bağlantısı" value={link} onChange={(e) => setLink(e.target.value)} placeholder="Doğrudan dosya bağlantısı" className="st-input" />
            <Button disabled={!link.trim() || pct !== null} onClick={addLink}>Ekle</Button>
          </span>
        </>
      ) : null}
    </Section>
  )
}

/* ── 3 · sunum ─────────────────────────────────────────────────────────── */
export function PresentV2(p: { l: ListProject; patch: Patch; busy: string | null; sample: string | null; applyPack: (k: ListPack) => void; writeAll: (onlyEmpty: boolean) => void; generate: () => void; listen: () => void; setAnnounce: (i: number, v: string) => void; music: ReactNode }) {
  const { l, patch, busy } = p
  const [ask, askNode] = useAsk()
  const missing = voicesMissing(l)
  const etk = l.studio === 'etkinlik'
  return (
    <div>
      {askNode}
      <Section title="Sunum paketi" hint="Sesi, yazı stilini, rengi ve geçişleri birlikte ayarlar.">
        <Choices label="Sunum paketi" value={l.pack} onChange={p.applyPack} options={packsOf(l.studio).map((k) => ({ id: k, label: LIST_PACK_INFO[k].label, desc: LIST_PACK_INFO[k].desc, art: <span className="block h-9 w-9 rounded-lg border border-[rgb(var(--color-border))]" style={{ background: LIST_PACK_INFO[k].accent }} /> }))} />
      </Section>
      <Section title="Seslendirme">
        <Toggle label="Sunucu sesi" checked={l.voiceOn} onChange={(voiceOn) => patch({ voiceOn })} />
        {l.voiceOn ? (
          <>
            <Field label="Ses"><Select label="Ses" value={l.voiceId} onChange={(voiceId) => patch({ voiceId })} options={opt(AD_VOICE_IDS, (v) => `${AD_VOICES[v].name} · ${AD_VOICES[v].desc}`)} /></Field>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" icon={Play} busy={busy === 'sample'} disabled={!!busy} onClick={p.listen}>Örnek dinle</Button>
              {p.sample ? <audio src={p.sample} controls autoPlay className="h-9 min-w-0 flex-1" /> : null}
            </div>
            <p className="st-meta">Gemini profesyonel ses ücretlidir; aylık ses bütçesinden düşer.</p>
          </>
        ) : null}
        {etk ? null : <Field label="Klibin kendi sesi"><Select label="Klibin kendi sesi" value={l.clipSound} onChange={(clipSound) => patch({ clipSound })} options={opt(CLIP_SOUNDS, (c) => CLIP_SOUND_LABEL[c])} /></Field>}
      </Section>
      {etk ? (
        <Section title="Müzik">
          <Select label="Müzik" value={l.music} onChange={(music) => patch({ music })} options={opt(MUSIC_MODES, (m) => MUSIC_MODE_LABEL[m])} />
          {p.music}
        </Section>
      ) : null}
      <Section title="Anonslar" action={<OverflowMenu label="Anons işlemleri" items={[{ label: 'Boş anonsları yaz', icon: Sparkles, onSelect: () => p.writeAll(true) }, { label: 'Hepsini yeniden yaz', icon: RefreshCw, onSelect: () => ask({ title: 'Anonslar yeniden yazılsın mı?', text: 'Yazdığınız anonsların yerine şablon metinler gelir.', action: 'Yeniden yaz', onYes: () => p.writeAll(false) }) }]} />}>
        <Button icon={Mic} busy={busy === 'voice'} disabled={!l.voiceOn || !missing || !!busy} onClick={p.generate} className="w-full">{missing ? `Seslendir (${missing} satır)` : 'Seslendirmeler hazır'}</Button>
        <Field label={<AnnounceLabel text="Giriş" show={!!l.introAnnounce.trim()} ok={introVoiceCurrent(l)} />}>
          <textarea rows={2} value={l.introAnnounce} onChange={(e) => patch({ introAnnounce: e.target.value })} placeholder={defaultIntroAnnounce(l)} className="st-input" />
        </Field>
        {playOrder(l).map(({ item, rank, index }) => (
          <Field key={item.id} label={<AnnounceLabel text={`${rank}. ${item.title || 'Adsız'}`} show={!!item.announce.trim()} ok={itemVoiceCurrent(l, item)} />}>
            <textarea rows={2} value={item.announce} onChange={(e) => p.setAnnounce(index, e.target.value)} placeholder={defaultAnnounce(l, item, rank)} className="st-input" />
          </Field>
        ))}
      </Section>
    </div>
  )
}
function AnnounceLabel({ text, show, ok }: { text: string; show: boolean; ok: boolean }) {
  return (
    <span className="flex items-center justify-between gap-2">
      <span className="truncate">{text}</span>
      {show ? <Pill tone={ok ? 'ok' : 'warn'} className="h-5 px-1.5">{ok ? 'Ses hazır' : 'Ses gerekiyor'}</Pill> : null}
    </span>
  )
}
export function MusicPickerV2(p: { l: ListProject; patch: Patch; fileIn: RefObject<HTMLInputElement | null>; pct: number | null; startSec: number; setStartSec: (n: number) => void; link: string; setLink: (v: string) => void; upload: (f: File | undefined) => Promise<unknown>; addLink: () => void }) {
  const { l, patch } = p
  const tr = l.musicTrack
  return (
    <div className="space-y-4">
      {tr ? (
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1"><span className="st-h3 block truncate">{tr.name}</span><span className="st-meta">{mmss(tr.durationMs)} · {Math.round(tr.startMs / 1000)}. saniyeden</span></span>
          <audio src={tr.url} controls className="h-9 w-40" />
          <IconButton icon={Trash2} label="Kaldır, hazır müziğe dön" onClick={() => patch({ musicTrack: null })} />
        </div>
      ) : (
        <Field label="Hazır müzik"><Select label="Hazır müzik" value={l.musicPreset} onChange={(musicPreset) => patch({ musicPreset })} options={[{ id: 'auto' as typeof l.musicPreset, label: 'Pakete göre' }, ...MUSIC_PRESETS.map((m) => ({ id: m as typeof l.musicPreset, label: MUSIC_LABEL[m] }))]} /></Field>
      )}
      <Range label="Müzik sesi" text={`%${Math.round(l.musicVolume * 100)}`} min={0.05} max={1} step={0.05} value={l.musicVolume} onChange={(musicVolume) => patch({ musicVolume })} />
      <input ref={p.fileIn} type="file" accept="audio/*,.mp3,.m4a,.wav" hidden onChange={(e) => void p.upload(e.target.files?.[0]).finally(() => (e.target.value = ''))} />
      <div className="flex items-end gap-2">
        <Button icon={Upload} busy={p.pct !== null} onClick={() => p.fileIn.current?.click()}>{p.pct !== null ? `%${p.pct}` : 'Kendi müziğini yükle'}</Button>
        <Field label="Başlangıç (sn)" className="w-28"><input type="number" min={0} max={1800} value={p.startSec} onChange={(e) => p.setStartSec(Math.max(0, Number(e.target.value) || 0))} className="st-input" /></Field>
      </div>
      <span className="flex gap-2">
        <input aria-label="Müzik bağlantısı" value={p.link} onChange={(e) => p.setLink(e.target.value)} placeholder="https://… .mp3" className="st-input" />
        <Button disabled={!p.link.trim() || p.pct !== null} onClick={p.addLink}>Ekle</Button>
      </span>
      <p className="st-meta">En çok 5 dakika. Müziğin yayın hakkı sizin sorumluluğunuzdadır.</p>
    </div>
  )
}

/* ── 4 · görünüm ───────────────────────────────────────────────────────── */
export function StyleV2({ l, patch, sel }: { l: ListProject; patch: Patch; sel: number }) {
  const x = l.items[sel]!
  return (
    <div>
      <Section title="Alt bant" hint="Klip başladıktan sonra yaklaşık 7 saniye görünür.">
        <Toggle label="Alt bant göster" checked={l.textOn} onChange={(textOn) => patch({ textOn })} />
        {l.textOn ? (
          <>
            <Choices label="Yazı stili" value={l.textStyle} onChange={(textStyle) => patch({ textStyle })} options={AD_TEXT_STYLES.map((s) => ({ id: s, label: AD_TEXT_STYLE_INFO[s].label, desc: AD_TEXT_STYLE_INFO[s].desc }))} cols={2} />
            <div className="flex items-center justify-between gap-3"><span className="st-h3">Yeri</span><Segmented label="Yeri" value={l.textPos} onChange={(textPos) => patch({ textPos })} options={TEXT_POSITIONS.map((q) => ({ id: q, label: q === 'alt' ? 'Alt' : q === 'orta' ? 'Orta' : 'Üst' }))} /></div>
            <Range label="Boyut" text={String(l.textSize)} min={36} max={110} step={1} value={l.textSize} onChange={(textSize) => patch({ textSize })} />
          </>
        ) : null}
      </Section>
      <Section title="Renk">
        <ColorPicker label="Vurgu rengi" value={l.accent} onChange={(accent) => patch({ accent })} palette={PALETTE} />
        <ColorPicker label={`${sel + 1}. sıraya özel renk`} value={x.accent ?? l.accent} onChange={(accent) => patch({ items: l.items.map((y, j) => (j === sel ? { ...y, accent } : y)) })} palette={[]} />
        {x.accent ? <Button size="sm" onClick={() => patch({ items: l.items.map((y, j) => (j === sel ? { ...y, accent: null } : y)) })}>Genel renge dön</Button> : null}
      </Section>
    </div>
  )
}
export function EventTemplateV2({ l, patch }: { l: ListProject; patch: Patch }) {
  const [tab, setTab] = useState<'kart' | 'video'>(isCardTemplate(l.template) ? 'kart' : 'video')
  const list: readonly EventTemplate[] = tab === 'kart' ? CARD_TEMPLATES : VIDEO_TEMPLATES
  const sug = suggestTemplates(l.items.length, tab)
  const T = TEMPLATE_INFO[l.template]
  return (
    <div>
      <Section title="Şablon" hint={isCardTemplate(l.template) ? `Bu şablonla ${cardCount(l.template as CardTemplate, l.items.length)} kare üretilir${T.max && l.items.length > T.max ? `; ilk ${T.max} etkinlik kullanılır` : ''}.` : undefined}>
        <Segmented label="Şablon türü" value={tab} onChange={setTab} options={[{ id: 'video', label: 'Video', icon: Film, count: VIDEO_TEMPLATES.length }, { id: 'kart', label: 'Kart', icon: ImageIcon, count: CARD_TEMPLATES.length }]} />
        <Choices
          label="Şablon"
          value={l.template}
          onChange={(t) => patch({ template: t, accent: TEMPLATE_INFO[t].accent, bgColor: TEMPLATE_INFO[t].bg, textColor: TEMPLATE_INFO[t].text })}
          options={list.map((t) => {
            const I = TEMPLATE_INFO[t]
            return {
              id: t, label: I.label, desc: `${I.desc} ${I.fits}`, badge: sug.includes(t) ? 'Önerilen' : undefined,
              art: <span aria-hidden="true" className="flex h-16 w-11 flex-col justify-end overflow-hidden rounded-md border border-[rgb(var(--color-border))]" style={{ background: I.bg }}><span className="mx-1 mb-1 h-1.5 rounded-full" style={{ background: I.accent }} /><span className="mx-1 mb-1.5 h-1 rounded-full opacity-70" style={{ background: I.text }} /></span>,
            }
          })}
        />
      </Section>
      <Section title="Renkler" action={<Button size="sm" variant="ghost" onClick={() => patch({ accent: T.accent, bgColor: T.bg, textColor: T.text })}>Varsayılana dön</Button>}>
        <ColorPicker label="Vurgu" value={l.accent} onChange={(accent) => patch({ accent })} palette={SWATCHES} />
        <ColorPicker label="Zemin" value={l.bgColor} onChange={(bgColor) => patch({ bgColor })} palette={SWATCHES} />
        <ColorPicker label="Yazı" value={l.textColor} onChange={(textColor) => patch({ textColor })} palette={SWATCHES} />
      </Section>
    </div>
  )
}
export function FxV2({ l, patch }: { l: ListProject; patch: Patch }) {
  return (
    <div>
      <Section title="Geçiş ve renk tonu">
        <Field label="Geçiş" hint={l.studio === 'etkinlik' ? '150 saniyeyi aşmayan videoda iki görüntü gerçekten üst üste biner.' : '«Karışık» pakete uygun geçişleri sırayla kullanır.'}><Select label="Geçiş" value={l.transition} onChange={(transition) => patch({ transition })} options={opt(LIST_TRANSITIONS, (t) => LIST_TRANSITION_LABEL[t])} /></Field>
        <Field label="Renk tonu"><Select label="Renk tonu" value={l.filter} onChange={(filter) => patch({ filter })} options={opt(FILTERS, (f) => FILTER_LABEL[f])} /></Field>
      </Section>
      <Section title="Efektler">
        <Toggle label="Sıra kartında yavaş yakınlaşma" checked={l.zoomOn} onChange={(zoomOn) => patch({ zoomOn })} />
        <Toggle label="Sinema bantları" checked={l.bars} onChange={(bars) => patch({ bars })} />
        <Toggle label="Geçiş ses efektleri" checked={l.sfxOn} onChange={(sfxOn) => patch({ sfxOn })} />
      </Section>
    </div>
  )
}

/* ── 6 · çıktı ─────────────────────────────────────────────────────────── */
export function VideoOutputV2(p: { l: ListProject; problem: string | null; warnings: string[]; whole: boolean; segs: SegmentId[]; ready: number; label: (s: string) => string; busy: boolean; progress: string | null; produce: () => void; share: ReactNode }) {
  const { l, whole } = p
  const out = l.render.status === 'ready' ? l.render : null
  return (
    <div>
      <Stage to="foot"><Button variant="primary" icon={Clapperboard} disabled={!!p.problem} busy={p.busy} onClick={p.produce}>{p.busy ? 'Üretiliyor' : out?.key ? 'Yeniden üret' : 'Videoyu üret'}</Button></Stage>
      {out?.outputUrl ? <Stage to="stage"><video src={out.outputUrl} controls playsInline poster={out.coverUrl ?? undefined} className="h-full w-full rounded-xl bg-[rgb(var(--st-navy))] object-contain" /></Stage> : null}
      <Section title="Üretim" action={<Pill tone={p.problem ? 'warn' : 'ok'}>{p.problem ? 'Eksik var' : `${mmss(listTotalMs(l))} · hazır`}</Pill>}>
        {p.problem ? <Note tone="warn">{p.problem}</Note> : null}
        {p.warnings.length ? <Note><ul className="space-y-1">{p.warnings.map((w) => <li key={w}>{w}</li>)}</ul></Note> : null}
        {p.busy && p.progress ? <p role="status" className="st-text flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{p.progress}</p> : null}
        {l.render.status === 'failed' && l.render.error ? <Note tone="err">Son deneme: {l.render.error}</Note> : null}
        {whole ? null : (
          <div>
            <p className="st-label">Parçalar {p.ready}/{p.segs.length}</p>
            <div className="flex flex-wrap gap-1.5">{p.segs.map((s) => <Pill key={s} tone={l.segments[s]?.key === segmentKey(l, s) ? 'ok' : 'neutral'}>{p.label(s)}</Pill>)}</div>
            <p className="st-meta mt-2">{l.studio === 'etkinlik' ? '150 saniyeyi aştığı için parça parça üretilir; etkinlikler arası geçiş kesme olur.' : 'Değişmeyen parçalar yeniden üretilmez.'}</p>
          </div>
        )}
      </Section>
      {out?.outputUrl ? (
        <Section title="Dosyalar">
          <div className="flex flex-wrap gap-2">
            <a href={out.outputUrl} download target="_blank" rel="noreferrer" className={btn()}><Download aria-hidden="true" /> MP4{out.seconds ? ` · ${mmss(out.seconds * 1000)}` : ''}</a>
            {out.coverUrl ? <a href={out.coverUrl} download target="_blank" rel="noreferrer" className={btn()}><ImageIcon aria-hidden="true" /> Kapak</a> : null}
            <Button icon={Copy} onClick={() => void navigator.clipboard.writeText(out.outputUrl!).then(() => toast.success('Bağlantı kopyalandı'))}>Bağlantı</Button>
          </div>
        </Section>
      ) : null}
      {p.share}
    </div>
  )
}
export function CardsOutputV2(p: { l: ListProject; patch: Patch; busy: boolean; current: boolean; n: number; produce: () => void; share: ReactNode }) {
  const { l } = p
  return (
    <div>
      <Stage to="foot"><Button variant="primary" icon={ImageIcon} busy={p.busy} onClick={p.produce}>{p.current ? 'Yeniden üret' : 'Kartları üret'}</Button></Stage>
      {l.cards.urls.length ? (
        <Stage to="stage">
          <div className="st-scroll grid h-full auto-rows-max grid-cols-2 gap-3 overflow-y-auto xl:grid-cols-3">
            {l.cards.urls.map((u, i) => <a key={u} href={u} target="_blank" rel="noreferrer" className="st-tile block" style={{ aspectRatio: RATIO[l.aspect] }}><img src={u} alt={`Kart ${i + 1}`} className="h-full w-full object-cover" /></a>)}
          </div>
        </Stage>
      ) : null}
      <Section title="Kartlar" action={<Pill>{p.n} kare</Pill>} hint={TEMPLATE_INFO[l.template].label}>
        <Segmented label="Biçim" value={l.aspect} onChange={(aspect) => p.patch({ aspect })} options={[{ id: '4:5', label: '4:5 gönderi' }, { id: '1:1', label: '1:1 kare' }, { id: '9:16', label: '9:16 hikâye' }]} />
        {l.cards.status === 'error' && l.cards.error ? <Note tone="err">Son deneme: {l.cards.error}</Note> : null}
        {l.cards.urls.length && !p.current ? <Note tone="warn">Proje değişti; kartları yeniden üretin.</Note> : null}
      </Section>
      {p.share}
    </div>
  )
}
export interface ShareV2Props {
  l: ListProject
  patch: Patch
  media: 'video' | 'cards'
  format: ShareFormat
  setFormat: (f: ShareFormat) => void
  accounts: Array<{ accountId: string; platform: SharePlatform; displayName: string; username: string | null; selectable: boolean; reason: string | null }> | null
  picked: Set<string>
  toggle: (id: string) => void
  ready: boolean
  busy: boolean
  out: Record<string, { state: 'running' | 'ok' | 'fail' | 'uncertain'; text: string }>
  share: () => void
}
export function ShareV2(p: ShareV2Props) {
  const { l, patch, media, accounts } = p
  const [ask, askNode] = useAsk()
  const chosen = (accounts ?? []).filter((a) => a.selectable && p.picked.has(a.accountId))
  const cap = captionFor(l)
  return (
    <Section fold title="Hesaplarda paylaş" hint="Aynı video aynı hesaba ikinci kez gönderilmez.">
      {askNode}
      {!p.ready ? <Note>{media === 'cards' ? 'Önce kartları güncel hâliyle üretin.' : 'Önce videoyu güncel hâliyle üretin.'}</Note> : null}
      {media === 'video' ? <Segmented label="Paylaşım biçimi" value={p.format} onChange={p.setFormat} options={[{ id: 'reel', label: 'Reels / video' }, { id: 'video_story', label: 'Hikâye (en çok 60 sn)' }]} /> : <p className="st-meta">Instagram: {l.cards.urls.length > 1 ? `${l.cards.urls.length} karelik kaydırmalı gönderi` : 'tek görsel'}. Facebook: yalnız tek kart.</p>}
      <Field label="Paylaşım metni" hint={<span className="flex items-center justify-between gap-2"><span>{cap.length}/2200</span>{l.caption ? <button type="button" className="st-link text-[13px]" onClick={() => patch({ caption: '' })}>Otomatik metne dön</button> : null}</span>}>
        <textarea rows={6} value={cap} onChange={(e) => patch({ caption: e.target.value })} className="st-input" />
      </Field>
      {!accounts ? (
        <Skeleton className="h-24" />
      ) : !accounts.length ? (
        <EmptyState compact icon={Send} title="Bağlı hesap yok" text="Bu biçim için etkin hesap bulunamadı. Hesap Merkezi’nden ekleyebilirsiniz." />
      ) : (
        <ul className="divide-y divide-[rgb(var(--border-subtle))]">
          {accounts.map((a) => {
            const o = p.out[a.accountId]
            return (
              <li key={a.accountId}>
                <label className={cn('flex items-start gap-3 py-2.5', !a.selectable && 'opacity-60')}>
                  <input type="checkbox" disabled={!a.selectable || p.busy} checked={p.picked.has(a.accountId)} onChange={() => p.toggle(a.accountId)} className="st-check mt-0.5" />
                  <span className="min-w-0 flex-1">
                    <span className="st-h3 block truncate">{a.displayName}</span>
                    <span className="st-meta block">{SHARE_PLATFORM_NAME[a.platform]}{a.username ? ` · @${a.username}` : ''}</span>
                    {!a.selectable && a.reason ? <span className="st-meta block">{a.reason}</span> : null}
                    {o ? <span role="status" className={cn('mt-1 block text-[13px] font-semibold', o.state === 'ok' ? 'text-[rgb(var(--st-ok))]' : o.state === 'fail' ? 'text-[rgb(var(--st-err))]' : o.state === 'uncertain' ? 'text-[rgb(var(--st-warn))]' : '')}>{o.text}</span> : null}
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
      )}
      <Button icon={Send} busy={p.busy} disabled={!p.ready || !chosen.length} className="w-full" onClick={() => ask({ title: 'Herkese açık paylaşılsın mı?', text: <><p className="mb-2">Şu hesaplarda yayımlanacak:</p><ul className="list-disc space-y-1 pl-5">{chosen.map((a) => <li key={a.accountId}>{SHARE_PLATFORM_NAME[a.platform]} · {a.displayName}</li>)}</ul></>, action: 'Paylaş', onYes: p.share })}>
        {chosen.length ? `${chosen.length} hesapta paylaş` : 'Hesap seçin'}
      </Button>
    </Section>
  )
}

/* ── orta: önizleme ────────────────────────────────────────────────────── */
export function ListPreviewV2({ l, item, rank, onStep }: { l: ListProject; item: ListItem; rank: number; onStep: (d: number) => void }) {
  const accent = item.accent ?? l.accent
  const P = LIST_PACK_INFO[l.pack]
  const neon = P.rankLook === 'neon'
  const serif = P.rankLook === 'cinema' || P.rankLook === 'soft'
  const bg = itemCover(item)
  const u = (n: number) => `${n}cqmin`
  return (
    <PreviewStage
      ratio={RATIO[l.aspect]}
      frameClassName="[container-type:size] shadow-lg"
      footer={
        <div className="st-panel flex w-full shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2">
          <span className="flex items-center gap-1">
            <IconButton icon={ArrowUp} label="Önceki sıra" disabled={rank <= 1} onClick={() => onStep(-1)} />
            <span className="w-14 text-center text-[13px] font-semibold tabular-nums">{rank} / {l.items.length}</span>
            <IconButton icon={ArrowDown} label="Sonraki sıra" disabled={rank >= l.items.length} onClick={() => onStep(1)} />
          </span>
          <span className="st-meta">Yaklaşık · {l.aspect} · {mmss(listTotalMs(l))}</span>
        </div>
      }
    >
      {bg ? <img src={bg} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover blur-md" /> : item.media?.kind === 'video' ? <video src={`${item.media.url}#t=${item.media.inMs / 1000}`} muted playsInline className="absolute inset-0 h-full w-full scale-110 object-cover blur-md" /> : null}
      <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/35 to-black/80" />
      {l.bars || P.rankLook === 'cinema' ? <><div className="absolute inset-x-0 top-0 h-[8%] bg-black" /><div className="absolute inset-x-0 bottom-0 h-[8%] bg-black" /></> : null}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center text-white" style={{ padding: `0 ${u(6)}` }}>
        <div className="font-bold tracking-widest opacity-80" style={{ fontSize: u(3.4) }}>{modeOf(l.listType) === 'urun' ? `${String(rank).padStart(2, '0')} / ${String(l.items.length).padStart(2, '0')}` : rank === 1 ? 'ZİRVE' : `TOP ${l.items.length}`}</div>
        {modeOf(l.listType) === 'liste' ? <div className="font-black leading-none" style={{ fontSize: u(36), color: P.rankLook === 'cinema' ? accent : '#fff', textShadow: neon ? `0 0 ${u(6)} ${accent}, 0 0 ${u(12)} ${accent}` : P.rankLook === 'bold' ? `${u(2)} ${u(2)} 0 ${accent}` : '0 4px 16px rgba(0,0,0,.6)' }}>{rank}</div> : null}
        {item.price ? <div className="font-black" style={{ color: accent, fontSize: u(5), marginTop: u(1) }}>{item.price}</div> : null}
        <div className={cn('leading-tight', serif ? 'font-serif italic' : 'font-black uppercase')} style={{ fontSize: u(6.6), marginTop: u(2.5) }}>{item.title || (l.studio === 'etkinlik' ? 'Etkinlik adı' : 'Başlık')}</div>
        {item.subtitle ? <div className="font-semibold" style={{ fontSize: u(4.3), marginTop: u(1.2), color: neon ? accent : 'rgba(255,255,255,.88)' }}>{item.subtitle}</div> : null}
        {item.event ? <div className="font-semibold" style={{ fontSize: u(3.9), marginTop: u(1.2) }}>{[item.event.date, item.event.time, item.event.venue].filter(Boolean).join(' · ')}</div> : null}
        <div className="rounded" style={{ background: accent, height: u(1.3), width: u(18), marginTop: u(2.5) }} />
        {item.change !== 'none' ? <div className="rounded-full bg-white/15 font-bold" style={{ fontSize: u(3.6), marginTop: u(2.5), padding: `${u(0.6)} ${u(3)}` }}>{item.change === 'new' ? 'YENİ' : item.change === 'up' ? '▲ YÜKSELDİ' : item.change === 'down' ? '▼ DÜŞTÜ' : '= AYNI'}</div> : null}
      </div>
      {l.platformLogoUrl && l.logoPlacement === 'kose' ? <img src={l.platformLogoUrl} alt="" className="absolute right-[4%] top-[9%] h-[7%] object-contain" /> : null}
      {l.watermark ? <span className={cn('absolute font-semibold', l.watermark.pos.includes('ust') ? 'top-[4%]' : 'bottom-[4%]', l.watermark.pos.startsWith('sol') ? 'left-[4%]' : 'right-[4%]')} style={{ opacity: l.watermark.opacity, fontSize: u(3.6) }}>{l.watermark.text}</span> : null}
    </PreviewStage>
  )
}
/** Ayar panelinden çizilen oynatıcı için boş alan; içerik yoksa kart önizlemesi görünür. */
export function StageSlot({ show, slot, fallback }: { show: boolean; slot: Ref<HTMLDivElement>; fallback: ReactNode }) {
  return (
    <>
      <div ref={slot} className={cn('min-h-0 flex-1', !show && 'hidden', 'max-lg:h-[60dvh] max-lg:flex-none')} />
      {show ? null : <div className="min-h-0 flex-1 max-lg:h-[60dvh] max-lg:flex-none">{fallback}</div>}
    </>
  )
}
