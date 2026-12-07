'use client'

/**
 * SES KLONLAMA (Seslendirme Stüdyosu → Ses klonlama)
 * Örnek kayıt yükle ya da kaydet → izin beyanı → kendi GPU sunucumuzda test et → dinle → onayla / reddet.
 * Onaylı sesler AI Stüdyo'da (seslendirme, konuşan avatar) seçilebilir.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Loader2, Mic, Play, RefreshCw, Square, Trash2, Upload, X } from 'lucide-react'
import { chunkUpload } from '@/components/admin/aiStudio/chunkUpload'
import { cn } from '@/lib/utils'
import { AI_VOICE_STATUS_LABEL, DEFAULT_VOICE_TEST_TEXT, VOICE_LIMITS, type AiVoice } from '@/lib/aiStudio/voices'
import type { GpuState } from '@/lib/aiStudio/model'
import { reelsCall } from './reelsApi'

type TestView = { id: string; status: string; progress: number; message: string | null; error: string | null; url: string | null; gpuSeconds: number | null }
type VoiceRow = AiVoice & { sampleUrl: string | null; test: TestView | null }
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
  const [sample, setSample] = useState<{ path: string; url: string } | null>(null)
  const [recording, setRecording] = useState(false)
  const [recSec, setRecSec] = useState(0)
  const recRef = useRef<MediaRecorder | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [upPct, setUpPct] = useState<number | null>(null)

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

  useEffect(
    () => () => {
      if (timerRef.current) clearInterval(timerRef.current)
      recRef.current?.stream.getTracks().forEach((t) => t.stop())
    },
    [],
  )

  const uploadBlob = async (blob: Blob) => {
    setErr(null)
    setBusy('upload')
    setUpPct(0)
    try {
      // parça parça yükleme: 50 MB'a kadar (tek istekte Vercel ~4,5 MB kabul eder)
      const file = blob instanceof File ? blob : new File([blob], 'kayit', { type: blob.type || 'audio/webm' })
      const j = await chunkUpload(file, 'voice', setUpPct)
      setSample({ path: j.path, url: j.url })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(null)
      setUpPct(null)
    }
  }

  const onFile = (f: File) => {
    if (f.size > VOICE_LIMITS.sampleBytes) return setErr('Kayıt 50 MB’dan küçük olmalı')
    void uploadBlob(f)
  }

  const stopRec = () => {
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = null
    if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop()
    setRecording(false)
  }

  const startRec = async () => {
    setErr(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true } })
      const rec = new MediaRecorder(stream)
      const chunks: Blob[] = []
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' })
        void uploadBlob(blob)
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
      setErr('Mikrofona erişilemedi — tarayıcı iznini kontrol edin ya da dosya yükleyin')
    }
  }

  const create = async () => {
    if (!sample) return
    setErr(null)
    setBusy('create')
    const r = await reelsCall<{ voice: AiVoice }>('POST', '/api/admin/ai-studio/voices', {
      action: 'create',
      name,
      gender,
      owner,
      consent,
      samplePath: sample.path,
      sampleText,
    })
    setBusy(null)
    if (!r.ok) return setErr(r.error)
    setName('')
    setGender('')
    setOwner('')
    setSampleText('')
    setConsent(false)
    setSample(null)
    await load()
  }

  const act = async (action: 'test' | 'approve' | 'reject' | 'delete', id: string) => {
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

  const canCreate = !!sample && name.trim().length >= 2 && !!gender && owner.trim().length >= 2 && consent && !busy

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold">Ses klonlama</h2>
          <p className="mt-1 max-w-3xl text-xs text-[rgb(var(--color-muted))]">
            10–30 saniyelik temiz bir örnek kayıttan kendi GPU sunucumuzda ses üretilir. Önce test edip dinleyin; yalnız onayladığınız sesler AI Stüdyo’da
            (seslendirme, konuşan avatar) seçilebilir. Haber videolarının kategori seslerine bağlanması sonraki adımdır.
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

        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept="audio/*" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
          <button type="button" disabled={!!busy || recording} onClick={() => fileRef.current?.click()} className={cn(btn, 'border border-[rgb(var(--color-border))]')}>
            <Upload className="h-4 w-4" /> Örnek kayıt yükle
          </button>
          {recording ? (
            <button type="button" onClick={stopRec} className={cn(btn, 'bg-red-600 text-white')}>
              <Square className="h-4 w-4" /> Kaydı bitir ({recSec} sn)
            </button>
          ) : (
            <button type="button" disabled={!!busy} onClick={() => void startRec()} className={cn(btn, 'border border-[rgb(var(--color-border))]')}>
              <Mic className="h-4 w-4" /> Mikrofonla kaydet
            </button>
          )}
          {busy === 'upload' ? (
            <span className="inline-flex items-center gap-1 text-xs">
              <Loader2 className="h-4 w-4 animate-spin" aria-label="Yükleniyor" />
              {upPct != null ? `%${Math.round(upPct * 100)}` : null}
            </span>
          ) : null}
          {sample ? <audio controls src={sample.url} className="h-9" /> : <span className="text-xs text-[rgb(var(--color-muted))]">WAV, MP3, M4A, OGG · en çok 50 MB · sessiz ortamda, müziksiz · uzun kayıtta en temiz konuşma bölümü seçilir</span>}
        </div>

        <label className="block text-xs font-semibold">
          Kayıtta okunan metin (isteğe bağlı — yazılırsa ses daha çok benzer)
          <textarea className={cn(input, 'mt-1')} rows={2} maxLength={VOICE_LIMITS.sampleText} value={sampleText} onChange={(e) => setSampleText(e.target.value)} />
        </label>

        <label className="flex items-start gap-2 text-xs">
          <input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            Bu ses bana ait ya da sahibinden açık izin aldım. Ünlülerin ya da başkalarının seslerini izinsiz klonlamıyorum; izin kaydı (kim, ne zaman) saklanır.
          </span>
        </label>

        <button type="button" disabled={!canCreate} onClick={() => void create()} className={cn(btn, 'bg-red-600 text-white')}>
          {busy === 'create' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Sesi ekle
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
                      <p className="text-xs text-red-700 dark:text-red-300">Test başarısız: {t.error}</p>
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
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
