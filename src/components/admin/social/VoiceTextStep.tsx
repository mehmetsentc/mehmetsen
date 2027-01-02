'use client'

/**
 * SESLENDİRME METNİ ADIMI (20 Ara 2026) — video üretilmeden önce okunacak metin gösterilir, düzeltilir, onaylanır.
 * Onaylanan metin üretime aynen gider (lib/reels/voiceTextRules). Düzeltilen metin pencere kapansa da sayfa
 * yenilenene kadar saklanır; yapay zekâ metni 10 dakika.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, RotateCcw, Sparkles } from 'lucide-react'
import { VOICE_OPTIONS_DEFAULT, VOICE_STYLES, VOICE_STYLE_IDS, type VoiceActionId, type VoiceEditorOptions, type VoiceStyleId } from '@/lib/reels/voiceEditor/options'
import type { VoiceSource } from '@/lib/reels/voiceEditor/quality'
import { VoiceEditorPanel } from './VoiceEditorPanel'
import { useFactGate } from './VoiceDirectorSection'
import { sourceGate, useNewsSource } from './voiceSource'
import { cn } from '@/lib/utils'
import { neutralizeSocialText } from '@/lib/social/sensitiveNews'
import { VOICE_TEXT_MAX, VOICE_TEXT_TITLE, tidyVoiceText, voiceTextKind, voiceTextProblem, voiceTextSeconds, type VoiceTextKind } from '@/lib/reels/voiceTextRules'
import { reelsCall } from './reelsApi'

type Source = 'ai' | 'rules' | 'studio'
type Entry = { text: string; source: Source; autoKind: VoiceTextKind; at: number; ref?: VoiceSource | null; voice?: string | null; opts?: string }
/** Haber başına anlatım seçenekleri (sayfa yenilenene kadar) */
const optionStore = new Map<string, VoiceEditorOptions>()
const drafts = new Map<string, Entry>()
const AI_TTL_MS = 10 * 60_000
const fresh = (e: Entry | undefined): Entry | null => (e && (e.source === 'studio' || Date.now() - e.at < AI_TTL_MS) ? e : null)

export type VoiceTextCtl = ReturnType<typeof useVoiceText>

export function useVoiceText({ newsId, style, active, initial }: { newsId: string; style: string; active: boolean; initial?: string | null }) {
  const known = voiceTextKind(style)
  const key = `${newsId}|${known === 'intro' ? 'giris' : 'metin'}`
  const [entry, setEntry] = useState<Entry | null>(() => {
    if (initial?.trim() && known !== 'intro') drafts.set(key, { text: initial.trim(), source: 'studio', autoKind: 'spoken', at: Date.now() })
    return fresh(drafts.get(key))
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [undo, setUndo] = useState<Entry | null>(null)
  const current = useRef(key)
  const [options, setOptionsState] = useState<VoiceEditorOptions>(() => optionStore.get(newsId) ?? VOICE_OPTIONS_DEFAULT)
  const setOptions = (v: VoiceEditorOptions) => {
    optionStore.set(newsId, v)
    setOptionsState(v)
  }

  const load = useCallback(async (action?: { id: VoiceActionId; from: Entry }) => {
    setLoading(true)
    setError(null)
    const r = await reelsCall<{ text: string; kind: VoiceTextKind; source: Source; ref?: VoiceSource | null; voice?: string | null }>('POST', '/api/admin/social/reels/share', { newsId, format: 'reel', draftText: true, voiceOptions: options, ...(action ? { voiceAction: action.id, actionText: action.from.text } : {}), ...(style !== 'auto' ? { style } : {}) })
    if (current.current !== key) return
    setLoading(false)
    if (!r.ok) return setError(r.error)
    const e: Entry = { text: r.data.text, source: r.data.source, autoKind: r.data.kind, at: Date.now(), ref: r.data.ref ?? null, voice: r.data.voice ?? null, opts: JSON.stringify(options) }
    // geri dönüş yalnız yeni metin gelince açılır; istek başarısızsa ekrandaki metin zaten yerinde
    if (action) setUndo(action.from)
    drafts.set(key, e)
    setEntry(e)
  }, [newsId, style, key, options])

  // tarz değişince (giriş yazısı ↔ okunan metin) o türün metnine geçilir
  useEffect(() => {
    current.current = key
    setEntry(fresh(drafts.get(key)))
    setUndo(null)
    setError(null)
    setLoading(false)
    return () => {
      current.current = ''
    }
  }, [key])
  useEffect(() => {
    if (active && known !== 'none' && !fresh(drafts.get(key))) void load()
    // yalnız adım açılınca ya da metin türü değişince
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, key, known === 'none'])

  // yazarken gelmiş sunucu metni yazılanı ezmesin: yükleme sırasında kutu kapalıdır
  const edit = (text: string) => {
    const e: Entry = { ...entry, text, source: 'studio', autoKind: entry?.autoKind ?? 'spoken', at: Date.now() }
    drafts.set(key, e)
    setEntry(e)
  }
  const rewrite = (id: VoiceActionId = 'yeniden') => void load(entry?.text.trim() ? { id, from: entry } : undefined)
  const restore = () => {
    if (!undo) return
    drafts.set(key, undo)
    setEntry(undo)
    setUndo(null)
  }

  const kind: VoiceTextKind = style === 'auto' && entry ? entry.autoKind : known
  const needed = known !== 'none' && kind !== 'none'
  const text = entry?.text ?? ''
  const typed = useNewsSource(newsId, active && needed && kind !== 'intro' && !loading && !entry?.ref && !!text.trim(), options.notes)
  const ref = entry?.ref ?? typed.source
  const gate = useFactGate(needed && kind !== 'intro' ? text : '', ref)
  const problem = !needed ? null : loading ? 'Metin hazırlanıyor.' : voiceTextProblem(text, kind, kind === 'intro' ? VOICE_TEXT_MAX : options.limit) ?? sourceGate(typed.state) ?? gate.blocked
  return {
    kind, needed, text, source: entry?.source ?? null, loading, error, problem, edit, rewrite, restore: undo ? restore : null, undoOwn: undo?.source === 'studio',
    options, setOptions, ref, sourceFailed: typed.state === 'failed', voice: entry?.voice ?? null, limit: kind === 'intro' ? VOICE_TEXT_MAX : options.limit, gate,
    stale: !!entry?.opts && entry.opts !== JSON.stringify(options),
    /** Üretime giden metin. Değiştirilmeyen giriş yazısı gönderilmez: yabancı dilli videoda sunucu onu çevirir. */
    approved: needed && entry && !problem && !(kind === 'intro' && entry.source !== 'studio') ? tidyVoiceText(text, kind) : null,
  }
}

export function VoiceTextBox({ vt, lang = 'tr', styleFirst = false }: { vt: VoiceTextCtl; lang?: string; /** Telefon: anlatım tarzı metnin üstünde, açık durur */ styleFirst?: boolean }) {
  if (!vt.needed) return null
  const title = VOICE_TEXT_TITLE[vt.kind]
  const hint =
    vt.kind === 'intro' ? 'Videonun ilk saniyelerinde görünür. İlk satır başlık, kalanı açıklama olur.'
      : vt.kind === 'screen' ? 'Bu şablonda seslendirme yok; metin ekranda yazıldığı gibi görünür.'
        : 'Onayladığınız metin aynen okunur; hiçbir sözcüğü değiştirilmez.'
  const softened = !vt.loading && vt.kind !== 'intro' && neutralizeSocialText(vt.text) !== vt.text
  return (
    <section className="space-y-1.5 rounded-xl border border-[rgb(var(--color-border))] p-3 text-xs" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-bold">{title}</p>
        <div className="flex gap-3">
          {vt.kind === 'intro' && vt.restore ? (
            <button type="button" onClick={vt.restore} className="flex items-center gap-1 font-semibold text-[rgb(var(--text-link))] hover:underline">
              <RotateCcw className="h-3 w-3" aria-hidden /> Benim metnime dön
            </button>
          ) : null}
          {vt.kind === 'intro' ? (
            <button type="button" disabled={vt.loading} onClick={() => vt.rewrite()} className="flex items-center gap-1 font-semibold text-[rgb(var(--text-link))] hover:underline disabled:opacity-50">
              <Sparkles className="h-3 w-3" aria-hidden /> Yeniden yazdır
            </button>
          ) : null}
        </div>
      </div>
      {styleFirst && vt.kind !== 'intro' ? (
        <label className="block">Anlatım tarzı
          <select value={vt.options.style} disabled={vt.loading} onChange={(e) => vt.setOptions({ ...vt.options, style: e.target.value as VoiceStyleId })} className="mt-1 h-12 w-full rounded-[10px] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-3 text-[16px]">
            {VOICE_STYLE_IDS.map((id) => <option key={id} value={id}>{VOICE_STYLES[id].label}</option>)}
          </select>
        </label>
      ) : null}
      {vt.loading ? (
        <p role="status" className="flex min-h-[9rem] items-center justify-center gap-2 rounded-lg bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Metin hazırlanıyor
        </p>
      ) : (
        <textarea
          value={vt.text}
          onChange={(e) => vt.edit(e.target.value)}
          rows={8}
          aria-label={title}
          aria-invalid={!!vt.problem}
          className="block w-full resize-y rounded-lg border border-[rgb(var(--color-border))] bg-transparent p-2.5 text-sm leading-relaxed outline-none focus:border-[rgb(var(--color-brand))]"
        />
      )}
      {/* Telefonda neden, kutunun hemen altında görünür */}
      {vt.error && styleFirst ? <p role="alert" className="!text-[14px] font-semibold text-red-700 dark:text-red-300">{vt.error} Metni kendiniz de yazabilirsiniz.</p> : null}
      <div className="flex justify-between gap-3 text-[11px] text-[rgb(var(--color-muted))]">
        <span>{hint}</span>
        {!vt.loading ? (
          <span className={cn('shrink-0 tabular-nums', vt.text.trim().length > vt.limit && 'font-bold text-red-600')}>
            {vt.text.trim().length}/{vt.limit}
            {vt.kind === 'spoken' ? ` · yaklaşık ${voiceTextSeconds(vt.text)} sn` : ''}
          </span>
        ) : null}
      </div>
      {vt.kind !== 'intro' ? (
        <VoiceEditorPanel value={vt.options} onChange={vt.setOptions} text={vt.text} busy={vt.loading} onAction={vt.rewrite} onUndo={vt.restore} undoLabel={vt.undoOwn ? 'Benim metnime dön' : 'Önceki metne dön'} stale={vt.stale} source={vt.ref} sourceFailed={vt.sourceFailed} voice={vt.voice} spoken={vt.kind === 'spoken'} gate={vt.gate} />
      ) : null}
      {vt.error && !styleFirst ? <p role="alert" className="font-semibold text-red-600">{vt.error} Metni kendiniz de yazabilirsiniz.</p> : null}
      {!vt.loading && vt.problem && vt.problem !== vt.gate.blocked && !(vt.error && !vt.text) ? <p role="alert" className="font-semibold text-red-600">{vt.problem}</p> : null}
      {!vt.loading && vt.source === 'rules' && vt.kind !== 'intro' ? <p className="font-semibold text-amber-700 dark:text-amber-300">Yapay zekâ metni kullanılamadı; metin haberden derlendi. Okuyup denetleyin.</p> : null}
      {softened ? <p className="text-amber-700 dark:text-amber-300">Metinde sosyal medyada kısıtlanabilecek bir ölüm ya da şiddet ifadesi var. Onaylarsanız olduğu gibi kullanılır.</p> : null}
      {lang !== 'tr' ? <p className="text-amber-700 dark:text-amber-300">{vt.kind === 'intro' ? 'Değiştirdiğiniz giriş yazısı çevrilmez, yazdığınız dilde görünür.' : 'Video dili Türkçe değil: onayladığınız metin seçilen dile çevrilerek okunur.'}</p> : null}
    </section>
  )
}

/** Yayın onayında metnin son hâli (salt okunur). */
export function VoiceTextSummary({ vt, onEdit }: { vt: VoiceTextCtl; onEdit: () => void }) {
  if (!vt.needed || !vt.text) return null
  return (
    <section className="rounded-lg border border-[rgb(var(--color-border))] p-2.5 text-xs" aria-label={`Onaylanan ${VOICE_TEXT_TITLE[vt.kind].toLocaleLowerCase('tr-TR')}`}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="font-bold">{VOICE_TEXT_TITLE[vt.kind]}</p>
        <button type="button" onClick={onEdit} className="font-semibold text-[rgb(var(--text-link))] hover:underline">Düzenle</button>
      </div>
      <p className="max-h-32 overflow-y-auto whitespace-pre-line leading-relaxed">{vt.text.trim()}</p>
    </section>
  )
}
