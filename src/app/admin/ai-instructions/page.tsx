'use client'

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  AdminOsEmptyState,
  AdminOsMetricGrid,
  AdminOsPageShell,
} from '@/components/admin/os/AdminOsPageShell'
import { auth } from '@/lib/firebase/auth'
import { cn } from '@/lib/utils'
import type { InstructionLayer, InstructionSet } from '@/types/newsroomOs'
import toast from 'react-hot-toast'
import { lineDiff } from '@/lib/admin/lineDiff'
import { pickVersions, type InstructionVersionRow } from '@/lib/admin/instructionVersions'

async function authHeaders(): Promise<Record<string, string>> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  return token ? { Authorization: `Bearer ${token}` } : {}
}

const LAYER_ORDER: InstructionLayer[] = [
  'global',
  'department',
  'role',
  'location',
  'agent',
  'task',
  'news',
]

/** Katmanların Türkçe adı ve ne zaman uygulandığı. Sıra = birleşme sırası (sonraki, öncekinin üstüne eklenir). */
const LAYER_TR: Record<InstructionLayer, [name: string, hint: string]> = {
  global: ['Genel', 'bütün ajanlara'],
  department: ['Bölüm', 'o bölümdeki ajanlara'],
  role: ['Rol', 'o roldeki ajanlara'],
  location: ['Konum', 'o ilin haberlerinde'],
  agent: ['Ajan', 'ajan kartındaki özel talimat'],
  task: ['Görev', 'iş başlarken eklenir'],
  news: ['Haber', 'haber işlenirken eklenir'],
}

/** Adres çubuğundan gelen kimlik: yalnız güvenli karakterler kabul edilir. */
const ID_RE = /^[A-Za-z0-9_.:-]{1,128}$/
const lower = (v: string) => v.toLocaleLowerCase('tr')

/** Seçili setin sürüm metni. `setId` ile saklanır: başka set seçilince eski metin gösterilmez. */
type VersionView = { setId: string; rows: InstructionVersionRow[]; failed: boolean }

export default function AiInstructionsPage() {
  // useSearchParams için Suspense sınırı gerekir.
  return (
    <Suspense fallback={null}>
      <AiInstructionsInner />
    </Suspense>
  )
}

function AiInstructionsInner() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  /** Adres çubuğundaki durum (?set= · ?ajan=). Yazmalar buradan geçer; art arda iki yazma birbirini ezmez. */
  const urlRef = useRef<URLSearchParams | null>(null)
  if (urlRef.current === null) urlRef.current = new URLSearchParams(searchParams.toString())
  const writeUrl = useCallback(
    (key: 'set' | 'ajan', value: string | null) => {
      const params = urlRef.current!
      if ((params.get(key) ?? null) === (value || null)) return
      if (value) params.set(key, value)
      else params.delete(key)
      const qs = params.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    },
    [router, pathname]
  )
  const initialAgent = useRef(
    (() => {
      const raw = (searchParams.get('ajan') ?? '').trim()
      return ID_RE.test(raw) ? raw : ''
    })()
  )

  const [sets, setSets] = useState<InstructionSet[]>([])
  const [seedAsk, setSeedAsk] = useState(false)
  /** null = henüz okunmadı · false = okunamadı («0 set» değil «—» gösterilir) · true = okundu */
  const [loaded, setLoaded] = useState<boolean | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [version, setVersion] = useState<VersionView | null>(null)
  const [versionTry, setVersionTry] = useState(0)
  const [filter, setFilter] = useState('')
  const [effectivePreview, setEffectivePreview] = useState<string>('')
  // Ajan önceden seçilmez: yalnız adres çubuğundan (?ajan=) gelirse dolu başlar.
  const [agentId, setAgentId] = useState(initialAgent.current)
  const agentRef = useRef(agentId)
  agentRef.current = agentId
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/instructions', { headers: await authHeaders() })
      const body = (await res.json()) as { sets?: InstructionSet[]; error?: string }
      if (!res.ok) throw new Error(body.error || 'fail')
      const list = body.sets ?? []
      setSets(list)
      setLoaded(true)
      // ?set= yalnız okunan listede varsa geçerlidir; yoksa adresten silinir ve ilk set açılır.
      const fromUrl = urlRef.current?.get('set') ?? null
      const urlOk = Boolean(fromUrl && list.some((s) => s.id === fromUrl))
      if (fromUrl && !urlOk) writeUrl('set', null)
      setSelectedId((cur) => {
        if (cur && list.some((s) => s.id === cur)) return cur
        return urlOk ? fromUrl : (list[0]?.id ?? null)
      })
    } catch {
      setSets([])
      setLoaded(false)
    }
  }, [writeUrl])

  useEffect(() => {
    void load()
  }, [load])

  const selected = useMemo(() => sets.find((s) => s.id === selectedId) ?? null, [sets, selectedId])

  useEffect(() => {
    // Seçim değişince (ya da «Yeniden dene») önceki sürüm metni hemen bırakılır.
    setVersion(null)
    if (!selectedId) return
    const setId = selectedId
    let cancelled = false
    void (async () => {
      try {
        const res = await fetch(
          `/api/admin/instructions?setId=${encodeURIComponent(setId)}&versions=1`,
          { headers: await authHeaders() }
        )
        const body = (await res.json()) as { versions?: InstructionVersionRow[]; error?: string }
        // Bu yanıt artık seçili olmayan bir sete aitse yok sayılır.
        if (cancelled) return
        setVersion({ setId, rows: res.ok ? (body.versions ?? []) : [], failed: !res.ok })
      } catch {
        if (!cancelled) setVersion({ setId, rows: [], failed: true })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [selectedId, versionTry])

  // Yalnız seçili sete ait sürüm gösterilir (başlık ile metin birbirinden ayrışmaz).
  const shownVersion = version && version.setId === selectedId ? version : null
  const picked = useMemo(
    () => (shownVersion && !shownVersion.failed ? pickVersions(shownVersion.rows, selected?.activeVersion) : null),
    [shownVersion, selected?.activeVersion]
  )
  // Karşılaştırma: bekleyen yeni sürüm varsa etkin → yeni, yoksa önceki → etkin. Yalnız okur, sürüm değiştirmez.
  const [showDiff, setShowDiff] = useState(false)
  const pair = !picked?.shown ? null : picked.newer ? [picked.shown, picked.newer] : picked.previous ? [picked.previous, picked.shown] : null
  const diff = useMemo(
    () => (showDiff && pair ? lineDiff(pair[0].content ?? '', pair[1].content ?? '') : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [showDiff, pair?.[0], pair?.[1]]
  )

  const selectSet = (id: string) => {
    setSelectedId(id)
    writeUrl('set', id)
  }

  const byLayer = useMemo(() => {
    const map = new Map<InstructionLayer, InstructionSet[]>()
    for (const layer of LAYER_ORDER) map.set(layer, [])
    for (const s of sets) {
      const list = map.get(s.layer) ?? []
      list.push(s)
      map.set(s.layer, list)
    }
    return map
  }, [sets])

  // Arama yalnız okunmuş setler üzerinde çalışır (başlık / kapsam anahtarı); sunucuya gitmez.
  const needle = lower(filter.trim())
  const visibleByLayer = useMemo(() => {
    const map = new Map<InstructionLayer, InstructionSet[]>()
    for (const layer of LAYER_ORDER) {
      const list = byLayer.get(layer) ?? []
      map.set(
        layer,
        needle ? list.filter((s) => lower(`${s.title ?? ''} ${s.scopeKey ?? ''}`).includes(needle)) : list
      )
    }
    return map
  }, [byLayer, needle])
  const visibleCount = useMemo(
    () => LAYER_ORDER.reduce((sum, layer) => sum + (visibleByLayer.get(layer)?.length ?? 0), 0),
    [visibleByLayer]
  )

  const seed = async () => {
    setBusy(true)
    try {
      const res = await fetch('/api/admin/instructions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
        body: JSON.stringify({ action: 'seed' }),
      })
      const body = (await res.json()) as { created?: string[]; updated?: string[]; error?: string }
      if (!res.ok) throw new Error(body.error || 'fail')
      toast.success(
        `Varsayılan talimatlar yüklendi: ${(body.created ?? []).length} yeni, ${(body.updated ?? []).length} güncellendi`
      )
      await load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Varsayılan talimatlar yüklenemedi')
    } finally {
      setBusy(false)
    }
  }

  const previewEffective = useCallback(
    async (rawId: string) => {
      const id = rawId.trim()
      if (!id) {
        toast.error('Önce ajan seçin')
        return
      }
      writeUrl('ajan', ID_RE.test(id) ? id : null)
      try {
        const res = await fetch(
          `/api/admin/instructions?agentId=${encodeURIComponent(id)}`,
          { headers: await authHeaders() }
        )
        const body = (await res.json()) as {
          effective?: { combinedText?: string }
          error?: string
        }
        if (!res.ok) throw new Error(body.error || 'fail')
        // Bu arada başka ajan yazıldıysa eski yanıt gösterilmez.
        if (agentRef.current.trim() !== id) return
        setEffectivePreview(body.effective?.combinedText || '(boş — önce varsayılan talimatları yükleyin)')
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Önizleme hatası')
      }
    },
    [writeUrl]
  )

  // Adres çubuğunda geçerli bir ?ajan= varsa önizleme bir kez kendiliğinden okunur (yalnız okuma).
  const autoPreviewDone = useRef(false)
  useEffect(() => {
    if (autoPreviewDone.current) return
    autoPreviewDone.current = true
    if (initialAgent.current) void previewEffective(initialAgent.current)
    // Geçersiz ?ajan= adreste bırakılmaz.
    else writeUrl('ajan', null)
  }, [previewEffective, writeUrl])

  const changeAgent = (value: string) => {
    setAgentId(value)
    // Yazılan ajan değişti: önceki ajanın önizlemesi başka ajanın altında kalmasın.
    setEffectivePreview('')
    // Adresteki ajan yalnız önizlemesi okunan ajandır; metin ondan ayrılınca adresten silinir.
    if (value.trim() !== (urlRef.current?.get('ajan') ?? '')) writeUrl('ajan', null)
  }

  // Veri okunamadıysa sayı uydurulmaz: 0 yerine «—».
  const n = (v: number) => (loaded ? String(v) : '—')

  return (
    <AdminOsPageShell
      title="AI Talimatlar"
      subtitle="Genel → bölüm → rol → konum → ajan sırasıyla devralınan, sürümlü talimatlar"
    >
      <AdminOsMetricGrid
        items={[
          { label: 'Toplam set', value: n(sets.length), tone: 'ok' },
          { label: 'Genel', value: n(byLayer.get('global')?.length ?? 0) },
          { label: 'Bölüm', value: n(byLayer.get('department')?.length ?? 0) },
          { label: 'Rol', value: n(byLayer.get('role')?.length ?? 0), tone: 'ai' },
          { label: 'Konum', value: n(byLayer.get('location')?.length ?? 0) },
        ]}
      />

      {loaded === null ? (
        <div className="h-40 animate-pulse rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]" role="status" aria-label="Talimat setleri okunuyor" />
      ) : loaded === false ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl border border-red-500/30 bg-red-500/[0.06] px-4 py-3 text-sm">
          <span className="flex-1">Talimat setleri okunamadı. Liste boş değil, bilinmiyor.</span>
          <button type="button" onClick={() => void load()} className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-1.5 text-xs font-semibold">Yeniden dene</button>
        </div>
      ) : sets.length === 0 ? (
        <AdminOsEmptyState
          title="Henüz talimat seti yok"
          description="Genel yayın talimatı ile bölüm, rol ve konum kuralları, sayfanın altındaki «Varsayılan talimatları yükle» bakım işlemiyle oluşturulur."
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[320px_1fr]">
          <div className="max-h-[70vh] space-y-3 overflow-y-auto rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-3">
            <div>
              <input
                type="search"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                aria-label="Talimat setlerinde ara"
                placeholder="Set ara: başlık ya da kapsam"
                className="w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 py-2 text-sm"
              />
              {needle ? (
                <p className="mt-1 px-1 text-[11px] text-[rgb(var(--color-muted))]" role="status">
                  {visibleCount === 0 ? 'Aramaya uyan set yok.' : `${visibleCount} / ${sets.length} set`}
                </p>
              ) : null}
            </div>
            {LAYER_ORDER.map((layer, idx) => {
              const list = visibleByLayer.get(layer) ?? []
              // Arama sırasında eşleşmeyen katman gizlenir.
              if (needle && list.length === 0) return null
              if (list.length === 0 && (layer === 'task' || layer === 'news' || layer === 'agent')) {
                return (
                  <div key={layer} style={{ marginLeft: Math.min(idx, 4) * 10 }} className="rounded-xl border-l-2 border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 py-2">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">
                      {idx + 1}. {LAYER_TR[layer][0]}
                    </p>
                    <p className="text-xs text-[rgb(var(--color-muted))]">Burada set tutulmaz: {LAYER_TR[layer][1]}.</p>
                  </div>
                )
              }
              return (
                <div key={layer} data-layer={layer} style={{ marginLeft: Math.min(idx, 4) * 10 }} className={idx ? 'border-l-2 border-[rgb(var(--color-border))] pl-2' : undefined}>
                  <p className="mb-1 px-1 text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">
                    {idx + 1}. {LAYER_TR[layer][0]} <span className="font-normal normal-case">· {LAYER_TR[layer][1]} · {list.length} set</span>
                  </p>
                  <div className="space-y-1">
                    {list.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => selectSet(s.id)}
                        aria-current={selectedId === s.id ? 'true' : undefined}
                        className={cn(
                          'flex w-full flex-col rounded-xl px-3 py-2 text-left text-sm',
                          selectedId === s.id
                            ? 'bg-[rgb(var(--color-brand))]/10 font-semibold'
                            : 'hover:bg-[rgb(var(--color-surface))]'
                        )}
                      >
                        <span>{s.title}</span>
                        <span className="text-[10px] text-[rgb(var(--color-muted))]">
                          v{s.activeVersion ?? '—'} · {s.status === 'active' ? 'etkin' : s.status === 'archived' ? 'arşivde' : s.status === 'draft' ? 'taslak' : s.status} · {s.scopeKey}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4">
              {!selected ? (
                <p className="text-sm text-[rgb(var(--color-muted))]">Set seçin</p>
              ) : (
                <>
                  <h2 className="text-lg font-bold">{selected.title}</h2>
                  <p className="mt-1 text-xs text-[rgb(var(--color-muted))]">
                    {LAYER_TR[selected.layer]?.[0] ?? selected.layer} katmanı · etkin sürüm {selected.activeVersion ?? '—'} · {selected.id}
                  </p>
                  {shownVersion?.failed ? (
                    <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-red-500/30 bg-red-500/[0.06] px-3 py-2 text-sm">
                      <span className="flex-1">(sürüm okunamadı)</span>
                      <button
                        type="button"
                        onClick={() => setVersionTry((v) => v + 1)}
                        className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-1.5 text-xs font-semibold"
                      >
                        Yeniden dene
                      </button>
                    </div>
                  ) : (
                    <>
                      {picked?.newer ? (
                        <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-3 py-2 text-xs">
                          v{picked.newer.version} hazır ama etkin değil. Ajanlar aşağıdaki v{picked.shown?.version} metnini kullanır.
                        </p>
                      ) : null}
                      {picked?.activeMissing ? (
                        <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-3 py-2 text-xs">
                          Etkin sürüm (v{selected.activeVersion}) okunan sürümler arasında yok; en yeni sürüm gösteriliyor.
                        </p>
                      ) : null}
                      {pair ? (
                        <button
                          type="button"
                          aria-pressed={showDiff}
                          data-instruction-diff
                          onClick={() => setShowDiff((v) => !v)}
                          className="mt-3 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-1.5 text-xs font-semibold"
                        >
                          {showDiff ? 'Metni göster' : `Farkı göster (v${pair[0].version ?? '?'} → v${pair[1].version ?? '?'})`}
                        </button>
                      ) : null}
                      {showDiff && pair ? (
                        diff === null ? (
                          <p className="mt-3 text-xs text-[rgb(var(--color-muted))]">Metin çok uzun; fark gösterilemiyor.</p>
                        ) : (
                          <pre data-diff className="mt-3 max-h-[320px] overflow-auto rounded-xl bg-[rgb(var(--color-surface))] p-3 text-[11px] leading-relaxed whitespace-pre-wrap">
                            {diff.every((l) => l.kind === 'same') ? 'İki sürümün metni aynı.' : diff.map((l, i) => (
                              <span
                                key={i}
                                className={l.kind === 'add' ? 'block bg-emerald-500/15' : l.kind === 'del' ? 'block bg-red-500/15 line-through' : 'block'}
                              >
                                {l.kind === 'add' ? '+ ' : l.kind === 'del' ? '− ' : '  '}{l.text}
                              </span>
                            ))}
                          </pre>
                        )
                      ) : (
                        <pre
                          aria-busy={shownVersion ? undefined : true}
                          className="mt-3 max-h-[320px] overflow-auto rounded-xl bg-[rgb(var(--color-surface))] p-3 text-[11px] leading-relaxed whitespace-pre-wrap"
                        >
                          {!picked
                            ? 'Yükleniyor…'
                            : picked.shown
                              ? `v${picked.shown.version ?? '?'}${picked.shown.changelog ? ` · ${picked.shown.changelog}` : ''}\n\n${picked.shown.content}`
                              : '(etkin sürüm içeriği yok — varsayılanları yükleyin ya da öğrenme sürümü yayımlayın)'}
                        </pre>
                      )}
                    </>
                  )}
                </>
              )}
            </div>

            <div className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4">
              <h3 className="admin-section-title mb-1">Birleşik talimat önizlemesi</h3>
              <p className="mb-2 text-xs text-[rgb(var(--color-muted))]">Kuru deneme: seçilen ajanın Genel → Bölüm → Rol → Konum → Ajan sırasıyla birleşen metnini gösterir. Yapay zekâ çağrılmaz, hiçbir şey kaydedilmez.</p>
              <div className="mb-2 flex flex-wrap gap-2">
                <input
                  value={agentId}
                  onChange={(e) => changeAgent(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && agentId.trim()) void previewEffective(agentId)
                  }}
                  aria-label="Ajan kimliği"
                  className="min-w-[220px] flex-1 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 py-2 text-sm"
                  placeholder="Ajan seçin — ajan kimliğini yazın"
                />
                <button
                  type="button"
                  disabled={!agentId.trim()}
                  onClick={() => void previewEffective(agentId)}
                  className="rounded-lg border border-[rgb(var(--color-border))] px-3 py-2 text-xs font-semibold disabled:opacity-50"
                >
                  Birleştir
                </button>
                <Link href="/admin/ai-org" className="rounded-lg px-3 py-2 text-xs font-semibold text-[rgb(var(--color-brand))]">
                  Org’dan ajan seç →
                </Link>
              </div>
              <pre className="max-h-[360px] overflow-auto rounded-xl bg-[rgb(var(--color-surface))] p-3 text-[11px] leading-relaxed text-[rgb(var(--color-text))] whitespace-pre-wrap">
                {effectivePreview || 'Ajan seçin, sonra Birleştir’e basın.'}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Varsayılanları yükleme (seed) günlük bir iş değildir: sayfa başındaki birincil düğmeden ayrıldı,
          iki adımlı ve açıklamalı ayrı bir işlem olarak sayfanın sonunda durur. */}
      <section aria-labelledby="seed-title" data-danger-zone className="mt-6 rounded-2xl border border-amber-500/40 bg-amber-500/[0.06] p-4">
        <h3 id="seed-title" className="text-sm font-bold">Bakım işlemi: varsayılan talimatları yükle</h3>
        <p className="mt-1 max-w-3xl text-[13px] leading-5 text-[rgb(var(--color-muted))]">
          Depodaki varsayılan talimat setlerini veritabanına yazar: eksik setler oluşturulur, var olanlar güncellenebilir. Yapay zekâ çağrısı yapmaz; yalnız kurulumda ya da
          varsayılanlar değiştiğinde gerekir.
        </p>
        {!seedAsk ? (
          <button type="button" disabled={busy} onClick={() => setSeedAsk(true)} className="mt-3 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2 text-xs font-semibold disabled:opacity-50">
            Varsayılan talimatları yükle…
          </button>
        ) : (
          <div role="group" aria-label="Varsayılan talimatları yükleme onayı" className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-semibold">Var olan setler güncellenebilir. Devam edilsin mi?</span>
            <button type="button" disabled={busy} onClick={() => { setSeedAsk(false); void seed() }} className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
              {busy ? 'Yükleniyor…' : 'Evet, yükle'}
            </button>
            <button type="button" onClick={() => setSeedAsk(false)} className="rounded-lg border border-[rgb(var(--color-border))] px-3 py-2 text-xs font-semibold">Vazgeç</button>
          </div>
        )}
      </section>
    </AdminOsPageShell>
  )
}
