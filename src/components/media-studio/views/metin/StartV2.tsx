'use client'

/** HABER VİDEOSU ve METİNDEN VİDEO başlangıcı. Durum ve proje açma VideoCenter › StartView'dadır. */
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ExternalLink, Newspaper, UserRound, Video } from 'lucide-react'
import { cn } from '@/lib/utils'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { FramePreview } from '@/components/admin/social/StoryStudioPro'
import { FRAMES, MAX_SECONDS, MUSIC_LABEL, SCRIPT_MAX, STYLE_THEME, TARGET_MINUTES, TOPIC_MAX, type StoryFormat, type StoryMusic, type StoryScene, type StoryStyle, type TargetMin } from '@/lib/story/storyProject'
import { StudioActions } from '../../shell/StudioActions'
import { STUDIO_WORK } from '../../shell/layout'
import { Button, EmptyState, ErrorState, Field, Pill, SearchInput, Segmented, Skeleton, Thumb, Toggle } from '../../ui'
import { Workbench } from '../../ui/Workbench'
import { dateTr } from '../taskMeta'
import { clock, FrameStage, MusicField, newsCategory, StagePanel, StylePicker, useVoiceList, voiceName, VoiceSelect } from './parts'
import { NewsContextMenu } from '@/components/media-studio/shell/NewsContextMenu'
import { newsEditHref } from '@/components/media-studio/shell/NewsContextLink'

export interface StartNews { newsId: string; title: string; category: string; city: string | null; imageUrl: string | null; hasVideo: boolean; publishedAt: number | null }
/** Boş değer: türün kendi sesi / müziği / efekti. */
export interface SoundPick { voice: string | null; music: StoryMusic | null; sfx: boolean | null }

const FORMATS = [{ id: 'vertical', label: 'Dikey 9:16' }, { id: 'horizontal', label: 'Yatay 16:9' }] as const
const LENGTHS = TARGET_MINUTES.map((t) => ({ id: String(t), label: `${t} dk` }))
const sample = (text: string, photo: boolean): StoryScene => {
  const first = text.match(/^[^.!?]+[.!?]?/)?.[0] ?? text
  // metin kartının büyük sözcüğü: kareye sığan en uzun sözcük
  const word = first.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter((w) => w.length <= 9).sort((a, b) => b.length - a.length)[0]
  return { id: 'ornek', text: first, highlights: !photo && word ? [word] : [], label: null, visual: photo ? { kind: 'asset', assetId: 'ornek', offsetMs: 0 } : { kind: 'card' }, keepAudio: false, reason: null, need: null }
}

export function StartV2(c: {
  src: 'news' | 'text'
  goSrc: (s: 'news' | 'text' | 'upload') => void
  q: string
  setQ: (v: string) => void
  hits: StartNews[] | null
  hitError: string | null
  retry: () => void
  newsId: string | null
  setNewsId: (id: string) => void
  picked: StartNews | null
  /** Adresle gelen haber okunamadıysa nedeni. */
  missing?: string | null
  style: StoryStyle
  setStyle: (s: StoryStyle) => void
  format: StoryFormat
  setFormat: (f: StoryFormat) => void
  len: TargetMin
  setLen: (t: TargetMin) => void
  topic: string
  setTopic: (v: string) => void
  script: string
  setScript: (v: string) => void
  sound: SoundPick
  setSound: (p: Partial<SoundPick>) => void
  busy: boolean
  /** Yalnız metinden video: AI bu karakterlerle diyalog yazar. */
  characterIds: string[]
  setCharacterIds: (ids: string[]) => void
  go: () => void
}) {
  const voices = useVoiceList()
  const news = c.src === 'news'
  const th = STYLE_THEME[c.style]
  const d = th.defaults
  const F = FRAMES[c.format]
  const chars = [...c.script.trim()].length
  const est = chars / 14.5
  const over = est > MAX_SECONDS[c.len]
  const ready = news ? Boolean(c.newsId) && !c.missing : Boolean(c.topic.trim() || c.script.trim())
  const music = c.sound.music ?? d?.music ?? 'none'
  const sfx = c.sound.sfx ?? d?.sfx ?? false
  const voice = c.sound.voice ?? d?.voice ?? null
  const text = news ? c.picked?.title ?? '' : c.script.trim() || c.topic.trim()

  const frame = (
    <FrameStage ratio={F.w / F.h}>
      {(w) => <FramePreview scene={sample(text, news && Boolean(c.picked?.imageUrl))} asset={undefined} thumb={news ? c.picked?.imageUrl ?? null : null} format={c.format} style={c.style} series="NaHaber" title={news ? text : c.topic.trim()} width={w} />}
    </FrameStage>
  )
  const facts: Array<[string, string]> = [['Tür', th.label], ['Süre', `${c.len} dk`], ['Ses', voice ? voiceName(voice) : 'Stüdyo sesi'], ['Müzik', MUSIC_LABEL[music]], ['Efekt', sfx ? 'Açık' : 'Kapalı']]

  const settings = (
    <div className="space-y-5 p-4">
      <StylePicker value={c.style} onChange={c.setStyle} />
      <div><span className="st-label">Biçim</span><Segmented label="Biçim" options={FORMATS} value={c.format} onChange={c.setFormat} className="flex w-full [&>button]:flex-1 [&>button]:justify-center" /></div>
      <div><span className="st-label">Hedef süre</span><Segmented label="Hedef süre" options={LENGTHS} value={String(c.len)} onChange={(v) => c.setLen(Number(v) as TargetMin)} className="flex w-full [&>button]:flex-1 [&>button]:justify-center" /></div>
      <div className="space-y-4 border-t border-[rgb(var(--border-subtle))] pt-4">
        <Field label="Seslendiren"><VoiceSelect voices={voices} value={c.sound.voice ?? ''} auto={`Türün sesi${d?.voice ? ` (${voiceName(d.voice)})` : ''}`} onChange={(v) => c.setSound({ voice: v || null })} /></Field>
        <MusicField value={c.sound.music ?? ''} auto={`Türün müziği (${MUSIC_LABEL[d?.music ?? 'none']})`} onChange={(v) => c.setSound({ music: v || null })} />
        <Toggle label="Efekt sesleri" checked={sfx} onChange={(v) => c.setSound({ sfx: v })} />
      </div>
      {news ? null : <CharacterPick ids={c.characterIds} onChange={c.setCharacterIds} />}
    </div>
  )

  return (
    <div className={STUDIO_WORK}>
      <StudioActions>
        <Segmented label="Kaynak" value={c.src} onChange={c.goSrc} options={[{ id: 'news', label: 'Haber' }, { id: 'text', label: 'Metin' }, { id: 'upload', label: 'Kendi videom' }]} />
      </StudioActions>
      <Workbench
        id={news ? 'haber-video' : 'metin-video'}
        left={news ? { title: 'Haber seçin', size: [340, 300, 480], content: <NewsPick {...c} /> } : undefined}
        center={{
          title: news ? 'Önizleme' : 'Metin',
          content: news ? (
            <StagePanel className="max-lg:h-[68dvh] max-lg:flex-none" head={<><h2 className="st-h3 flex-1">Örnek kare</h2><span className="st-meta min-[1024px]:max-[1399px]:hidden">Anlatımı ve sahneleri AI yazar</span></>}>
              {c.picked ? (
                <div className="flex h-full min-h-0 flex-col gap-3">
                  <div className="min-h-0 flex-1">{frame}</div>
                  <dl className="flex shrink-0 flex-wrap justify-center gap-x-6 gap-y-1 text-[13px]">
                    {facts.map(([k, v]) => <div key={k} className="flex gap-1.5"><dt className="text-[rgb(var(--color-muted))]">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
                  </dl>
                </div>
              ) : (
                <EmptyState icon={Newspaper} title="Önce bir haber seçin" text="Haberin fotoğrafı, seçtiğiniz tür ve biçimle burada görünür." className="h-full" />
              )}
            </StagePanel>
          ) : (
            <div className="flex h-full min-h-0 gap-3">
              <section className="st-panel flex min-h-0 min-w-0 flex-1 flex-col gap-4 p-4">
                <Field label="Konu" htmlFor="sv-topic">
                  <textarea id="sv-topic" value={c.topic} onChange={(e) => c.setTopic(e.target.value)} rows={2} maxLength={TOPIC_MAX} placeholder="Örnek: Deprem anında ne yapmalı?" className="st-input resize-none text-[15px]" />
                </Field>
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
                    <label htmlFor="sv-script" className="text-[13px] font-semibold">Hazır metin</label>
                    <span className="st-meta">İsteğe bağlı. Yazarsanız AI değiştirmez, yalnız sahnelere böler.</span>
                  </div>
                  <textarea id="sv-script" value={c.script} onChange={(e) => c.setScript(e.target.value)} maxLength={SCRIPT_MAX} placeholder="Seslendirilecek metni buraya yazın ya da yapıştırın. Boş bırakırsanız anlatımı konudan AI yazar." className="st-input st-scroll min-h-[260px] flex-1 resize-none p-4 text-[16px] leading-7" />
                  <p className={cn('mt-2 text-[13px] tabular-nums', over ? 'font-semibold text-[rgb(var(--st-warn))]' : 'text-[rgb(var(--color-muted))]')} role={over ? 'status' : undefined}>
                    {chars ? `${chars.toLocaleString('tr-TR')} / ${SCRIPT_MAX.toLocaleString('tr-TR')} karakter · okunuşu yaklaşık ${clock(est)}${over ? ` · ${c.len} dakikalık hedefe sığmaz, süreyi artırın` : ''}` : `En fazla ${SCRIPT_MAX.toLocaleString('tr-TR')} karakter`}
                  </p>
                </div>
              </section>
              <section aria-label="Örnek kare" className="st-panel hidden w-[340px] shrink-0 flex-col overflow-hidden 2xl:flex">
                <div className="st-panel-head"><h2 className="st-h3">Örnek kare</h2></div>
                <div className="min-h-0 flex-1 bg-[rgb(var(--bg-subtle))] p-3">{text ? frame : <EmptyState icon={Video} title="Metin bekleniyor" text="İlk cümleniz seçtiğiniz türle burada görünür." className="h-full px-2" />}</div>
              </section>
            </div>
          ),
        }}
        right={{ title: 'Video ayarları', size: [368, 300, 460], content: settings }}
        footer={
          <>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold">{news ? c.picked?.title ?? c.missing ?? (c.newsId ? 'Seçili haber yükleniyor' : 'Haber seçilmedi') : c.topic.trim() || (chars ? 'Hazır metinden video' : 'Konu ya da metin yazılmadı')}</p>
              <p className="st-meta truncate">{th.label} · {c.format === 'vertical' ? 'Dikey 9:16' : 'Yatay 16:9'} · {c.len} dk{!news && c.characterIds.length ? ` · ${c.characterIds.length} karakter` : ''}</p>
            </div>
            <Button variant="primary" busy={c.busy} disabled={!ready} onClick={c.go} className="max-sm:w-full">AI ile hazırla {c.busy ? null : <ArrowRight aria-hidden="true" />}</Button>
          </>
        }
      />
    </div>
  )
}

/** Onaylı karakterler (en fazla 4). Çizim yolu ve sahnede konuşan kişi editörde seçilir. */
function CharacterPick({ ids, onChange }: { ids: string[]; onChange: (ids: string[]) => void }) {
  const [cast, setCast] = useState<Array<{ id: string; name: string; image: { url: string } | null }> | null>(null)
  useEffect(() => {
    let live = true
    void reelsCall<{ characters: Array<{ id: string; name: string; image: { url: string } | null }> }>('GET', '/api/admin/characters?status=onayli').then((r) => live && setCast(r.ok ? r.data.characters : []))
    return () => void (live = false)
  }, [])
  if (!cast?.length) return null
  return (
    <div className="border-t border-[rgb(var(--border-subtle))] pt-4">
      <span className="st-label">Karakterler</span>
      <div className="flex flex-wrap gap-2">
        {cast.map((x) => {
          const on = ids.includes(x.id)
          return (
            <button key={x.id} type="button" aria-pressed={on} disabled={!on && ids.length >= 4} onClick={() => onChange(on ? ids.filter((y) => y !== x.id) : [...ids, x.id])} className="st-chip h-9 pl-1 disabled:opacity-45">
              <Thumb src={x.image?.url} icon={UserRound} className="h-7 w-7 rounded-md [&>svg]:h-4 [&>svg]:w-4" /> {x.name}
            </button>
          )
        })}
      </div>
      <p className="st-meta mt-2">{ids.length ? 'AI bu karakterlerle diyalog yazar; konuşanın kendi sesi kullanılır.' : 'İsteğe bağlı, en fazla dört.'}</p>
    </div>
  )
}

function NewsPick(c: Pick<Parameters<typeof StartV2>[0], 'q' | 'setQ' | 'hits' | 'hitError' | 'retry' | 'newsId' | 'setNewsId' | 'picked'>) {
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    list.current?.scrollTo({ top: 0 })
  }, [c.hits])
  const meta = (n: StartNews) => [n.category && newsCategory(n.category), n.city, n.publishedAt ? dateTr(n.publishedAt) : null].filter(Boolean).join(' · ')
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 p-3"><SearchInput value={c.q} onChange={c.setQ} placeholder="Başlık, il ya da kategori" label="Haber ara" /></div>
      {c.hits === null ? (
        <div className="space-y-3 px-3">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : !c.hits.length ? (
        c.hitError ? <ErrorState compact title="Haberler yüklenemedi" text={c.hitError} onRetry={c.retry} /> : <EmptyState compact icon={Newspaper} title="Haber bulunamadı" text="Başka bir sözcükle arayın." />
      ) : (
        <ul ref={list} aria-label="Haberler" className="st-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-2 max-lg:max-h-[52dvh]">
          {c.hits.map((n) => {
            const on = n.newsId === c.newsId
            return (
              <li key={n.newsId}>
                <button type="button" aria-pressed={on} onClick={() => c.setNewsId(n.newsId)} className={cn('flex w-full items-center gap-3 rounded-lg border p-2 text-left', on ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--st-brand-soft))]' : 'border-transparent hover:bg-[rgb(var(--color-surface))]')}>
                  <Thumb src={n.imageUrl} icon={Newspaper} className="h-14 w-[76px] shrink-0 rounded-md">
                    {n.hasVideo ? <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 text-white"><Video className="h-3.5 w-3.5" aria-label="Videolu haber" /></span> : null}
                  </Thumb>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[14px] font-semibold leading-[19px]">{n.title}</span>
                    <span className="mt-0.5 block truncate text-[12px] text-[rgb(var(--text-secondary))]">{meta(n)}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {c.picked ? (
        <div aria-live="polite" className="mt-auto shrink-0 border-t border-[rgb(var(--border-subtle))] p-4">
          <div className="mb-1.5 flex items-center gap-2">
            <Pill tone="ok">Seçili haber</Pill>
            {c.picked.hasVideo ? <Pill icon={Video}>Videolu</Pill> : null}
            <a href={newsEditHref(c.picked.newsId)} target="_blank" rel="noreferrer" className="st-link ml-auto text-[13px]">Haberi aç <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /></a>
            <NewsContextMenu newsId={c.picked.newsId} current="video" />
          </div>
          <p className="st-h3 line-clamp-3">{c.picked.title}</p>
          <p className="st-meta mt-1">{meta(c.picked)}</p>
        </div>
      ) : null}
    </div>
  )
}
