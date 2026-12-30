'use client'

/** «AI Sunucu ile haber» ve «Çizgi skeç» formlarının V2 görünümü. Durum ve istekler PresentationForms.tsx'te. */
import { useState, type Dispatch, type SetStateAction } from 'react'
import { Newspaper, Plus, Presentation, Search, Smile, Trash2, Wand2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CastRow, NewsHit } from '@/components/admin/aiStudio/PresentationForms'
import { formatDuration } from '@/lib/aiStudio/model'
import { PRESENTATION_LIMITS, SKEC_EXPRESSIONS, SKEC_EXPRESSION_LABEL, SKEC_TONES, SKEC_TONE_LABEL, SUNUM_LAYOUTS, SUNUM_LAYOUT_LABEL, type SkecCast, type SkecPlan, type SunumPlan } from '@/lib/aiStudio/presentation'
import { Button, Drawer, Field, IconButton, Note, SearchInput, Segmented, Thumb, Toggle } from '../../ui'
import { PaidGate } from './PaidGate'
import type { PaidChoice } from '@/components/admin/aiStudio/paidChoice'
import type { FreeCapacity } from '@/lib/aiStudio/freeCapacity'

const noServer = (free: FreeCapacity | null) => (free ? `Ücretsiz servis bağlı değil (${free.missing.join(', ')}): API Merkezi → Görsel ve video.` : 'Üretim sunucusu bağlı değil; iş gönderilemez.')
import { PersonPicker, VoiceSelect, type Avatar, type Character, type Voice } from './bits'

type Set_<T> = Dispatch<SetStateAction<T>>
const foot = 'flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-[rgb(var(--color-border))] px-5 py-4 max-sm:px-4'
const listBox = 'divide-y divide-[rgb(var(--color-border))] rounded-lg border border-[rgb(var(--color-border))]'

export function SunumFormV2(c: {
  choice?: PaidChoice; busy: string | null; configured: boolean; free: FreeCapacity | null; voices: Voice[]; avatars: Avatar[]; characters: Character[]
  q: string; setQ: Set_<string>; hits: NewsHit[] | null; setHits: Set_<NewsHit[] | null>; news: NewsHit | null; setNews: Set_<NewsHit | null>
  text: string; setText: Set_<string>; presetId: string; setPresetId: Set_<string>; charId: string | null; setCharId: Set_<string | null>; voiceId: string; setVoiceId: Set_<string>
  plan: SunumPlan | null; setPlan: Set_<SunumPlan | null>; photoCount: number
  search: () => Promise<unknown>; makePlan: () => Promise<void>; submit: () => Promise<void>; patch: (i: number, p: Partial<SunumPlan['beats'][number]>) => void; remove: (i: number) => void
  ready: boolean; est: number; chars: number
}) {
  const [from, setFrom] = useState<'haber' | 'metin'>(c.text ? 'metin' : 'haber')
  const { plan } = c
  const last = (plan?.beats.length ?? 0) - 1
  return (
    <section aria-label="AI Sunucu ile haber" className="st-panel">
      <div className="space-y-6 p-5 max-sm:p-4">
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="st-label mb-0">Anlatılacak haber</span>
            {c.news ? null : <Segmented label="Kaynak" value={from} onChange={setFrom} options={[{ id: 'haber', label: 'Haber seç' }, { id: 'metin', label: 'Metin yaz' }]} />}
          </div>
          {c.news ? (
            <div className="flex items-center gap-3 rounded-lg border border-[rgb(var(--color-border))] p-3">
              <Thumb src={c.news.imageUrl} icon={Newspaper} className="h-14 w-20 shrink-0 rounded-md" />
              <div className="min-w-0 flex-1"><p className="st-h3 line-clamp-2">{c.news.title}</p><p className="st-meta">{c.news.category}{c.news.city ? ` · ${c.news.city}` : ''}</p></div>
              <IconButton icon={X} label="Haberi kaldır" onClick={() => (c.setNews(null), c.setPlan(null))} />
            </div>
          ) : from === 'haber' ? (
            <>
              <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), void c.search())}><SearchInput value={c.q} onChange={c.setQ} placeholder="Başlıkta ara" className="flex-1" /><Button type="submit" icon={Search}>Ara</Button></form>
              {c.hits ? (c.hits.length ? (
                <ul className={cn(listBox, 'st-scroll mt-3 max-h-72 overflow-y-auto')}>
                  {c.hits.map((h) => <li key={h.newsId}><button type="button" onClick={() => (c.setNews(h), c.setHits(null), c.setPlan(null))} className="flex w-full items-center gap-3 p-2.5 text-left hover:bg-[rgb(var(--color-surface))]"><Thumb src={h.imageUrl} icon={Newspaper} className="h-11 w-16 shrink-0 rounded-md" /><span className="min-w-0 flex-1"><span className="st-h3 line-clamp-1">{h.title}</span><span className="st-meta">{h.category}</span></span></button></li>)}
                </ul>
              ) : <p className="st-meta mt-3">Bu aramayla eşleşen haber yok.</p>) : <p className="st-meta mt-1.5">Boş arama son haberleri getirir.</p>}
            </>
          ) : <textarea rows={6} maxLength={PRESENTATION_LIMITS.sunumTopic} value={c.text} onChange={(e) => c.setText(e.target.value)} placeholder="Sunulacak haberi yazın ya da yapıştırın" aria-label="Haber metni" className="st-input" />}
        </div>
        <PersonPicker label="Sunucu" avatars={c.avatars} characters={c.characters} selected={c.charId ? `c:${c.charId}` : `a:${c.presetId}`} onAvatar={(id) => (c.setPresetId(id), c.setCharId(null))} onCharacter={(x) => c.setCharId(x.id)} />
        <VoiceSelect value={c.voiceId} onChange={c.setVoiceId} voices={c.voices} />
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="st-h3">Sunum planı{plan ? ` (${plan.beats.length} cümle)` : ''}</h3><Button size="sm" icon={Wand2} busy={c.busy === 'plan'} disabled={!!c.busy || !c.ready} onClick={() => void c.makePlan()}>{plan ? 'Yeniden yaz' : 'Planı çıkar'}</Button></div>
          {plan ? (
            <>
              <Field label="Manşet bandı"><input value={plan.headline} maxLength={90} onChange={(e) => c.setPlan({ ...plan, headline: e.target.value })} className="st-input" /></Field>
              <ol className={listBox}>
                {plan.beats.map((b, i) => {
                  const edge = i === 0 || i === last
                  return (
                    <li key={i} className="space-y-2 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="w-6 text-[14px] font-semibold tabular-nums">{i + 1}</span>
                        <select value={b.layout} disabled={edge} onChange={(e) => c.patch(i, { layout: e.target.value as SunumPlan['beats'][number]['layout'] })} aria-label={`${i + 1}. cümlenin düzeni`} className="st-input h-9 w-auto">{SUNUM_LAYOUTS.map((l) => <option key={l} value={l}>{SUNUM_LAYOUT_LABEL[l]}</option>)}</select>
                        {b.layout !== 'spiker' ? <select value={b.image == null ? '' : String(b.image)} onChange={(e) => c.patch(i, { image: e.target.value === '' ? null : Number(e.target.value) })} aria-label={`${i + 1}. cümlenin görseli`} className="st-input h-9 w-auto"><option value="">AI görseli, temsili</option>{Array.from({ length: c.photoCount }, (_, k) => <option key={k} value={k}>Haber fotoğrafı {k + 1}</option>)}</select> : null}
                        {plan.beats.length > 3 ? <IconButton icon={Trash2} label={`${i + 1}. cümleyi sil`} onClick={() => c.remove(i)} className="ml-auto" /> : null}
                      </div>
                      <textarea rows={2} maxLength={PRESENTATION_LIMITS.sunumBeatChars} value={b.text} onChange={(e) => c.patch(i, { text: e.target.value })} aria-label={`${i + 1}. cümle`} className="st-input" />
                      {b.layout !== 'spiker' && b.image == null ? <input value={b.prompt} onChange={(e) => c.patch(i, { prompt: e.target.value })} placeholder="AI görselinin İngilizce tarifi" aria-label={`${i + 1}. görsel tarifi`} className="st-input" /> : null}
                    </li>
                  )
                })}
              </ol>
              {c.chars > PRESENTATION_LIMITS.sunumChars ? <Note tone="err">Metin {c.chars} karakter; sınır {PRESENTATION_LIMITS.sunumChars}.</Note> : <p className="st-meta">{c.chars} / {PRESENTATION_LIMITS.sunumChars} karakter, yaklaşık {Math.round(c.chars / 14)} saniye. Sunucunun göründüğü cümleler en uzun süren bölümdür.</p>}
            </>
          ) : <p className="st-meta">Cümleleri ve görselleri gözden geçirmek için planı çıkarın; çıkarmazsanız AI kendisi yazar.</p>}
        </div>
        <p className="st-meta">Uygunsa haberin kendi fotoğrafları, yoksa temsili AI görselleri kullanılır. Videoya «yapay zekâ ile üretilmiştir» notu eklenir.</p>
      </div>
      <div className={foot}>
        <div className="w-full space-y-3">{c.choice?.node}<PaidGate planKey={JSON.stringify([c.news?.newsId, c.text, c.plan, c.presetId, c.charId, c.voiceId, c.choice?.paid])} approveLabel="Metni onayla" submitLabel={c.free && !c.choice?.on ? 'Haber videosunu üret' : 'Haber videosunu üret, ücretli'} free={!!c.free && !c.choice?.on} icon={Presentation} busy={c.busy === 'job'} disabled={!!c.busy} reason={!c.configured ? noServer(c.free) : c.free && c.voiceId ? 'Klon ses ücretsiz serviste okunamıyor; hazır sesi seçin.' : !c.ready ? 'Önce haberi seçin ya da metni yazın.' : c.choice?.reason ?? null} cost={c.ready ? `Tahmini ${formatDuration(c.est)}; ${c.choice?.on ? c.choice.cost ?? 'tutar hesaplanıyor' : c.free ? 'ücretsiz servisle üretilir, hak biterse iş sırada bekler' : 'ücretli GPU sunucusu kullanılır'}.` : 'Süre metin seçilince hesaplanır.'} onSubmit={() => void c.submit()} /></div>
      </div>
    </section>
  )
}

type Draft = { name: string; look: string; tone: SkecCast['tone'] }
export function SkecFormV2(c: {
  choice?: PaidChoice; busy: string | null; configured: boolean; free: FreeCapacity | null; voices: Voice[]; cast: CastRow[]
  idea: string; setIdea: Set_<string>; picked: SkecCast[]; showTitle: boolean; setShowTitle: Set_<boolean>; plan: SkecPlan | null; setPlan: Set_<SkecPlan | null>; draft: Draft | null; setDraft: Set_<Draft | null>
  toggle: (x: CastRow) => void; patchCast: (id: string, p: Partial<SkecCast>) => void; makePlan: () => Promise<void>; submit: () => Promise<void>; saveDraft: () => Promise<void>; del: (x: CastRow) => Promise<void>; patchLine: (i: number, p: Partial<SkecPlan['lines'][number]>) => void
  ready: boolean; est: number
}) {
  const [sure, setSure] = useState<string | null>(null)
  const { plan, draft } = c
  const tones = SKEC_TONES.map((t) => <option key={t} value={t}>{SKEC_TONE_LABEL[t]}</option>)
  return (
    <section aria-label="Çizgi skeç" className="st-panel">
      <div className="space-y-6 p-5 max-sm:p-4">
        <Field label="Skeç fikri"><textarea rows={4} maxLength={PRESENTATION_LIMITS.skecIdea} value={c.idea} onChange={(e) => (c.setIdea(e.target.value), c.setPlan(null))} placeholder="Örnek: Durakta beklerken biri geç kalan otobüse sinirlenir, diğeri her şeyde iyi bir yan bulur." className="st-input" /></Field>
        <div>
          <div className="mb-2 flex items-center justify-between gap-2"><span className="st-label mb-0">Karakterler, {c.picked.length} / {PRESENTATION_LIMITS.skecCast} seçili</span><Button size="sm" variant="ghost" icon={Plus} onClick={() => c.setDraft({ name: '', look: '', tone: 'normal' })}>Yeni karakter</Button></div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {c.cast.map((x) => {
              const on = c.picked.some((p) => p.id === x.id)
              return (
                <div key={x.id} data-selected={on || undefined} data-interactive="" className="st-tile flex items-center">
                  <button type="button" aria-pressed={on} disabled={!on && c.picked.length >= PRESENTATION_LIMITS.skecCast} onClick={() => c.toggle(x)} className="flex min-w-0 flex-1 items-center gap-3 p-2.5 text-left disabled:opacity-50">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[rgb(var(--color-surface))] text-[rgb(var(--text-secondary))]"><Smile className="h-[18px] w-[18px]" aria-hidden="true" /></span>
                    <span className="min-w-0"><span className="st-h3 block truncate">{x.name}</span><span className="st-meta block truncate" title={x.look}>{x.look}</span></span>
                  </button>
                  {!x.preset ? (sure === x.id ? <span className="flex items-center gap-1 pr-2"><Button size="sm" variant="danger" disabled={!!c.busy} onClick={() => (setSure(null), void c.del(x))}>Sil</Button><Button size="sm" variant="ghost" onClick={() => setSure(null)}>Vazgeç</Button></span> : <IconButton icon={Trash2} label={`${x.name} karakterini sil`} onClick={() => setSure(x.id)} className="mr-1" />) : null}
                </div>
              )
            })}
          </div>
          <p className="st-meta mt-1.5">En az iki karakter seçin; her skeçte aynı görünürler.</p>
        </div>
        {c.picked.length ? (
          <div>
            <span className="st-label">Sesler</span>
            <ul className={listBox}>
              {c.picked.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center gap-3 p-3">
                  <span className="w-32 truncate text-[14px] font-medium">{x.name}</span>
                  <select value={x.voiceId ?? ''} onChange={(e) => c.patchCast(x.id, { voiceId: e.target.value || null })} aria-label={`${x.name} sesi`} className="st-input w-auto min-w-[150px] flex-1"><option value="">Hazır ses</option>{c.voices.map((v) => <option key={v.id} value={v.id}>{v.name} (klon)</option>)}</select>
                  {!x.voiceId ? <select value={x.tone} onChange={(e) => c.patchCast(x.id, { tone: e.target.value as SkecCast['tone'] })} aria-label={`${x.name} ses tonu`} className="st-input w-auto min-w-[130px] flex-1">{tones}</select> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <Toggle checked={c.showTitle} onChange={c.setShowTitle} label="Üstte başlık kutusu göster" />
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="st-h3">Replikler{plan ? ` (${plan.lines.length})` : ''}</h3><Button size="sm" icon={Wand2} busy={c.busy === 'plan'} disabled={!!c.busy || !c.ready} onClick={() => void c.makePlan()}>{plan ? 'Yeniden yaz' : 'Replikleri yaz'}</Button></div>
          {plan ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2"><Field label="Başlık"><input value={plan.title} maxLength={60} onChange={(e) => c.setPlan({ ...plan, title: e.target.value })} className="st-input" /></Field><Field label="Zemin, İngilizce"><input value={plan.scene} maxLength={300} onChange={(e) => c.setPlan({ ...plan, scene: e.target.value })} className="st-input" /></Field></div>
              <ol className={listBox}>
                {plan.lines.map((l, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-2 p-3">
                    <select value={l.speaker} onChange={(e) => c.patchLine(i, { speaker: Number(e.target.value) })} aria-label={`${i + 1}. replik kimin`} className="st-input w-auto">{c.picked.map((p, k) => <option key={p.id} value={k}>{p.name}</option>)}</select>
                    <select value={l.expression} onChange={(e) => c.patchLine(i, { expression: e.target.value as SkecPlan['lines'][number]['expression'] })} aria-label={`${i + 1}. replik ifadesi`} className="st-input w-auto">{SKEC_EXPRESSIONS.map((x) => <option key={x} value={x}>{SKEC_EXPRESSION_LABEL[x]}</option>)}</select>
                    <input value={l.text} maxLength={PRESENTATION_LIMITS.skecLineChars} onChange={(e) => c.patchLine(i, { text: e.target.value })} aria-label={`${i + 1}. replik`} className="st-input min-w-[200px] flex-1" />
                    {plan.lines.length > 2 ? <IconButton icon={Trash2} label={`${i + 1}. repliği sil`} onClick={() => c.setPlan({ ...plan, lines: plan.lines.filter((_, k) => k !== i) })} /> : null}
                  </li>
                ))}
              </ol>
            </>
          ) : <p className="st-meta">Replikleri önce siz gözden geçirmek isterseniz yazdırın; yazdırmazsanız AI kendisi yazar.</p>}
        </div>
      </div>
      <div className={foot}>
        <div className="w-full space-y-3">{c.choice?.node}<PaidGate planKey={JSON.stringify([c.idea, c.plan, c.picked, c.showTitle, c.choice?.paid])} approveLabel="Metni onayla" submitLabel={c.free && !c.choice?.on ? 'Skeçi üret' : 'Skeçi üret, ücretli'} free={!!c.free && !c.choice?.on} icon={Smile} busy={c.busy === 'job'} disabled={!!c.busy} reason={!c.configured ? noServer(c.free) : c.free && c.picked.some((x) => x.voiceId) ? 'Klon ses ücretsiz serviste okunamıyor; karakterlere hazır ses seçin.' : !c.ready ? 'Fikri yazın ve en az iki karakter seçin.' : c.choice?.reason ?? null} cost={c.ready ? `Tahmini ${formatDuration(c.est)}; ${c.choice?.on ? c.choice.cost ?? 'tutar hesaplanıyor' : c.free ? 'ücretsiz servisle üretilir; karakterler çizimdir, ağızları oynamaz' : 'ücretli GPU sunucusu kullanılır'}.` : 'Süre replikler hazır olunca hesaplanır.'} onSubmit={() => void c.submit()} /></div>
      </div>
      <Drawer open={!!draft} onClose={() => c.setDraft(null)} title="Yeni skeç karakteri" footer={<><Button onClick={() => c.setDraft(null)}>Vazgeç</Button><Button variant="primary" busy={c.busy === 'cast'} disabled={!!c.busy || !draft?.name.trim() || !draft?.look.trim()} onClick={() => void c.saveDraft()}>Kütüphaneye ekle</Button></>}>
        {draft ? (
          <div className="space-y-5">
            <Field label="Ad"><input value={draft.name} maxLength={30} onChange={(e) => c.setDraft({ ...draft, name: e.target.value })} placeholder="Örnek: Kemal Usta" className="st-input" /></Field>
            <Field label="Görünüş, İngilizce"><textarea rows={4} value={draft.look} maxLength={300} onChange={(e) => c.setDraft({ ...draft, look: e.target.value })} placeholder="a short grumpy mechanic with a thick mustache and blue overalls" className="st-input" /></Field>
            <Field label="Ses tonu"><select value={draft.tone} onChange={(e) => c.setDraft({ ...draft, tone: e.target.value as SkecCast['tone'] })} className="st-input">{tones}</select></Field>
            <Note>Özgün karakter olmalı; gerçek kişi ya da bilinen çizgi karakter olmaz.</Note>
          </div>
        ) : null}
      </Drawer>
    </section>
  )
}
