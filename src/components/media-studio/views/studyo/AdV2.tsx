'use client'

/** REKLAM stüdyosu — V2 görünümü. Durum, kayıt ve sunucu çağrıları components/admin/adStudio/AdStudio içindedir. */
import type { ReactNode, RefObject } from 'react'
import { ArrowDown, ArrowUp, Clapperboard, Download, ImageIcon, Megaphone, Mic, Pause, Play, Plus, Trash2, Upload, Wand2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  AD_ASPECTS, AD_KINDS, AD_KIND_INFO, AD_LOOKS, AD_LOOK_INFO, AD_MUSIC, AD_MUSIC_INFO, AD_TEXT_STYLES, AD_TEXT_STYLE_INFO, AD_TONES, AD_TONE_INFO, AD_VOICES, AD_VOICE_IDS, LOGO_POSITIONS, TEXT_POSITIONS, VIDEO_SOUNDS, VIDEO_SOUND_LABEL,
  adTotalMs, fitTarget, isLowResMedia, ribbonFor, usesOwnMusic,
  type AdKind, type AdLook, type AdProject, type AdScene, type AdTextStyle, type AdVoiceId,
} from '@/lib/adStudio/adModel'
import { Button, EmptyState, Field, IconButton, Note, OverflowMenu, Pill, PreviewStage, Progress, Segmented, Thumb, Toggle, btn } from './kit'
import { Choices, ColorPicker, ListenButton, Range, Section, Select, Stage, StudioHome } from './parts'

type Patch = (p: Partial<AdProject>) => void
type Sample = (p: { style: AdTextStyle; accent: string; text?: string; small?: boolean; size?: number }) => ReactNode
const sec = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} sn`
const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`
const opt = <T extends string>(ids: readonly T[], label: (x: T) => string) => ids.map((id) => ({ id, label: label(id) }))
const PALETTE = ['#ff5a1f', '#e11d48', '#facc15', '#22d3ee', '#2563eb', '#16a34a', '#d4af37', '#ffffff']
export const AD_RATIO = { '9:16': 9 / 16, '4:5': 4 / 5, '1:1': 1, '16:9': 16 / 9 } as const
const LOGO_NAME = (p: string) => ({ 'sag-ust': 'Sağ üst', 'sol-ust': 'Sol üst', 'sag-alt': 'Sağ alt', 'sol-alt': 'Sol alt' })[p] ?? p

export function AdHomeV2({ ads, error, onRetry, onCreate, onOpen }: { ads: AdProject[] | null; error: string | null; onRetry: () => void; onCreate: (k: AdKind) => void; onOpen: (id: string) => void }) {
  return (
    <StudioHome
      id="reklam"
      listTitle="Reklamlar"
      icon={Megaphone}
      emptyTitle="Henüz reklam yok"
      emptyText="Soldan reklam türünü seçerek ilkini oluşturun."
      error={error}
      onRetry={onRetry}
      onOpen={onOpen}
      items={ads?.map((a) => ({ id: a.id, title: a.title, meta: `${AD_KIND_INFO[a.kind].label} · ${AD_LOOK_INFO[a.look].label}`, cover: a.render.coverUrl ?? a.media.find((m) => m.kind === 'image')?.url ?? null, ready: a.render.status === 'ready', at: a.updatedAt })) ?? null}
      start={{
        title: 'Yeni reklam',
        content: (
          <div className="space-y-2 p-4">
            {AD_KINDS.map((k) => (
              <button key={k} type="button" onClick={() => onCreate(k)} className="st-tile flex w-full items-center gap-3 p-3">
                <span className="min-w-0 flex-1"><span className="st-h3 block">{AD_KIND_INFO[k].label}</span><span className="st-meta mt-0.5 block">{AD_KIND_INFO[k].desc}</span></span>
                <Plus className="h-[18px] w-[18px] shrink-0 text-[rgb(var(--st-brand-ink))]" aria-hidden="true" />
              </button>
            ))}
            <p className="st-meta pt-2">Reklamda NaHaber logosu ve kapanışı bulunmaz; sonda yalnız firmanın kartı görünür.</p>
          </div>
        ),
      }}
    />
  )
}

/* ── sol: medya ────────────────────────────────────────────────────────── */
export function AdMediaPane({ ad, patch, input, pct, add, move }: { ad: AdProject; patch: Patch; input: RefObject<HTMLInputElement | null>; pct: number | null; add: (f: FileList | null) => Promise<unknown>; move: (i: number, d: number) => void }) {
  const set = (id: string, p: Partial<AdProject['media'][number]>) => patch({ media: ad.media.map((x) => (x.id === id ? { ...x, ...p } : x)) })
  return (
    <div className="flex min-h-full flex-col">
      <input ref={input} type="file" accept="video/*,image/*" multiple hidden onChange={(e) => void add(e.target.files).finally(() => (e.target.value = ''))} />
      {!ad.media.length ? (
        <EmptyState icon={Clapperboard} title="Medya ekleyin" text="Firmanın videosu ya da ürün fotoğrafları. Birden fazla dosya sırayla birleşir." action={<Button variant="primary" icon={Upload} busy={pct !== null} onClick={() => input.current?.click()}>{pct !== null ? `%${pct}` : 'Dosya seç'}</Button>} />
      ) : (
        <>
          <ol className="flex-1 divide-y divide-[rgb(var(--border-subtle))]">
            {ad.media.map((m, i) => (
              <li key={m.id} className="space-y-2 py-3 pl-4 pr-2">
                <div className="flex items-center gap-3">
                  <Thumb src={m.kind === 'image' ? m.url : null} icon={m.kind === 'video' ? Clapperboard : ImageIcon} className="h-11 w-16 shrink-0 rounded-md" />
                  <span className="min-w-0 flex-1"><span className="st-h3 block truncate">{m.name}</span><span className="st-meta block truncate">{m.kind === 'video' ? `Video ${mmss(m.durationMs ?? 0)} · ${m.hasAudio ? 'sesli' : 'sessiz'}` : 'Görsel'}</span></span>
                  <OverflowMenu label={`${m.name}: işlemler`} items={[{ label: 'Yukarı taşı', icon: ArrowUp, disabled: !i, onSelect: () => move(i, -1) }, { label: 'Aşağı taşı', icon: ArrowDown, disabled: i === ad.media.length - 1, onSelect: () => move(i, 1) }, { label: 'Kaldır', icon: Trash2, danger: true, onSelect: () => patch({ media: ad.media.filter((x) => x.id !== m.id) }) }]} />
                </div>
                <div className="flex items-center gap-2 text-[13px]">
                  {m.kind === 'video' ? <label className="flex items-center gap-2">Başla<input type="number" min={0} step={0.5} value={m.inMs / 1000} onChange={(e) => set(m.id, { inMs: Math.round(Number(e.target.value) * 1000) })} className="st-input h-8 w-[68px] px-2" /></label> : null}
                  <label className="flex items-center gap-2">{m.kind === 'video' ? 'Bitir' : 'Süre'}<input type="number" min={0.5} step={0.5} value={m.outMs / 1000} onChange={(e) => set(m.id, { outMs: Math.round(Number(e.target.value) * 1000) })} className="st-input h-8 w-[68px] px-2" /></label>
                  <span className="st-meta">sn</span>
                </div>
                {isLowResMedia(m) ? <Note tone="warn">Düşük çözünürlük ({m.width}×{m.height}). Sıkıştırılmış bir kopya olabilir; telefondaki asıl videoyu yükleyin.</Note> : null}
              </li>
            ))}
          </ol>
          <div className="sticky bottom-0 space-y-2 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-3">
            {pct !== null ? <Progress value={pct} label="Yükleniyor" /> : null}
            <div className="flex items-center justify-between gap-2"><span className="st-h3">Toplam {mmss(adTotalMs(ad))}</span><Button size="sm" icon={Plus} disabled={pct !== null} onClick={() => input.current?.click()}>{pct !== null ? `%${pct}` : 'Medya ekle'}</Button></div>
          </div>
        </>
      )}
    </div>
  )
}

/* ── sağ: adımlar ──────────────────────────────────────────────────────── */
export function AdFormatV2({ ad, patch }: { ad: AdProject; patch: Patch }) {
  return (
    <div>
      <Section title="Reklam türü"><Select label="Reklam türü" value={ad.kind} onChange={(kind) => patch({ kind })} options={opt(AD_KINDS, (k) => AD_KIND_INFO[k].label)} /></Section>
      <Section title="Video biçimi">
        <Choices label="Video biçimi" cols={2} value={ad.aspect} onChange={(aspect) => patch({ aspect })} options={AD_ASPECTS.map((a) => ({ id: a, label: a, desc: a === '9:16' ? 'Reels, hikâye' : a === '4:5' ? 'Gönderi' : a === '1:1' ? 'Kare' : 'YouTube, TV' }))} />
        <Field label="Medya yerleşimi"><Select label="Medya yerleşimi" value={ad.fit} onChange={(fit) => patch({ fit })} options={[{ id: 'cover', label: 'Kadrajı doldur' }, { id: 'blur', label: 'Tamamı görünsün, bulanık zemin' }]} /></Field>
        <Field label="Videonun kendi sesi"><Select label="Videonun kendi sesi" value={ad.videoSound} onChange={(videoSound) => patch({ videoSound })} options={opt(VIDEO_SOUNDS, (v) => VIDEO_SOUND_LABEL[v])} /></Field>
      </Section>
    </div>
  )
}
export function AdTemplateV2({ ad, patch, applyLook, thumb }: { ad: AdProject; patch: Patch; applyLook: (l: AdLook) => void; thumb: (l: AdLook) => ReactNode }) {
  const own = usesOwnMusic(ad)
  const rib = ribbonFor({ ...ad, ribbonOn: true })
  const bed = AD_MUSIC_INFO[ad.music].bed
  return (
    <div>
      <Section title="Görünüm şablonu" hint="Renk tonunu, geçişleri, yazı stilini ve müziği birlikte ayarlar.">
        <Choices label="Görünüm şablonu" cols={2} value={ad.look} onChange={applyLook} options={AD_LOOKS.map((l) => ({ id: l, label: AD_LOOK_INFO[l].label, desc: AD_LOOK_INFO[l].desc, art: thumb(l), badge: AD_KIND_INFO[ad.kind].look === l ? 'Önerilen' : undefined }))} />
        {AD_LOOK_INFO[ad.look].deco.kind === 'ribbon' || AD_KIND_INFO[ad.kind].ribbon ? <Toggle label={`Köşe şeridi${rib?.kind === 'ribbon' ? `: ${rib.text}` : ''}`} checked={ad.ribbonOn} onChange={(ribbonOn) => patch({ ribbonOn })} /> : null}
      </Section>
      <Section title="Fon müziği" hint={own ? undefined : 'Seslendirme konuşurken kendiliğinden kısılır.'}>
        {own ? <Note>Videonun kendi müziği çalıyor; üzerine fon müziği eklenmez. Değiştirmek için «Video» adımında videonun sesini kapatın.</Note> : (
          <div className="flex gap-2"><Select label="Fon müziği" value={ad.music} onChange={(music) => patch({ music })} options={opt(AD_MUSIC, (m) => AD_MUSIC_INFO[m].label)} />{bed ? <ListenButton key={bed} src={`/api/reels/music/${bed}`} label="Müziği dinle" /> : null}</div>
        )}
      </Section>
    </div>
  )
}
export function AdTextV2({ ad, patch, voiced, aligning, align, make, set }: { ad: AdProject; patch: Patch; voiced: boolean; aligning: boolean; align: () => void; make: () => void; set: (id: string, p: Partial<AdScene>) => void }) {
  return (
    <div>
      <Section title="Reklam metni" hint="Seslendirme bu metni okur. Üç nokta duraklama verir.">
        <textarea aria-label="Reklam metni" rows={7} value={ad.script} onChange={(e) => patch({ script: e.target.value })} placeholder={AD_KIND_INFO[ad.kind].sample} className="st-input" />
        <p className="st-meta flex flex-wrap justify-between gap-2"><span>{ad.script.length}/1500</span><span>Okuma ≈ {Math.round(ad.script.length / 14)} sn{ad.media.length ? ` · video ${mmss(adTotalMs(ad))}` : ''}</span></p>
      </Section>
      <Section title="Videodaki yazılar" hint={voiced ? 'Seslendirmedeki duraklamalara göre zamanlanır.' : undefined}>
        <Toggle label="Yazıları göster" checked={ad.textOn} onChange={(textOn) => patch({ textOn })} />
        <div className="flex flex-wrap gap-2">
          <Button icon={Wand2} onClick={make}>Metinden oluştur</Button>
          {voiced ? <Button icon={Mic} busy={aligning} disabled={!ad.scenes.length} onClick={align}>Sesle eşleştir</Button> : null}
        </div>
        {ad.textOn ? (
          <ol className="divide-y divide-[rgb(var(--border-subtle))]">
            {ad.scenes.map((s, i) => (
              <li key={s.id} className="space-y-2 py-3">
                <span className="flex items-center gap-2">
                  <span className="w-5 shrink-0 text-center text-[13px] font-bold tabular-nums text-[rgb(var(--color-muted))]">{i + 1}</span>
                  <input aria-label={`${i + 1}. yazı`} value={s.text} onChange={(e) => set(s.id, { text: e.target.value })} className="st-input" />
                  <IconButton icon={Trash2} label="Yazıyı sil" onClick={() => patch({ scenes: ad.scenes.filter((x) => x.id !== s.id) })} />
                </span>
                <span className="flex flex-wrap items-center gap-3 pl-7 text-[13px]">
                  <label className="flex items-center gap-2">Başla<input type="number" step={0.1} min={0} value={s.startMs / 1000} onChange={(e) => set(s.id, { startMs: Math.round(Number(e.target.value) * 1000) })} className="st-input h-8 w-[72px] px-2" /></label>
                  <label className="flex items-center gap-2">Bitir<input type="number" step={0.1} min={0} value={s.endMs / 1000} onChange={(e) => set(s.id, { endMs: Math.round(Number(e.target.value) * 1000) })} className="st-input h-8 w-[72px] px-2" /></label>
                  {ad.textStyle === 'vurgu' ? <label className="flex items-center gap-2">Vurgu<input value={s.emphasis} placeholder="son kelime" onChange={(e) => set(s.id, { emphasis: e.target.value })} className="st-input h-8 w-28 px-2" /></label> : null}
                </span>
              </li>
            ))}
          </ol>
        ) : null}
        {ad.textOn ? <Button size="sm" icon={Plus} onClick={() => {
          const last = ad.scenes[ad.scenes.length - 1]
          const st = last ? last.endMs + 100 : 500
          patch({ scenes: [...ad.scenes, { id: `s${Date.now().toString(36)}`, text: 'Yeni yazı', startMs: st, endMs: st + 3000, emphasis: '' }] })
        }}>Yazı ekle</Button> : null}
      </Section>
    </div>
  )
}
export function AdVoiceV2({ ad, patch, busy, sample, listen, generate, current, textOk, estUsd }: { ad: AdProject; patch: Patch; busy: boolean; sample: string | null; listen: (v: AdVoiceId) => void; generate: () => void; current: boolean; textOk: boolean; estUsd: number }) {
  const target = fitTarget(ad)
  const v = ad.voice
  if (!ad.voiceOn)
    return <Section title="Seslendirme"><Toggle label="Seslendirme olsun" checked={false} onChange={(voiceOn) => patch({ voiceOn })} /><p className="st-meta">Reklamda yalnız müzik ve videonun kendi sesi duyulur.</p></Section>
  return (
    <div>
      <Section title="Seslendirme">
        <Toggle label="Seslendirme olsun" checked onChange={(voiceOn) => patch({ voiceOn })} />
        <ul className="space-y-2">
          {AD_VOICE_IDS.map((id) => (
            <li key={id} data-selected={ad.voiceId === id} className="st-tile flex items-center pr-2">
              <button type="button" aria-pressed={ad.voiceId === id} onClick={() => patch({ voiceId: id })} className="flex min-w-0 flex-1 items-center gap-3 p-3 text-left">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--st-navy))] text-[14px] font-bold text-white">{AD_VOICES[id].name[0]}</span>
                <span className="min-w-0"><span className="st-h3 block">{AD_VOICES[id].name} · {AD_VOICES[id].gender}</span><span className="st-meta block">{AD_VOICES[id].desc}</span></span>
              </button>
              <Button size="sm" variant="ghost" icon={Play} busy={sample === `${id}-${ad.tone}`} onClick={() => listen(id)}>Dinle</Button>
            </li>
          ))}
        </ul>
        <Field label="Ton"><Select label="Ton" value={ad.tone} onChange={(tone) => patch({ tone })} options={opt(AD_TONES, (t) => AD_TONE_INFO[t].label)} /></Field>
        <div className="grid grid-cols-2 gap-5">
          <Range label="Hız" text={ad.speed <= 0.92 ? 'Ağır' : ad.speed >= 1.08 ? 'Hızlı' : 'Normal'} min={0.85} max={1.15} step={0.05} value={ad.speed} onChange={(speed) => patch({ speed })} />
          <Range label="Başlangıç" text={sec(ad.voiceStartMs)} min={0} max={6000} step={100} value={ad.voiceStartMs} onChange={(voiceStartMs) => patch({ voiceStartMs })} />
        </div>
        <div><Toggle label="Video süresine uydur" checked={ad.fitToVideo} onChange={(fitToVideo) => patch({ fitToVideo })} /><p className="st-meta">{target ? `Konuşma ${mmss(target.startMs)} – ${mmss(target.endMs)}` : ad.fitToVideo ? 'Önce video ekleyin.' : 'Ses kendi hızında okunur.'}</p></div>
      </Section>
      <Section title="Ses dosyası" action={v ? <Pill tone={current ? 'ok' : 'warn'}>{current ? 'Güncel' : 'Yenilenmeli'}</Pill> : null} hint={`Ücretli ses · yaklaşık ${estUsd < 0.01 ? '0,01 $ altı' : `${estUsd.toFixed(2).replace('.', ',')} $`}. Aynı metin yeniden ücretlendirilmez.`}>
        {!ad.script.trim() ? <Note tone="warn">Önce «Metin» adımında reklam metnini yazın.</Note> : null}
        {v ? <><audio controls src={v.url} className="h-10 w-full" /><p className="st-meta">{current ? `${sec(v.durationMs)} · ${AD_VOICES[v.voice].name}, ${AD_TONE_INFO[v.tone].label}${v.tempo && v.rawDurationMs ? ` · hız %${Math.round(v.tempo * 100)}` : ''}` : textOk ? 'Video süresi ya da başlangıç değişti.' : 'Metin ya da ses seçimi değişti.'}</p></> : null}
        <Button icon={Mic} busy={busy} disabled={!ad.script.trim()} onClick={generate} className="w-full">{current ? 'Seslendirme güncel' : textOk ? 'Videoya uydur (ücretsiz)' : v ? 'Seslendirmeyi yenile' : 'Seslendirmeyi oluştur'}</Button>
      </Section>
    </div>
  )
}
export function AdStyleV2({ ad, patch, sample }: { ad: AdProject; patch: Patch; sample: Sample }) {
  return (
    <div>
      <Section title="Yazı stili">
        <Choices label="Yazı stili" cols={2} value={ad.textStyle} onChange={(textStyle) => patch({ textStyle })} options={AD_TEXT_STYLES.map((s) => ({ id: s, label: AD_TEXT_STYLE_INFO[s].label, desc: AD_TEXT_STYLE_INFO[s].desc, art: <span className="flex h-20 items-center justify-center bg-[rgb(var(--st-navy))]">{sample({ style: s, accent: ad.accent, size: 14 })}</span> }))} />
      </Section>
      <Section title="Yerleşim ve renk">
        <div className="flex items-center justify-between gap-3"><span className="st-h3">Yeri</span><Segmented label="Yeri" value={ad.textPos} onChange={(textPos) => patch({ textPos })} options={TEXT_POSITIONS.map((q) => ({ id: q, label: q === 'alt' ? 'Alt' : q === 'orta' ? 'Orta' : 'Üst' }))} /></div>
        <Range label="Büyüklük" text={String(ad.textSize)} min={44} max={100} step={2} value={ad.textSize} onChange={(textSize) => patch({ textSize })} />
        <ColorPicker label="Vurgu rengi" value={ad.accent} onChange={(accent) => patch({ accent })} palette={PALETTE} />
      </Section>
    </div>
  )
}
export function AdOutputV2(p: { ad: AdProject; patch: Patch; problem: string | null; busy: boolean; elapsed: number; pct: number | null; logoInput: RefObject<HTMLInputElement | null>; upLogo: (f: File | undefined) => Promise<unknown>; setCard: (c: Partial<AdProject['card']>) => void; render: () => void }) {
  const { ad, patch, setCard } = p
  const c = ad.card
  const out = ad.render.status === 'ready' && ad.render.outputUrl ? ad.render : null
  return (
    <div>
      <Stage to="foot"><Button variant="primary" icon={Clapperboard} disabled={!!p.problem} busy={p.busy} onClick={p.render}>{p.busy ? `Üretiliyor ${Math.round(p.elapsed / 1000)} sn` : out ? 'Yeniden üret' : 'Videoyu üret'}</Button></Stage>
      <Section title="Üretim" action={<Pill tone={p.problem ? 'warn' : 'ok'}>{p.problem ? 'Eksik var' : `${mmss(adTotalMs(ad))} · ${ad.aspect}`}</Pill>}>
        {p.problem ? <Note tone="warn">{p.problem}</Note> : null}
        {p.busy ? <Note>2–8 dakika sürebilir. Sayfa kapansa da video üretilir.</Note> : null}
        {ad.render.status === 'failed' ? <Note tone="err">Son deneme başarısız: {ad.render.error}</Note> : null}
        {out ? (
          <>
            <video src={out.outputUrl!} controls playsInline poster={out.coverUrl ?? undefined} className="max-h-[320px] w-full rounded-lg bg-[rgb(var(--st-navy))]" />
            <div className="flex flex-wrap gap-2">
              <a href={out.outputUrl!} download target="_blank" rel="noreferrer" className={btn()}><Download aria-hidden="true" /> MP4 indir</a>
              {out.coverUrl ? <a href={out.coverUrl} download target="_blank" rel="noreferrer" className={btn()}><ImageIcon aria-hidden="true" /> Kapak</a> : null}
            </div>
          </>
        ) : null}
      </Section>
      <Section title="Kapanış kartı" hint="Son saniyelerde firmanın bilgileri görünür.">
        <Toggle label="Kart göster" checked={c.enabled} onChange={(enabled) => setCard({ enabled })} />
        {c.enabled ? (
          <>
            <Field label="Firma adı"><input value={c.name} onChange={(e) => setCard({ name: e.target.value })} className="st-input" /></Field>
            <Field label="Slogan"><input value={c.slogan} onChange={(e) => setCard({ slogan: e.target.value })} className="st-input" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Telefon"><input value={c.phone} onChange={(e) => setCard({ phone: e.target.value })} className="st-input" /></Field>
              <Field label="Web ya da sosyal"><input value={c.web} onChange={(e) => setCard({ web: e.target.value })} className="st-input" /></Field>
            </div>
            <Field label="Adres"><input value={c.address} onChange={(e) => setCard({ address: e.target.value })} className="st-input" /></Field>
            <Range label="Kart süresi" text={sec(c.durationMs)} min={2000} max={8000} step={500} value={c.durationMs} onChange={(durationMs) => setCard({ durationMs })} />
          </>
        ) : null}
      </Section>
      <Section title="Firma logosu" hint="Köşede ve kapanış kartında görünür.">
        <input ref={p.logoInput} type="file" accept="image/*" hidden onChange={(e) => void p.upLogo(e.target.files?.[0]).finally(() => (e.target.value = ''))} />
        <div className="flex flex-wrap items-center gap-2">
          {ad.logoUrl ? <Thumb src={ad.logoUrl} icon={ImageIcon} fit="contain" className="h-10 w-20 rounded-lg" /> : null}
          <Button icon={Upload} busy={p.pct !== null} onClick={() => p.logoInput.current?.click()}>{ad.logoUrl ? 'Değiştir' : 'Logo yükle'}</Button>
          {ad.logoUrl ? <IconButton icon={Trash2} label="Logoyu kaldır" onClick={() => patch({ logoUrl: null })} /> : null}
        </div>
        {ad.logoUrl ? <Field label="Yeri"><Select label="Logo yeri" value={ad.logoPos} onChange={(logoPos) => patch({ logoPos })} options={opt(LOGO_POSITIONS, LOGO_NAME)} /></Field> : null}
      </Section>
    </div>
  )
}

/* ── orta: oynatıcı ────────────────────────────────────────────────────── */
export function AdPreviewV2({ ad, frame, playing, toggle, now, total, can }: { ad: AdProject; frame: ReactNode; playing: boolean; toggle: () => void; now: number; total: number; can: boolean }) {
  return (
    <PreviewStage
      ratio={AD_RATIO[ad.aspect]}
      frameClassName={cn('shadow-lg')}
      className="max-lg:h-[60dvh]"
      footer={
        <div className="st-panel flex w-full shrink-0 items-center gap-3 px-3 py-2">
          <IconButton icon={playing ? Pause : Play} label={playing ? 'Durdur' : 'Oynat'} disabled={!can} onClick={toggle} className="bg-[rgb(var(--color-brand))] text-white hover:bg-[rgb(var(--color-brand))] hover:text-white" />
          <div className="min-w-0 flex-1"><Progress value={total ? (now / total) * 100 : 0} label="Oynatma" /></div>
          <span className="text-[13px] tabular-nums">{mmss(now)} / {mmss(total)}</span>
          <span className="st-meta max-sm:hidden">Yaklaşık, müziksiz</span>
        </div>
      }
    >
      {frame}
    </PreviewStage>
  )
}
