'use client'

/** Sağ panel (tek haber / video yükle): sık kullanılanlar açık, kalanı kapalı gruplarda. */
import { useState } from 'react'
import { LayoutTemplate, PenLine, Sparkles } from 'lucide-react'
import { GENDER_TEXT, voiceLabel } from '@/components/admin/social/reelsApi'
import { PresenterCharacterPicker } from '@/components/admin/social/PresenterCharacterPicker'
import { EXTRAS_TITLE, TemplateExtrasFields, extrasKind } from '@/components/admin/social/TemplateExtrasFields'
import { STORY_STYLES, STYLE_THEME, type StoryStyle } from '@/lib/story/storyProject'
import { lookPreviewUrl, templatePreviewUrl } from '@/lib/reels/templateGallery'
import { reelTemplate } from '@/lib/reels/reelTemplates'
import { ORIGINAL_OVERLAY_ID } from '@/lib/reels/originalOverlayRules'
import { Button, Field, Note, Pill, Segmented, Thumb, Toggle } from '../../ui'
import { EffectPickerV2, StickerPickerV2, effectText, stickerText } from './OverlayPickers'
import { Group, LabelSelect, PlaySound } from './parts'
import { TemplateDrawer } from './TemplateDrawer'
import type { ReelsCtl } from './types'

const LANGS = [{ id: 'tr', label: 'Türkçe' }, { id: 'en', label: 'English' }, { id: 'ru', label: 'Русский' }, { id: 'de', label: 'Deutsch' }] as const
const COVERS = ['kategori', 'bulten', 'manset', 'panel']
const OUTROS = ['mini', 'logo', 'follow', 'short']

function TemplateCard({ c }: { c: ReelsCtl }) {
  const [open, setOpen] = useState(false)
  const shown = c.usedTpl ?? c.effectiveTpl
  const t = shown ? reelTemplate(shown) : null
  const custom = c.customTpl
  const name = custom ? custom.name : t ? t.label : c.template === 'none' ? 'Şablonsuz düzen' : c.picked ? 'Kategori kartı' : 'Otomatik'
  const note = custom ? 'Kendi şablonunuz' : c.template === 'auto' ? (c.usedTpl ? 'Son video bu tasarımla üretildi' : c.lookLabel && !t ? `${c.lookLabel} görünümü` : c.mode === 'upload' && c.ownVideo ? 'Kendi videonuza göre seçildi' : c.picked ? 'Kategorinin tasarımı. Üretimde yapay zekâ haberi okuyup değiştirebilir' : 'Haber seçince uygun şablon önerilir') : t ? t.description : c.text.layout[c.layout]?.[1]
  return (
    <Group title="Şablon" action={!custom && c.template === 'auto' ? <Pill tone="info" icon={Sparkles}>Otomatik</Pill> : <Button size="sm" variant="ghost" onClick={() => (c.setCustomTpl(null), c.chooseTemplate('auto'))}>Otomatiğe dön</Button>}>
      <div className="flex gap-3">
        {custom ? (
          <span aria-hidden="true" className="h-[114px] w-16 shrink-0 rounded-lg" style={{ background: `linear-gradient(180deg, ${custom.bg.color1}, ${custom.bg.color2})` }} />
        ) : (
          <Thumb src={t ? templatePreviewUrl(t.id) : c.lookId ? lookPreviewUrl(c.lookId) : null} icon={LayoutTemplate} className="h-[114px] w-16 shrink-0 rounded-lg" />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-[15px] font-semibold leading-snug">{name}</p>
          <p className="st-meta mt-0.5 line-clamp-2">{note}</p>
          <div className="mt-auto flex flex-wrap gap-2 pt-2">
            <Button size="sm" onClick={() => setOpen(true)}>Değiştir</Button>
            <Button size="sm" variant="ghost" icon={PenLine} onClick={c.openBuilder}>{custom ? 'Düzenle' : 'Yeni oluştur'}</Button>
          </div>
        </div>
      </div>
      {c.template === 'none' && !custom ? <Field label="Video düzeni" className="mt-3"><LabelSelect label="Video düzeni" items={['dinamik', 'bulten', 'kart']} labels={c.text.layout} value={c.layout} onChange={c.setLayout} /></Field> : null}
      <TemplateDrawer c={c} open={open} onClose={() => setOpen(false)} />
    </Group>
  )
}

export function SettingsSingle({ c }: { c: ReelsCtl }) {
  const persona = c.pv?.personas.find((p) => p.id === c.personaId)
  const track = c.tracks.find((t) => t.id === c.musicTrackId)
  const introOnly = c.effectiveTpl === ORIGINAL_OVERLAY_ID && !c.customTpl
  const extra = c.customTpl || !c.picked ? null : extrasKind(c.effectiveTpl)
  const storyOk = c.mode === 'single' && !!c.picked
  return (
    <div>
      {c.bindVideo}
      <TemplateCard c={c} />
      {extra ? <Group title={EXTRAS_TITLE[extra]}><TemplateExtrasFields kind={extra} value={c.extras} onChange={c.setExtras} imageUrl={c.picked?.imageUrl ?? null} inputClass="st-input" /></Group> : null}
      <Group title={introOnly ? 'Giriş yazısı' : c.voiced ? 'Seslendirme metni' : 'Ekran metni'} action={introOnly ? null : <Button size="sm" variant="ghost" icon={Sparkles} disabled={!c.picked || !!c.busy} busy={c.busy === 'plan'} onClick={c.plan}>AI yazsın</Button>}>
        <textarea aria-label={introOnly ? 'Giriş yazısı' : c.voiced ? 'Seslendirme metni' : 'Ekran metni'} value={c.script} disabled={c.busy === 'plan'} aria-invalid={c.script.trim().length > c.scriptLimit} rows={6} onChange={(e) => c.writeScript(e.target.value)} placeholder={introOnly ? 'Boş bırakırsanız haberin başlığı ve özetinin ilk cümlesi yazılır.' : 'Boş bırakırsanız metni üretim sırasında AI editör yazar.'} className="st-input !h-auto min-h-[104px] resize-y py-2.5 leading-relaxed" />
        <p className="st-meta mt-1.5 flex justify-between gap-2"><span>{introOnly ? 'Videonun ilk saniyelerinde görünür. İlk satır başlık, kalanı açıklama olur.' : c.scriptSource === 'ai' ? 'AI editör yazdı' : c.scriptSource === 'studio' && c.script ? 'Sizin metniniz aynen okunur' : c.scriptSource === 'rules' ? 'AI metni kullanılamadı; haberden derlendi. Okuyup denetleyin' : 'Haberde olmayan rakam kabul edilmez'}</span><span className="tabular-nums">{c.script.length}/{c.scriptLimit}{c.voiced && !introOnly && c.script ? ` · yaklaşık ${Math.round(c.script.trim().length / 14)} sn` : ''}</span></p>
        {c.voicePanel ? <div className="mt-3">{c.voicePanel}</div> : null}
      </Group>
      <Group title="Dil ve ses">
        <Segmented label="Video dili" options={LANGS} value={c.videoLang} onChange={c.setVideoLang} className="w-full [&>button]:flex-1 [&>button]:justify-center [&>button]:px-1.5" />
        {c.videoLang !== 'tr' ? <p className="st-meta mt-1.5">Başlık, özet ve ses bu dile çevrilir; Türkçe video ayrı kalır.</p> : null}
        {c.voiced ? (
          <div className="mt-3 space-y-3">
            <Field label="Ses">
              <select value={c.voiceOverride} disabled={!c.voices} onChange={(e) => c.setVoiceOverride(e.target.value)} className="st-input">
                <option value="">{c.voices ? `Kategoriye atanmış ses${persona ? `, yoksa ${voiceLabel(persona.voice)}` : ''}` : 'Sesler yükleniyor'}</option>
                {c.voices?.voices.map((v) => <option key={v.name} value={v.name}>{voiceLabel(v.name)} · {GENDER_TEXT[v.gender]}</option>)}
              </select>
            </Field>
            <Field label="Anlatım tarzı">
              <select value={c.personaId} onChange={(e) => c.pickPersona(e.target.value)} className="st-input">
                <option value="">Otomatik, haberin türüne göre</option>
                {c.pv?.personas.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.title}</option>)}
              </select>
            </Field>
            <label className="block">
              <span className="st-label flex justify-between"><span>Konuşma hızı</span><span className="tabular-nums">{c.rate.toLocaleString('tr-TR', { minimumFractionDigits: 2 })}×</span></span>
              <input type="range" min={0.8} max={1.25} step={0.05} value={c.rate} onChange={(e) => c.setRate(Number(e.target.value))} className="st-range w-full" />
            </label>
          </div>
        ) : (
          <p className="st-meta mt-3">Bu şablonda seslendirme yok; seslendirme kotası harcanmaz.</p>
        )}
      </Group>
      {c.voiced ? (
        <Group acc title="Sunucu karakter" value={c.presenterChar === 'none' ? 'Yok' : c.presenterChar ? 'Bu video için seçili' : 'Varsayılan'}>
          <PresenterCharacterPicker value={c.presenterChar} onChange={c.setPresenterChar} />
        </Group>
      ) : null}
      {introOnly ? null : <>
      <Group acc title="Müzik" value={c.musicTrackId ? track?.name ?? 'Depodan' : c.text.music[c.music]?.[0] ?? c.music}>
        <Field label="Müzik deposundan parça">
          <select value={c.musicTrackId} onFocus={c.loadTracks} onPointerDown={c.loadTracks} onChange={(e) => c.setMusicTrackId(e.target.value)} className="st-input">
            <option value="">Otomatik, kategori müziği</option>
            {c.musicTrackId && !track ? <option value={c.musicTrackId}>Seçili parça</option> : null}
            {c.tracks.filter((t) => t.active).map((t) => <option key={t.id} value={t.id}>{t.name}{t.isDefault ? ' · varsayılan' : ''}</option>)}
          </select>
        </Field>
        <Field label="Hazır altyapı" hint="«Türe göre» dışında bir seçim yaparsanız depodaki müzik yerine o çalar.">
          <LabelSelect label="Hazır altyapı" items={c.pv?.options.music ?? Object.keys(c.text.music)} labels={c.text.music} value={c.music} onChange={c.setMusic} />
        </Field>
        <div className="flex gap-2">
          <PlaySound src={track?.url ?? null} label="Parçayı dinle" />
          <PlaySound src={c.music === 'auto' || c.music === 'none' ? null : `/api/reels/music/${c.music}`} label="Altyapıyı dinle" />
        </div>
      </Group>
      <Group acc title="Açılış ve kapanış" value={c.text.outro[c.outro]?.[0] ?? c.outro}>
        <Field label="Açılış"><LabelSelect label="Açılış" items={Object.keys(c.text.intro).filter((k) => k !== 'list')} labels={c.text.intro} value={c.intro} onChange={c.setIntro} /></Field>
        <Field label="Kapanış"><LabelSelect label="Kapanış" items={c.pv?.options.outros ?? OUTROS} labels={c.text.outro} value={c.outro} onChange={c.setOutro} /></Field>
      </Group>
      </>}
      <Group acc title="Instagram kapağı" value={c.text.cover[c.cover]?.[0] ?? c.cover}>
        <LabelSelect label="Instagram kapağı" items={c.pv?.options.covers?.map((x) => x.id) ?? COVERS} labels={c.text.cover} value={c.cover} onChange={c.setCover} />
      </Group>
      {introOnly ? null : <>
      <Group acc title="Görüntü efekti" value={effectText(c.effect, c.effectDefault)}><EffectPickerV2 value={c.effect} auto={c.effectDefault} onChange={c.setEffect} /></Group>
      <Group acc title="Çıkartma" value={stickerText(c.sticker, c.stickerAuto)}><StickerPickerV2 value={c.sticker} auto={c.stickerAuto} onChange={c.setSticker} /></Group>
      {c.broll ? <Group acc title="AI görüntü" value="Temsilî çekimler">{c.broll}</Group> : null}
      </>}
      <Group acc title="Bu ayarları sakla" value={c.presets.find((p) => p.id === c.lookPresetId)?.name ?? 'Tasarım olarak kaydet'}>{c.presetPanel('save')}</Group>
      {storyOk ? (
        <Group acc title="Metinden Video’da aç" value={STYLE_THEME[c.storyStyle].label}>
          <p className="st-meta">Haberin metni, fotoğrafları ve videosu sahne sahne düzenlenebilen bir projeye alınır.</p>
          <div className="flex gap-2">
            <select aria-label="Video türü" value={c.storyStyle} onChange={(e) => c.setStoryStyle(e.target.value as StoryStyle)} className="st-input min-w-0 flex-1">
              {STORY_STYLES.map((s) => <option key={s} value={s}>{STYLE_THEME[s].label}</option>)}
            </select>
            <Button onClick={c.openStory}>Aç</Button>
          </div>
        </Group>
      ) : null}
      <Group acc title="Genel kurallar" value="Bütün haberler">
        <Note>Buradaki iki seçim yalnız bu videoyu değil, bütün haberleri etkiler.</Note>
        <Toggle checked={c.pv?.defaults.alwaysUseMedia !== false} disabled={!c.pv} onChange={c.setAlwaysUseMedia} label="Haberin görsel ve videosunu her zaman kullan" />
        <p className="st-meta">Başka kaynaktan alınan görsellerde telif sorumluluğu yayıncıdadır.</p>
        <Toggle checked={c.pv?.defaults.postTheme !== 'onyeditivi'} disabled={!c.pv} onChange={c.setPostTheme} label="Gönderi ve hikâyelerde NaHaber Bülten teması" />
      </Group>
    </div>
  )
}
