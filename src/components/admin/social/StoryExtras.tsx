'use client'

/**
 * Metinden Video — yeni sahne araçları (eski ve yeni editörde ortak):
 *   • Hareket dili seçici (proje)          • Karakter çizim yolu (proje)
 *   • Bilgi grafiği düzenleyici (sahne)    • Kamera hareketi (sahne)
 *   • Yüz gizleme kutuları (sahne)         • Hareketlendir / dudak senkronu (sahne, ücretli)
 *   • Grafik önizlemesi (tarayıcı canvas — videodakiyle aynı çizim kodu)
 */
import { useEffect, useRef, useState } from 'react'
import { BarChart3, Clapperboard, EyeOff, Loader2, Move, Music2, Pause, Play, Trash2, Wand2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { reelsCall } from './reelsApi'
import type { LibraryTrack } from '@/lib/reels/musicModel'
import { FRAMES, type BlurBox, type StoryFormat, type StoryScene, type StoryStyle } from '@/lib/story/storyProject'
import { MOTION_INFO, MOTION_PACKS, MOVE_LABEL, STILL_MOVES, type MotionPack, type ResolvedPack, type StillMove } from '@/lib/story/storyMotion'
import { emptyGraphic, GRAPHIC_HINT, GRAPHIC_ICONS, GRAPHIC_LABEL, GRAPHIC_TYPES, ICON_LABEL, type GraphicType, type StoryGraphic } from '@/lib/story/storyGraphic'
import { drawGraphic, graphicAnimSeconds } from '@/lib/story/storyGraphicDraw'

const fld = 'w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2 py-1.5 text-[13px] text-[rgb(var(--color-text))] placeholder:text-[rgb(var(--color-muted))] focus:border-red-500 focus:outline-none'
const lbl = 'mb-1 block text-[11px] font-semibold text-[rgb(var(--color-muted))]'
const small = 'rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-2 py-1 text-[11px] font-semibold text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))] disabled:opacity-40'
const sect = 'space-y-2 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-2.5'
const head = 'flex items-center gap-1.5 text-[12px] font-bold text-[rgb(var(--color-text))]'

export type AnimUsage = { usd: number; seconds: number; budget: number; perSec: number; draftPerSec: number; ready: boolean } | null

// ── proje: hareket dili ─────────────────────────────────────────────────────
export function MotionPackPicker(props: { value: MotionPack; resolved: ResolvedPack; onChange: (m: MotionPack) => void }) {
  return (
    <div>
      <span className={lbl}>Hareket dili — fotoğraflar nasıl hareket etsin, sahneler nasıl geçsin</span>
      <div className="grid grid-cols-2 gap-1.5">
        {MOTION_PACKS.map((m) => (
          <button key={m} type="button" onClick={() => props.onChange(m)} className={cn('rounded-xl border p-2 text-left transition', props.value === m ? 'border-red-500 bg-red-500/10' : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] hover:border-zinc-400')}>
            <span className="block text-[12px] font-bold">
              {MOTION_INFO[m].label}
              {m === 'otomatik' ? <span className="ml-1 font-normal text-[rgb(var(--color-muted))]">→ {MOTION_INFO[props.resolved].label}</span> : null}
            </span>
            <span className="line-clamp-2 text-[10.5px] text-[rgb(var(--color-muted))]">{MOTION_INFO[m].hint}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

// ── proje: karakter çizim yolu ──────────────────────────────────────────────
/**
 * MÜZİK DEPOSU seçici (Metinden Video → Müzik aracı). Depodaki etkin parçaları listeler; seçilen parça
 * stok yatağın yerine çalar. Depo boşsa ya da okunamazsa (yetki yok, ağ) kısa bir not gösterir; stok seçenekler kalır.
 * Sadece okuma: buradan depoya yükleme / silme yapılmaz (Reels Stüdyosu → Müzik deposu).
 */
export function LibraryMusicPicker(props: { value: string | null | undefined; onChange: (id: string | null) => void; onLoaded?: (names: Record<string, string>) => void }) {
  const [tracks, setTracks] = useState<LibraryTrack[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const player = useRef<HTMLAudioElement | null>(null)
  const onLoaded = useRef(props.onLoaded)
  onLoaded.current = props.onLoaded
  useEffect(() => {
    let alive = true
    reelsCall<{ tracks: LibraryTrack[] }>('GET', '/api/admin/social/reels/music').then((r) => {
      if (!alive) return
      if (!r.ok) return setErr(r.error)
      const live = r.data.tracks.filter((t) => t.active && t.url)
      setTracks(live)
      onLoaded.current?.(Object.fromEntries(live.map((t) => [t.id, t.name])))
    })
    return () => {
      alive = false
      player.current?.pause()
    }
  }, [])
  const toggle = (t: LibraryTrack) => {
    const a = player.current ?? (player.current = new Audio())
    if (playing === t.id) {
      a.pause()
      return setPlaying(null)
    }
    a.src = t.url
    a.currentTime = 0
    a.onended = () => setPlaying(null)
    a.play().then(() => setPlaying(t.id)).catch(() => setPlaying(null))
  }
  const missing = props.value && tracks && !tracks.some((t) => t.id === props.value)
  return (
    <div className="mt-3 space-y-1.5">
      <span className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[rgb(var(--color-muted))]"><Music2 className="h-3.5 w-3.5" /> Müzik deposu (kendi yüklediğin müzikler)</span>
      {tracks === null && !err ? <div className="flex items-center gap-2 text-xs text-[rgb(var(--color-muted))]"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Depo okunuyor…</div> : null}
      {err ? <div className="text-xs text-[rgb(var(--color-muted))]">Depo okunamadı: {err}</div> : null}
      {tracks && !tracks.length ? <div className="text-xs text-[rgb(var(--color-muted))]">Depoda etkin müzik yok. Reels Stüdyosu → Müzik deposu'ndan ekleyebilirsin.</div> : null}
      {missing ? (
        <div className="flex items-center justify-between rounded-xl border border-amber-500/60 bg-amber-500/10 p-2.5 text-xs">
          <span>Seçili depo müziği artık depoda yok; stok müzik çalar.</span>
          <button type="button" onClick={() => props.onChange(null)} className="font-semibold text-red-700 dark:text-red-300">Temizle</button>
        </div>
      ) : null}
      {tracks?.map((t) => {
        const on = props.value === t.id
        return (
          <div key={t.id} className={cn('flex w-full items-center gap-2 rounded-xl border p-2.5 transition', on ? 'border-red-500 bg-red-500/10' : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] hover:border-zinc-400')}>
            <button type="button" onClick={() => toggle(t)} aria-label={playing === t.id ? 'Durdur' : 'Dinle'} className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[rgb(var(--color-border))]">
              {playing === t.id ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <button type="button" onClick={() => props.onChange(on ? null : t.id)} className="flex min-w-0 flex-1 items-center justify-between text-left">
              <span className="truncate text-[13px] font-semibold">{t.name}</span>
              <span className="ml-2 shrink-0 text-[10px] text-[rgb(var(--color-muted))]">{Math.round(t.durationMs / 1000)} sn{t.isDefault ? ' · varsayılan' : ''}</span>
            </button>
          </div>
        )
      })}
    </div>
  )
}

export function CharacterModePicker(props: { value: 'ucretsiz' | 'karakterli'; onChange: (v: 'ucretsiz' | 'karakterli') => void; price: number | null }) {
  const opts = [
    ['ucretsiz', 'Ücretsiz — yapıştırma', 'Arka plan ücretsiz çizilir, karakterin onaylı görseli sahneye yerleştirilir.'],
    ['karakterli', `Sahnenin içinde — ücretli${props.price ? ` (~${props.price.toFixed(3).replace('.', ',')} $/sahne)` : ''}`, 'Karakterler ortamın içinde, rol yaparken çizilir (yüz ve kıyafet referanstan korunur). Aylık çizim bütçesinden düşer.'],
  ] as const
  return (
    <div>
      <span className={lbl}>Karakterli sahnelerin çizimi</span>
      <div className="grid gap-1.5">
        {opts.map(([v, title, hint]) => (
          <button key={v} type="button" onClick={() => props.onChange(v)} className={cn('rounded-xl border p-2 text-left', props.value === v ? 'border-red-500 bg-red-500/10' : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] hover:border-zinc-400')}>
            <span className="block text-[12px] font-bold">{title}</span>
            <span className="text-[10.5px] text-[rgb(var(--color-muted))]">{hint}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

// ── grafik önizlemesi ───────────────────────────────────────────────────────
export function GraphicPreview(props: { graphic: StoryGraphic; style: StoryStyle; format: StoryFormat; width: number; animate?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const F = FRAMES[props.format]
  useEffect(() => {
    const c = ref.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const end = graphicAnimSeconds(props.graphic)
    let raf = 0
    const t0 = performance.now()
    const draw = (t: number) => {
      ctx.save()
      drawGraphic(ctx, { graphic: props.graphic, style: props.style, frame: F, seed: 3 }, t)
      ctx.restore()
    }
    if (!props.animate) {
      draw(end)
      return
    }
    const tick = () => {
      const t = ((performance.now() - t0) / 1000) % (end + 1.2)
      draw(Math.min(end, t))
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [props.graphic, props.style, props.animate, F])
  return <canvas ref={ref} width={F.w} height={F.h} style={{ width: props.width, height: (props.width * F.h) / F.w }} className="rounded-lg" />
}

// ── sahne: bilgi grafiği ────────────────────────────────────────────────────
function GraphicFields(props: { g: StoryGraphic; set: (g: StoryGraphic) => void }) {
  const g = props.g
  const set = props.set
  const title = (
    <label className="block">
      <span className={lbl}>Bölüm başlığı (isteğe bağlı, ör. İHALE ÖNCESİ)</span>
      <input value={g.title ?? ''} maxLength={30} onChange={(e) => set({ ...g, title: e.target.value || null } as StoryGraphic)} className={fld} />
    </label>
  )
  switch (g.type) {
    case 'sutun':
      return (
        <div className="space-y-1.5">
          {title}
          <span className={lbl}>Değerler (en büyüğü kırmızı sütun olur)</span>
          {g.items.map((b, i) => (
            <div key={i} className="grid grid-cols-[1fr_64px_80px_24px] gap-1">
              <input value={b.label} maxLength={22} placeholder="Ad" onChange={(e) => set({ ...g, items: g.items.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)) })} className={fld} />
              <input type="number" value={b.value} min={0} step="any" onChange={(e) => set({ ...g, items: g.items.map((x, k) => (k === i ? { ...x, value: Math.max(0, Number(e.target.value) || 0) } : x)) })} className={fld} title="Sütun yüksekliği (sayı)" />
              <input value={b.text ?? ''} maxLength={18} placeholder="₺3,8 MN" onChange={(e) => set({ ...g, items: g.items.map((x, k) => (k === i ? { ...x, text: e.target.value || null } : x)) })} className={fld} title="Ekranda yazacak değer" />
              <button type="button" disabled={g.items.length <= 2} onClick={() => set({ ...g, items: g.items.filter((_, k) => k !== i) })} className="text-[rgb(var(--color-muted))] hover:text-red-400 disabled:opacity-30" aria-label="Sil">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          {g.items.length < 5 ? <button type="button" className={small} onClick={() => set({ ...g, items: [...g.items, { label: '', value: 1, text: null }] })}>+ değer</button> : null}
        </div>
      )
    case 'sayi':
      return (
        <div className="space-y-1.5">
          {title}
          <div className="grid grid-cols-2 gap-1">
            <label className="block">
              <span className={lbl}>Sayı (sayarak büyür)</span>
              <input value={g.value} maxLength={18} onChange={(e) => set({ ...g, value: e.target.value })} className={fld} placeholder="5 milyar ₺" />
            </label>
            <label className="block">
              <span className={lbl}>Alt yazı</span>
              <input value={g.caption ?? ''} maxLength={40} onChange={(e) => set({ ...g, caption: e.target.value || null })} className={fld} placeholder="yaklaşık tutar" />
            </label>
          </div>
        </div>
      )
    case 'akis':
      return (
        <div className="space-y-1.5">
          {title}
          <span className={lbl}>Adımlar (soldan sağa sırayla belirir)</span>
          {g.steps.map((st, i) => (
            <div key={i} className="grid grid-cols-[110px_1fr_24px] gap-1">
              <select value={st.icon} onChange={(e) => set({ ...g, steps: g.steps.map((x, k) => (k === i ? { ...x, icon: e.target.value as (typeof GRAPHIC_ICONS)[number] } : x)) })} className={fld}>
                {GRAPHIC_ICONS.map((ic) => <option key={ic} value={ic}>{ICON_LABEL[ic]}</option>)}
              </select>
              <input value={st.label} maxLength={22} onChange={(e) => set({ ...g, steps: g.steps.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)) })} className={fld} placeholder="ör. Firma çalışanı" />
              <button type="button" disabled={g.steps.length <= 2} onClick={() => set({ ...g, steps: g.steps.filter((_, k) => k !== i) })} className="text-[rgb(var(--color-muted))] hover:text-red-400 disabled:opacity-30" aria-label="Sil">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          {g.steps.length < 4 ? <button type="button" className={small} onClick={() => set({ ...g, steps: [...g.steps, { icon: 'kisi', label: '' }] })}>+ adım</button> : null}
        </div>
      )
    case 'liste':
      return (
        <div className="space-y-1.5">
          <label className="block">
            <span className={lbl}>Belge başlığı (kırmızı şerit)</span>
            <input value={g.title ?? ''} maxLength={30} onChange={(e) => set({ ...g, title: e.target.value || null })} className={fld} placeholder="HESAP DÖKÜMÜ 2022" />
          </label>
          <span className={lbl}>Satırlar (işaretli olanlar kırmızıyla vurgulanır)</span>
          {g.rows.map((r, i) => (
            <div key={i} className="grid grid-cols-[18px_1fr_84px_24px] items-center gap-1">
              <input type="checkbox" checked={r.mark} onChange={(e) => set({ ...g, rows: g.rows.map((x, k) => (k === i ? { ...x, mark: e.target.checked } : x)) })} className="accent-red-500" title="Vurgula" />
              <input value={r.left} maxLength={26} onChange={(e) => set({ ...g, rows: g.rows.map((x, k) => (k === i ? { ...x, left: e.target.value } : x)) })} className={fld} placeholder="01.2022 Firma" />
              <input value={r.right ?? ''} maxLength={16} onChange={(e) => set({ ...g, rows: g.rows.map((x, k) => (k === i ? { ...x, right: e.target.value || null } : x)) })} className={fld} placeholder="+₺ …" />
              <button type="button" disabled={g.rows.length <= 2} onClick={() => set({ ...g, rows: g.rows.filter((_, k) => k !== i) })} className="text-[rgb(var(--color-muted))] hover:text-red-400 disabled:opacity-30" aria-label="Sil">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          {g.rows.length < 7 ? <button type="button" className={small} onClick={() => set({ ...g, rows: [...g.rows, { left: '', right: null, mark: false }] })}>+ satır</button> : null}
          <label className="block">
            <span className={lbl}>Sonda basılan damga (isteğe bağlı)</span>
            <input value={g.stamp ?? ''} maxLength={22} onChange={(e) => set({ ...g, stamp: e.target.value || null })} className={fld} placeholder="MİLYONLARCA LİRA" />
          </label>
        </div>
      )
    case 'soru':
      return <p className="text-[11px] text-[rgb(var(--color-muted))]">Karanlık zeminde uçuşan soru işaretleri; altyazı olarak sahnenin cümlesi («Peki nasıl?») çıkar.</p>
  }
}

export function SceneGraphicEditor(props: { scene: StoryScene; patch: (fn: (s: StoryScene) => StoryScene) => void; style: StoryStyle; format: StoryFormat }) {
  const g = props.scene.graphic ?? null
  const setG = (next: StoryGraphic | null) => props.patch((x) => ({ ...x, graphic: next }))
  return (
    <div className={sect}>
      <div className={head}>
        <BarChart3 className="h-4 w-4 text-red-700 dark:text-red-400" /> Bilgi grafiği
        <span className="ml-auto text-[10px] font-normal text-emerald-700 dark:text-emerald-400">ücretsiz</span>
      </div>
      <select value={g?.type ?? ''} onChange={(e) => setG(e.target.value ? emptyGraphic(e.target.value as GraphicType) : null)} className={fld} aria-label="Grafik türü">
        <option value="">Yok — sahnenin görüntüsü gösterilir</option>
        {GRAPHIC_TYPES.map((t) => <option key={t} value={t}>{GRAPHIC_LABEL[t]}</option>)}
      </select>
      {g ? (
        <>
          <p className="text-[10.5px] text-[rgb(var(--color-muted))]">{GRAPHIC_HINT[g.type]}. Grafik, bu sahnede görüntünün yerine geçer.</p>
          <GraphicFields g={g} set={setG} />
          <div className="flex justify-center">
            <GraphicPreview graphic={g} style={props.style} format={props.format} width={props.format === 'vertical' ? 150 : 260} animate />
          </div>
        </>
      ) : null}
    </div>
  )
}

// ── sahne: kamera hareketi ──────────────────────────────────────────────────
export function SceneMoveSelect(props: { scene: StoryScene; patch: (fn: (s: StoryScene) => StoryScene) => void; auto: StillMove }) {
  return (
    <label className="block">
      <span className={cn(lbl, 'flex items-center gap-1')}><Move className="h-3.5 w-3.5" /> Kamera hareketi (fotoğraf / çizim)</span>
      <select value={props.scene.move ?? ''} onChange={(e) => props.patch((x) => ({ ...x, move: (e.target.value || null) as StillMove | null }))} className={fld}>
        <option value="">Otomatik — {MOVE_LABEL[props.auto]}</option>
        {STILL_MOVES.map((m) => <option key={m} value={m}>{MOVE_LABEL[m]}</option>)}
      </select>
    </label>
  )
}

// ── sahne: yüz gizleme ──────────────────────────────────────────────────────
export function SceneBlurEditor(props: { scene: StoryScene; patch: (fn: (s: StoryScene) => StoryScene) => void; imageUrl: string | null }) {
  const boxes = props.scene.blur ?? []
  const wrap = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null)
  const at = (e: React.PointerEvent) => {
    const r = wrap.current!.getBoundingClientRect()
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }
  }
  const norm = (d: { x0: number; y0: number; x1: number; y1: number }): BlurBox => ({ x: Math.min(d.x0, d.x1), y: Math.min(d.y0, d.y1), w: Math.abs(d.x1 - d.x0), h: Math.abs(d.y1 - d.y0) })
  if (!props.imageUrl) return null
  return (
    <div className={sect}>
      <div className={head}>
        <EyeOff className="h-4 w-4 text-red-700 dark:text-red-400" /> Yüz / plaka gizleme
        <span className="ml-auto text-[10px] font-normal text-emerald-700 dark:text-emerald-400">ücretsiz</span>
      </div>
      <p className="text-[10.5px] text-[rgb(var(--color-muted))]">Gizlenecek yerin üzerine fareyle kutu çizin (en fazla 6). Masumiyet karinesi ve mağdur gizliliği için kişinin yüzünü, plakayı, ev numarasını gizleyin.</p>
      <div
        ref={wrap}
        className="relative cursor-crosshair touch-none select-none overflow-hidden rounded-lg"
        onPointerDown={(e) => {
          if (boxes.length >= 6) return
          ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
          const p = at(e)
          setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y })
        }}
        onPointerMove={(e) => {
          if (!drag) return
          const p = at(e)
          setDrag({ ...drag, x1: p.x, y1: p.y })
        }}
        onPointerUp={() => {
          if (!drag) return
          const b = norm(drag)
          setDrag(null)
          if (b.w > 0.02 && b.h > 0.02) props.patch((x) => ({ ...x, blur: [...(x.blur ?? []), b].slice(0, 6) }))
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={props.imageUrl} alt="" draggable={false} className="block w-full" />
        {[...boxes, ...(drag ? [norm(drag)] : [])].map((b, i) => (
          <span
            key={i}
            className={cn('absolute border-2 border-red-500', props.scene.blurMode === 'bulanik' ? 'rounded-[50%] backdrop-blur-md' : 'backdrop-blur-sm')}
            style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%`, background: 'repeating-conic-gradient(rgba(255,255,255,0.18) 0 25%, rgba(0,0,0,0.25) 0 50%) 0 0 / 10px 10px' }}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {(['piksel', 'bulanik'] as const).map((m) => (
          <button key={m} type="button" onClick={() => props.patch((x) => ({ ...x, blurMode: m }))} className={cn(small, (props.scene.blurMode ?? 'piksel') === m && 'border-red-500 text-[rgb(var(--color-text))]')}>
            {m === 'piksel' ? 'Piksel' : 'Bulanık (oval)'}
          </button>
        ))}
        {boxes.length ? (
          <>
            <button type="button" className={small} onClick={() => props.patch((x) => ({ ...x, blur: (x.blur ?? []).slice(0, -1) }))}>Son kutuyu sil</button>
            <button type="button" className={small} onClick={() => props.patch((x) => ({ ...x, blur: [] }))}>Hepsini kaldır</button>
          </>
        ) : null}
        <span className="ml-auto text-[10px] text-[rgb(var(--color-muted))]">{boxes.length}/6 kutu</span>
      </div>
    </div>
  )
}

// ── sahne: hareketlendir (dudak senkronu) ───────────────────────────────────
export function SceneAnimPanel(props: {
  scene: StoryScene
  valid: boolean
  hasImage: boolean
  usage: AnimUsage
  busy: boolean
  speakerName: string | null
  onAnimate: (draft: boolean) => void
  onRemove: () => void
}) {
  const s = props.scene
  const sec = Math.min(20, Math.max(1, Math.ceil([...s.text].length / 14.5)))
  const u = props.usage
  const cost = (d: boolean) => (u ? (sec * (d ? u.draftPerSec : u.perSec)).toFixed(3).replace('.', ',') : '…')
  return (
    <div className={sect}>
      <div className={head}>
        <Clapperboard className="h-4 w-4 text-fuchsia-700 dark:text-fuchsia-400" /> Hareketlendir {props.speakerName ? '· dudak senkronu' : ''}
        <span className="ml-auto text-[10px] font-normal text-amber-700 dark:text-amber-300">ücretli · isteğe bağlı</span>
      </div>
      <p className="text-[10.5px] text-[rgb(var(--color-muted))]">
        {props.speakerName
          ? `Görseldeki ${props.speakerName} bu cümleyi konuşurken ağzı sesle eş zamanlı oynar.`
          : 'Görseldeki sahne hafifçe canlanır (insan, ışık, su), kamera yavaşça ilerler. Kimse konuşmaz.'}{' '}
        Fotoğraf/çizim hazır olmalı; cümle en fazla 20 sn.
      </p>
      {s.anim?.url && props.valid ? (
        <video src={s.anim.url} muted loop autoPlay playsInline className="mx-auto max-h-48 rounded-lg" />
      ) : null}
      {s.anim?.url && !props.valid ? <p className="text-[10.5px] text-amber-700 dark:text-amber-300">Cümle, ses ya da görsel değişti: eski klip kullanılmayacak; yeniden hareketlendirin.</p> : null}
      {u && !u.ready ? <p className="text-[10.5px] text-amber-700 dark:text-amber-300">Kapalı: Cloudflare anahtarı tanımlı değil.</p> : null}
      <div className="flex flex-wrap gap-1.5">
        <button type="button" disabled={props.busy || !props.hasImage || (u ? !u.ready : true)} onClick={() => props.onAnimate(true)} className={small} title="Düşük kalite önizleme">
          {props.busy ? <Loader2 className="mr-1 inline h-3 w-3 animate-spin" /> : <Wand2 className="mr-1 inline h-3 w-3" />}
          Taslak ~{cost(true)} $
        </button>
        <button type="button" disabled={props.busy || !props.hasImage || (u ? !u.ready : true)} onClick={() => props.onAnimate(false)} className={cn(small, 'border-fuchsia-500/60 text-fuchsia-700 dark:text-fuchsia-200')}>
          {props.busy ? <Loader2 className="mr-1 inline h-3 w-3 animate-spin" /> : <Wand2 className="mr-1 inline h-3 w-3" />}
          720p ~{cost(false)} $
        </button>
        {s.anim && props.valid ? <button type="button" onClick={props.onRemove} className={small}>Klibi kullanma</button> : null}
      </div>
      {u ? <p className="text-[10px] text-[rgb(var(--color-muted))]">Bu ay: {u.usd.toFixed(2).replace('.', ',')} / {u.budget} $ · ~{sec} sn sahne</p> : null}
    </div>
  )
}

/** Sahne denetçisine eklenen bütün yeni araçlar (iki editörde aynı). */
export function SceneTools(props: {
  scene: StoryScene
  patch: (fn: (s: StoryScene) => StoryScene) => void
  style: StoryStyle
  format: StoryFormat
  /** sahnenin fotoğrafı / çizimi (video sahnesinde null) */
  imageUrl: string | null
  isVideo: boolean
  autoMove: StillMove
  animValid: boolean
  animUsage: AnimUsage
  animBusy: boolean
  speakerName: string | null
  onAnimate: (draft: boolean) => void
}) {
  const s = props.scene
  return (
    <div className="space-y-2.5">
      <SceneGraphicEditor scene={s} patch={props.patch} style={props.style} format={props.format} />
      {!s.graphic && !props.isVideo ? <SceneMoveSelect scene={s} patch={props.patch} auto={props.autoMove} /> : null}
      {!s.graphic && !props.isVideo ? <SceneBlurEditor scene={s} patch={props.patch} imageUrl={props.imageUrl} /> : null}
      {!s.graphic && !props.isVideo && (s.visual.kind === 'ai' || s.visual.kind === 'asset') ? (
        <SceneAnimPanel
          scene={s}
          valid={props.animValid}
          hasImage={!!props.imageUrl}
          usage={props.animUsage}
          busy={props.animBusy}
          speakerName={props.speakerName}
          onAnimate={props.onAnimate}
          onRemove={() => props.patch((x) => ({ ...x, anim: null }))}
        />
      ) : null}
    </div>
  )
}
