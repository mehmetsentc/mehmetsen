'use client'

/** ŞABLON KÜTÜPHANESİ (telefon) — önce biçim seçilir; favoriler paylaşım ekranındaki favorilerle aynıdır. */
import { useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { Check, Images, Mic, SquarePen, Sticker } from 'lucide-react'
import { FavoriteButton } from '@/components/admin/mobile/FavoriteButton'
import { useFavorites } from '@/components/admin/mobile/favorites'
import { M_CARD, M_PRIMARY, MInfo, MRow, MSection, mChip } from '@/components/admin/mobile/mobileUi'
import { NEWS_CARD_INFO, NEWS_CARD_TEMPLATES } from '@/lib/newsCards/newsCardModel'
import { cn } from '@/lib/utils'
import { SearchInput } from '../../ui'
import { KIND_LABEL, SOUND_LABEL, TEMPLATES, categoriesOf, fold, type Tpl, type TplKind } from './templateData'

type Format = 'post' | 'reel' | 'story' | 'video_story' | 'parca'
const FORMATS: Array<{ id: Format; label: string }> = [{ id: 'post', label: 'Post' }, { id: 'reel', label: 'Reels' }, { id: 'story', label: 'Hikâye' }, { id: 'video_story', label: 'Video hikâye' }]
const PARTS: TplKind[] = ['yazi', 'efekt', 'cikartma', 'kart']
const STEP = 24
const CARDS = NEWS_CARD_TEMPLATES.map((id) => ({ id: id as string, ...NEWS_CARD_INFO[id] }))

export function PhoneTemplates({ art, onOpen, format, setFormat }: { art: (t: Tpl) => ReactNode; onOpen: (t: Tpl) => void; format: Format; setFormat: (f: Format) => void }) {
  const fav = useFavorites(format === 'parca' ? 'kutuphane' : format)
  const [view, setView] = useState('all')
  const [part, setPart] = useState<TplKind>('yazi')
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(STEP)
  const still = format === 'post' || format === 'story'
  const video = format === 'reel' || format === 'video_story'
  const kind: TplKind = video ? 'video' : part
  const keyOf = (t: Tpl) => (video ? t.id : t.key)
  const [picked, setPicked] = useState<string | null>(null)
  const words = useMemo(() => fold(q).split(/\s+/).filter(Boolean), [q])
  const cards = useMemo(() => {
    const all = format === 'story' ? [{ id: 'tema', label: 'NaHaber hikâyesi', desc: 'Görsel, başlık ve özet', accent: '#B91D39', set: false }, ...CARDS.filter((c) => !c.set)] : CARDS
    const ids = view === 'fav' ? fav.favorites : view === 'recent' ? fav.recent : null
    return (ids ? ids.flatMap((id) => all.find((c) => c.id === id) ?? []) : all).filter((c) => words.every((w) => fold(`${c.label} ${c.desc}`).includes(w)))
  }, [format, view, fav.favorites, fav.recent, words])
  const list = useMemo(() => {
    if (still) return []
    const ids = view === 'fav' ? fav.favorites : view === 'recent' ? fav.recent : null
    const pool = video ? TEMPLATES.video : PARTS.flatMap((k) => TEMPLATES[k])
    const base = ids ? ids.flatMap((id) => pool.find((t) => (video ? t.id : t.key) === id) ?? []) : TEMPLATES[kind].filter((t) => view === 'all' || t.cat === view)
    return base.filter((t) => words.every((w) => t.find.includes(w)))
  }, [still, video, kind, view, fav.favorites, fav.recent, words])
  const pick = (f: Format) => (setFormat(f), setView('all'), setQ(''), setLimit(STEP), setPicked(null))
  const cats = still ? [] : categoriesOf(kind)
  const empty = still ? !cards.length : !list.length

  return (
    <div className="space-y-4 lg:hidden">
      <div role="radiogroup" aria-label="Biçim" className="grid grid-cols-4 gap-2">
        {FORMATS.map((f) => <button key={f.id} type="button" role="radio" aria-checked={format === f.id} onClick={() => pick(f.id)} className={cn(mChip(format === f.id), '!px-1 leading-tight')}>{f.label}</button>)}
      </div>
      <SearchInput value={q} onChange={(v) => (setQ(v), setLimit(STEP))} placeholder="Şablon ara" label="Şablon ara" />
      <div role="group" aria-label="Liste" className="-mx-4 flex gap-2 overflow-x-auto px-4">
        {([['all', 'Tümü'], ['fav', 'Favoriler'], ['recent', 'Son kullanılan']] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => (setView(id), setLimit(STEP))} className={mChip(view === id)}>{label}</button>)}
      </div>
      {format === 'parca' ? (
        <select aria-label="Parça türü" value={part} onChange={(e) => (setPart(e.target.value as TplKind), setView('all'), setLimit(STEP))} className="st-input w-full">
          {PARTS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
      ) : null}
      {cats.length ? (
        <select aria-label="Kategori" value={['all', 'fav', 'recent'].includes(view) ? '' : view} onChange={(e) => (setView(e.target.value || 'all'), setLimit(STEP))} className="st-input w-full">
          <option value="">Bütün kategoriler</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.label} ({c.n})</option>)}
        </select>
      ) : null}

      {empty ? (
        <p className="py-8 text-center text-[14px] text-[rgb(var(--color-muted))]">{q ? 'Eşleşen şablon yok.' : view === 'fav' ? 'Henüz favorin yok. Şablonun yıldızına dokun; paylaşırken de Favoriler’de çıkar.' : 'Bu cihazda henüz şablon kullanılmadı.'}</p>
      ) : still ? (
        <>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {cards.map((c) => {
              const on = picked === c.id
              return (
                <li key={c.id} className={cn(M_CARD, 'relative min-w-0 overflow-hidden', on && 'border-[rgb(var(--color-brand))] ring-1 ring-[rgb(var(--color-brand))]')}>
                  <button type="button" aria-pressed={on} onClick={() => (setPicked(on ? null : c.id), on || fav.markUsed(c.id))} className="block w-full text-left">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/reels/kart-ornek/${c.id}-${format === 'post' ? '4x5' : '9x16'}.webp`} alt="" loading="lazy" decoding="async" className={cn('w-full bg-[rgb(var(--color-surface))] object-cover', format === 'post' ? 'aspect-[4/5]' : 'aspect-[9/16]')} />
                    <span className="block p-3"><span className="block truncate text-[15px] font-semibold">{c.label}</span><span className="line-clamp-2 text-[13px] text-[rgb(var(--color-muted))]">{c.desc}</span></span>
                  </button>
                  {on ? <span className="absolute left-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-[rgb(var(--color-brand))] text-white"><Check className="h-4 w-4" aria-hidden="true" /></span> : null}
                  <FavoriteButton on={fav.favorites.includes(c.id)} name={c.label} onToggle={() => fav.toggle(c.id)} className="absolute right-0 top-0" />
                </li>
              )
            })}
          </ul>
          <MInfo title={format === 'post' ? '4:5 ve 1:1 görsel' : '9:16 fotoğraf hikâye'}>Kareler örnek haberle çizildi. Seçtiğin şablon, paylaşırken listenin başında durur; orada kendi haberinle çizilir.</MInfo>
          <Link href="/admin/news?filter=published" className={cn(M_PRIMARY, 'w-full')}>{picked ? 'Bu şablonla haber seç' : 'Haber seç'}</Link>
        </>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {list.slice(0, limit).map((t) => (
              <li key={t.key} className={cn(M_CARD, 'relative min-w-0 overflow-hidden')}>
                <button type="button" onClick={() => (fav.markUsed(keyOf(t)), onOpen(t))} className="block w-full text-left">
                  <span className={cn('st-media block w-full', t.poster ? 'aspect-[4/5] [&_img]:object-bottom [&_video]:object-bottom' : 'aspect-[7/5]')}>{art(t)}</span>
                  <span className="block p-3"><span className="block truncate text-[15px] font-semibold">{t.label}</span><span className="block truncate text-[13px] text-[rgb(var(--color-muted))]">{video ? (format === 'reel' ? 'Reels · ' : 'Video hikâye · ') : ''}{t.sound ? `9:16 · ${SOUND_LABEL[t.sound]}` : t.catLabel}</span></span>
                </button>
                <FavoriteButton on={fav.favorites.includes(keyOf(t))} name={t.label} onToggle={() => fav.toggle(keyOf(t))} className="absolute right-0 top-0" />
              </li>
            ))}
          </ul>
          {limit < list.length ? <button type="button" onClick={() => setLimit((n) => n + STEP)} className={cn(mChip(false), 'w-full')}>Daha fazla göster ({list.length - limit})</button> : null}
        </>
      )}
      <MSection title="Şablon yönetimi">
        {format === 'parca' ? null : (
          <button type="button" onClick={() => pick('parca')} className={cn(M_CARD, 'mb-2 flex min-h-[60px] w-full items-center gap-3 px-3 text-left')}>
            <Sticker className="h-5 w-5 shrink-0 text-[rgb(var(--text-link))]" aria-hidden="true" />
            <span><span className="block text-[15px] font-medium">Kurgu parçaları</span><span className="block text-[13px] text-[rgb(var(--color-muted))]">Yazı, efekt, çıkartma ve kart görünümleri</span></span>
          </button>
        )}
        <MInfo title="Marka ve il şablonları">Şablonlar bütün hesaplarda ortaktır. Markaya ya da ile özel şablon yetkisi bu sistemde yok; hesap seçimi paylaşımda kendi yetkinle sınırlıdır.</MInfo>
        <MRow href="/admin/kart-studyosu" icon={Images} title="Haber kartları" desc="Kart görünümü ve alanları" />
        <MRow href="/admin/media-studio/reels" icon={SquarePen} title="Şablon düzenle" desc="Reels ekranında kendi şablonun ve ayarların" />
        <MRow href="/admin/media-studio/reels/ayarlar" icon={Mic} title="Seslendirme ve müzik" desc="Kategori sesleri, müzik deposu" />
      </MSection>
    </div>
  )
}
export type { Format as PhoneTemplateFormat }
