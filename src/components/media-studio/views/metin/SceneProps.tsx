'use client'

/** Seçili sahnenin özellikleri. Grafik ve yüz gizleme düzenleyicileri StoryExtras'takilerin aynısıdır. */
import { useEffect, useRef } from 'react'
import { Clapperboard, Film, Image as ImageIcon, Sparkles, Type } from 'lucide-react'
import type { StoryStudio } from '@/components/admin/social/StoryStudioPro'
import { SceneBlurEditor, SceneGraphicEditor } from '@/components/admin/social/StoryExtras'
import { hasHeadline, HEADLINE_MAX, SCENE_TEXT_MAX, SUB_MAX, type StoryScene } from '@/lib/story/storyProject'
import { MOVE_LABEL, STILL_MOVES, type StillMove } from '@/lib/story/storyMotion'
import { GRAPHIC_LABEL } from '@/lib/story/storyGraphic'
import { Button, Field, Note, Thumb, Toggle } from '../../ui'
import { Fold } from './parts'

const num = (n: number, d: number) => n.toFixed(d).replace('.', ',')
/** Eski düzenleyicilerin kutusu ve kendi başlığı gizlenir (bölüm adı akordeonda yazar); yazı ve alan ölçüleri eşitlenir. */
const PLAIN = '[&>div]:space-y-3 [&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent [&>div]:p-0 [&>div>div:first-child]:hidden [&_p]:text-[13px] [&_p]:leading-[18px] [&_span]:text-[12px] [&_button]:text-[13px] [&_input:not([type=checkbox])]:h-9 [&_select]:h-10'

export function SceneProps({ S }: { S: StoryStudio }) {
  const { p, draft, selIdx } = S
  const s = S.cur!
  const patch = (fn: (x: StoryScene) => StoryScene) => S.patchScene(s.id, fn)
  const asset = S.assetOf(s.visual)
  const thumb = S.thumbOf(s.visual)
  const isVideo = s.visual.kind === 'asset' && asset?.kind === 'video'
  const imageUrl = s.visual.kind === 'ai' ? s.visual.imageUrl : asset?.kind === 'image' ? asset.previewUrl ?? null : null
  const still = !s.graphic && !isVideo
  const photos = p?.assets.filter((a) => a.kind === 'image') ?? []
  const videos = p?.assets.filter((a) => a.kind === 'video') ?? []
  const len = [...s.text].length
  const top = useRef<HTMLDivElement>(null)
  // Sahne değişince panel baştan görünür; kaydırma önceki sahneden kalmasın.
  useEffect(() => {
    for (let el = top.current?.parentElement; el; el = el.parentElement) if (el.scrollTop > 0) { el.scrollTop = 0; break }
  }, [s.id])
  return (
    <div key={s.id} ref={top} className="space-y-4 px-4 pt-4">
      <Field label="Anlatım" hint={`Yaklaşık ${num(Math.max(1.6, len / 14.5 + 0.4), 1)} sn · ${len} / ${SCENE_TEXT_MAX} karakter`}>
        <textarea value={s.text} onChange={(e) => patch((x) => ({ ...x, text: e.target.value }))} rows={4} className="st-input resize-y" />
      </Field>
      <div>
        <span className="st-label">Görüntü</span>
        <div className="flex items-center gap-3">
          <Thumb src={thumb} icon={s.visual.kind === 'ai' ? Sparkles : s.visual.kind === 'card' ? Type : isVideo ? Film : ImageIcon} className="h-14 w-14 shrink-0 rounded-lg" />
          <select value={s.visual.kind === 'asset' ? s.visual.assetId : s.visual.kind} onChange={(e) => S.setVisualKind(s, e.target.value)} className="st-input" aria-label="Sahnenin görüntüsü">
            {photos.length ? <optgroup label="Fotoğraflar">{photos.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</optgroup> : null}
            {videos.length ? <optgroup label="Videolar">{videos.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</optgroup> : null}
            <option value="ai">AI çizimi</option>
            <option value="card">Metin kartı</option>
          </select>
        </div>
        {asset?.description ? <p className="st-meta mt-2">{asset.description}</p> : null}
      </div>
      {s.visual.kind === 'ai' ? (
        <div className="space-y-2">
          <Field label="Çizim tarifi" hint="Boş bırakırsanız anlatımdan çıkarılır."><textarea value={s.visual.prompt} rows={2} onChange={(e) => patch((x) => (x.visual.kind === 'ai' ? { ...x, visual: { ...x.visual, prompt: e.target.value } } : x))} className="st-input resize-y" /></Field>
          {s.visual.error ? <Note tone="err">{s.visual.error}</Note> : null}
        </div>
      ) : null}
      {isVideo ? <Toggle label="Videonun kendi sesi de duyulsun" checked={s.keepAudio} onChange={(v) => patch((x) => ({ ...x, keepAudio: v }))} /> : null}
      {draft.characterIds.length ? (
        <Field label="Konuşan">
          <select value={s.speaker ?? ''} onChange={(e) => patch((x) => ({ ...x, speaker: e.target.value || null }))} className="st-input">
            <option value="">Anlatıcı</option>
            {S.cast.filter((c) => draft.characterIds.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
      ) : null}
      {hasHeadline(draft.style) ? (
        <>
          <Field label="Hareketli başlık"><input value={s.headline ?? ''} maxLength={HEADLINE_MAX} onChange={(e) => patch((x) => ({ ...x, headline: e.target.value || null }))} className="st-input" /></Field>
          <Field label="Alt satır"><input value={s.sub ?? ''} maxLength={SUB_MAX} placeholder="İsteğe bağlı" onChange={(e) => patch((x) => ({ ...x, sub: e.target.value || null }))} className="st-input" /></Field>
        </>
      ) : null}
      <div>
        <Fold title="Vurgu, etiket ve çekim notu">
          <Field label="Vurgulanan kelimeler" hint="Virgülle ayırın, en fazla dört."><input value={s.highlights.join(', ')} onChange={(e) => patch((x) => ({ ...x, highlights: e.target.value.split(',').map((w) => w.trim()).filter(Boolean).slice(0, 4) }))} className="st-input" /></Field>
          <Field label="Etiket"><input value={s.label ?? ''} onChange={(e) => patch((x) => ({ ...x, label: e.target.value || null }))} className="st-input" /></Field>
          <Field label="Çekim notu"><input value={s.need ?? ''} placeholder="Örnek: olay yerinin geniş açısı" onChange={(e) => patch((x) => ({ ...x, need: e.target.value || null }))} className="st-input" /></Field>
        </Fold>
        {still ? (
          <Fold title="Kamera hareketi" hint={s.move ? MOVE_LABEL[s.move] : 'Otomatik'}>
            <select aria-label="Kamera hareketi" value={s.move ?? ''} onChange={(e) => patch((x) => ({ ...x, move: (e.target.value || null) as StillMove | null }))} className="st-input">
              <option value="">Otomatik ({MOVE_LABEL[S.autoMove(selIdx)]})</option>
              {STILL_MOVES.map((m) => <option key={m} value={m}>{MOVE_LABEL[m]}</option>)}
            </select>
          </Fold>
        ) : null}
        <Fold title="Bilgi grafiği" hint={s.graphic ? GRAPHIC_LABEL[s.graphic.type] : 'Yok'}>
          <div className={PLAIN}><SceneGraphicEditor scene={s} patch={patch} style={draft.style} format={draft.format} /></div>
        </Fold>
        {still && imageUrl ? (
          <Fold title="Yüz ve plaka gizleme" hint={s.blur?.length ? `${s.blur.length} kutu` : 'Yok'}>
            <div className={PLAIN}><SceneBlurEditor scene={s} patch={patch} imageUrl={imageUrl} /></div>
          </Fold>
        ) : null}
        {still && s.visual.kind !== 'card' ? (
          <Fold title={s.speaker ? 'Hareketlendir ve konuştur' : 'Hareketlendir'} hint="Ücretli"><Animate S={S} s={s} hasImage={Boolean(imageUrl)} /></Fold>
        ) : null}
      </div>
    </div>
  )
}

function Animate({ S, s, hasImage }: { S: StoryStudio; s: StoryScene; hasImage: boolean }) {
  const u = S.animUsage
  const valid = S.animValid(s)
  const speaker = s.speaker ? S.cast.find((c) => c.id === s.speaker)?.name ?? null : null
  const sec = Math.min(20, Math.max(1, Math.ceil([...s.text].length / 14.5)))
  const cost = (per: number | undefined) => (per === undefined ? '' : ` · ${num(sec * per, 3)} $`)
  const off = S.animating === s.id || !hasImage || !u?.ready
  return (
    <>
      <p className="st-meta">{speaker ? `Görseldeki ${speaker} bu cümleyi dudak hareketiyle söyler.` : 'Görsel hafifçe canlanır, kamera yavaşça ilerler.'} Hazır bir görsel gerekir; cümle en fazla 20 sn.</p>
      {s.anim?.url && valid ? <video src={s.anim.url} muted loop autoPlay playsInline className="mx-auto max-h-48 rounded-lg" /> : null}
      {s.anim?.url && !valid ? <Note tone="warn">Cümle, ses ya da görsel değişti; eski klip kullanılmaz.</Note> : null}
      {u && !u.ready ? <Note tone="warn">Bu ortamda kapalı: servis anahtarı tanımlı değil.</Note> : null}
      <div className="grid gap-2">
        <Button icon={Clapperboard} busy={S.animating === s.id} disabled={off} onClick={() => void S.animate(s.id, true)}>Taslak kalite{cost(u?.draftPerSec)}</Button>
        <Button icon={Clapperboard} busy={S.animating === s.id} disabled={off} onClick={() => void S.animate(s.id, false)}>720p{cost(u?.perSec)}</Button>
        {s.anim && valid ? <Button variant="ghost" onClick={() => S.patchScene(s.id, (x) => ({ ...x, anim: null }))}>Klibi kullanma</Button> : null}
      </div>
      {u ? <p className="st-meta">Bu ay {num(u.usd, 2)} / {u.budget} $ kullanıldı.</p> : null}
    </>
  )
}
