'use client'

/** Sahne editörünün sol paneli: medya, anlatım, ses, görünüm ve AI. Bütün işlemler useStoryStudio'dadır. */
import { useRef, useState } from 'react'
import { AudioLines, ExternalLink, FileText, Film, Image as ImageIcon, Newspaper, Palette, Play, Plus, Search, Sparkles, Upload, X, type LucideIcon } from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import type { StoryStudio } from '@/components/admin/social/StoryStudioPro'
import { ReelsVideoPicker } from '@/components/admin/social/ReelsVideoPicker'
import { MOTION_INFO, MOTION_PACKS, type MotionPack } from '@/lib/story/storyMotion'
import { SCRIPT_MAX, STYLE_THEME, TARGET_MINUTES, TOPIC_MAX, type TargetMin } from '@/lib/story/storyProject'
import { btn, Button, EmptyState, Field, Pill, Progress, Segmented, Thumb, Toggle } from '../../ui'
import { clock, Fold, MusicField, StylePicker, VoiceSelect } from './parts'

export type StoryTool = 'media' | 'script' | 'sound' | 'look' | 'ai'
const TOOLS: ReadonlyArray<[StoryTool, string, LucideIcon]> = [
  ['media', 'Medya', ImageIcon],
  ['script', 'Anlatım', FileText],
  ['sound', 'Ses', AudioLines],
  ['look', 'Görünüm', Palette],
  ['ai', 'AI', Sparkles],
]
const LENGTHS = TARGET_MINUTES.map((t) => ({ id: String(t), label: `${t} dk` }))
const usd = (n: number) => `${n.toFixed(2).replace('.', ',')} $`

export function StoryTools({ S, tool, setTool }: { S: StoryStudio; tool: StoryTool; setTool: (t: StoryTool) => void }) {
  const Body = { media: Media, script: Script, sound: Sound, look: Look, ai: AiTool }[tool]
  return (
    <div className="flex h-full min-h-0">
      <nav aria-label="Araçlar" className="flex w-[72px] shrink-0 flex-col gap-1 overflow-y-auto border-r border-[rgb(var(--border-subtle))] p-1.5">
        {TOOLS.map(([id, label, Icon]) => (
          <button key={id} type="button" aria-pressed={tool === id} onClick={() => setTool(id)} className={cn('flex h-14 shrink-0 flex-col items-center justify-center gap-1 rounded-lg text-[12px] font-semibold', tool === id ? 'bg-[rgb(var(--st-brand-soft))] text-[rgb(var(--st-brand-ink))]' : 'text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--color-surface))]')}>
            <Icon className="h-5 w-5" aria-hidden="true" />
            {label}
          </button>
        ))}
      </nav>
      <div key={tool} className="st-scroll min-h-0 min-w-0 flex-1 overflow-y-auto p-4"><Body S={S} /></div>
    </div>
  )
}

function Media({ S }: { S: StoryStudio }) {
  const file = useRef<HTMLInputElement>(null)
  const [hot, setHot] = useState(false)
  const { p, cur, selIdx } = S
  const assets = p?.assets ?? []
  return (
    <div className="space-y-4">
      <input ref={file} type="file" multiple hidden accept="image/*,video/mp4,video/quicktime,video/webm,video/x-m4v,.mp4,.mov,.webm,.m4v" onChange={(e) => void S.uploadImages(e.target.files).finally(() => { if (file.current) file.current.value = '' })} />
      <button
        type="button"
        onClick={() => file.current?.click()}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) (e.preventDefault(), setHot(true))
        }}
        onDragLeave={() => setHot(false)}
        onDrop={(e) => (e.preventDefault(), setHot(false), void S.uploadImages(e.dataTransfer.files))}
        className={cn('flex w-full items-center gap-3 rounded-lg border border-dashed p-3 text-left', hot ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--st-brand-soft))]' : 'border-[rgb(var(--border-strong))] hover:bg-[rgb(var(--bg-subtle))]')}
      >
        <Upload className="h-5 w-5 shrink-0 text-[rgb(var(--color-brand))]" aria-hidden="true" />
        <span className="min-w-0"><span className="st-h3 block">Dosya yükle</span><span className="st-meta block">Fotoğraf 50, video 200 MB</span></span>
      </button>
      {Object.entries(S.uploads).map(([n, v]) => (
        <div key={n} className="space-y-1.5">
          <div className="flex justify-between gap-2 text-[13px]"><span className="truncate">{n}</span><span className="tabular-nums">%{v}</span></div>
          <Progress value={v} label={`${n} yükleniyor`} />
        </div>
      ))}
      {assets.length ? (
        <>
          <p className="st-meta">{cur ? `Tıkladığınız görüntü ${selIdx + 1}. sahneye yerleşir.` : 'Önce çizelgeden bir sahne seçin.'}</p>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-3">
            {assets.map((a) => {
              const used = S.useCount.get(a.id)
              const here = cur?.visual.kind === 'asset' && cur.visual.assetId === a.id
              return (
                <li key={a.id} className="group relative min-w-0" draggable onDragStart={(e) => (e.dataTransfer.setData('text/plain', a.id), S.setDrag({ kind: 'asset', id: a.id }))} onDragEnd={() => S.setDrag(null)}>
                  <button type="button" aria-pressed={here} title={a.description ?? a.describeError ?? a.name} onClick={() => (cur ? S.assignAsset(cur.id, a.id) : toast('Önce çizelgeden bir sahne seçin'))} className="st-tile block w-full">
                    <Thumb src={a.previewUrl} icon={a.kind === 'video' ? Film : ImageIcon} className="h-[72px] w-full">
                      {a.kind === 'video' ? <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 text-[12px] font-semibold leading-[18px] text-white">Video</span> : null}
                      {used ? <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 text-[12px] font-semibold leading-[18px] text-white">{used} sahne</span> : null}
                    </Thumb>
                    <span className={cn('block truncate px-2 py-1.5 text-[12px]', a.describeError && 'text-[rgb(var(--st-warn))]')}>{a.name}</span>
                  </button>
                  <button type="button" aria-label={`${a.name} görüntüsünü projeden çıkar`} title="Projeden çıkar" onClick={() => void S.removeAsset(a.id)} className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-md bg-black/65 text-white hover:bg-black/85 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100"><X className="h-4 w-4" aria-hidden="true" /></button>
                </li>
              )
            })}
          </ul>
        </>
      ) : (
        <EmptyState compact icon={ImageIcon} title="Henüz görüntü yok" text="Görüntüsü olmayan sahneleri AI çizer." className="px-0" />
      )}
      <Fold title="Video Kütüphanesinden ekle">
        <ReelsVideoPicker value={null} onChange={(v) => void S.addVideo(v)} />
      </Fold>
    </div>
  )
}

function Script({ S }: { S: StoryStudio }) {
  const { p, draft, scenes, sel, busy, total } = S
  return (
    <div className="space-y-4">
      {p?.newsId ? <a href={`/admin/news/${encodeURIComponent(p.newsId)}`} target="_blank" rel="noreferrer" className="st-link">Kaynak haberi aç <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /></a> : null}
      <Field label="Konu"><textarea value={draft.topic} onChange={(e) => S.setD({ topic: e.target.value })} rows={3} maxLength={TOPIC_MAX} className="st-input resize-y" /></Field>
      <Field label="Hazır metin" hint="Yazarsanız AI değiştirmez, yalnız sahnelere böler."><textarea value={draft.script} onChange={(e) => S.setD({ script: e.target.value })} rows={6} maxLength={SCRIPT_MAX} className="st-input resize-y" /></Field>
      <Button icon={Sparkles} disabled={!p || Boolean(busy)} onClick={() => void S.plan()} className="w-full">{scenes.length ? 'Sahneleri yeniden hazırla' : 'Sahneleri hazırla'}</Button>
      {scenes.length ? (
        <div>
          <span className="st-label">Şu anki anlatım <span className="font-normal text-[rgb(var(--color-muted))]">({clock(total)})</span></span>
          <ol className="-mx-2">
            {scenes.map((s, i) => (
              <li key={s.id}>
                <button type="button" aria-pressed={s.id === sel} onClick={() => S.setSel(s.id)} className={cn('flex w-full gap-2 rounded-lg px-2 py-2 text-left text-[13px] leading-[18px] hover:bg-[rgb(var(--color-surface))]', s.id === sel && 'bg-[rgb(var(--color-surface))] font-semibold')}>
                  <span className="w-5 shrink-0 text-right tabular-nums text-[rgb(var(--color-muted))]">{i + 1}</span>
                  <span>{s.text}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      <Fold title="Başka bir haberden yeni video">
        <form onSubmit={(e) => (e.preventDefault(), void S.searchNews(S.newsQ))} className="flex gap-2">
          <input value={S.newsQ} onChange={(e) => S.setNewsQ(e.target.value)} aria-label="Haber ara" placeholder="Haber başlığı" className="st-input" />
          <button type="submit" aria-label="Ara" className={cn(btn(), 'w-10 px-0')}><Search aria-hidden="true" /></button>
        </form>
        {S.newsHits && !S.newsHits.length ? <p className="st-meta">Haber bulunamadı.</p> : null}
        <ul className="-mx-1">
          {S.newsHits?.map((n) => (
            <li key={n.newsId}>
              <button type="button" disabled={Boolean(busy)} onClick={() => void S.fromNews(n.newsId)} className="flex w-full items-center gap-2.5 rounded-lg p-1 text-left hover:bg-[rgb(var(--color-surface))] disabled:opacity-50">
                <Thumb src={n.imageUrl} icon={Newspaper} className="h-11 w-14 shrink-0 rounded-md" />
                <span className="min-w-0"><span className="line-clamp-2 text-[13px] font-semibold leading-[17px]">{n.title}</span><span className="block truncate text-[12px] text-[rgb(var(--color-muted))]">{[n.category, n.city, n.hasVideo ? 'videolu' : null].filter(Boolean).join(' · ')}</span></span>
              </button>
            </li>
          ))}
        </ul>
      </Fold>
    </div>
  )
}

function Sound({ S }: { S: StoryStudio }) {
  const { draft } = S
  const rate = draft.voice.rate ?? 1
  return (
    <div className="space-y-4">
      <Field label="Seslendiren">
        <VoiceSelect voices={S.voices} value={draft.voice.name ?? ''} auto={draft.voice.name ? undefined : `Stüdyo sesi${S.studioVoice ? ` (${S.studioVoice.replace('tr-TR-Chirp3-HD-', '')})` : ''}`} onChange={(name) => S.setD({ voice: { ...draft.voice, name: name || null } })} />
      </Field>
      <Button icon={Play} busy={S.sampling} onClick={() => void S.playSample()} className="w-full">Sesi dinle</Button>
      <Field label={`Konuşma hızı: ${rate.toFixed(2).replace('.', ',')}×`}><input type="range" min={0.8} max={1.3} step={0.05} value={rate} onChange={(e) => S.setD({ voice: { ...draft.voice, rate: Number(e.target.value) } })} className="st-range" /></Field>
      <div className="space-y-4 border-t border-[rgb(var(--border-subtle))] pt-4">
        <MusicField value={draft.music} onChange={(m) => m && S.setD({ music: m })} hint={STYLE_THEME[draft.style].defaults?.music === draft.music ? 'Türün önerilen müziği; konuşurken kısılır.' : 'Konuşurken kendiliğinden kısılır.'} />
        <Toggle label="Efekt sesleri" checked={draft.sfx} onChange={(sfx) => S.setD({ sfx })} />
      </div>
    </div>
  )
}

function Look({ S }: { S: StoryStudio }) {
  const { draft } = S
  const cast = S.cast
  return (
    <div className="space-y-5">
      <StylePicker value={draft.style} onChange={S.changeStyle} plain />
      <div><span className="st-label">Hedef süre</span><Segmented label="Hedef süre" options={LENGTHS} value={String(draft.targetMin)} onChange={(v) => S.changeTarget(Number(v) as TargetMin)} className="flex w-full [&>button]:flex-1 [&>button]:justify-center [&>button]:px-1" /></div>
      <Field label="Üst etiket" hint="Videonun tepesinde durur."><input value={draft.seriesLabel} maxLength={32} onChange={(e) => S.setD({ seriesLabel: e.target.value })} className="st-input" /></Field>
      <Field label="Hareket dili" hint={MOTION_INFO[draft.motion].hint}>
        <select className="st-input" value={draft.motion} onChange={(e) => S.setD({ motion: e.target.value as MotionPack })}>
          {MOTION_PACKS.map((m) => <option key={m} value={m}>{m === 'otomatik' ? `Otomatik: ${MOTION_INFO[S.pack].label}` : MOTION_INFO[m].label}</option>)}
        </select>
      </Field>
      <Fold title="Karakterler" hint={draft.characterIds.length ? `${draft.characterIds.length} / 4` : undefined} defaultOpen={draft.characterIds.length > 0}>
        {cast.length ? (
          <>
            <p className="st-meta">AI seçtiğiniz karakterlerle diyalog yazar; konuşanın kendi sesi kullanılır.</p>
            <div className="flex flex-wrap gap-2">
              {cast.map((x) => {
                const on = draft.characterIds.includes(x.id)
                return (
                  <button key={x.id} type="button" aria-pressed={on} disabled={!on && draft.characterIds.length >= 4} onClick={() => S.setD({ characterIds: on ? draft.characterIds.filter((y) => y !== x.id) : [...draft.characterIds, x.id].slice(0, 4) })} className="st-chip h-9 pl-1 disabled:opacity-45">
                    <Thumb src={x.image?.url} icon={ImageIcon} className="h-7 w-7 rounded-md [&>svg]:h-4 [&>svg]:w-4" /> {x.name}
                  </button>
                )
              })}
            </div>
            {draft.characterIds.length ? (
              <Field label="Karakterlerin çizimi" hint={draft.imageMode === 'karakterli' ? `Sahnenin içinde çizilir; ücretlidir${S.usage?.charPrice ? `, sahne başı yaklaşık ${S.usage.charPrice.toFixed(3).replace('.', ',')} $` : ''}.` : 'Onaylı görsel, ücretsiz arka planın üstüne yerleştirilir.'}>
                <select className="st-input" value={draft.imageMode} onChange={(e) => S.setD({ imageMode: e.target.value as 'ucretsiz' | 'karakterli' })}>
                  <option value="ucretsiz">Ücretsiz yerleştirme</option>
                  <option value="karakterli">Sahnenin içinde (ücretli)</option>
                </select>
              </Field>
            ) : null}
          </>
        ) : (
          <EmptyState compact icon={Plus} title="Onaylı karakter yok" className="px-0" action={<a href="/admin/karakter-studyosu" className={btn()}>Karakterleri aç</a>} />
        )}
      </Fold>
      <p className="st-meta border-t border-[rgb(var(--border-subtle))] pt-4">Her video nahaber.com kapanış kartıyla biter; kapatılamaz.</p>
    </div>
  )
}

function AiTool({ S }: { S: StoryStudio }) {
  const { p, scenes, missing, busy, usage, problem } = S
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h3 className="st-h3">Anlatım ve sahneler</h3>
        <p className="st-meta">Seçili türün diliyle yazar, görüntüleri uygun cümlelere yerleştirir.</p>
        <Button icon={Sparkles} disabled={!p || Boolean(busy)} onClick={() => void S.plan()} className="w-full">{scenes.length ? 'Yeniden hazırla' : 'Sahneleri hazırla'}</Button>
      </div>
      <div className="space-y-2 border-t border-[rgb(var(--border-subtle))] pt-4">
        <div className="flex items-center justify-between gap-2"><h3 className="st-h3">Eksik görseller</h3><Pill tone={missing.length ? 'warn' : 'ok'}>{missing.length ? `${missing.length} sahne` : 'Eksik yok'}</Pill></div>
        <p className="st-meta">{usage ? `${missing.length ? `Tahmini ${usd(missing.length * usage.price)}. ` : ''}Bu ay ${usd(usage.usd)} / ${usage.budget} $ kullanıldı.` : 'Görüntüsü olmayan sahneler için çizim üretir.'}</p>
        <Button icon={ImageIcon} disabled={!p || Boolean(busy) || !missing.length} onClick={() => void S.makeImages()} className="w-full">Eksikleri çiz</Button>
      </div>
      <p className="st-meta border-t border-[rgb(var(--border-subtle))] pt-4">{problem ? `Üretmeden önce: ${problem}` : 'Video üretilirken eksik görseller önce çizilir; bütçe yetmezse metin kartı kullanılır.'}</p>
    </div>
  )
}
