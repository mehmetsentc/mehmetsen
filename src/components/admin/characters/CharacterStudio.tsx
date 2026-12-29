'use client'

/**
 * KARAKTER STÜDYOSU
 * 1) Metinden karakter: ad, tarif, kişilik, çizim tarzı, rol, ses → «Karakteri çiz» (2 aday)
 * 2) Adaylardan birini seç → «Onayla» (zemini ayıklanmış kesit hazırlanır)
 * 3) Onaylı karakterler listelenir: «Bu karakterle video» (Video Stüdyosu), «Haber sunucusu yap» (Reels)
 * Çizim sağlayıcısı: Cloudflare (ücretsiz günlük kota) tanımlıysa ücretsiz; değilse Gemini (bütçeli).
 */
import { audioFromData } from '@/lib/client/playAudioData'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Archive, Check, Loader2, Mic, Plus, RefreshCw, Sparkles, UserRound, Video } from 'lucide-react'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { CharactersV2 } from '@/components/media-studio/views/ai/CharactersV2'
import { cn } from '@/lib/utils'
import { StudioLoadError } from '@/components/media-studio/shell/StudioStates'
import { reelsCall } from '@/components/admin/social/reelsApi'
import {
  CHARACTER_ROLE_LABEL,
  CHARACTER_ROLES,
  CHARACTER_STYLE_INFO,
  CHARACTER_STYLES,
  type CharacterRole,
  type CharacterStyle,
  type VideoCharacter,
} from '@/lib/characters/characterModel'
import { CHARACTER_PRESETS, PRESET_GROUPS, type CharacterPreset } from '@/lib/characters/characterPresets'

type VoiceRow = { name: string; gender: string; tier: string }
type Form = { name: string; description: string; personality: string; style: CharacterStyle; role: CharacterRole; voice: { name: string | null; rate: number | null } }
const EMPTY: Form = { name: '', description: '', personality: '', style: '3d-animasyon', role: 'hikaye', voice: { name: null, rate: 1.05 } }
const field = 'w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-3 py-2 text-sm text-[rgb(var(--color-text))]'
const voiceLabel = (v: VoiceRow) => `${v.tier === 'chirp' ? '★ ' : ''}${v.name.replace('tr-TR-', '').replace('Chirp3-HD-', '')} (${v.gender === 'MALE' ? 'erkek' : v.gender === 'FEMALE' ? 'kadın' : '—'})`

export function CharacterStudio() {
  const { active: shell } = useStudioShell()
  const [list, setList] = useState<VideoCharacter[]>([])
  const [loading, setLoading] = useState(true)
  const [free, setFree] = useState<boolean | null>(null)
  const [sel, setSel] = useState<VideoCharacter | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [form, setForm] = useState<Form>(EMPTY)
  const [busy, setBusy] = useState<null | 'create' | 'gen' | 'approve' | 'save' | 'presenter'>(null)
  const [voices, setVoices] = useState<VoiceRow[]>([])
  const [tab, setTab] = useState<'hazir' | 'onayli' | 'taslak'>('hazir')

  const load = useCallback(async () => {
    setLoading(true)
    const r = await reelsCall<{ characters: VideoCharacter[]; free: boolean }>('GET', '/api/admin/characters?status=all')
    setLoading(false)
    setLoadError(r.ok ? null : r.error)
    if (!r.ok) return toast.error(r.error)
    const live = r.data.characters.filter((c) => c.status !== 'arsiv')
    setList(live)
    setFree(r.data.free)
  }, [])
  useEffect(() => {
    void load()
    void reelsCall<{ voices: VoiceRow[] }>('GET', '/api/admin/social/reels/voices').then((r) => {
      if (r.ok) setVoices([...r.data.voices].sort((a, b) => (a.tier === 'chirp' ? 0 : 1) - (b.tier === 'chirp' ? 0 : 1) || a.name.localeCompare(b.name)))
    })
  }, [load])

  const pick = (c: VideoCharacter | null) => {
    setSel(c)
    setForm(c ? { name: c.name, description: c.description, personality: c.personality, style: c.style, role: c.role, voice: c.voice } : EMPTY)
  }
  const replace = (c: VideoCharacter) => {
    setSel(c)
    setList((cur) => (cur.some((x) => x.id === c.id) ? cur.map((x) => (x.id === c.id ? c : x)) : [c, ...cur]))
  }

  const create = async () => {
    setBusy('create')
    const r = await reelsCall<{ character: VideoCharacter; errors: string[] }>('POST', '/api/admin/characters', { ...form, generate: true })
    setBusy(null)
    if (!r.ok) return toast.error(r.error)
    replace(r.data.character)
    setTab('taslak')
    if (r.data.errors.length) toast.error(r.data.errors[0]!)
    else toast.success('Karakter çizildi — beğendiğiniz görseli seçip onaylayın')
  }
  const act = async (action: string, extra: Record<string, unknown> = {}, b: typeof busy = 'save') => {
    if (!sel) return null
    setBusy(b)
    const r = await reelsCall<{ character?: VideoCharacter; errors?: string[]; personaId?: string }>('POST', `/api/admin/characters/${sel.id}`, { action, ...extra })
    setBusy(null)
    if (!r.ok) {
      toast.error(r.error)
      return null
    }
    if (r.data.character) replace(r.data.character)
    if (r.data.errors?.length) toast.error(r.data.errors[0]!)
    return r.data
  }
  const sample = async () => {
    if (!form.voice.name) return toast.error('Önce ses seçin')
    const r = await reelsCall<{ audio?: string }>('POST', '/api/admin/social/reels/preview', { voice: form.voice.name, rate: form.voice.rate ?? undefined, text: `Merhaba, ben ${form.name || 'yeni karakter'}.` })
    if (!r.ok || !r.data.audio) return toast.error(r.ok ? 'Ses örneği alınamadı' : r.error)
    void audioFromData(r.data.audio).audio.play().catch(() => undefined)
  }

  // HAZIR KARAKTER: forma doldurur (ses, cinsiyete uygun ilk HD sesten); çizim «Karakteri çiz» ile
  const applyPreset = (pr: CharacterPreset) => {
    const v = voices.find((x) => x.gender === pr.gender && x.tier === 'chirp') ?? voices.find((x) => x.gender === pr.gender)
    setSel(null)
    setForm({ name: pr.name, description: pr.description, personality: pr.personality, style: pr.style, role: pr.role, voice: { name: v?.name ?? null, rate: 1.05 } })
    if (shell) return // V2: düzenleme çekmecesi açılır
    toast.success(`${pr.name} forma eklendi — isterseniz değiştirin, sonra «Karakteri çiz»`)
    document.getElementById('karakter-formu')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const [presetGroup, setPresetGroup] = useState<(typeof PRESET_GROUPS)[number]>('Hayvanlar')

  const shown = useMemo(() => list.filter((c) => (tab === 'onayli' ? c.status === 'onayli' : c.status === 'taslak')), [list, tab])

  // V2 açılışı: onaylı karakter varsa önce onlar
  const opened = useRef(false)
  useEffect(() => {
    if (!shell || loading || opened.current) return
    opened.current = true
    if (list.some((c) => c.status === 'onayli')) setTab('onayli')
  }, [shell, loading, list])

  if (shell)
    return (
      <CharactersV2
        {...{ list, shown, loading, loadError, load, free, tab, setTab, presetGroup, setPresetGroup, sel, pick, form, setForm, busy, voices, create, act, sample, applyPreset }}
        makePresenter={async () => {
          if (await act('presenter', {}, 'presenter')) toast.success('Reels haber sunucuları listesine eklendi')
        }}
        archive={async () => {
          const id = sel?.id
          if (!id || !(await act('archive'))) return false
          setList((cur) => cur.filter((x) => x.id !== id))
          pick(null)
          return true
        }}
      />
    )

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_420px]">
      <section className="space-y-3">
        {free === false ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-900/30 dark:text-amber-100">
            Ücretsiz çizim kapalı: Vercel'e <code>CLOUDFLARE_ACCOUNT_ID</code> ve <code>CLOUDFLARE_AI_TOKEN</code> eklenince çizimler Cloudflare'in günlük ücretsiz kotasıyla yapılır. Şu an çizimler Gemini ile (ücretli, aylık bütçeden) yapılır.
          </p>
        ) : free ? (
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:bg-emerald-900/30 dark:text-emerald-100">Sıfır maliyet: çizimler Cloudflare'in günlük ücretsiz kotasıyla yapılır.</p>
        ) : null}
        <div className={cn('flex items-center gap-2', shell && 'flex-wrap')}>
          <button type="button" onClick={() => setTab('hazir')} className={cn('rounded-full border px-3 py-1 text-xs font-bold', tab === 'hazir' ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand))] text-white' : 'border-[rgb(var(--color-border))]')}>
            ✨ Hazır karakterler ({CHARACTER_PRESETS.length})
          </button>
          {(['onayli', 'taslak'] as const).map((t) => (
            <button key={t} type="button" onClick={() => setTab(t)} className={cn('rounded-full border px-3 py-1 text-xs font-bold', tab === t ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand))] text-white' : 'border-[rgb(var(--color-border))]')}>
              {t === 'onayli' ? 'Karakterlerim' : 'Taslaklar'} ({list.filter((c) => c.status === t).length})
            </button>
          ))}
          <button type="button" onClick={() => pick(null)} className="ml-auto flex items-center gap-1 rounded-lg bg-[rgb(var(--color-brand))] px-3 py-1.5 text-xs font-bold text-white">
            <Plus className="h-3.5 w-3.5" /> Yeni karakter
          </button>
          <button type="button" onClick={() => void load()} className="rounded-lg border border-[rgb(var(--color-border))] p-1.5" aria-label="Yenile">
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          </button>
        </div>
        {tab === 'hazir' ? (
          <div className="space-y-3">
            <p className="rounded-lg bg-[rgb(var(--color-surface))] px-3 py-2 text-xs text-[rgb(var(--color-muted))]">
              Bir karakter seçin → sağdaki forma dolar (ad, görünüş, kişilik, ses) → isterseniz değiştirin → <b>Karakteri çiz</b>. Çizim ücretsizdir; beğendiğiniz görseli onaylayınca videolarda kullanılır. Süper kahramanlar özgündür, bilinen kahramanlara benzetilmez.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_GROUPS.map((g) => (
                <button key={g} type="button" onClick={() => setPresetGroup(g)} className={cn('rounded-full border px-3 py-1 text-xs font-bold', presetGroup === g ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand))] text-white' : 'border-[rgb(var(--color-border))]')}>
                  {g} ({CHARACTER_PRESETS.filter((p) => p.group === g).length})
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {CHARACTER_PRESETS.filter((pr) => pr.group === presetGroup).map((pr) => (
                <button key={pr.id} type="button" onClick={() => applyPreset(pr)} className={cn('flex flex-col gap-1.5 rounded-xl border p-3 text-left transition hover:border-blue-400', !sel && form.name === pr.name ? 'border-blue-600 ring-2 ring-blue-200' : 'border-[rgb(var(--color-border))]')}>
                  <span className="text-3xl leading-none" aria-hidden="true">{pr.emoji}</span>
                  <span className="text-sm font-black">{pr.name}</span>
                  <span className="line-clamp-3 text-[11px] text-[rgb(var(--color-muted))]">{pr.description.split(';')[0]}</span>
                  <span className="mt-auto text-[11px] font-bold text-blue-600">Bunu kullan →</span>
                </button>
              ))}
            </div>
          </div>
        ) : loading ? (
          <div className="flex items-center gap-2 py-10 text-sm text-[rgb(var(--color-muted))]"><Loader2 className="h-4 w-4 animate-spin" /> Yükleniyor…</div>
        ) : shown.length === 0 ? (
          <StudioLoadError error={loadError} onRetry={() => void load()}>
            <p className="rounded-xl border border-dashed border-[rgb(var(--color-border))] px-4 py-10 text-center text-sm text-[rgb(var(--color-muted))]">
              {tab === 'onayli' ? 'Henüz onaylı karakter yok. Sağdan yeni karakter oluşturun.' : 'Taslak yok.'}
            </p>
          </StudioLoadError>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {shown.map((c) => (
              <button key={c.id} type="button" onClick={() => pick(c)} className={cn('overflow-hidden rounded-xl border text-left transition', sel?.id === c.id ? 'border-blue-600 ring-2 ring-blue-200' : 'border-[rgb(var(--color-border))] hover:border-blue-400')}>
                <div className="aspect-[3/4] bg-[rgb(var(--color-surface))]">
                  {c.image || c.candidates[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={(c.image ?? c.candidates[0])!.url} alt={c.name} className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <div className="flex h-full items-center justify-center"><UserRound className="h-10 w-10 text-[rgb(var(--color-muted))]" /></div>
                  )}
                </div>
                <div className="p-2">
                  <p className="truncate text-sm font-bold">{c.name}</p>
                  <p className="truncate text-[11px] text-[rgb(var(--color-muted))]">{CHARACTER_ROLE_LABEL[c.role]} · {CHARACTER_STYLE_INFO[c.style].label}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      <aside id="karakter-formu" className="space-y-3 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4">
        <p className="text-sm font-black">{sel ? `${sel.name} ${sel.status === 'onayli' ? '· onaylı' : '· taslak'}` : 'Metinden yeni karakter'}</p>
        <label className="block text-xs font-semibold">Ad
          <input className={field} value={form.name} maxLength={40} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="ör. Tonton Böcek" />
        </label>
        <label className="block text-xs font-semibold">Görünüş (metin)
          <textarea className={field} rows={4} value={form.description} maxLength={800} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="ör. Güneş gözlüklü, altın zincirli, ters şapkalı, kahverengi bir hamam böceği; kırmızı spor ayakkabı" />
        </label>
        <label className="block text-xs font-semibold">Kişilik ve konuşma tarzı
          <textarea className={field} rows={2} value={form.personality} maxLength={400} onChange={(e) => setForm({ ...form, personality: e.target.value })} placeholder="ör. Kendini çok havalı sanır, her şeye laf yetiştirir, kısa ve esprili konuşur" />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs font-semibold">Çizim tarzı
            <select className={field} value={form.style} onChange={(e) => setForm({ ...form, style: e.target.value as CharacterStyle })}>
              {CHARACTER_STYLES.map((s) => <option key={s} value={s}>{CHARACTER_STYLE_INFO[s].label}</option>)}
            </select>
          </label>
          <label className="block text-xs font-semibold">Rol
            <select className={field} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as CharacterRole })}>
              {CHARACTER_ROLES.map((r) => <option key={r} value={r}>{CHARACTER_ROLE_LABEL[r]}</option>)}
            </select>
          </label>
        </div>
        <div className="flex items-end gap-2">
          <label className="block flex-1 text-xs font-semibold">Ses
            <select className={field} value={form.voice.name ?? ''} onChange={(e) => setForm({ ...form, voice: { ...form.voice, name: e.target.value || null } })}>
              <option value="">Anlatıcı sesi</option>
              {voices.map((v) => <option key={v.name} value={v.name}>{voiceLabel(v)}</option>)}
            </select>
          </label>
          <label className="block w-20 text-xs font-semibold">Hız
            <input type="number" step={0.05} min={0.7} max={1.4} className={field} value={form.voice.rate ?? 1.05} onChange={(e) => setForm({ ...form, voice: { ...form.voice, rate: Number(e.target.value) } })} />
          </label>
          <button type="button" onClick={() => void sample()} title="Ses örneği" className="rounded-lg border border-[rgb(var(--color-border))] p-2"><Mic className="h-4 w-4" /></button>
        </div>

        {!sel ? (
          <button type="button" disabled={busy !== null || !form.name.trim() || form.description.trim().length < 10} onClick={() => void create()} className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[rgb(var(--color-brand))] px-3 py-2 text-sm font-black text-white disabled:opacity-40">
            {busy === 'create' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Karakteri çiz
          </button>
        ) : (
          <>
            <div className="flex gap-2">
              <button type="button" disabled={busy !== null} onClick={() => void act('update', form, 'save')} className="flex-1 rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5 text-xs font-bold">
                {busy === 'save' ? <Loader2 className="mx-auto h-3.5 w-3.5 animate-spin" /> : 'Kaydet'}
              </button>
              <button type="button" disabled={busy !== null} onClick={() => void act('generate', { count: 2 }, 'gen')} className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5 text-xs font-bold">
                {busy === 'gen' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} Yeniden çiz
              </button>
            </div>
            {sel.candidates.length ? (
              <div>
                <p className="mb-1 text-[11px] font-semibold text-[rgb(var(--color-muted))]">Görsel seçin (onaylanan görsel her sahnede aynı kullanılır)</p>
                <div className="grid grid-cols-3 gap-2">
                  {sel.candidates.map((x) => (
                    <button key={x.path} type="button" onClick={() => void act('choose', { path: x.path })} className={cn('overflow-hidden rounded-lg border-2', sel.image?.path === x.path ? 'border-emerald-500' : 'border-transparent')}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={x.url} alt="" className="aspect-[3/4] w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {sel.cutout ? (
              <div className="flex items-center gap-2 rounded-lg bg-[rgb(var(--color-surface))] p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={sel.cutout.url} alt="" className="h-20 w-auto" style={{ background: 'repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 50% / 12px 12px' }} />
                <p className="text-[11px] text-[rgb(var(--color-muted))]">Sahnelere yerleştirilecek kesit. Zemin temiz ayrılmadıysa düz, açık zeminli bir görsel seçip yeniden onaylayın.</p>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy !== null || !sel.image} onClick={() => void act('approve', {}, 'approve')} className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-black text-white disabled:opacity-40">
                {busy === 'approve' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} {sel.status === 'onayli' ? 'Yeniden onayla' : 'Onayla'}
              </button>
              {sel.status === 'onayli' ? (
                <>
                  <a href={`/admin/social/studio?characters=${sel.id}`} className="flex items-center gap-1 rounded-lg bg-[rgb(var(--color-brand))] px-3 py-1.5 text-xs font-black text-white">
                    <Video className="h-3.5 w-3.5" /> Bu karakterle video
                  </a>
                  {sel.role === 'sunucu' ? (
                    <button type="button" disabled={busy !== null} onClick={async () => { const r = await act('presenter', {}, 'presenter'); if (r) toast.success('Reels haber sunucuları listesine eklendi') }} className="flex items-center gap-1 rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5 text-xs font-bold">
                      <UserRound className="h-3.5 w-3.5" /> Haber sunucusu yap
                    </button>
                  ) : null}
                </>
              ) : null}
              <button type="button" disabled={busy !== null} onClick={async () => { const r = await act('archive'); if (r) { setList((cur) => cur.filter((x) => x.id !== sel.id)); pick(null) } }} className="ml-auto flex items-center gap-1 rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5 text-xs font-bold text-red-600">
                <Archive className="h-3.5 w-3.5" /> Arşivle
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  )
}
