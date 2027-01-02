'use client'

/**
 * ŞABLONLAR — tek arama, açılır süzgeçler, kademeli ızgara ve seçilen şablonun gerçek önizlemesi.
 * Görüntüler render motorunun kendi çıktısıdır; klipler yalnız üzerine gelince ya da seçilince yüklenir (HoverClip).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { AudioLines, Check, Crop, LayoutTemplate, Music2, Tag, Volume2, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { drawPreset, layoutPreset, textPreset } from '@/lib/edit/textPresets'
import { HoverClip } from '@/components/admin/video/HoverClip'
import { StickerCanvas } from '@/components/admin/video/StickerPanel'
import { useTextPresetFonts } from '@/components/admin/video/TextPresetPanel'
import { sticker } from '@/lib/edit/stickers'
import { Button, Drawer, EmptyState, Note, SearchInput, btn } from '../../ui'
import { KINDS, KIND_LABEL, SOUND_LABEL, TEMPLATES, categoriesOf, fold, type Tpl, type TplKind, type TplSound } from './templateData'
import { useKeptState } from '@/lib/admin/keptState'
import { PhoneTemplates, type PhoneTemplateFormat } from './PhoneTemplates'

const STEP = 36
const RECENT_KEY = 'nh_studio_tpl_recent'
const SOUND_ICON: Record<TplSound, LucideIcon> = { ses: AudioLines, muzik: Music2, orijinal: Volume2 }

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 24) : []
  } catch {
    return []
  }
}

/** Yazı şablonu: videoya basılan çizimle aynı kod, kutuya sığan boyda. */
function TextArt({ id, w, h, ready }: { id: string; w: number; h: number; ready: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    const p = textPreset(id)
    const ctx = cv?.getContext('2d')
    if (!cv || !p || !ctx) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    cv.width = w * dpr
    cv.height = h * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    let size = Math.round(w / 4)
    for (; size > 8; size -= 1) {
      const l = layoutPreset(ctx, p.spec, p.sample, size, w * 0.82)
      if (l.halfW * 2 <= w - 16 && l.halfH * 2 <= h - 16) break
    }
    drawPreset(ctx, p.spec, p.sample, { cx: w / 2, cy: h / 2, size, maxW: w * 0.82 })
  }, [id, w, h, ready])
  return <canvas ref={ref} aria-hidden="true" className="max-h-full max-w-full" style={{ width: w }} />
}

function Art({ t, big, play, fonts }: { t: Tpl; big?: boolean; play?: boolean; fonts: boolean }) {
  if (t.poster) return <HoverClip key={t.key} autoPlay={play} poster={t.poster} clip={t.clip ?? null} alt={`${t.label} örneği`} className="h-full w-full" />
  const s = t.kind === 'cikartma' ? sticker(t.id) : null
  return (
    <span className="flex h-full w-full items-center justify-center">
      {s ? <StickerCanvas id={s.id} size={Math.min(big ? 150 : 84, (big ? 250 : 130) / (s.w / 100))} fontsReady={fonts} /> : <TextArt id={t.id} w={big ? 296 : 168} h={big ? 208 : 118} ready={fonts} />}
    </span>
  )
}

function Detail({ t, play, fonts, onUse }: { t: Tpl; play: boolean; fonts: boolean; onUse: (t: Tpl) => void }) {
  const Sound = t.sound ? SOUND_ICON[t.sound] : null
  return (
    <div>
      <h2 className="st-h2 mb-3">Seçili: {t.label}</h2>
      <div className={cn('st-media mx-auto w-full overflow-hidden rounded-lg', t.poster ? 'aspect-[9/16] max-w-[min(270px,calc((100dvh-580px)*0.5625))] min-w-[170px]' : 'aspect-[7/5]')}>
        <Art t={t} big play={play} fonts={fonts} />
      </div>
      <h3 className="st-h3 mt-4">Format ve güvenli alan</h3>
      <p className="st-text mt-1">{t.desc}</p>
      <ul className="mt-3 space-y-2 text-[13px] text-[rgb(var(--color-body))] [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0 [&_svg]:text-[rgb(var(--color-muted))] [&>li]:flex [&>li]:items-center [&>li]:gap-2">
        <li><Tag aria-hidden="true" />{t.catLabel}</li>
        {t.kind === 'video' || t.kind === 'kart' ? <li><Crop aria-hidden="true" />9:16, 1080×1920; yazılar güvenli alanın içinde</li> : null}
        {Sound && t.sound ? <li><Sound aria-hidden="true" />{SOUND_LABEL[t.sound]}</li> : null}
      </ul>
      {t.needsVideo ? <Note tone="warn" className="mt-3">Haberin kendi videosunu ister; video yoksa yedek şablona geçilir.</Note> : null}
      {t.kind === 'video' ? <Link href={`/admin/media-studio/reels?template=${t.id}`} prefetch={false} onClick={() => onUse(t)} className={cn(btn('primary'), 'mt-4 w-full')}><Check aria-hidden="true" /> Şablonu kullan</Link> : t.kind === 'kart' ? (
        <>
          <Note className="mt-3">Şablon seçilmeyen haber videolarında haberin kategorisine göre kendiliğinden kullanılır.</Note>
          <Link href="/admin/media-studio/reels/ayarlar" prefetch={false} className={cn(btn('secondary'), 'mt-4 w-full')}>Seslendirme ayarlarını aç</Link>
        </>
      ) : (
        <>
          <Note className="mt-3">{t.kind === 'yazi' ? 'Video kurgu editöründe Metin bölümünden eklenir.' : t.kind === 'efekt' ? 'Video kurguda Efektler, Reels ekranında Video efekti bölümünden seçilir.' : 'Video kurguda Çıkartmalar, Reels ekranında Çıkartma bölümünden eklenir.'}</Note>
          <Link href="/admin/video?sekme=projeler" prefetch={false} className={cn(btn('secondary'), 'mt-4 w-full')}>Projelerimi aç</Link>
        </>
      )}
    </div>
  )
}

export function TemplatesV2() {
  const fonts = useTextPresetFonts()
  const [kind, setKind] = useKeptState<TplKind>('sablonlar:kind', 'video')
  const [cat, setCat] = useKeptState<string>('sablonlar:cat', 'all')
  const [sound, setSound] = useKeptState<'all' | TplSound>('sablonlar:sound', 'all')
  const [q, setQ] = useKeptState<string>('sablonlar:q', '')
  const [limit, setLimit] = useState(STEP)
  const [pickedKey, setPicked] = useState<string | null>(null)
  const [drawer, setDrawer] = useState(false)
  const [format, setFormat] = useKeptState<PhoneTemplateFormat>('sablonlar:bicim', 'reel')
  const [phonePick, setPhonePick] = useState<Tpl | null>(null)
  const [recent, setRecent] = useState<string[]>([])
  useEffect(() => setRecent(readRecent()), [])

  const cats = useMemo(() => categoriesOf(kind), [kind])
  const words = useMemo(() => fold(q).split(/\s+/).filter(Boolean), [q])
  const list = useMemo(() => {
    const base = cat === 'recent' ? recent.flatMap((k) => TEMPLATES.video.find((t) => t.key === k) ?? []) : TEMPLATES[kind].filter((t) => cat === 'all' || t.cat === cat)
    return base.filter((t) => (kind !== 'video' || sound === 'all' || t.sound === sound) && words.every((w) => t.find.includes(w)))
  }, [kind, cat, sound, words, recent])
  useEffect(() => setLimit(STEP), [kind, cat, sound, words])
  const shown = list.slice(0, limit)
  const picked = list.find((t) => t.key === pickedKey) ?? null
  const panel = picked ?? list[0] ?? null

  const more = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = more.current
    if (!el || limit >= list.length) return
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setLimit((n) => n + STEP), { rootMargin: '240px' })
    io.observe(el)
    return () => io.disconnect()
  }, [limit, list.length])

  const use = (t: Tpl) => {
    const next = [t.key, ...recent.filter((k) => k !== t.key)].slice(0, 24)
    setRecent(next)
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next))
    } catch { /* saklama kapalı */ }
  }
  const pick = (t: Tpl) => setPicked(t.key)
  const reset = () => (setQ(''), setCat('all'), setSound('all'))
  const tall = kind === 'video' || kind === 'kart' || kind === 'efekt'

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px] 2xl:grid-cols-[minmax(0,1fr)_340px]">
      <PhoneTemplates art={(t) => <Art t={t} fonts={fonts} />} onOpen={(t) => (setPhonePick(t), setDrawer(true))} format={format} setFormat={setFormat} />
      <section aria-label="Şablon listesi" className="min-w-0 max-lg:hidden">
        <div className="st-panel mb-4 flex flex-wrap items-center gap-2 p-2">
          <SearchInput value={q} onChange={setQ} placeholder={`${TEMPLATES[kind].length} şablonda ara`} label="Şablon ara" className="w-full min-[1400px]:w-auto min-[1400px]:flex-1" />
          <select aria-label="Şablon türü" value={kind} onChange={(e) => (setKind(e.target.value as TplKind), setCat('all'), setSound('all'), setPicked(null))} className="st-input w-[186px] max-sm:w-full">
            {KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select>
          {cats.length ? (
            <select aria-label="Kategori" value={cat} onChange={(e) => setCat(e.target.value)} className="st-input w-[176px] max-sm:w-[calc(50%-6px)]">
              <option value="all">Tüm kategoriler</option>
              {kind === 'video' && recent.length ? <option value="recent">Son kullandıklarım</option> : null}
              {cats.map((c) => <option key={c.id} value={c.id}>{c.label} ({c.n})</option>)}
            </select>
          ) : null}
          {kind === 'video' ? (
            <select aria-label="Ses" value={sound} onChange={(e) => setSound(e.target.value as typeof sound)} className="st-input w-[150px] max-sm:w-[calc(50%-6px)]">
              <option value="all">Tüm sesler</option>
              {(Object.keys(SOUND_LABEL) as TplSound[]).map((s) => <option key={s} value={s}>{SOUND_LABEL[s]}</option>)}
            </select>
          ) : null}
          <span role="status" className="sr-only">{list.length} şablon</span>
        </div>

        {!list.length ? (
          <div className="st-panel"><EmptyState icon={LayoutTemplate} title="Eşleşen şablon yok" text="Aramayı ya da süzgeçleri değiştirin." action={<Button size="sm" onClick={reset}>Süzgeçleri temizle</Button>} /></div>
        ) : (
          <ul className={cn('grid gap-4 max-sm:grid-cols-2 max-sm:gap-3', 'sm:grid-cols-3 min-[1700px]:grid-cols-4')}>
            {shown.map((t) => (
              <li key={t.key} className="min-w-0">
                <button type="button" aria-pressed={panel?.key === t.key} onClick={() => pick(t)} className="st-tile block w-full rounded-xl">
                  <span className={cn('st-media w-full', kind === 'video' ? 'aspect-[5/6] [&_img]:object-bottom [&_video]:object-bottom' : tall ? 'aspect-[4/5] [&_img]:object-top [&_video]:object-top' : 'aspect-[7/5]')}><Art t={t} fonts={fonts} /></span>
                  <span className="block p-3">
                    <span className="st-h3 block truncate">{t.label}</span>
                    <span className="st-meta block truncate">{t.kind === 'kart' ? t.desc : t.kind === 'video' ? `9:16 • ${t.sound ? SOUND_LABEL[t.sound] : t.catLabel}` : t.catLabel}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {limit < list.length ? <div ref={more} className="mt-6 flex justify-center"><Button onClick={() => setLimit((n) => n + STEP)}>Daha fazla göster</Button></div> : null}
      </section>

      <aside aria-label="Şablon önizlemesi" className="st-panel sticky top-0 p-4 max-lg:hidden">
        {panel ? <Detail key={panel.key} t={panel} play={Boolean(picked)} fonts={fonts} onUse={use} /> : <EmptyState compact icon={LayoutTemplate} title="Şablon seçin" />}
      </aside>
      <div className="lg:hidden">
        <Drawer open={drawer && Boolean(phonePick)} onClose={() => setDrawer(false)} title="Şablon">
          {phonePick ? <Detail t={phonePick} play fonts={fonts} onUse={use} /> : null}
        </Drawer>
      </div>
    </div>
  )
}
