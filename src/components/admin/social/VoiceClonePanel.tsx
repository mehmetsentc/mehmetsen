'use client'

/**
 * SES KLONLAMA (Seslendirme Stüdyosu → Ses klonlama)
 * Örnek kayıt yükle ya da kaydet → izin beyanı → kendi GPU sunucumuzda test et → dinle → onayla / reddet.
 * Onaylı sesler AI Stüdyo'da (seslendirme, konuşan avatar) seçilebilir.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, Loader2, Mic, Play, RefreshCw, Replace, Square, Trash2, Undo2, Upload, X } from 'lucide-react'
import { chunkUpload } from '@/components/admin/aiStudio/chunkUpload'
import { cn } from '@/lib/utils'
import { AI_VOICE_STATUS_LABEL, DEFAULT_VOICE_TEST_TEXT, VOICE_LIMITS, type AiVoice, type VoiceErrorInfo } from '@/lib/aiStudio/voices'
import { fmtNum, fmtSec, type VoiceQuality, type VoiceQualitySummary } from '@/lib/aiStudio/voiceQuality'
import { MAX_SAMPLE_FILES, prepareVoiceSample } from './voiceSample'
import type { GpuState } from '@/lib/aiStudio/model'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { Button as StButton } from '@/components/media-studio/ui'
import { VoiceCloneV2 } from '@/components/media-studio/views/ai/VoiceCloneV2'
import { reelsCall } from './reelsApi'

type TestView = {
  id: string
  status: string
  progress: number
  message: string | null
  error: string | null
  errorInfo?: VoiceErrorInfo | null
  url: string | null
  gpuSeconds: number | null
}
type VoiceRow = AiVoice & { sampleUrl: string | null; prevSampleUrl?: string | null; test: TestView | null }
/** Yüklenmiş ve ölçülmüş örnek */
type Sample = { path: string; url: string; quality: VoiceQuality | null; summary: VoiceQualitySummary | null; changed: boolean }
type View = { configured: boolean; gpu: GpuState | null; voices: VoiceRow[] }

const btn = 'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-50'
const input = 'w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 py-2 text-sm'
const MAX_REC_SEC = 120

function gpuLine(g: GpuState | null, configured: boolean): string {
  if (!configured) return 'GPU hesabı bağlı değil'
  if (!g || g.status === 'kapali') return 'GPU kapalı — test gönderince açılır (ilk açılış ~5 dk)'
  if (g.status === 'aciliyor') return 'GPU açılıyor…'
  if (g.status === 'hazir') return 'GPU hazır'
  return 'GPU kapanıyor'
}

export function VoiceClonePanel() {
  const { active: shell } = useStudioShell()
  const [view, setView] = useState<View | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [testTexts, setTestTexts] = useState<Record<string, string>>({})
  const [confirmDel, setConfirmDel] = useState<string | null>(null)

  // yeni ses formu
  const [name, setName] = useState('')
  const [gender, setGender] = useState<'kadin' | 'erkek' | ''>('')
  const [owner, setOwner] = useState('')
  const [sampleText, setSampleText] = useState('')
  const [consent, setConsent] = useState(false)
  const [sample, setSample] = useState<Sample | null>(null)
  const [forceWeak, setForceWeak] = useState(false)
  const [autoTest, setAutoTest] = useState(false)
  // örnek değiştirme
  const [replaceFor, setReplaceFor] = useState<string | null>(null)
  const [repSample, setRepSample] = useState<Sample | null>(null)
  const [repText, setRepText] = useState('')
  const [sameOwner, setSameOwner] = useState(false)

  const load = useCallback(async () => {
    const r = await reelsCall<View>('GET', '/api/admin/ai-studio/voices')
    if (r.ok) setView(r.data)
    else setErr(r.error)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // test sürerken 10 sn'de bir yenile
  const active = view?.voices.some((v) => v.test && (v.test.status === 'sirada' || v.test.status === 'calisiyor')) ?? false
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => void load(), 10_000)
    return () => clearInterval(t)
  }, [active, load])

  const create = async (): Promise<boolean> => {
    if (!sample) return false
    setErr(null)
    setBusy('create')
    const r = await reelsCall<{ voice: AiVoice }>('POST', '/api/admin/ai-studio/voices', {
      action: 'create',
      name,
      gender,
      owner,
      consent,
      samplePath: sample.path,
      sampleText: sample.changed && sample.summary?.trimmed ? '' : sampleText,
      quality: sample.summary,
      autoTest,
    })
    setBusy(null)
    if (!r.ok) {
      setErr(r.error)
      return false
    }
    setName('')
    setGender('')
    setOwner('')
    setSampleText('')
    setConsent(false)
    setSample(null)
    setForceWeak(false)
    setAutoTest(false)
    if ((r.data as { gpuError?: string | null }).gpuError) setErr(`GPU açılamadı: ${(r.data as { gpuError?: string }).gpuError}`)
    await load()
    return true
  }

  const closeReplace = () => {
    setReplaceFor(null)
    setRepSample(null)
    setRepText('')
    setSameOwner(false)
  }

  const replace = async (id: string) => {
    if (!repSample) return
    setErr(null)
    setBusy(`replace:${id}`)
    const r = await reelsCall<{ gpuError?: string | null }>('POST', '/api/admin/ai-studio/voices', {
      action: 'replace',
      id,
      samplePath: repSample.path,
      sampleText: repSample.summary?.trimmed ? '' : repText,
      quality: repSample.summary,
      sameOwner,
    })
    setBusy(null)
    if (!r.ok) return setErr(r.error)
    closeReplace()
    await load()
  }

  const act = async (action: 'test' | 'approve' | 'reject' | 'delete' | 'revert', id: string) => {
    setErr(null)
    setBusy(`${action}:${id}`)
    const r = await reelsCall<{ gpuError?: string | null }>('POST', '/api/admin/ai-studio/voices', {
      action,
      id,
      ...(action === 'test' ? { text: testTexts[id] ?? DEFAULT_VOICE_TEST_TEXT } : {}),
    })
    setBusy(null)
    setConfirmDel(null)
    if (!r.ok) return setErr(r.error)
    if (r.data.gpuError) setErr(`GPU açılamadı: ${r.data.gpuError}`)
    await load()
  }

  const weak = !!sample?.quality?.issues.some((i) => i.level === 'hata')
  const textLocked = !!sample?.summary?.trimmed
  const canCreate = !!sample && (!weak || forceWeak) && name.trim().length >= 2 && !!gender && owner.trim().length >= 2 && consent && !busy

  if (shell)
    return (
      <VoiceCloneV2
        {...{ voices: view?.voices ?? null, gpu: gpuLine(view?.gpu ?? null, view?.configured ?? true).replace(' — ', '; '), err, busy, testTexts, act }}
        load={() => (setErr(null), load())}
        setTestText={(id, s) => setTestTexts((x) => ({ ...x, [id]: s }))}
        form={{
          name, setName, gender, setGender, owner, setOwner, sampleText, setSampleText, consent, setConsent, autoTest, setAutoTest, forceWeak, setForceWeak, sample, weak,
          locked: textLocked, can: canCreate, create,
          picker: <SamplePicker disabled={!!busy} onReady={(x) => { setSample(x); setForceWeak(false) }} onError={setErr} />,
        }}
        rep={{
          id: replaceFor, open: (id) => (closeReplace(), setReplaceFor(id)), close: closeReplace, sample: repSample, text: repText, setText: setRepText, sameOwner, setSameOwner, save: replace,
          picker: <SamplePicker disabled={!!busy} onReady={setRepSample} onError={setErr} />,
        }}
      />
    )

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold">Ses klonlama</h2>
          <p className="mt-1 max-w-3xl text-xs text-[rgb(var(--color-muted))]">
            15–30 saniyelik temiz bir örnek kayıttan kendi GPU sunucumuzda ses üretilir (eğitim yok, kayıt örnek olarak kullanılır). Kayıt yüklenince
            kalitesi burada ölçülür; uzun kayıtta ya da birden çok dosyada en temiz 30 sn seçilip o bölüm yüklenir. Önce test edip dinleyin; yalnız
            onayladığınız sesler AI Stüdyo’da ve Kurgu’nun ses galerisinde seçilebilir.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-[rgb(var(--color-muted))]">
          <span>{gpuLine(view?.gpu ?? null, view?.configured ?? true)}</span>
          <button type="button" className={cn(btn, 'border border-[rgb(var(--color-border))]')} onClick={() => void load()} aria-label="Yenile">
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {err ? (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          {err}
        </p>
      ) : null}

      {/* Yeni ses */}
      <section className="space-y-3 rounded-xl border border-[rgb(var(--color-border))] p-3">
        <h3 className="text-sm font-bold">Yeni ses ekle</h3>
        <div className="grid gap-3 md:grid-cols-3">
          <label className="text-xs font-semibold">
            Sesin adı
            <input className={cn(input, 'mt-1')} maxLength={VOICE_LIMITS.name} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ör: Ana haber spikeri" />
          </label>
          <label className="text-xs font-semibold">
            Sesin sahibi
            <input className={cn(input, 'mt-1')} maxLength={VOICE_LIMITS.owner} value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Ad soyad ya da «AI ile üretilmiş»" />
          </label>
          <fieldset className="text-xs font-semibold">
            <legend>Ses türü</legend>
            <div className="mt-1 flex gap-2">
              {(['kadin', 'erkek'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={gender === g}
                  onClick={() => setGender(g)}
                  className={cn(btn, 'border', gender === g ? 'border-red-600 bg-red-600 text-white' : 'border-[rgb(var(--color-border))]')}
                >
                  {g === 'kadin' ? 'Kadın' : 'Erkek'}
                </button>
              ))}
            </div>
          </fieldset>
        </div>

        <SamplePicker disabled={!!busy} onReady={(x) => { setSample(x); setForceWeak(false) }} onError={setErr} />
        {sample ? <SampleReport sample={sample} /> : null}
        {weak ? (
          <label className="flex items-start gap-2 text-xs">
            <input type="checkbox" className="mt-0.5" checked={forceWeak} onChange={(e) => setForceWeak(e.target.checked)} />
            <span>Kayıt zayıf görünüyor; yine de bu kayıtla eklemek istiyorum.</span>
          </label>
        ) : null}

        <label className="block text-xs font-semibold">
          Kayıtta okunan metin (isteğe bağlı — yazılırsa ses daha çok benzer)
          <textarea
            className={cn(input, 'mt-1 disabled:opacity-60')}
            rows={2}
            maxLength={VOICE_LIMITS.sampleText}
            value={textLocked ? '' : sampleText}
            disabled={textLocked}
            placeholder={textLocked ? 'Kayıttan bir bölüm kesildiği için okunan metin kullanılmaz. Metinle daha çok benzerlik için 30 sn’den kısa tek kayıt yükleyin.' : undefined}
            onChange={(e) => setSampleText(e.target.value)}
          />
        </label>

        <label className="flex items-start gap-2 text-xs">
          <input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            Bu ses bana ait ya da sahibinden açık izin aldım. Ünlülerin ya da başkalarının seslerini izinsiz klonlamıyorum; izin kaydı (kim, ne zaman) saklanır.
          </span>
        </label>

        <label className="flex items-start gap-2 text-xs">
          <input type="checkbox" className="mt-0.5" checked={autoTest} onChange={(e) => setAutoTest(e.target.checked)} />
          <span>
            Eklenince hemen test et — GPU sunucusu kapalıysa açılır (~5 dk) ve <b>ücretlidir</b>. İşaretlemezseniz testi daha sonra kendiniz başlatırsınız.
          </span>
        </label>

        <button type="button" disabled={!canCreate} onClick={() => void create()} className={cn(btn, 'bg-red-600 text-white')}>
          {busy === 'create' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {autoTest ? 'Sesi ekle ve test et' : 'Sesi ekle'}
        </button>
      </section>

      {/* Sesler */}
      {!view ? (
        <p className="flex items-center gap-2 text-sm text-[rgb(var(--color-muted))]">
          <Loader2 className="h-4 w-4 animate-spin" /> Yükleniyor…
        </p>
      ) : view.voices.length === 0 ? (
        <p className="text-sm text-[rgb(var(--color-muted))]">Henüz klon ses yok.</p>
      ) : (
        <ul className="space-y-3">
          {view.voices.map((v) => {
            const t = v.test
            const running = t && (t.status === 'sirada' || t.status === 'calisiyor')
            return (
              <li key={v.id} className="space-y-2 rounded-xl border border-[rgb(var(--color-border))] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{v.name}</span>
                  <span className="text-xs text-[rgb(var(--color-muted))]">
                    {v.gender === 'kadin' ? 'Kadın' : 'Erkek'} · sahibi: {v.consent.owner}
                  </span>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-xs font-bold',
                      v.status === 'onayli'
                        ? 'bg-green-100 text-green-800 dark:bg-green-950/50 dark:text-green-300'
                        : v.status === 'reddedildi'
                          ? 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
                    )}
                  >
                    {AI_VOICE_STATUS_LABEL[v.status]}
                  </span>
                  {v.quality ? <QualityChip q={v.quality} /> : null}
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[rgb(var(--color-muted))]">Örnek kayıt</p>
                    {v.sampleUrl ? <audio controls src={v.sampleUrl} className="h-9 w-full" /> : <p className="text-xs">—</p>}
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[rgb(var(--color-muted))]">Klon ses (test)</p>
                    {t?.status === 'hazir' && t.url ? (
                      <audio controls src={t.url} className="h-9 w-full" />
                    ) : running ? (
                      <p className="flex items-center gap-2 text-xs">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {t!.status === 'sirada' ? 'Sırada — GPU açılıyor olabilir (~5 dk)' : `${t!.message ?? 'Üretiliyor'} (%${Math.round(t!.progress * 100)})`}
                      </p>
                    ) : t?.status === 'hata' ? (
                      <div className="rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                        <p className="font-bold">Test başarısız: {t.errorInfo?.title ?? 'Beklenmeyen hata'}</p>
                        <p className="mt-0.5">{t.errorInfo?.fix ?? 'Yeniden test edin.'}</p>
                        {t.error ? (
                          <details className="mt-1 opacity-80">
                            <summary className="cursor-pointer">Ayrıntı</summary>
                            <code className="break-all">{t.error}</code>
                          </details>
                        ) : null}
                      </div>
                    ) : (
                      <p className="text-xs text-[rgb(var(--color-muted))]">Henüz test edilmedi</p>
                    )}
                  </div>
                </div>

                {v.status !== 'reddedildi' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      className={cn(input, 'min-w-0 flex-1')}
                      maxLength={VOICE_LIMITS.testText}
                      value={testTexts[v.id] ?? v.testText ?? DEFAULT_VOICE_TEST_TEXT}
                      onChange={(e) => setTestTexts((s) => ({ ...s, [v.id]: e.target.value }))}
                      aria-label={`${v.name} test metni`}
                    />
                    <button type="button" disabled={!!busy || !!running} onClick={() => void act('test', v.id)} className={cn(btn, 'border border-[rgb(var(--color-border))]')}>
                      {busy === `test:${v.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Test et
                    </button>
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  {v.status !== 'onayli' && t?.status === 'hazir' ? (
                    <button type="button" disabled={!!busy} onClick={() => void act('approve', v.id)} className={cn(btn, 'bg-green-700 text-white')}>
                      <Check className="h-4 w-4" /> Onayla
                    </button>
                  ) : null}
                  {v.status !== 'reddedildi' ? (
                    <button type="button" disabled={!!busy} onClick={() => void act('reject', v.id)} className={cn(btn, 'border border-[rgb(var(--color-border))]')}>
                      <X className="h-4 w-4" /> {v.status === 'onayli' ? 'Onayı kaldır (reddet)' : 'Reddet'}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={!!busy || !!running}
                    onClick={() => (replaceFor === v.id ? closeReplace() : (closeReplace(), setReplaceFor(v.id)))}
                    className={cn(btn, 'border border-[rgb(var(--color-border))]')}
                  >
                    <Replace className="h-4 w-4" /> Örneği değiştir
                  </button>
                  {v.prev ? (
                    <button type="button" disabled={!!busy || !!running} onClick={() => void act('revert', v.id)} className={cn(btn, 'border border-[rgb(var(--color-border))]')}>
                      {busy === `revert:${v.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />} Önceki kayda dön
                    </button>
                  ) : null}
                  {confirmDel === v.id ? (
                    <>
                      <button type="button" disabled={!!busy} onClick={() => void act('delete', v.id)} className={cn(btn, 'bg-red-700 text-white')}>
                        <Trash2 className="h-4 w-4" /> Evet, kalıcı sil
                      </button>
                      <button type="button" onClick={() => setConfirmDel(null)} className={cn(btn, 'border border-[rgb(var(--color-border))]')}>
                        Vazgeç
                      </button>
                    </>
                  ) : (
                    <button type="button" disabled={!!busy} onClick={() => setConfirmDel(v.id)} className={cn(btn, 'border border-[rgb(var(--color-border))] text-red-700 dark:text-red-300')}>
                      <Trash2 className="h-4 w-4" /> Sil
                    </button>
                  )}
                </div>

                {v.prev && v.prevSampleUrl ? (
                  <p className="flex flex-wrap items-center gap-2 text-xs text-[rgb(var(--color-muted))]">
                    Önceki kayıt ({AI_VOICE_STATUS_LABEL[v.prev.status].toLocaleLowerCase('tr')}):
                    <audio controls src={v.prevSampleUrl} className="h-8" />
                  </p>
                ) : null}

                {replaceFor === v.id ? (
                  <div className="space-y-2 rounded-lg border border-dashed border-[rgb(var(--color-border))] p-3">
                    <p className="text-xs font-bold">Yeni örnek kayıt</p>
                    <p className="text-xs text-[rgb(var(--color-muted))]">
                      Ses yeniden «Test bekliyor» olur; dinleyip onaylayana kadar üretimde seçilemez. Beğenmezseniz «Önceki kayda dön» ile eski kayıt ve durumu geri gelir.
                    </p>
                    <SamplePicker disabled={!!busy} onReady={setRepSample} onError={setErr} />
                    {repSample ? <SampleReport sample={repSample} /> : null}
                    <textarea
                      className={cn(input, 'disabled:opacity-60')}
                      rows={2}
                      maxLength={VOICE_LIMITS.sampleText}
                      value={repSample?.summary?.trimmed ? '' : repText}
                      disabled={!!repSample?.summary?.trimmed}
                      placeholder={repSample?.summary?.trimmed ? 'Kesilen kayıtta okunan metin kullanılmaz' : 'Kayıtta okunan metin (isteğe bağlı)'}
                      onChange={(e) => setRepText(e.target.value)}
                      aria-label="Yeni kayıtta okunan metin"
                    />
                    <label className="flex items-start gap-2 text-xs">
                      <input type="checkbox" className="mt-0.5" checked={sameOwner} onChange={(e) => setSameOwner(e.target.checked)} />
                      <span>Yeni kayıt da {v.consent.owner} adlı kişiye ait; izin beyanı geçerli.</span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!repSample || !sameOwner || !!busy}
                        onClick={() => void replace(v.id)}
                        className={cn(btn, 'bg-red-600 text-white')}
                      >
                        {busy === `replace:${v.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Kaydı değiştir
                      </button>
                      <button type="button" onClick={closeReplace} className={cn(btn, 'border border-[rgb(var(--color-border))]')}>
                        Vazgeç
                      </button>
                    </div>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

const SCORE: Record<VoiceQuality['score'], { label: string; cls: string }> = {
  iyi: { label: 'Kayıt iyi', cls: 'bg-green-100 text-green-800 dark:bg-green-950/50 dark:text-green-300' },
  orta: { label: 'Kayıt orta', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300' },
  zayif: { label: 'Kayıt zayıf', cls: 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300' },
}

function QualityChip({ q }: { q: VoiceQualitySummary }) {
  const s = SCORE[q.score]
  return (
    <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', s.cls)} title={`Konuşma ${fmtNum(q.speechSec)} sn · SNR ${q.snrDb} dB`}>
      {s.label} · {fmtNum(q.speechSec)} sn konuşma{q.files > 1 ? ` · ${q.files} dosya` : ''}
    </span>
  )
}

/** Yüklenen örneğin ölçüm sonucu */
function SampleReport({ sample }: { sample: Sample }) {
  const q = sample.quality
  const sm = sample.summary
  return (
    <div className="space-y-2 rounded-lg bg-[rgb(var(--color-surface))] p-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <audio controls src={sample.url} className="h-9" />
        {q && sm ? <QualityChip q={sm} /> : <span className="text-[rgb(var(--color-muted))]">Tarayıcı bu kaydı ölçemedi — özgün dosya yüklendi; GPU ilk 30 sn’yi kullanır.</span>}
      </div>
      {q && sm ? (
        <>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
            <div>
              <dt className="text-[rgb(var(--color-muted))]">Kullanılan süre</dt>
              <dd className="font-semibold">{fmtSec(sm.durationSec)}</dd>
            </div>
            <div>
              <dt className="text-[rgb(var(--color-muted))]">Konuşma</dt>
              <dd className="font-semibold">{fmtSec(sm.speechSec)}</dd>
            </div>
            <div>
              <dt className="text-[rgb(var(--color-muted))]">Gürültüye oran (SNR)</dt>
              <dd className="font-semibold">{sm.snrDb} dB</dd>
            </div>
            <div>
              <dt className="text-[rgb(var(--color-muted))]">Ses düzeyi</dt>
              <dd className="font-semibold">{q.speechDb} dBFS</dd>
            </div>
          </dl>
          {sm.trimmed ? (
            <p className="text-[rgb(var(--color-muted))]">
              {sm.files > 1 ? `${sm.files} kayıt birleştirildi (${fmtSec(sm.trimmed.ofSec)}); ` : `Kayıt ${fmtSec(sm.trimmed.ofSec)}; `}
              en temiz bölüm seçildi: {fmtSec(sm.trimmed.startSec)} – {fmtSec(sm.trimmed.endSec)}. Yukarıda dinlediğiniz, yüklenen bölümdür.
            </p>
          ) : sm.files > 1 ? (
            <p className="text-[rgb(var(--color-muted))]">{sm.files} kayıt birleştirildi.</p>
          ) : null}
          {q.issues.length ? (
            <ul className="space-y-1">
              {q.issues.map((i) => (
                <li key={i.code} className={cn('flex items-start gap-1.5', i.level === 'hata' ? 'text-red-700 dark:text-red-300' : 'text-amber-800 dark:text-amber-300')}>
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                  {i.text}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-green-700 dark:text-green-300">Sorun bulunmadı.</p>
          )}
        </>
      ) : null}
    </div>
  )
}

/** Dosya(lar) yükle ya da mikrofonla kaydet → tarayıcıda ölç/kes → yükle */
function SamplePicker({ disabled, onReady, onError }: { disabled: boolean; onReady: (s: Sample) => void; onError: (e: string | null) => void }) {
  const { active: shell } = useStudioShell()
  const [recording, setRecording] = useState(false)
  const [recSec, setRecSec] = useState(0)
  const [stage, setStage] = useState<null | 'olcum' | 'yukleme'>(null)
  const [upPct, setUpPct] = useState<number | null>(null)
  const recRef = useRef<MediaRecorder | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(
    () => () => {
      if (timerRef.current) clearInterval(timerRef.current)
      recRef.current?.stream.getTracks().forEach((t) => t.stop())
    },
    [],
  )

  const handle = async (blobs: Blob[]) => {
    onError(null)
    try {
      setStage('olcum')
      const prep = await prepareVoiceSample(blobs)
      setStage('yukleme')
      setUpPct(0)
      const j = await chunkUpload(prep.file, 'voice', setUpPct)
      onReady({ path: j.path, url: j.url, quality: prep.quality, summary: prep.summary, changed: prep.changed })
    } catch (e) {
      onError((e as Error).message)
    } finally {
      setStage(null)
      setUpPct(null)
    }
  }

  const onFiles = (list: FileList | null) => {
    const files = Array.from(list ?? [])
    if (!files.length) return
    if (files.length > MAX_SAMPLE_FILES) return onError(`En çok ${MAX_SAMPLE_FILES} kayıt seçin`)
    if (files.some((f) => f.size > VOICE_LIMITS.sampleBytes)) return onError('Her kayıt 50 MB’dan küçük olmalı')
    void handle(files)
  }

  const stopRec = () => {
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = null
    if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop()
    setRecording(false)
  }

  const startRec = async () => {
    onError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true } })
      const rec = new MediaRecorder(stream)
      const chunks: Blob[] = []
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        void handle([new Blob(chunks, { type: rec.mimeType || 'audio/webm' })])
      }
      recRef.current = rec
      rec.start()
      setRecording(true)
      setRecSec(0)
      const t0 = Date.now()
      timerRef.current = setInterval(() => {
        const s = Math.floor((Date.now() - t0) / 1000)
        setRecSec(s)
        if (s >= MAX_REC_SEC) stopRec()
      }, 250)
    } catch {
      onError('Mikrofona erişilemedi — tarayıcı iznini kontrol edin ya da dosya yükleyin')
    }
  }

  const off = disabled || !!stage
  if (shell)
    return (
      <div className="rounded-lg border border-dashed border-[rgb(var(--border-strong))] p-5 text-center">
        <input ref={fileRef} type="file" accept="audio/*" multiple className="hidden" aria-label="Ses kaydı" onChange={(e) => { onFiles(e.target.files); e.target.value = '' }} />
        <div className="flex flex-wrap justify-center gap-2">
          {recording ? <StButton variant="primary" icon={Square} onClick={stopRec}>Kaydı bitir, {recSec} sn</StButton> : (
            <>
              <StButton icon={Upload} disabled={off} onClick={() => fileRef.current?.click()}>Kayıt yükle</StButton>
              <StButton icon={Mic} disabled={off} onClick={() => void startRec()}>Mikrofonla kaydet</StButton>
            </>
          )}
        </div>
        <p className="st-meta mt-3" role="status">{stage === 'olcum' ? 'Kalite ölçülüyor' : stage ? `Yükleniyor${upPct != null ? ` %${Math.round(upPct * 100)}` : ''}` : `WAV, MP3, M4A ya da OGG; en çok ${MAX_SAMPLE_FILES} dosya, her biri 50 MB`}</p>
      </div>
    )
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        ref={fileRef}
        type="file"
        accept="audio/*"
        multiple
        className="hidden"
        onChange={(e) => {
          onFiles(e.target.files)
          e.target.value = ''
        }}
      />
      <button type="button" disabled={off || recording} onClick={() => fileRef.current?.click()} className={cn(btn, 'border border-[rgb(var(--color-border))]')}>
        <Upload className="h-4 w-4" /> Kayıt yükle
      </button>
      {recording ? (
        <button type="button" onClick={stopRec} className={cn(btn, 'bg-red-600 text-white')}>
          <Square className="h-4 w-4" /> Kaydı bitir ({recSec} sn)
        </button>
      ) : (
        <button type="button" disabled={off} onClick={() => void startRec()} className={cn(btn, 'border border-[rgb(var(--color-border))]')}>
          <Mic className="h-4 w-4" /> Mikrofonla kaydet
        </button>
      )}
      {stage ? (
        <span className="inline-flex items-center gap-1 text-xs" role="status">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          {stage === 'olcum' ? 'Kalite ölçülüyor…' : `Yükleniyor${upPct != null ? ` %${Math.round(upPct * 100)}` : '…'}`}
        </span>
      ) : (
        <span className="text-xs text-[rgb(var(--color-muted))]">
          WAV, MP3, M4A, OGG · dosya başına 50 MB · en çok {MAX_SAMPLE_FILES} dosya (birleştirilir) · sessiz ortamda, müziksiz · 15–30 sn konuşma ideal
        </span>
      )}
    </div>
  )
}
