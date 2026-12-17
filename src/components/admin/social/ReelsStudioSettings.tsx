'use client'

/**
 * STÜDYO AYARLARI (Aralık 2026 yeni düzen) — Reels Stüdyosu'nun bütün videolarda geçerli ayarları
 * tek sayfada: kategori sesleri, müzik deposu, sunucular ve sesler, seslendirme tarzları, rehber.
 * Stüdyonun sağ paneli artık yalnız o videonun adımlarını gösterir.
 */
import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, AudioLines, BookOpen, LayoutTemplate, Loader2, Mic2, Music2, Sparkles, Users } from 'lucide-react'
import { auth } from '@/lib/firebase/auth'
import { cn } from '@/lib/utils'
import type { VoiceToneOverrides } from '@/lib/reels/voiceTones'
import { CategoryRecipesPanel } from './CategoryRecipesPanel'
import { CategoryVoicesPanel } from './CategoryVoicesPanel'
import { ReelsMusicLibrary } from './ReelsMusicLibrary'
import { ReelsVoiceLibrary } from './ReelsVoiceLibrary'
import { VoiceTonesPanel } from './VoiceTonesPanel'
import { StudioGuide } from './StudioGuide'
import { PersonaEditor, type PersonasView } from './ReelsStudio'
import { reelsCall, type VoicesResponse } from './reelsApi'
import { TtsUsageMeters } from './TtsUsageMeters'
import { VoiceClonePanel } from './VoiceClonePanel'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { PersonasV2 } from '@/components/media-studio/views/ai/PersonasV2'
import { SectionHead } from '@/components/media-studio/views/ai/voiceBits'
import { CITY_SECTION, GuideV2, SectionLoading, VoiceQuota, VoiceStudioV2 } from '@/components/media-studio/views/ai/VoiceStudioV2'
import { CityBrandingPanel } from './CityBrandingPanel'

const SECTIONS = [
  { id: 'oneriler', label: 'Kategori önerileri', sub: 'Şablon, efekt, müzik, paylaşım türü', icon: LayoutTemplate },
  { id: 'sesler', label: 'Kategori sesleri', sub: 'Her kategoriye sabit ses', icon: Mic2 },
  { id: 'muzik', label: 'Müzik deposu', sub: 'Yükle, varsayılan yap', icon: Music2 },
  { id: 'sunucular', label: 'Sunucular ve sesler', sub: 'Spiker kartı, varsayılan ses', icon: Users },
  { id: 'klon', label: 'Ses klonlama', sub: 'Örnek yükle, test et, onayla', icon: AudioLines },
  { id: 'tarzlar', label: 'Seslendirme tarzları', sub: 'Kategoriye göre AI talimatı', icon: Sparkles },
  { id: 'rehber', label: 'Rehber', sub: 'Şablonlar ve kurallar', icon: BookOpen },
] as const
type SectionId = (typeof SECTIONS)[number]['id']
const V2_SECTIONS = [...SECTIONS.slice(0, 5), CITY_SECTION, ...SECTIONS.slice(5)]

export function ReelsStudioSettings() {
  const { active: shell } = useStudioShell()
  const [section, setSection] = useState<SectionId>('sesler')
  const [voices, setVoices] = useState<VoicesResponse | null>(null)
  const [pv, setPv] = useState<PersonasView | null>(null)
  const [ready, setReady] = useState(false)
  const [usageKey, setUsageKey] = useState(0)
  // V2: il ses ve renk ayrı bölüm; yükleme hatası da gösterilir
  const [city, setCity] = useState(false)
  const [loadErr, setLoadErr] = useState<string | null>(null)

  const loadVoices = useCallback(async () => {
    const r = await reelsCall<VoicesResponse>('GET', '/api/admin/social/reels/voices')
    if (r.ok) setVoices(r.data)
    setLoadErr(r.ok ? null : r.error)
  }, [])
  const loadPersonas = useCallback(async () => {
    const r = await reelsCall<PersonasView>('GET', '/api/admin/social/reels/personas')
    if (r.ok) setPv(r.data)
  }, [])

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('bolum')
    if (shell && q === CITY_SECTION.id) setCity(true)
    if (q && SECTIONS.some((s) => s.id === q)) setSection(q as SectionId)
    const unsub = auth.onAuthStateChanged((u) => {
      if (!u) return
      setReady(true)
      void loadVoices()
      void loadPersonas()
    })
    return () => unsub()
  }, [loadVoices, loadPersonas, shell])

  const go = (id: SectionId | 'iller') => {
    setCity(id === 'iller')
    if (id !== 'iller') setSection(id)
    const url = new URL(window.location.href)
    url.searchParams.set('bolum', id)
    window.history.replaceState(null, '', url.toString())
  }

  const loading = <p className="flex items-center gap-2 p-6 text-sm text-[rgb(var(--color-muted))]"><Loader2 className="h-4 w-4 animate-spin" /> Yükleniyor…</p>
  const current = SECTIONS.find((s) => s.id === section)!

  if (shell) {
    const at = city ? CITY_SECTION.id : section
    const needs = !voices && (at === 'sesler' || at === 'oneriler' || at === 'sunucular' || at === 'tarzlar')
    return (
      <VoiceStudioV2 sections={V2_SECTIONS} current={at} onGo={(id) => go(id as SectionId | 'iller')}>
        {!ready || needs ? <SectionLoading error={loadErr} onRetry={() => (setLoadErr(null), void loadVoices(), void loadPersonas())} /> : null}
        {ready && voices && at === 'sesler' ? (
          <CategoryVoicesPanel data={voices} onSaved={() => void loadVoices()} onUsageChange={() => setUsageKey((k) => k + 1)} quota={<VoiceQuota refresh={usageKey} />} />
        ) : null}
        {ready && voices && at === 'oneriler' ? <CategoryRecipesPanel data={voices} onSaved={() => void loadVoices()} /> : null}
        {ready && at === 'muzik' ? <ReelsMusicLibrary /> : null}
        {ready && voices && at === 'sunucular' ? (
          <>
            <SectionHead title="Sunucular ve sesler" text="Videolarda görünen sunucular ve ses seçilmediğinde kullanılacak varsayılan ses." />
            {pv ? <PersonasV2 view={pv} voices={voices} onSaved={setPv} /> : null}
            <ReelsVoiceLibrary data={voices} onSaved={() => void loadVoices()} onUsageChange={() => setUsageKey((k) => k + 1)} />
          </>
        ) : null}
        {ready && at === 'klon' ? <VoiceClonePanel /> : null}
        {ready && at === 'iller' ? <CityBrandingPanel /> : null}
        {ready && voices && at === 'tarzlar' ? <VoiceTonesPanel v2 initial={(voices.settings as { voiceTones?: VoiceToneOverrides }).voiceTones} onSaved={() => void loadVoices()} /> : null}
        {ready && at === 'rehber' ? <GuideV2 /> : null}
      </VoiceStudioV2>
    )
  }

  return (
    <div className="space-y-4">
      <header className={shell ? 'hidden' : 'flex flex-wrap items-center gap-3'}>
        <a href="/admin/media-studio/reels" className="inline-flex items-center gap-1.5 text-sm font-bold text-red-700 hover:underline dark:text-red-300">
          <ArrowLeft className="h-4 w-4" /> Reels Stüdyosu
        </a>
        <h1 className="text-2xl font-extrabold">Seslendirme Stüdyosu</h1>
        <span className="text-sm text-[rgb(var(--color-muted))]">Bütün haber videolarında geçerli varsayılanlar</span>
      </header>

      <div className="flex flex-wrap items-start gap-4">
        <nav aria-label="Ayar bölümleri" className="flex w-full flex-col gap-0.5 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-2 md:w-60 md:shrink-0">
          {SECTIONS.map((s) => {
            const Icon = s.icon
            const on = s.id === section
            return (
              <button
                key={s.id}
                type="button"
                aria-current={on ? 'page' : undefined}
                onClick={() => go(s.id)}
                className={cn('flex items-start gap-3 rounded-xl px-3 py-2.5 text-left', on ? 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200' : 'hover:bg-[rgb(var(--color-surface))]')}
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className={cn('block text-sm', on ? 'font-extrabold' : 'font-semibold')}>{s.label}</span>
                  <span className="block text-xs text-[rgb(var(--color-muted))]">{s.sub}</span>
                </span>
              </button>
            )
          })}
        </nav>

        {/* min-h: veri gelmeden önceki «Yükleniyor» ile içerik arasında panelin zıplamaması için alan ayrılır. */}
        <section aria-label={current.label} className="min-h-[420px] min-w-0 flex-[999_1_560px] overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
          {!ready ? <p className="p-6 text-sm text-[rgb(var(--color-muted))]">Giriş bekleniyor…</p> : null}
          {ready && section === 'sesler' ? (
            voices ? (
              <>
                <div className="border-b border-[rgb(var(--color-border))] p-3"><TtsUsageMeters key={usageKey} /></div>
                <CategoryVoicesPanel data={voices} onSaved={() => void loadVoices()} onUsageChange={() => setUsageKey((k) => k + 1)} />
              </>
            ) : loading
          ) : null}
          {ready && section === 'oneriler' ? (voices ? <CategoryRecipesPanel data={voices} onSaved={() => void loadVoices()} /> : loading) : null}
          {ready && section === 'muzik' ? <ReelsMusicLibrary /> : null}
          {ready && section === 'sunucular' ? (
            voices ? (
              <div className="space-y-4 p-4">
                {pv ? <PersonaEditor view={pv} voices={voices} onSaved={setPv} /> : null}
                <ReelsVoiceLibrary data={voices} onSaved={() => void loadVoices()} onUsageChange={() => undefined} />
              </div>
            ) : loading
          ) : null}
          {ready && section === 'klon' ? <VoiceClonePanel /> : null}
          {ready && section === 'tarzlar' ? (
            voices ? (
              <div className="p-4">
                <VoiceTonesPanel initial={(voices.settings as { voiceTones?: VoiceToneOverrides }).voiceTones} onSaved={() => void loadVoices()} />
              </div>
            ) : loading
          ) : null}
          {ready && section === 'rehber' ? <div className="p-4"><StudioGuide /></div> : null}
        </section>
      </div>
    </div>
  )
}
