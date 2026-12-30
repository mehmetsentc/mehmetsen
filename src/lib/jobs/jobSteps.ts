/**
 * GÖREV MERKEZİ (Aralık 2026) — bir işin adım adım ilerleyişi (saf modül; istemci + sunucu + test).
 *
 * Her arka plan işi (`reelJobs/{id}.stepsJson`) sıralı adımlar taşır: biri «çalışıyor», öncekiler
 * «bitti». Görev Merkezi ve köşedeki iş paneli bu listeyi animasyonla gösterir.
 * AI Stüdyo (GPU) işleri kendi durum alanından aynı biçime çevrilir (`aiJobSteps`).
 */

export type JobStepState = 'wait' | 'run' | 'done' | 'fail' | 'skip'

export type JobStep = {
  id: string
  label: string
  state: JobStepState
  /** kısa açıklama (ör. «AI yönetmen: Konum — yerel haber») */
  note?: string | null
  /** 0–1, yalnız çalışan adımda */
  pct?: number | null
  startedAt?: number | null
  finishedAt?: number | null
}

export type JobSteps = { steps: JobStep[]; updatedAt: number }

/** Haber videosu (Reels) işinin adımları. */
export const REEL_STEPS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'oku', label: 'Haber okunuyor' },
  { id: 'yonetmen', label: 'AI yönetmen planlıyor' },
  { id: 'ses', label: 'Seslendirme' },
  { id: 'medya', label: 'Görsel ve videolar hazırlanıyor' },
  { id: 'cizim', label: 'Sahneler çiziliyor' },
  { id: 'yukle', label: 'Video kaydediliyor' },
]

export const emptySteps = (defs: ReadonlyArray<{ id: string; label: string }>, now = Date.now()): JobSteps => ({
  steps: defs.map((d) => ({ id: d.id, label: d.label, state: 'wait' })),
  updatedAt: now,
})

/**
 * `id` adımına geç: önceki çalışan adım biter, aradaki beklemedekiler «atlandı» olur.
 * Listede olmayan adım sona eklenir (ör. paylaşım).
 */
export function enterStep(s: JobSteps, id: string, label?: string, now = Date.now()): JobSteps {
  let steps = s.steps.map((x) => ({ ...x }))
  if (!steps.some((x) => x.id === id)) steps.push({ id, label: label ?? id, state: 'wait' })
  const at = steps.findIndex((x) => x.id === id)
  steps = steps.map((x, i) => {
    if (i < at && x.state === 'run') return { ...x, state: 'done', pct: null, finishedAt: now }
    if (i < at && x.state === 'wait') return { ...x, state: 'skip' }
    if (i === at) return { ...x, ...(label ? { label } : {}), state: 'run', pct: null, startedAt: x.state === 'run' ? x.startedAt ?? now : now, finishedAt: null }
    return x
  })
  return { steps, updatedAt: now }
}

/** Çalışan adımın yüzdesi / notu. */
export function updateStep(s: JobSteps, patch: { pct?: number | null; note?: string | null }, now = Date.now()): JobSteps {
  return {
    steps: s.steps.map((x) =>
      x.state === 'run'
        ? {
            ...x,
            ...(patch.pct !== undefined ? { pct: patch.pct == null ? null : Math.max(0, Math.min(1, patch.pct)) } : {}),
            ...(patch.note !== undefined ? { note: patch.note ? patch.note.slice(0, 160) : null } : {}),
          }
        : x,
    ),
    updatedAt: now,
  }
}

/** Bir adıma not yaz (çalışıyor olmasa da). */
export function noteStep(s: JobSteps, id: string, note: string, now = Date.now()): JobSteps {
  return { steps: s.steps.map((x) => (x.id === id ? { ...x, note: note.slice(0, 160) } : x)), updatedAt: now }
}

/** İş bitti: çalışan adım biter; ok değilse çalışan (yoksa ilk bekleyen) adım hata olur. */
export function finishSteps(s: JobSteps, ok: boolean, now = Date.now(), error?: string | null): JobSteps {
  const runIdx = s.steps.findIndex((x) => x.state === 'run')
  const failIdx = ok ? -1 : runIdx >= 0 ? runIdx : s.steps.findIndex((x) => x.state === 'wait')
  return {
    steps: s.steps.map((x, i) => {
      if (i === failIdx) return { ...x, state: 'fail', pct: null, finishedAt: now, note: error ? error.slice(0, 160) : x.note ?? null }
      if (x.state === 'run') return { ...x, state: 'done', pct: null, finishedAt: now }
      if (x.state === 'wait' && ok) return { ...x, state: 'skip' }
      return x
    }),
    updatedAt: now,
  }
}

export function parseSteps(json: string | null | undefined): JobSteps | null {
  if (!json) return null
  try {
    const p = JSON.parse(json) as JobSteps
    return p && Array.isArray(p.steps) && p.steps.every((x) => x && typeof x.id === 'string' && typeof x.label === 'string') ? p : null
  } catch {
    return null
  }
}

/** Genel ilerleme 0–1 (biten adımlar + çalışan adımın yüzdesi). */
export function overallProgress(s: JobSteps | null): number {
  if (!s || !s.steps.length) return 0
  const live = s.steps.filter((x) => x.state !== 'skip')
  if (!live.length) return 1
  let v = 0
  for (const x of live) v += x.state === 'done' ? 1 : x.state === 'run' ? Math.min(0.95, x.pct ?? 0.15) : 0
  return Math.max(0, Math.min(1, v / live.length))
}

/** AI Stüdyo (GPU) işi → adımlar: Sırada → GPU açılıyor → Üretiliyor → Hazır. */
export function aiJobSteps(j: {
  status: 'sirada' | 'calisiyor' | 'bekliyor' | 'uretiliyor' | 'hazir' | 'hata' | 'iptal'
  /** 'api': ücretsiz servis, 'card': kiralık kart (kendi durumunu mesajda taşır); eski GPU adımı gösterilmez */
  engine?: 'api' | 'card'
  progress: number
  message: string | null
  error: string | null
  createdAt: number
  startedAt: number | null
  finishedAt: number | null
  gpuStatus?: 'kapali' | 'aciliyor' | 'hazir' | 'kapaniyor' | null
}): JobSteps {
  const st = (state: JobStepState, extra: Partial<JobStep> = {}) => ({ state, ...extra })
  const queued = j.status === 'sirada' || j.status === 'bekliyor'
  const api = !!j.engine
  const booting = queued && j.gpuStatus === 'aciliyor'
  const steps: JobStep[] = [
    { id: 'sira', label: 'Sıraya alındı', ...st('done', { note: j.status === 'bekliyor' ? j.message : null, startedAt: j.createdAt, finishedAt: j.startedAt ?? (queued ? null : j.createdAt) }) },
    {
      id: 'gpu',
      label: 'GPU sunucusu açılıyor',
      ...(api ? st('skip') : queued ? st(booting ? 'run' : 'wait', { note: booting ? 'Model yükleniyor (ilk iş 2–4 dk sürebilir)' : null }) : j.status === 'iptal' ? st('skip') : st('done')),
    },
    {
      id: 'uret',
      label: 'Üretiliyor',
      ...(j.status === 'calisiyor' || j.status === 'uretiliyor'
        ? st('run', { pct: j.progress, note: j.message, startedAt: j.startedAt })
        : j.status === 'hazir'
          ? st('done', { startedAt: j.startedAt, finishedAt: j.finishedAt })
          : j.status === 'hata'
            ? st('fail', { note: j.error, finishedAt: j.finishedAt })
            : st(j.status === 'iptal' ? 'skip' : 'wait')),
    },
    { id: 'hazir', label: j.status === 'iptal' ? 'İptal edildi' : 'Hazır', ...st(j.status === 'hazir' ? 'done' : j.status === 'iptal' ? 'fail' : 'wait', { finishedAt: j.finishedAt }) },
  ]
  // GPU adımı «bekliyor» iken iş sıradaysa, ilk adım çalışıyor görünür
  if (queued && !booting) steps[0] = { ...steps[0]!, state: 'run' }
  return { steps, updatedAt: j.finishedAt ?? j.startedAt ?? j.createdAt }
}
