'use client'

/**
 * ŞABLON GALERİSİ (Aralık 2026) — «Video Üret» sayfasında kategorilere ayrılmış Reels şablonları.
 * Küçük resimler temsilî çizim değil: her şablonun sitenin render motorundan alınmış gerçek karesi
 * (aynı örnek haber · AI ile üretilmiş temsilî görüntü). Şablon seçilince Hızlı Reels o şablonla açılır.
 */
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Check, Mic, Music2, Search, Volume2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { GALLERY_GROUPS, GALLERY_ITEMS, foldTr, galleryGroupOf, lookPreviewUrl, templateClipUrl, templatePreviewUrl, type GalleryGroup, type GalleryItem } from '@/lib/reels/templateGallery'
import { isReelTemplateId, type ReelTemplateId } from '@/lib/reels/reelTemplates'
import { LOOK_LABEL, type CategoryLookId } from '@/lib/reels/categoryLook'
import { VIDEO_EFFECTS, VIDEO_EFFECT_CATEGORIES } from '@/lib/edit/videoEffects'
import { TextPresetPanel } from './TextPresetPanel'
import { EffectTile } from './EffectPanel'
import { HoverClip } from './HoverClip'
import { StickerPanel } from './StickerPanel'
import { STICKERS } from '@/lib/edit/stickers'
import { StudioSide } from './StudioSide'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { TemplatesV2 } from '@/components/media-studio/views/kutuphane/TemplatesV2'

type Kind = 'video' | 'kart' | 'yazi' | 'efekt' | 'cikartma'
const KINDS: Array<{ id: Kind; label: string; n: number; hint: string }> = [
  { id: 'video', label: 'Video şablonları', n: 0, hint: 'Reels anlatım düzenleri' },
  { id: 'kart', label: 'Haber kartları', n: Object.keys(LOOK_LABEL).length, hint: 'Otomatik haber videosunun kategori görünümü' },
  { id: 'yazi', label: 'Yazı şablonları', n: 0, hint: 'Kurgu editöründe videoya eklenen yazı stilleri' },
  { id: 'efekt', label: 'Efektler', n: VIDEO_EFFECTS.length, hint: 'Kurgu ve Reels video efektleri' },
  { id: 'cikartma', label: 'Çıkartmalar', n: STICKERS.length, hint: 'Videoya ve haber videosuna eklenen çıkartmalar' },
]
/** Haber kartı görünümünün hangi haberlerde kullanıldığı */
const LOOK_HINT: Partial<Record<CategoryLookId, string>> = {
  sondakika: 'Son dakika işaretli haber', anma: 'Vefat / anma haberi', yerel: 'Yerel ve Kıbrıs haberleri', gundem: 'Gündem ve genel haber',
}

type Tpl = GalleryItem & { id: ReelTemplateId }
const ITEMS: Tpl[] = GALLERY_ITEMS.filter((it): it is Tpl => isReelTemplateId(it.id))

/** Şablonla yeni Reels; `newsId` verilirse kaynak haber taşınır (kullanıcı haberi yeniden seçmez). */
export const reelsLinkFor = (id: ReelTemplateId, newsId?: string | null) => `/admin/media-studio/reels?template=${id}${newsId ? `&newsId=${encodeURIComponent(newsId)}` : ''}`

function Badges({ it, dark = false }: { it: Tpl; dark?: boolean }) {
  const c = dark ? 'bg-black/55 text-white' : 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]'
  return (
    <span className="flex flex-wrap gap-1">
      {it.voice ? <span className={cn('inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-semibold', c)}><Mic className="h-3 w-3" /> Seslendirme</span> : null}
      {!it.voice && !it.original ? <span className={cn('inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-semibold', c)}><Music2 className="h-3 w-3" /> Müzik</span> : null}
      {it.original ? <span className={cn('inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-semibold', c)}><Volume2 className="h-3 w-3" /> Orijinal ses</span> : null}
    </span>
  )
}

/** compact: Kurgu editörünün dar «Şablonlar» sekmesi — yalnız video şablonları + haber kartları (yazı/efekt/çıkartma kendi sekmelerinde) */
export function TemplateGallerySection({ compact = false }: { compact?: boolean } = {}) {
  const { active: shell } = useStudioShell()
  // MEDYA STÜDYOSU V2: galeri ekranı; kurgu editöründeki dar sekme (compact) kendi düzeninde kalır
  return shell && !compact ? <TemplatesV2 /> : <TemplateGalleryClassic compact={compact} />
}

function TemplateGalleryClassic({ compact = false }: { compact?: boolean }) {
  const [kind, setKind] = useState<Kind>('video')
  const [fxCat, setFxCat] = useState<string>('tumu')
  const [group, setGroup] = useState<'tumu' | GalleryGroup>('tumu')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Tpl | null>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const groups = useMemo(() => GALLERY_GROUPS.filter((g) => ITEMS.some((it) => galleryGroupOf(it.id) === g.id)), [])
  const shown = useMemo(() => {
    const f = foldTr(q.trim())
    return ITEMS.filter((it) => (group === 'tumu' || galleryGroupOf(it.id) === group) && (!f || foldTr(`${it.label} ${it.description} ${it.tags.join(' ')}`).includes(f)))
  }, [group, q])
  const sections = group === 'tumu' && !q.trim() ? groups.map((g) => ({ g, items: shown.filter((it) => galleryGroupOf(it.id) === g.id) })) : [{ g: null, items: shown }]

  const body = (
    <section className={cn('flex flex-col gap-3', compact && 'p-2 [&_h3]:text-[12px]')} aria-labelledby="sablon-galerisi">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className={compact ? 'hidden' : undefined}>
          <h2 id="sablon-galerisi" className="text-[15px] font-bold">Şablon galerisi <span className="font-medium text-[rgb(var(--color-muted))]">· video, haber kartı, yazı ve efekt</span></h2>
          <p className="text-[12px] text-[rgb(var(--color-muted))]">Üzerine gelince şablonun örnek videosu oynar. Görüntüler şablonların gerçek çıktısıdır (aynı örnek haber, temsilî AI görüntüsü). Birini seçin, Hızlı Reels o şablonla açılsın.</p>
        </div>
        <label className="flex h-9 w-64 max-w-full items-center gap-2 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3">
          <Search className="h-4 w-4 text-[rgb(var(--color-muted))]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Şablon ara" aria-label="Şablon ara" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none" />
        </label>
      </div>

      <div className={cn('flex flex-wrap gap-1 rounded-xl bg-[rgb(var(--color-surface))] p-1', compact && 'hidden')} role="tablist" aria-label="Galeri türü">
        {KINDS.filter((k) => !compact || k.id === 'video' || k.id === 'kart').map((k) => (
          <button key={k.id} type="button" role="tab" aria-selected={kind === k.id} title={k.hint} onClick={() => setKind(k.id)}
            className={cn('rounded-lg px-3 py-1.5 text-[13px] font-bold transition', kind === k.id ? 'bg-[rgb(var(--color-card))] text-[rgb(var(--color-text))] shadow-sm' : 'text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]')}>
            {k.label} <span className="font-medium opacity-60">{k.id === 'video' ? ITEMS.length : k.id === 'yazi' ? '' : k.n}</span>
          </button>
        ))}
      </div>

      {kind === 'kart' ? (
        <div className="flex flex-col gap-2">
          <p className="text-[12px] text-[rgb(var(--color-muted))]">Şablon seçilmeyen her haber videosu (otomatik paylaşım dahil) haberin kategorisine göre bu kartlardan biriyle hazırlanır. Kategoriye başka şablon önermek için: Reels Stüdyosu › Ayarlar › Kategori önerileri.</p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-3">
            {(Object.keys(LOOK_LABEL) as CategoryLookId[]).map((id) => (
              <div key={id} className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
                <HoverClip poster={lookPreviewUrl(id)} clip={lookPreviewUrl(id, 'mp4')} alt={`${LOOK_LABEL[id]} haber kartı örneği`} className="aspect-[9/16] w-full bg-slate-800" />
                <span className="px-2 py-1.5">
                  <span className="block truncate text-[12px] font-bold">{LOOK_LABEL[id]}</span>
                  <span className="block truncate text-[11px] text-[rgb(var(--color-muted))]">{LOOK_HINT[id] ?? `${LOOK_LABEL[id]} kategorisi`}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {kind === 'yazi' ? (
        <div className="flex flex-col gap-2">
          <p className="text-[12px] text-[rgb(var(--color-muted))]">Videoya eklemek için Kurgu editöründe <b>Metin › Yazı şablonları</b>. Burada hepsi canlı çizilir (videodaki yazı tipiyle aynı).</p>
          <div className="max-h-[560px] overflow-y-auto rounded-xl border border-[rgb(var(--color-border))] bg-zinc-950 p-2">
            <TextPresetPanel onPick={() => undefined} applyToSelected={false} activeId={null} />
          </div>
        </div>
      ) : null}

      {kind === 'efekt' ? (
        <div className="flex flex-col gap-2">
          <p className="text-[12px] text-[rgb(var(--color-muted))]">Üzerine gelince efektin gerçek ffmpeg çıktısı oynar. Kurgu editöründe <b>Efektler</b>, Reels Stüdyosu'nda <b>Video efekti</b> bölümünden seçilir.</p>
          <div className="flex flex-wrap gap-1.5">
            {[{ id: 'tumu', label: 'Tümü' }, ...VIDEO_EFFECT_CATEGORIES].map((c) => (
              <button key={c.id} type="button" onClick={() => setFxCat(c.id)} className={cn('rounded-full border px-3 py-1 text-[12px] font-semibold', fxCat === c.id ? 'border-[rgb(var(--color-text))] bg-[rgb(var(--color-text))] text-[rgb(var(--color-bg))]' : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]')}>
                {c.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-2">
            {VIDEO_EFFECTS.filter((e) => fxCat === 'tumu' || e.category === fxCat).map((e) => (
              <EffectTile key={e.id} e={e} active={false} onPick={() => undefined} />
            ))}
          </div>
        </div>
      ) : null}

      {kind === 'cikartma' ? (
        <div className="flex flex-col gap-2">
          <p className="text-[12px] text-[rgb(var(--color-muted))]">Kurgu editöründe <b>Çıkartmalar</b> ile videoya eklenir; Reels Stüdyosu'nda haber videosunun köşesine konur. Otomatik haber videosunda konuya göre seçilir (Reels Stüdyosu › Ayarlar › Kategori önerileri ile değiştirilebilir). Hepsi NaHaber için çizilmiş özgün çıkartmalardır.</p>
          <div className="max-h-[560px] overflow-y-auto rounded-xl border border-[rgb(var(--color-border))] bg-zinc-950">
            <StickerPanel onPick={() => undefined} />
          </div>
        </div>
      ) : null}

      {kind === 'video' ? (<>
      <div className={cn('flex flex-wrap gap-1.5', compact && 'hidden')} role="tablist" aria-label="Şablon kategorileri">
        {[{ id: 'tumu' as const, label: 'Tümü', n: ITEMS.length }, ...groups.map((g) => ({ id: g.id, label: g.label, n: ITEMS.filter((it) => galleryGroupOf(it.id) === g.id).length }))].map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={group === c.id}
            onClick={() => setGroup(c.id)}
            className={cn('rounded-full border px-3 py-1 text-[12px] font-semibold transition', group === c.id ? 'border-[rgb(var(--color-text))] bg-[rgb(var(--color-text))] text-[rgb(var(--color-bg))]' : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] text-[rgb(var(--color-text))] hover:border-[rgb(var(--color-brand))]')}
          >
            {c.label} <span className="opacity-60">{c.n}</span>
          </button>
        ))}
      </div>

      {sections.map(({ g, items }) => (
        <div key={g?.id ?? 'sonuc'} className="flex flex-col gap-2">
          {g ? (
            <p className="flex items-baseline gap-2 text-[11px] font-bold uppercase tracking-wider text-[rgb(var(--color-muted))]">
              {g.label}
              <span className="truncate font-medium normal-case tracking-normal opacity-80">{g.hint}</span>
            </p>
          ) : null}
          {items.length ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-3">
              {items.map((it) => (
                <button key={it.id} type="button" onClick={() => setOpen(it)} className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] text-left transition hover:border-[rgb(var(--color-brand))] hover:shadow-md">
                  <span className="relative block aspect-[9/16] w-full overflow-hidden bg-slate-800">
                    <HoverClip poster={templatePreviewUrl(it.id)} clip={templateClipUrl(it.id)} alt={`${it.label} şablonu örnek görüntüsü`} className="h-full w-full" />
                    <span className="absolute inset-x-0 bottom-0 p-1.5"><Badges it={it} dark /></span>
                  </span>
                  <span className="flex flex-col gap-0.5 px-2 py-1.5">
                    <span className="truncate text-[12px] font-bold text-[rgb(var(--color-text))]">{it.label}</span>
                    <span className="line-clamp-2 text-[11px] leading-snug text-[rgb(var(--color-muted))]">{it.description}</span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-[rgb(var(--color-border))] p-6 text-center text-[13px] text-[rgb(var(--color-muted))]">Bu aramayla eşleşen şablon yok.</p>
          )}
        </div>
      ))}
      </>) : null}

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label={`${open.label} şablonu`} onClick={() => setOpen(null)}>
          <div className="flex max-h-[92vh] w-full max-w-[720px] flex-col gap-4 overflow-auto rounded-2xl bg-[rgb(var(--color-card))] p-4 shadow-xl sm:flex-row" onClick={(e) => e.stopPropagation()}>
            <HoverClip autoPlay poster={templatePreviewUrl(open.id)} clip={templateClipUrl(open.id)} alt={`${open.label} şablonu örnek görüntüsü`} className="mx-auto aspect-[9/16] w-full max-w-[300px] shrink-0 rounded-xl" />
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[rgb(var(--color-muted))]">{GALLERY_GROUPS.find((g) => g.id === galleryGroupOf(open.id))?.label}</p>
                  <h3 className="text-lg font-bold">{open.label}</h3>
                </div>
                <button type="button" onClick={() => setOpen(null)} aria-label="Kapat" className="rounded-lg p-1.5 hover:bg-[rgb(var(--color-surface))]"><X className="h-5 w-5" /></button>
              </div>
              <Badges it={open} />
              <p className="text-[13px] leading-relaxed">{open.description}</p>
              {open.needsVideo ? <p className="rounded-lg bg-amber-500/10 p-2 text-[12px] text-amber-800 dark:text-amber-200">Haberin kendi videosunu ister; videosuz haberde uygun yedek şablona geçer.</p> : null}
              <p className="text-[11px] text-[rgb(var(--color-muted))]">Görüntü örnektir: video sizin seçtiğiniz haberin fotoğraf, video ve metniyle üretilir.</p>
              <Link href={reelsLinkFor(open.id)} prefetch={false} className="mt-auto flex items-center justify-center gap-2 rounded-xl bg-[rgb(var(--color-brand))] px-4 py-2.5 text-[13px] font-bold text-white hover:opacity-90">
                <Check className="h-4 w-4" /> Bu şablonla Reels hazırla
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  )
  if (!compact) return body
  // Kurgu › Şablonlar: kategoriler soldaki yan menüde (CapCut düzeni)
  const sideItems = [{ id: 'tumu', label: 'Tüm şablonlar', count: ITEMS.length }, ...groups.map((g) => ({ id: g.id as string, label: g.label, count: ITEMS.filter((it) => galleryGroupOf(it.id) === g.id).length })), { id: 'kart', label: 'Haber kartları', count: Object.keys(LOOK_LABEL).length }]
  return (
    <StudioSide label="Şablon kategorileri" items={sideItems} value={kind === 'kart' ? 'kart' : group} onChange={(v) => (v === 'kart' ? setKind('kart') : (setKind('video'), setGroup(v as 'tumu' | GalleryGroup)))}>
      {body}
    </StudioSide>
  )
}
