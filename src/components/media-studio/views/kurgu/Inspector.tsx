'use client'

/** KURGU V2 — sağ panel: seçili öğenin özellikleri; seçim yoksa proje ayarları. Yalnız motorun uyguladığı alanlar vardır. */
import { AlignCenterHorizontal, AlignCenterVertical, ArrowLeft, ArrowRight, BringToFront, Crop, FlipHorizontal, RotateCw, SendToBack, Type } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Fact } from '../../ui/Columns'
import { PeakMeter } from './PeakMeter'
import { cn } from '@/lib/utils'
import { trimAudio } from '@/lib/edit/audioEdit'
import { SCORE_LEADS, SCORE_LEAD_LABEL, SCORE_MOODS, SCORE_MOOD_LABEL, type Score, type ScoreLead, type ScoreMood } from '@/lib/edit/score'
import { AUDIO_SPEED_MAX, AUDIO_SPEED_MIN, FADE_MAX_MS, audioLenMs, fadesOf, ASPECTS, ASPECT_LABEL, CAPTION_MAX, FILTERS, FILTER_LABEL, MUSIC_LABEL, MUSIC_PRESETS, SFX, SFX_LABEL, TEXT_MAX, TEXT_STYLES, TEXT_STYLE_LABEL, TRANSITIONS, TRANSITION_LABEL, clipMs, type Aspect, type AudioItem, type EditAsset, type EditProject, type FilterPreset, type MusicPreset, type Sfx, type TextItem, type TextStyle, type Transition, type VideoClip } from '@/lib/edit/editProject'
import { sticker as stickerOf } from '@/lib/edit/stickers'
import { textPreset } from '@/lib/edit/textPresets'
import { videoEffect } from '@/lib/edit/videoEffects'
import { Button, Field, Note, Toggle } from '../../ui'
import { Choice, Group, Range, TextButton } from './controls'
import { isCaption } from './captions'
import { fmt, withEffect, type Draft, type Sel } from './shared'

/** Aynı alana art arda gelen değişiklikler tek geri alma adımıdır (`key`). */
export type Edit = (key: string, fn: (x: Draft) => Draft) => void

export interface InspectorProps {
  /** MERCEK: görüntüler sese göre dizili */
  synced?: boolean
  /** seçili klibin senaryodaki yeri ve kaynağı */
  origin?: { chapter: string; scene: string; source: string | null; rights: string; onSource: (() => void) | null } | null
  p: EditProject
  d: Draft
  assets: Map<string, EditAsset>
  sel: Sel
  total: number
  edit: Edit
  /** sesin hızı; `follow`: görüntü ve yazılar da uyar */
  onSpeed: (id: string, speed: number, follow: boolean) => void
  onCrop: (clipId: string) => void
  onOpenEffects: (tab: 'efekt' | 'gecis' | 'filtre') => void
  onOpenTexts: (tab: 'sablon' | 'cikartma') => void
}

export const inspectorTitle = (d: Draft, sel: Sel): string => {
  if (sel?.kind === 'clip' && d.clips.some((c) => c.id === sel.id)) return 'Seçili klip'
  const x = sel?.kind === 'text' ? d.texts.find((c) => c.id === sel.id) : undefined
  if (x) return x.sticker ? 'Çıkartma' : isCaption(x) ? 'Altyazı' : 'Yazı'
  const a = sel?.kind === 'audio' ? d.audio.find((c) => c.id === sel.id) : undefined
  return a ? (a.kind === 'music' ? 'Müzik' : a.kind === 'sfx' ? 'Ses efekti' : 'Seslendirme') : 'Proje ayarları'
}

export function Inspector(p: InspectorProps) {
  const { d, sel } = p
  const clip = sel?.kind === 'clip' ? d.clips.find((c) => c.id === sel.id) : undefined
  const text = sel?.kind === 'text' ? d.texts.find((c) => c.id === sel.id) : undefined
  const audio = sel?.kind === 'audio' ? d.audio.find((c) => c.id === sel.id) : undefined
  if (clip) return <ClipProps {...p} c={clip} />
  if (text) return <TextProps {...p} x={text} />
  if (audio) return <AudioProps {...p} a={audio} />
  return <ProjectProps {...p} />
}

const swap = <T,>(list: T[], from: number, to: number): T[] => {
  if (to < 0 || to >= list.length) return list
  const arr = [...list]
  const [m] = arr.splice(from, 1)
  arr.splice(to, 0, m!)
  return arr
}

function ClipProps({ d, assets, c, edit, onCrop, onOpenEffects, synced, origin }: InspectorProps & { c: VideoClip }) {
  const asset = assets.get(c.assetId)
  const video = asset?.kind === 'video'
  const i = d.clips.findIndex((x) => x.id === c.id)
  const upd = (v: Partial<VideoClip>) => edit(`${c.id}:${Object.keys(v).join()}`, (x) => ({ ...x, clips: x.clips.map((k) => (k.id === c.id ? { ...k, ...v } : k)) }))
  const all = (v: Partial<VideoClip>, skipFirst = false) => edit('', (x) => ({ ...x, clips: x.clips.map((k, n) => (skipFirst && !n ? k : { ...k, ...v })) }))
  const fx = videoEffect(c.effect)
  return (
    <div key={c.id}>
      <div className="flex items-center gap-2 border-b border-[rgb(var(--border-subtle))] px-4 py-3">
        <p className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold text-[rgb(var(--color-text))]" title={asset?.name}>{asset?.name ?? 'Medya bulunamadı'}</span>
          <span className="st-meta tabular-nums">{i + 1}. klip · {video ? 'Video' : 'Görsel'} · {fmt(clipMs(c))}</span>
        </p>
        {synced ? null : <>
        <button type="button" aria-label="Klibi öne al" title="Klibi öne al" disabled={i === 0} onClick={() => edit('', (x) => ({ ...x, clips: swap(x.clips, i, i - 1) }))} className="st-icon-btn"><ArrowLeft aria-hidden="true" /></button>
        <button type="button" aria-label="Klibi sona doğru al" title="Klibi sona doğru al" disabled={i === d.clips.length - 1} onClick={() => edit('', (x) => ({ ...x, clips: swap(x.clips, i, i + 1) }))} className="st-icon-btn"><ArrowRight aria-hidden="true" /></button>
        </>}
      </div>
      {origin ? (
        <div className="flex flex-col gap-2 border-b border-[rgb(var(--border-subtle))] px-4 py-3">
          <Fact label="Bölüm">{origin.chapter}</Fact>
          <Fact label="Sahne">{origin.scene}</Fact>
          <Fact label="Kaynak">{origin.source ?? 'Bağlı değil'}</Fact>
          <Fact label="Hak">{origin.rights}</Fact>
          {origin.onSource ? <Button size="sm" onClick={origin.onSource}>Kaynağı aç</Button> : null}
        </div>
      ) : null}
      <Group id="klip-yer" title="Konum ve boyut" open action={<TextButton onClick={() => edit('', (x) => ({ ...x, clips: x.clips.map((k) => (k.id === c.id ? { ...k, scale: 1, posX: 0, posY: 0, rotate: 0, flipH: false, crop: null } : k)) }))}>Sıfırla</TextButton>}>
        <Choice label="Çerçeveye yerleşim" cols={3} value={c.fit} onChange={(fit) => upd({ fit })} options={[['blur', 'Bulanık'], ['cover', 'Doldur'], ['contain', 'Sığdır']]} />
        <Range label="Ölçek" value={c.scale} min={0.3} max={4} step={0.01} k={100} unit="%" onChange={(v) => upd({ scale: v })} />
        <Range label="Yatay konum" value={c.posX} min={-1} max={1} step={0.01} k={100} onChange={(v) => upd({ posX: v })} />
        <Range label="Dikey konum" value={c.posY} min={-1} max={1} step={0.01} k={100} onChange={(v) => upd({ posY: v })} />
        <Range label="Döndür" value={c.rotate} min={-180} max={180} step={1} unit="°" onChange={(v) => upd({ rotate: Math.round(v) })} />
        <div className="grid grid-cols-3 gap-2">
          <Button size="sm" icon={Crop} aria-pressed={!!c.crop} className="px-1" onClick={() => onCrop(c.id)}>Kırp</Button>
          <Button size="sm" icon={RotateCw} className="px-1" onClick={() => upd({ rotate: ((c.rotate + 90 + 180) % 360) - 180 })}>90°</Button>
          <Button size="sm" icon={FlipHorizontal} aria-pressed={c.flipH} className={cn('px-1', c.flipH && 'border-[rgb(var(--color-brand))]')} onClick={() => upd({ flipH: !c.flipH })}>Ayna</Button>
        </div>
      </Group>
      <Group id="klip-sure" title={video ? 'Süre ve hız' : 'Süre'} open>
        {video ? (
          <>
            <Choice label="Hız" cols={4} value={c.speed} onChange={(speed) => upd({ speed })} options={[[0.5, '0,5×'], [1, '1×'], [1.5, '1,5×'], [2, '2×']]} />
            <Range label="Özel hız" value={c.speed} min={0.25} max={4} step={0.05} digits={2} unit="×" onChange={(v) => upd({ speed: Math.round(v * 100) / 100 })} />
            <p className="st-meta tabular-nums">Kaynaktan {fmt(c.inMs)} – {fmt(c.outMs)} kullanılıyor; çizelgede kenarından çekerek değiştirin.</p>
          </>
        ) : synced ? (
          <p className="st-meta">Süre sese göre ayarlı. Çizelgede kenarından çekerseniz yandaki görüntüyle paylaşılır.</p>
        ) : (
          <Range label="Ekranda kalma" value={c.outMs} min={500} max={15_000} step={100} k={0.001} digits={1} unit="sn" onChange={(v) => upd({ inMs: 0, outMs: Math.round(v) })} />
        )}
      </Group>
      {video ? (
        <Group id="klip-ses" title="Ses" open>
          <Range label="Ses düzeyi" value={c.mute ? 0 : c.volume} min={0} max={2} step={0.05} k={100} unit="%" onChange={(v) => upd({ volume: v, mute: v === 0 })} />
          <Toggle label="Sesi kapat" checked={c.mute} onChange={(mute) => upd({ mute, ...(!mute && c.volume === 0 ? { volume: 1 } : {}) })} />
        </Group>
      ) : null}
      <Group id="klip-gecis" title="Geçiş ve animasyon">
        {i > 0 ? (
          <Field label="Önceki klipten geçiş">
            <select className="st-input" value={c.transition} onChange={(e) => upd({ transition: e.target.value as Transition })}>
              {TRANSITIONS.map((t) => <option key={t} value={t}>{TRANSITION_LABEL[t]}</option>)}
            </select>
          </Field>
        ) : (
          <p className="st-meta">İlk klipte geçiş olmaz.</p>
        )}
        {i > 0 && d.clips.length > 2 ? <Button size="sm" onClick={() => all({ transition: c.transition }, true)}>Geçişi tüm kliplere uygula</Button> : null}
        {(['animIn', 'animOut'] as const).map((k) => (
          <div key={k}>
            <span className="st-label">{k === 'animIn' ? 'Giriş animasyonu' : 'Çıkış animasyonu'}</span>
            <Choice label={k === 'animIn' ? 'Giriş animasyonu' : 'Çıkış animasyonu'} cols={3} value={c[k]} onChange={(v) => upd({ [k]: v } as Partial<VideoClip>)} options={[['none', 'Yok'], ['fade', 'Belirme'], ['zoom', 'Yakınlaş']]} />
          </div>
        ))}
      </Group>
      <Group id="klip-renk" title="Renk" action={<TextButton onClick={() => upd({ filter: 'none', brightness: 0, contrast: 1, saturation: 1 })}>Sıfırla</TextButton>}>
        <Field label="Filtre">
          <select className="st-input" value={c.filter} onChange={(e) => upd({ filter: e.target.value as FilterPreset })}>
            {FILTERS.map((f) => <option key={f} value={f}>{FILTER_LABEL[f]}</option>)}
          </select>
        </Field>
        <Range label="Parlaklık" value={c.brightness} min={-0.5} max={0.5} step={0.01} k={100} onChange={(v) => upd({ brightness: v })} />
        <Range label="Kontrast" value={c.contrast} min={0.3} max={2} step={0.01} k={100} unit="%" onChange={(v) => upd({ contrast: v })} />
        <Range label="Doygunluk" value={c.saturation} min={0} max={3} step={0.01} k={100} unit="%" onChange={(v) => upd({ saturation: v })} />
        {d.clips.length > 1 ? <Button size="sm" onClick={() => all({ filter: c.filter, brightness: c.brightness, contrast: c.contrast, saturation: c.saturation })}>Rengi tüm kliplere uygula</Button> : null}
      </Group>
      <Group id="klip-efekt" title="Efekt" action={fx ? <TextButton onClick={() => edit('', (x) => ({ ...x, clips: x.clips.map((k) => (k.id === c.id ? withEffect(k, null) : k)) }))}>Kaldır</TextButton> : undefined}>
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-[14px] text-[rgb(var(--color-body))]">{fx?.label ?? 'Efekt yok'}</span>
          <Button size="sm" onClick={() => onOpenEffects('efekt')}>{fx ? 'Değiştir' : 'Efekt seç'}</Button>
        </div>
      </Group>
    </div>
  )
}

const COLORS = ['#FFFFFF', '#FFD400', '#D90F1C', '#111111', '#22D3EE'] as const
const COLOR_NAME: Record<string, string> = { '#FFFFFF': 'Beyaz', '#FFD400': 'Sarı', '#D90F1C': 'Kırmızı', '#111111': 'Siyah', '#22D3EE': 'Açık mavi' }

function TextProps({ d, x, edit, total, onOpenTexts }: InspectorProps & { x: TextItem }) {
  const upd = (v: Partial<TextItem>) => edit(`${x.id}:${Object.keys(v).join()}`, (dr) => ({ ...dr, texts: dr.texts.map((k) => (k.id === x.id ? { ...k, ...v } : k)) }))
  const st = stickerOf(x.sticker)
  const pr = textPreset(x.preset)
  const i = d.texts.findIndex((k) => k.id === x.id)
  const caps = d.texts.filter(isCaption)
  return (
    <div key={x.id}>
      {st ? (
        <div className="flex items-center justify-between gap-2 border-b border-[rgb(var(--border-subtle))] px-4 py-3">
          <span className="min-w-0 truncate text-[14px] font-semibold text-[rgb(var(--color-text))]">{st.label}</span>
          <Button size="sm" onClick={() => onOpenTexts('cikartma')}>Değiştir</Button>
        </div>
      ) : (
        <Group id="yazi-metin" title="Metin" open>
          <textarea aria-label="Metin" rows={3} value={x.text} maxLength={TEXT_MAX} onChange={(e) => upd({ text: e.target.value })} className="st-input" />
          {x.text.trim() ? null : <Note tone="warn">Boş metin kaydedilemez; bir şey yazın ya da öğeyi silin.</Note>}
        </Group>
      )}
      <Group id="yazi-stil" title={st ? 'Boyut' : 'Stil'} open>
        {st ? null : pr ? (
          <div className="flex items-center gap-1">
            <span className="min-w-0 flex-1 truncate text-[14px] text-[rgb(var(--color-body))]">Şablon: <b className="font-semibold text-[rgb(var(--color-text))]">{pr.label}</b></span>
            <TextButton onClick={() => upd({ preset: undefined })}>Kaldır</TextButton>
            <Button size="sm" onClick={() => onOpenTexts('sablon')}>Değiştir</Button>
          </div>
        ) : (
          <div className="flex items-end gap-2">
            <Field label="Görünüm" className="flex-1">
              <select className="st-input" value={x.style} onChange={(e) => upd({ style: e.target.value as TextStyle, preset: undefined })}>
                {TEXT_STYLES.map((s) => <option key={s} value={s}>{TEXT_STYLE_LABEL[s]}</option>)}
              </select>
            </Field>
            <Button icon={Type} onClick={() => onOpenTexts('sablon')}>Şablon</Button>
          </div>
        )}
        <Range label="Boyut" value={x.size} min={20} max={200} step={1} onChange={(v) => upd({ size: Math.round(v) })} />
        {st ? null : (
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Renk">
            <span className="mr-auto text-[13px] text-[rgb(var(--color-body))]">Renk</span>
            {COLORS.map((col) => {
              const on = x.color.toUpperCase() === col
              return (
                <button key={col} type="button" role="radio" aria-checked={on} aria-label={COLOR_NAME[col]} title={COLOR_NAME[col]} onClick={() => upd({ color: col })} className={cn('flex h-8 w-8 items-center justify-center rounded-lg border', on ? 'border-[rgb(var(--color-brand))] ring-1 ring-[rgb(var(--color-brand))]' : 'border-[rgb(var(--color-border))]')}>
                  <span className="h-5 w-5 rounded-full border border-black/20" style={{ background: col }} />
                </button>
              )
            })}
            <input type="color" aria-label="Özel renk" title="Özel renk" value={x.color} onChange={(e) => upd({ color: e.target.value.toUpperCase() })} className="h-8 w-9 cursor-pointer rounded-lg border border-[rgb(var(--color-border))] bg-transparent p-1" />
          </div>
        )}
        {isCaption(x) && caps.length > 1 ? (
          <Button size="sm" onClick={() => edit('', (dr) => ({ ...dr, texts: dr.texts.map((k) => (isCaption(k) ? { ...k, size: x.size, color: x.color, x: x.x, y: x.y } : k)) }))}>Görünümü tüm altyazılara uygula</Button>
        ) : null}
      </Group>
      <Group id="yazi-konum" title="Konum" open>
        <Range label="Yatay" value={x.x} min={0} max={1} step={0.01} k={100} unit="%" onChange={(v) => upd({ x: v })} />
        <Range label="Dikey" value={x.y} min={0} max={1} step={0.01} k={100} unit="%" onChange={(v) => upd({ y: v })} />
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" icon={AlignCenterHorizontal} className="px-1" onClick={() => upd({ x: 0.5 })}>Yatay ortala</Button>
          <Button size="sm" icon={AlignCenterVertical} className="px-1" onClick={() => upd({ y: 0.5 })}>Dikey ortala</Button>
          <Button size="sm" icon={BringToFront} className="px-1" disabled={i === d.texts.length - 1} onClick={() => edit('', (dr) => ({ ...dr, texts: swap(dr.texts, i, dr.texts.length - 1) }))}>En öne</Button>
          <Button size="sm" icon={SendToBack} className="px-1" disabled={i === 0} onClick={() => edit('', (dr) => ({ ...dr, texts: swap(dr.texts, i, 0) }))}>En arkaya</Button>
        </div>
      </Group>
      <Group id="yazi-zaman" title="Zaman">
        <Range label="Başlangıç" value={x.startMs} min={0} max={Math.max(total, x.endMs)} step={100} k={0.001} digits={1} unit="sn" onChange={(v) => upd({ startMs: Math.round(Math.min(v, x.endMs - 300)) })} />
        <Range label="Bitiş" value={x.endMs} min={0} max={Math.max(total, x.endMs) + 5000} step={100} k={0.001} digits={1} unit="sn" onChange={(v) => upd({ endMs: Math.round(Math.max(v, x.startMs + 300)) })} />
      </Group>
    </div>
  )
}

const SPEEDS = [[0.75, '0,75×'], [0.9, '0,9×'], [1, '1×'], [1.1, '1,1×'], [1.25, '1,25×'], [1.5, '1,5×']] as const
/** Sürgü bırakılınca uygulanır: her adımda 98 görüntü yeniden hesaplanmasın. */
function Speed({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  const done = () => v !== value && onChange(v)
  return (
    <>
      <Choice label="Hız" cols={3} options={SPEEDS} value={value} onChange={onChange} />
      <label className="block">
        <span className="flex justify-between text-[13px] text-[rgb(var(--color-body))]"><span>İnce ayar</span><span className="tabular-nums">{v.toFixed(2).replace('.', ',')}×</span></span>
        <input type="range" aria-label="Hız, ince ayar" aria-valuetext={`${v.toFixed(2).replace('.', ',')} kat`} min={AUDIO_SPEED_MIN} max={AUDIO_SPEED_MAX} step={0.05} value={v} onChange={(e) => setV(Math.round(Number(e.target.value) * 100) / 100)} onPointerUp={done} onKeyUp={done} onBlur={done} className="st-range mt-1.5 block" />
      </label>
    </>
  )
}

function AudioProps({ a, edit, total, assets, onSpeed, d }: InspectorProps & { a: AudioItem }) {
  const [follow, setFollow] = useState(true)
  const file = assets.get(a.assetId ?? '')?.durationMs ?? null
  const len = audioLenMs(a, file)
  const shown = len ?? Math.max(1000, total - a.startMs)
  const [fadeIn, fadeOut] = fadesOf(a, shown)
  const carries = a.kind === 'voice' && (d.clips.length > 0 || d.texts.length > 0)
  const setScore = (v: Partial<Score>) => upd({ score: { ...a.score!, ...v } })
  const upd = (v: Partial<AudioItem>) => edit(`${a.id}:${Object.keys(v).join()}`, (dr) => ({ ...dr, audio: dr.audio.map((k) => (k.id === a.id ? { ...k, ...v } : k)) }))
  const music = a.kind === 'music'
  const sfx = a.kind === 'sfx'
  return (
    <div key={a.id}>
      <Group id="ses-kaynak" title={music ? 'Parça' : sfx ? 'Efekt' : 'Okunan metin'} open>
        {a.score ? (
          <>
            <Field label="Ton">
              <select className="st-input" value={a.score.mood} onChange={(e) => setScore({ mood: e.target.value as ScoreMood })}>{SCORE_MOODS.map((m) => <option key={m} value={m}>{SCORE_MOOD_LABEL[m]}</option>)}</select>
            </Field>
            <Field label="Ezgi çalgısı">
              <select className="st-input" value={a.score.lead ?? 'piyano'} onChange={(e) => setScore({ lead: e.target.value as ScoreLead })}>{SCORE_LEADS.map((m) => <option key={m} value={m}>{SCORE_LEAD_LABEL[m]}</option>)}</select>
            </Field>
            <Range label="Tempo" value={a.score.tempo ?? 1} min={0.6} max={1.5} step={0.05} k={100} unit="%" onChange={(tempo) => setScore({ tempo })} />
            <Toggle label="Davul" checked={a.score.drums ?? !['agir', 'umut'].includes(a.score.mood)} onChange={(drums) => setScore({ drums })} />
          </>
        ) : music ? (
          a.assetId ? <p className="st-text">Yüklenen müzik dosyası</p> : (
            <select aria-label="Müzik" className="st-input" value={a.music ?? 'modern'} onChange={(e) => upd({ music: e.target.value as MusicPreset })}>
              {MUSIC_PRESETS.map((m) => <option key={m} value={m}>{MUSIC_LABEL[m]}</option>)}
            </select>
          )
        ) : sfx ? (
          <select aria-label="Ses efekti" className="st-input" value={a.sfx ?? SFX[0]} onChange={(e) => upd({ sfx: e.target.value as Sfx })}>
            {SFX.map((s) => <option key={s} value={s}>{SFX_LABEL[s]}</option>)}
          </select>
        ) : (
          <p className="st-text whitespace-pre-wrap">{a.text}</p>
        )}
        {a.score ? <p className="st-meta">Bu video için bestelendi. Yazılı tarif Ses bölümünün Müzik sekmesindedir.</p> : sfx || music ? null : <p className="st-meta">Metni değiştirmek için silip Ses bölümünden yeniden üretin.</p>}
      </Group>
      <Group id="ses-duzey" title="Ses ayarları" open>
        <Range label="Ses düzeyi" value={a.volume} min={0} max={2} step={0.05} k={100} unit="%" onChange={(v) => upd({ volume: v })} />
        {sfx ? null : (
          <>
            <Range label="Yumuşak giriş (fade in)" value={Math.round(fadeIn)} min={0} max={FADE_MAX_MS} step={100} k={0.001} digits={1} unit="sn" onChange={(v) => upd({ fadeInMs: Math.round(v) })} />
            <Range label="Yumuşak çıkış (fade out)" value={Math.round(fadeOut)} min={0} max={FADE_MAX_MS} step={100} k={0.001} digits={1} unit="sn" onChange={(v) => upd({ fadeOutMs: Math.round(v) })} />
          </>
        )}
        {music ? (
          <>
            <Toggle label="Konuşurken müziği kıs (ducking)" checked={!!a.duck} onChange={(v) => upd({ duck: v ? true : undefined })} />
            {a.duck && !d.audio.some((x) => x.kind === 'voice') ? <p className="st-meta">Projede seslendirme yok; şimdilik etkisi olmaz.</p> : null}
          </>
        ) : null}
        <PeakMeter url={a.assetId ? assets.get(a.assetId)?.url ?? null : a.sfx ? `/api/reels/sfx/${a.sfx}` : a.music ? `/api/reels/music/${a.music}` : null} volume={a.volume} durationMs={file} />
      </Group>
      {sfx || a.score ? null : (
        <Group id="ses-hiz" title="Hız" open>
          <Speed value={a.speed ?? 1} onChange={(v) => onSpeed(a.id, v, carries && follow)} />
          {carries ? <Toggle label="Görüntü ve yazılar sese uysun" checked={follow} onChange={setFollow} /> : null}
          <p className="st-meta">Sesin tonu değişmez.{len !== null ? ` Şu anki süre ${fmt(len)}.` : ''}{carries && !follow ? ' Kapalıyken görüntü ve altyazılar yerinde kalır, sesle eşleşmesi kayar.' : ''}</p>
        </Group>
      )}
      <Group id="ses-zaman" title="Zaman" open>
        <Range label="Başlangıç" value={a.startMs} min={0} max={Math.max(total, 1000)} step={100} k={0.001} digits={1} unit="sn" onChange={(v) => upd({ startMs: Math.round(v), ...(a.endMs === null ? {} : { endMs: Math.round(v) + (a.endMs - a.startMs) }) })} />
        {sfx || music ? null : (
          <>
            <Range label="Baştan kırp" value={a.inMs ?? 0} min={0} max={Math.max(a.inMs ?? 0, (file ?? 0) - 300)} step={100} k={0.001} digits={1} unit="sn" onChange={(v) => edit(`${a.id}:kirp`, (dr) => ({ ...dr, audio: dr.audio.map((k) => (k.id === a.id ? trimAudio(k, 'l', k.startMs + (v - (k.inMs ?? 0)) / (k.speed ?? 1), file) : k)) }))} />
            <p className="st-meta">Bölmek için çizgiyi istediğiniz yere getirip S tuşuna basın. Q sol, W sağ tarafı kırpar; parçaları çizelgede sürükleyebilirsiniz.</p>
          </>
        )}
        {music ? (
          <>
            <Toggle label="Video bitene kadar sürsün" checked={a.endMs === null} onChange={(v) => upd({ endMs: v ? null : Math.max(a.startMs + 300, Math.round(total)) })} />
            {a.endMs !== null ? <Range label="Bitiş" value={a.endMs} min={0} max={Math.max(total, a.endMs)} step={100} k={0.001} digits={1} unit="sn" onChange={(v) => upd({ endMs: Math.round(Math.max(v, a.startMs + 300)) })} /> : null}
          </>
        ) : null}
      </Group>
    </div>
  )
}

function ProjectProps({ p, d, total, edit }: InspectorProps) {
  return (
    <div>
      <Group id="proje-bicim" title="Biçim" open>
        <Field label="Video oranı">
          <select className="st-input" value={d.aspect} onChange={(e) => edit('', (x) => ({ ...x, aspect: e.target.value as Aspect }))}>
            {ASPECTS.map((a) => <option key={a} value={a}>{ASPECT_LABEL[a]}</option>)}
          </select>
        </Field>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[14px] [&>dd]:text-right [&>dd]:tabular-nums [&>dd]:text-[rgb(var(--color-text))] [&>dt]:text-[rgb(var(--color-muted))]">
          <dt>Süre</dt>
          <dd>{fmt(total)}</dd>
          <dt>Klip</dt>
          <dd>{d.clips.length}</dd>
          <dt>Çıktı</dt>
          <dd>1080p · 30 fps</dd>
        </dl>
      </Group>
      <Group id="proje-metin" title="Paylaşım metni" open>
        <textarea aria-label="Paylaşım metni" rows={4} maxLength={CAPTION_MAX} value={d.caption} onChange={(e) => edit('caption', (x) => ({ ...x, caption: e.target.value }))} className="st-input" placeholder="Boş kalırsa proje adı kullanılır" />
        {p.linkedNewsId ? <p className="st-meta">Bağlı haberin adresi sona eklenir.</p> : null}
      </Group>
      <Group id="proje-kapanis" title="Kapanış" open>
        {p.newsVideo ? (
          <Toggle label="nahaber.com kapanışını ekle" checked={d.closing} onChange={(closing) => edit('', (x) => ({ ...x, closing }))} />
        ) : (
          <p className="st-meta">Her videonun sonuna 2,6 saniyelik nahaber.com kapanışı eklenir.</p>
        )}
      </Group>
      <Group id="proje-kisayol" title="Klavye kısayolları">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px] [&>dd]:text-right [&>dd]:text-[rgb(var(--color-body))] [&>dt]:font-semibold [&>dt]:text-[rgb(var(--color-text))]">
          {[['Boşluk', 'Oynat, duraklat'], ['S', 'Böl'], ['Delete', 'Sil'], ['← →', 'Bir kare'], ['Shift + ← →', 'Bir saniye'], ['Ctrl / ⌘ + Z', 'Geri al'], ['Ctrl / ⌘ + Shift + Z', 'Yinele']].map(([k, v]) => [<dt key={k}>{k}</dt>, <dd key={`${k}v`}>{v}</dd>])}
        </dl>
      </Group>
      <p className="st-meta px-4 py-3">Önizleme yaklaşıktır: müzik, geçiş ve kapanış dışa aktarınca eklenir.</p>
    </div>
  )
}
